"""Assemble the final problem database for the website.

Inputs (data/work): catalog.json, pdf_problems.json, aime.json and data/raw/hf/omni.jsonl
Outputs (site/data):
  problems.js        window.PREP_DATA = {meta, contests, topics, tags, problems}
  sol/<contest>.js   worked solutions (LaTeX), loaded on demand by the problem page
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from collections import Counter, defaultdict

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.model_selection import cross_val_score

from book_ratings import book_ratings
from common import HF, SITE_DATA, WORK, read_json
from latex_fix import repair
from taxonomy import ESTIMATION_RE, PROOF_RE, SUBTOPICS, TOPICS, keyword_hits, normalize, round_topics, subtopics

CONTESTS = {
    "AIME": {"name": "AIME", "full": "American Invitational Mathematics Examination",
             "blurb": "15 problems, 3 hours, every answer an integer from 000 to 999."},
    "HMMT": {"name": "HMMT February", "full": "Harvard–MIT Mathematics Tournament (February)",
             "blurb": "The hardest of the big college-run tournaments: subject tests, team and guts rounds."},
    "HMMT-Nov": {"name": "HMMT November", "full": "Harvard–MIT Mathematics Tournament (November)",
                 "blurb": "The more accessible HMMT: general, theme, team and guts rounds."},
    "PUMaC": {"name": "PUMaC", "full": "Princeton University Mathematics Competition",
              "blurb": "Subject tests in A (harder) and B divisions, plus team and live rounds."},
    "CMIMC": {"name": "CMIMC", "full": "Carnegie Mellon Informatics and Mathematics Competition",
              "blurb": "Subject tests (incl. a computer-science flavoured round) and a team round."},
    "BMT": {"name": "BMT", "full": "Berkeley Math Tournament",
            "blurb": "Subject tests, individual/general, team and guts rounds."},
    "SMT": {"name": "SMT", "full": "Stanford Math Tournament (incl. ASMT 2015–16)",
            "blurb": "Subject tests, general, team and guts rounds."},
    "HK-Prelim": {"name": "HK Prelim", "full": "IMO Hong Kong Preliminary Selection Contest",
                  "blurb": "20 short-answer problems in 3 hours (bilingual paper)."},
    "MPfG": {"name": "Math Prize for Girls", "full": "Math Prize for Girls (Advantage Testing Foundation)",
             "blurb": "20 short-answer problems in 2.5 hours, from AMC 10 level up to late AIME."},
}


# Checked by hand against the official papers: {"answers": {id: LaTeX or null}, "figs": {id: [path]},
# "text": {id: [[old, new], ...]}} (null = the problem has no short answer)
CORRECTIONS = read_json(Path(__file__).with_name("corrections.json"))


# ------------------------------------------------------------------ loading
def pdf_records() -> list[dict]:
    catalog = {p["id"]: p for p in read_json(WORK / "catalog.json")}
    out = []
    for paper in read_json(WORK / "pdf_problems.json", []):
        meta = catalog[paper["id"]]
        probs = paper["problems"]
        for pr in probs:
            rec = {
                "id": f"{paper['id']}-{pr['n']}",
                "paper": paper["id"],
                "contest": meta["contest"],
                "year": meta["year"],
                "round": meta["round"],
                "round_key": meta["round_key"],
                "n": pr["n"],
                "N": len(probs),
                "latex": None,
                "plain": pr["text"],
                "img": pr.get("img"),
                "answer": pr.get("answer"),
                "answer_tex": pr.get("answer_tex"),      # the same answer read from its printed layout
                "answer_img": pr.get("answer_img"),
                "pts": pr.get("pts"),
                "sol_pdf": None,
                "src_pdf": f"../data/raw/pdf/{meta['contest']}/{paper['id']}__problems.pdf#page={pr['page']}",
                "src_url": meta["problems_url"],
                "solutions": [],
            }
            if pr.get("sol_page") and meta.get("solutions_url"):
                rec["sol_pdf"] = f"../data/raw/pdf/{meta['contest']}/{paper['id']}__solutions.pdf#page={pr['sol_page']}"
                rec["sol_url"] = meta["solutions_url"]
            elif meta.get("answers_url"):
                rec["sol_url"] = meta["answers_url"]
            out.append(rec)
    return out


def aime_records() -> list[dict]:
    out = []
    figs = read_json(WORK / "aime_figures.json", {})  # from fetch_aime_figures.py
    figs.update(CORRECTIONS["figs"])                  # drawn by draw_aime_figures.py
    for p in read_json(WORK / "aime.json"):
        y, part, n = p["year"], p["part"], p["n"]
        label = f"AIME {part}".strip()
        pid = f"aime-{y}{'-' + part.lower() if part else ''}"
        wiki = (f"https://artofproblemsolving.com/wiki/index.php/{y}_AIME_{part}_Problems/Problem_{n}" if part
                else f"https://artofproblemsolving.com/wiki/index.php/{y}_AIME_Problems/Problem_{n}")
        out.append({
            "id": f"{pid}-{n}", "paper": pid, "contest": "AIME", "year": y, "round": label, "round_key": part or "i",
            "n": n, "N": 15, "latex": p["text"], "plain": None, "img": None, "answer": p["answer"],
            "answer_img": None, "pts": None, "wiki": wiki, "solutions": p["solutions"],
            "sol_source": "AoPS Wiki community solutions", "figs": figs.get(f"{pid}-{n}"),
        })
    return out


# ------------------------------------------------------------- omni-math
def match_omni(recs: list[dict]) -> int:
    """Attach Omni-MATH LaTeX statements/solutions/answers to HMMT problems cut from PDFs."""
    rows = [json.loads(l) for l in open(HF / "omni.jsonl", encoding="utf-8")]
    matched = 0
    for src, contest in (("HMMT_2", "HMMT"), ("HMMT_11", "HMMT-Nov")):
        omni = [r for r in rows if r["source"] == src]
        pool = [r for r in recs if r["contest"] == contest and r.get("plain")]
        if not omni or not pool:
            continue
        vec = TfidfVectorizer(token_pattern=r"[a-z]{2,}|\d+", sublinear_tf=True)
        X = vec.fit_transform([normalize(r["plain"]) for r in pool] + [normalize(o["problem"]) for o in omni])
        A, B = X[: len(pool)], X[len(pool):]
        S = cosine_similarity(B, A)  # omni x pool
        best_pool = S.argmax(axis=1)
        best_omni = S.argmax(axis=0)
        for oi, pi in enumerate(best_pool):
            s = S[oi, pi]
            if s < 0.55 or best_omni[pi] != oi:
                continue
            row = S[oi].copy()
            row[pi] = 0
            if row.max() > s - 0.08 and normalize(pool[row.argmax()]["plain"]) != normalize(pool[pi]["plain"]):
                continue
            r, o = pool[pi], omni[oi]
            r["latex"] = o["problem"].strip()
            r["omni_domain"] = (o.get("domain") or [""])[0]
            if o.get("answer"):
                r["answer_latex"] = str(o["answer"]).strip()
            if o.get("solution"):
                r["solutions"] = [o["solution"].strip()]
                r["sol_source"] = "Omni-MATH (transcribed from the official HMMT solutions)"
            matched += 1
    return matched


# ------------------------------------------------------------ classifier
OMNI_DOMAIN = {"Algebra": "A", "Precalculus": "A", "Calculus": "X", "Geometry": "G", "Number Theory": "N",
               "Discrete Mathematics": "C", "Applied Mathematics": "C"}


def omni_label(domain: str) -> str | None:
    parts = domain.split(" -> ")
    if len(parts) > 2 and parts[1] == "Applied Mathematics" and "Word Problems" in parts[2]:
        return "A"   # rates / work / mixture problems belong with algebra, not combinatorics
    return OMNI_DOMAIN.get(parts[1]) if len(parts) > 1 else None


def classify(recs: list[dict]) -> dict:
    train_x, train_y = [], []
    for r in recs:
        codes = round_topics(r["round"]) if r["contest"] != "AIME" else None
        r["round_codes"] = codes
        if codes and len(codes) == 1:
            train_x.append(normalize(r.get("latex") or r.get("plain") or ""))
            train_y.append(codes)
    for l in open(HF / "omni.jsonl", encoding="utf-8"):
        o = json.loads(l)
        lab = omni_label((o.get("domain") or [""])[0])
        if lab:
            train_x.append(normalize(o["problem"]))
            train_y.append(lab)
    vec = TfidfVectorizer(token_pattern=r"[a-z]{2,}", ngram_range=(1, 2), min_df=2, sublinear_tf=True, max_features=60000)
    X = vec.fit_transform(train_x)
    clf = LogisticRegression(C=6.0, max_iter=3000, class_weight="balanced")
    cv = cross_val_score(clf, X, train_y, cv=5).mean()
    clf.fit(X, train_y)
    classes = list(clf.classes_)
    P = clf.predict_proba(vec.transform([normalize(r.get("latex") or r.get("plain") or "") for r in recs]))
    calc_re = re.compile(r"integral|\\int\b|∫|derivative|differentiab|\blim\b|\\lim|\blimit\b|d/dx|antiderivative|"
                         r"tangent line|converge|taylor|\\infty.*\\sum|\bdx\b", re.I)
    for r, p in zip(recs, P):
        codes = r["round_codes"]
        if codes and len(codes) == 1:
            r["topic"] = codes
            r["topic_conf"] = 1.0
            continue
        text = r.get("latex") or r.get("plain") or ""
        # calculus only when the statement actually uses calculus (AIME never does)
        calc_ok = r["contest"] != "AIME" and p[classes.index("X")] > 0.5 and bool(calc_re.search(text))
        allowed = set(codes) if codes else set("ACGN") | ({"X"} if calc_ok else set())
        scored = sorted(((p[classes.index(c)], c) for c in allowed if c in classes), reverse=True)
        r["topic"] = scored[0][1]
        r["topic_conf"] = round(float(scored[0][0] / max(1e-9, sum(s for s, _ in scored))), 2)
        # when the chosen topic has no keyword support at all, let keyword evidence decide:
        # one sub-topic hit overrides a weak call (<0.7), two hits override up to 0.85
        if r["topic_conf"] < 0.85:
            hits = {c: len(v) for c, v in keyword_hits(text).items() if c in allowed}
            best = max(hits.items(), key=lambda kv: kv[1], default=(None, 0))
            need = 1 if r["topic_conf"] < 0.7 else 2
            if best[0] and best[0] != r["topic"] and best[1] >= need and hits.get(r["topic"], 0) == 0:
                r["topic"] = best[0]
                r["topic_conf"] = 0.5
                r["topic_by_keywords"] = True
    return {"cv_accuracy": round(float(cv), 3), "train_size": len(train_y), "label_counts": dict(Counter(train_y))}


# ------------------------------------------------------------- difficulty
def round_kind(contest: str, rnd: str, year: int) -> str:
    """Rounds that run about equally hard share a line in ROUND_LEVELS."""
    rnd = rnd.lower()
    if "tiebreaker" in rnd:
        kind = "tiebreaker"
    elif "guts" in rnd or "tournament" in rnd:
        kind = "guts"
    elif "team" in rnd:
        kind = "team"
    elif "general" in rnd or "individual" in rnd:
        kind = "general"
    elif "live" in rnd:
        kind = "live"
    elif rnd.endswith(" b"):
        kind = "division b"
    else:
        kind = "subject"
    if contest == "HMMT" and (kind == "subject" and year < 2008 or kind == "team" and year < 2012):
        kind = "old " + kind
    return f"{contest} {kind}"


# The book's 1-18 level of the first and the last problem of a round. Made by fit_difficulty.py from the 223 problems of
# these contests that the book rates and 420 others read and rated without seeing the estimate (difficulty_review.json).
ROUND_LEVELS = {
    "BMT general": (0.9, 9.1),
    "BMT guts": (1.5, 12.1),
    "BMT subject": (2.4, 9.8),
    "BMT team": (2.7, 11.1),
    "BMT tiebreaker": (3.3, 7.7),
    "CMIMC general": (6.4, 12.0),
    "CMIMC subject": (5.8, 11.2),
    "CMIMC team": (6.6, 11.1),
    "HK-Prelim subject": (5.1, 10.1),
    "HMMT general": (3.5, 8.0),
    "HMMT guts": (5.8, 12.9),
    "HMMT old subject": (6.2, 12.0),
    "HMMT old team": (6.9, 13.1),
    "HMMT subject": (5.7, 13.2),
    "HMMT team": (8.9, 16.4),
    "HMMT-Nov general": (4.1, 9.1),
    "HMMT-Nov guts": (3.1, 11.3),
    "HMMT-Nov subject": (4.8, 9.7),
    "HMMT-Nov team": (5.8, 10.5),
    "MPfG subject": (4.9, 10.4),
    "PUMaC division b": (5.2, 8.6),
    "PUMaC live": (5.3, 10.5),
    "PUMaC subject": (6.5, 11.4),
    "PUMaC team": (6.3, 12.2),
    "SMT general": (1.4, 7.5),
    "SMT guts": (3.1, 9.2),
    "SMT subject": (2.9, 11.5),
    "SMT team": (3.9, 10.9),
    "SMT tiebreaker": (6.4, 8.5),
}
# HMMT and PUMaC have become harder: levels per year after (or before) 2016
YEAR_SLOPE = {"HMMT": 0.1, "HMMT-Nov": 0.1, "PUMaC": 0.1}
ESTIMATION_LEVEL = {"HMMT": 10.5}      # "your score depends on how close you are" questions; 9 elsewhere


# An estimate is a blend of the round's level and a reading of the problem by Claude Sonnet 5.5, which didn't see the
# site's number (difficulty_readings.json). Those readings run about 3 low; the weights, from fit_difficulty.py, correct it.
BLEND = (-0.62, 0.79, 0.40)    # constant, per level of the round, per level of the reading


def round_positions(recs: list[dict]) -> dict[str, float]:
    """Place of each problem in its round, 0 = first, 1 = last. Estimation questions have none."""
    by_paper = defaultdict(list)
    for r in recs:
        if not r.get("estimation"):
            by_paper[r["paper"]].append(r)
    return {r["id"]: k / max(1, len(rs) - 1)
            for rs in by_paper.values() for k, r in enumerate(sorted(rs, key=lambda r: r["n"]))}


def assign_difficulty(recs: list[dict]) -> int:
    """The book's rating where it has one, otherwise an estimate on the same scale. Returns how many the book rates."""
    rated = book_ratings()
    place = round_positions(recs)
    readings = json.loads((Path(__file__).parent / "difficulty_readings.json").read_text(encoding="utf-8"))
    for r in recs:
        if r["id"] in rated:
            r["difficulty"], r["book_rated"] = rated[r["id"]], True
        elif r["contest"] == "AIME":
            r["difficulty"] = r["n"]
        elif r["id"] not in place:
            r["difficulty"] = round(ESTIMATION_LEVEL.get(r["contest"], 9))
        else:
            lo, hi = ROUND_LEVELS[round_kind(r["contest"], r["round"], r["year"])]
            level = lo + (hi - lo) * place[r["id"]] + YEAR_SLOPE.get(r["contest"], 0) * (r["year"] - 2016)
            if r["id"] in readings:
                level = BLEND[0] + BLEND[1] * level + BLEND[2] * readings[r["id"]]
            r["difficulty"] = max(1, min(16, round(level)))
    return sum(1 for r in recs if r.get("book_rated"))


# --------------------------------------------------------------- answers
INT_RE = re.compile(r"^-?\d+$")


def clean_pdf_answer(a: str | None) -> str | None:
    """Drop solution prose that shares the answer's line: '330. Note that ...' -> '330'."""
    if not a:
        return a
    a = a.strip().replace("−", "-").replace("–", "-")
    a = re.split(r"\s+OR\s+|\s+or\s+(?=\S)", a)[0] if re.search(r"\s+OR\s+", a) else a
    m = re.match(r"^(.{1,40}?)(?:\.\s+|\s+)(?=[A-Z][a-z]+\b.{10,})", a)
    if m and m.group(1).strip(" ."):
        a = m.group(1)
    a = a.strip().rstrip(".").strip()
    # still a sentence (several ordinary words)? then it is solution prose, not an answer
    words = [w for w in re.findall(r"[A-Za-z]{3,}", a) if w.lower() not in
             {"sqrt", "and", "or", "mod", "cos", "sin", "tan", "log", "the", "pi", "inf", "none", "yes", "no"}]
    if len(words) >= 3 or len(a) > 60:
        return None
    return a or None


def norm_answer(s: str | None) -> str:
    s = str(s or "").strip().strip("$").replace("−", "-").replace("–", "-")
    s = re.sub(r"\\boxed\{(.*)\}", r"\1", s)
    s = re.sub(r"\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}", r"\1/\2", s)
    s = re.sub(r"\\sqrt\{([^{}]*)\}", r"√\1", s).replace("\\sqrt", "√")
    s = re.sub(r"\\(left|right|[Bb]igg?|,|!|cdot|times|text|mathrm)", "", s)
    s = re.sub(r"[\s{}()$^_\\]", "", s).lower().replace("·", "").replace("×", "").replace("pi", "π")
    return s.rstrip(".")


def tidy_latex_answer(a: str | None) -> str | None:
    """An Omni-MATH answer as a short expression, or None when it is a sentence or a whole derivation."""
    a = (a or "").strip()
    if not a:
        return None
    m = re.fullmatch(r"\\\[(.*)\\\]\.?|\$\$(.*)\$\$\.?|\\\((.*)\\\)\.?|\$([^$]*)\$\.?", a, re.S)
    if m:
        a = next(g for g in m.groups() if g is not None).strip().rstrip(".")
    a = re.sub(r"^\\boxed\{(.*)\}$", r"\1", a)
    if "$" in a or "\\[" in a or "\\(" in a:
        a = "$" + a + "$" if "$" not in a else a
    if len(a) > 160 or a.count("{") != a.count("}"):
        return None
    return a


# what an answer key prints for a problem that has no answer to give
NO_ANSWER_RE = re.compile(r"\W*(?:\\text\{)?\s*(?:N/?A|see below|see solutions?)\W*", re.I)


def drop_placeholder_answers(recs: list[dict]) -> int:
    n = 0
    for r in recs:
        if NO_ANSWER_RE.fullmatch(str(r.get("answer_latex") or r.get("answer") or "")):
            for k in ("answer", "answer_latex", "answer_img"):
                r.pop(k, None)
            r["no_answer"] = True
            n += 1
    return n


def usable_layout(a: str | None) -> str | None:
    """The answer read from the page, unless it is prose ("N/A", "See solution", a proof)."""
    if not a or len(a) > 200:
        return None
    a = a.replace("⇡", "\\pi ").replace("^{∘}", "^\\circ ").replace("∘", "\\circ ").replace("ν", "\\nu ").replace("∀", "\\forall ").strip()
    while (b := re.sub(r"\\text\{([^{}]*)\}\\ \\text\{", r"\\text{\1 ", a)) != a:   # one run of words
        a = b
    words = [w for t in re.findall(r"\\text\{([^{}]*)\}", a) for w in re.findall(r"[A-Za-z]{3,}", t)]
    bare = re.sub(r"\\text\{[^{}]*\}|\\[A-Za-z]+", " ", a)
    if len(words) > 8 or re.search(r"N/A|[Pp]roof|[Ss]olution|[Ss]ee\b", a) or re.search(r"[\ue000-\uf8ff\ufffd]", a):
        return None
    if len(re.findall(r"[a-z]{4,}", bare)) >= 2:
        return None
    return a


def reconcile_answers(recs: list[dict]) -> dict:
    """Settle one answer per problem: hand correction, else Omni-MATH, else the PDF's layout, else its plain text.
    Two sources that give different integers are flagged, so the site never auto-marks them wrong."""
    stats, diffs = Counter(), []
    fixed = CORRECTIONS["answers"]
    unknown = set(fixed) - {r["id"] for r in recs}
    if unknown:
        print("  corrections for unknown problems:", sorted(unknown))
    for r in recs:
        if r["contest"] == "AIME":
            continue
        if r["id"] in fixed:
            r["answer_latex"], r["answer"], r["answer_img"] = fixed[r["id"]], None, None
            stats["by hand"] += 1
            continue
        omni, layout, plain = tidy_latex_answer(r.get("answer_latex")), usable_layout(r.get("answer_tex")), clean_pdf_answer(r.get("answer"))
        r["answer"] = layout or plain
        r["answer_latex"] = omni
        if omni and layout:
            if norm_answer(omni) == norm_answer(layout):
                stats["agree"] += 1
            else:
                diffs.append([r["id"], omni, layout])
                if INT_RE.match(norm_answer(omni)) and INT_RE.match(norm_answer(layout)):
                    r["answer_conflict"] = True
                    stats["conflict"] += 1
                else:
                    stats["written differently"] += 1
    (WORK / "answer_diffs.json").write_text(json.dumps(diffs, ensure_ascii=False, indent=0), encoding="utf-8")
    return dict(stats)


def dedupe(recs: list[dict]) -> int:
    """Remove repeated problems within one contest-year (PUMaC A/B overlap, HMMT 2011 combined tests)."""
    groups = defaultdict(list)
    for r in recs:
        if r["contest"] != "AIME":
            groups[(r["contest"], r["year"])].append(r)
    drop = set()
    for (c, y), rs in groups.items():
        texts = [normalize(r.get("latex") or r.get("plain") or "") for r in rs]
        idx = [i for i, t in enumerate(texts) if len(t) >= 60]
        if len(idx) < 2:
            continue
        vec = TfidfVectorizer(token_pattern=r"[a-z]{2,}|\d+")
        X = vec.fit_transform([texts[i] for i in idx])
        S = cosine_similarity(X)
        for a in range(len(idx)):
            ra = rs[idx[a]]
            if ra["id"] in drop:
                continue
            for b in range(a + 1, len(idx)):
                rb = rs[idx[b]]
                if rb["id"] in drop or S[a, b] < 0.93 or ra["paper"] == rb["paper"]:
                    continue
                va, vb = (norm_answer(x.get("answer_latex") or x.get("answer")) for x in (ra, rb))
                if INT_RE.match(va) and INT_RE.match(vb) and va != vb or S[a, b] < 0.97 and va and vb and va != vb:
                    continue             # a variation on the same problem, not a repeat
                # keep the copy from the harder/primary round (A division, earlier file), note the alias
                keep, gone = (ra, rb)
                if keep["round"].endswith(" B") and gone["round"].endswith(" A"):
                    keep, gone = gone, keep
                keep.setdefault("aka", []).append(f"{gone['round']} #{gone['n']}")
                for k in ("answer", "answer_img", "answer_latex", "sol_pdf", "sol_url"):
                    if not keep.get(k) and gone.get(k):
                        keep[k] = gone[k]
                drop.add(gone["id"])
                if gone is ra:
                    break
    recs[:] = [r for r in recs if r["id"] not in drop]
    return len(drop)


# ------------------------------------------------------------------ write
def answer_fields(r: dict) -> dict:
    out = {}
    disp = r.get("answer_latex") or r.get("answer")
    if disp:
        a = str(disp).strip().strip("$").strip()
        a = a.replace("−", "-").replace("–", "-")
        out["a"] = a
        plain = re.sub(r"\\[,!]|\{,\}", ",", a)
        plain = plain.replace(",", "") if re.fullmatch(r"\d{1,3}(?:,\d{3})+", plain) else plain
        if INT_RE.match(plain) and 0 <= int(plain) <= 999 and not r.get("estimation") and not r.get("answer_conflict"):
            out["af"] = 1
    if r.get("answer_conflict"):
        out["ax"] = 1
        out["a2"] = r.get("answer")
    if r.get("answer_img"):
        out["ai"] = r["answer_img"]
    return out


CTRL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ue000-\uf8ff\ufffd]")
# file name of the wiki's figure, left behind in the statement text
FIGNAME_RE = re.compile(r"\s*(?:AIME [\w -]*?|Pdfresizer\S*?)\.(?:png|gif|jpg)\b")


def sanitize(recs: list[dict]) -> None:
    from ingest_datasets import fix_escapes
    for r in recs:
        for k in ("plain", "answer"):
            if r.get(k):
                r[k] = CTRL_RE.sub("", r[k])
        drop = CORRECTIONS["drop"].get(r["id"])          # the typed copy is altered or belongs to another problem;
        if drop:                                         # the official image stays ("all": its answer and solution go too)
            r["plain"], r["latex"] = r.get("plain") or r["latex"], None
            if drop == "all":
                r["answer_latex"], r["solutions"] = None, []
        if r.get("latex"):
            t = CTRL_RE.sub("", fix_escapes(r["latex"]))
            for old, new in CORRECTIONS["text"].get(r["id"], []):
                if old not in t:
                    print("  text correction no longer applies:", r["id"], old[:40])
                t = t.replace(old, new)
            r["latex"] = repair(FIGNAME_RE.sub("", t) if r["contest"] == "AIME" else t)
        if r.get("answer_latex"):
            r["answer_latex"] = CTRL_RE.sub("", fix_escapes(r["answer_latex"]))
        known = str(int(r["answer"])) if r["contest"] == "AIME" and re.fullmatch(r"\d+", str(r.get("answer") or "")) else None
        sols = [CTRL_RE.sub("", fix_escapes(s)) for s in r.get("solutions") or []]
        for old, new in CORRECTIONS["solutions"].get(r["id"], []):
            if not any(old in s for s in sols):
                print("  solution correction no longer applies:", r["id"], old[:40])
            sols = [s.replace(old, new) for s in sols]
        r["solutions"] = [repair(s, known) for s in sols]


REVIEW_FILE = Path(__file__).with_name("topic_review.json")


def apply_topic_review(recs: list[dict]) -> int:
    """Overlay the hand-reviewed topic + sub-topic tags (pipeline/topic_review.json, keyed by
    problem id) on top of the classifier / keyword output. Problems not in the file keep the
    automatic labels, so newly added papers still get tagged."""
    review = read_json(REVIEW_FILE, {})
    valid = {s[0] for s in SUBTOPICS}
    n = 0
    for r in recs:
        v = review.get(r["id"])
        if not v:
            continue
        r["topic"] = v["t"]
        r["tags"] = [g for g in v["g"] if g in valid]
        r["topic_reviewed"] = True
        n += 1
    return n


def main():
    recs = aime_records() + pdf_records()
    print("records:", Counter(r["contest"] for r in recs))
    n_omni = match_omni(recs)
    print("omni-math matches:", n_omni)
    sanitize(recs)
    print("answer reconciliation:", reconcile_answers(recs))
    print("placeholder answers dropped:", drop_placeholder_answers(recs))
    for r in recs:
        txt = r.get("latex") or r.get("plain") or ""
        # "determine, with proof, ..." with a definite answer can still be practised, so it is not a proof problem
        asks = PROOF_RE.search(txt) or r.get("no_answer") and r["contest"] == "HMMT" and "-team" in r["paper"]
        r["proof"] = bool(asks) and not (r.get("answer") or r.get("answer_latex"))
        r["estimation"] = bool(ESTIMATION_RE.search(txt)) and r["contest"] != "AIME"
    stats = classify(recs)
    print("classifier:", stats, "| keyword overrides:", sum(1 for r in recs if r.get("topic_by_keywords")))
    print("difficulty from the book:", assign_difficulty(recs))
    print("duplicates removed:", dedupe(recs))
    for r in recs:
        r["tags"] = subtopics(r.get("latex") or r.get("plain") or "", r["topic"], r.get("round_codes"))
    print("hand-reviewed topics/tags applied:", apply_topic_review(recs))

    tag_names = [s[0] for s in SUBTOPICS]
    tag_topic = [s[1] for s in SUBTOPICS]
    tag_index = {t: i for i, t in enumerate(tag_names)}
    order = {c: i for i, c in enumerate(CONTESTS)}
    recs.sort(key=lambda r: (order[r["contest"]], -r["year"], r["paper"], r["n"]))

    problems, sols = [], defaultdict(dict)
    for r in recs:
        p = {"i": r["id"], "c": r["contest"], "y": r["year"], "r": r["round"], "q": r["paper"], "n": r["n"],
             "t": r["topic"], "g": [tag_index[t] for t in r["tags"]], "d": r["difficulty"]}
        if r.get("latex"):
            p["x"] = r["latex"]
        if r.get("plain") and not r.get("latex"):
            p["p"] = r["plain"]
        if r.get("img"):
            p["m"] = r["img"]
        if r.get("figs"):
            p["fg"] = r["figs"]
        if r.get("book_rated"):
            p["db"] = 1                # rated in the book; the others are estimates
        p.update(answer_fields(r))
        if r.get("pts"):
            p["pt"] = r["pts"]
        if r.get("aka"):
            p["k"] = r["aka"]
        flags = ("p" if r["proof"] else "") + ("e" if r["estimation"] else "")
        if flags:
            p["f"] = flags
        if r.get("wiki"):
            p["w"] = r["wiki"]
        if r.get("sol_pdf"):
            p["u"] = r["sol_pdf"]
        if r.get("sol_url"):
            p["o"] = r["sol_url"]
        if r.get("src_pdf"):
            p["sp"] = r["src_pdf"]
        if r.get("src_url"):
            p["so"] = r["src_url"]
        if r.get("solutions"):
            p["s"] = 1
            sols[r["contest"]][r["id"]] = {"src": r.get("sol_source", ""), "list": r["solutions"]}
        problems.append(p)

    contests = {}
    for k, v in CONTESTS.items():
        rs = [r for r in recs if r["contest"] == k]
        if not rs:
            continue
        contests[k] = {**v, "count": len(rs), "years": [min(r["year"] for r in rs), max(r["year"] for r in rs)],
                       "papers": len({r["paper"] for r in rs})}
    data = {
        "meta": {"built": __import__("datetime").date.today().isoformat(), "count": len(problems),
                 "classifier": stats, "omni_matches": n_omni},
        "contests": contests,
        "topics": TOPICS,
        "tags": [{"name": n, "topic": t} for n, t in zip(tag_names, tag_topic)],
        "problems": problems,
    }
    SITE_DATA.mkdir(parents=True, exist_ok=True)
    js = "window.PREP_DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n"
    (SITE_DATA / "problems.js").write_text(js, encoding="utf-8")
    sol_dir = SITE_DATA / "sol"
    sol_dir.mkdir(exist_ok=True)
    for c, d in sols.items():
        body = json.dumps(d, ensure_ascii=False, separators=(",", ":"))
        (sol_dir / f"{c.lower()}.js").write_text(
            f"window.PREP_SOL = window.PREP_SOL || {{}}; Object.assign(window.PREP_SOL, {body});\n", encoding="utf-8")
    print(f"wrote {len(problems)} problems ({len(js) / 1e6:.1f} MB); solutions for {sum(len(v) for v in sols.values())}")
    print("topics:", Counter(r["topic"] for r in recs))
    print("difficulty:", sorted(Counter(r["difficulty"] for r in recs).items()))
    print("with answers:", sum(1 for p in problems if p.get("a")), " aime-format:", sum(1 for p in problems if p.get("af")))


if __name__ == "__main__":
    main()
