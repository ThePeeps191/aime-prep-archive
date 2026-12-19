"""Crawl each contest's official archive index and build data/work/catalog.json.

A "paper" is one round of one contest in one year, with a problems PDF and
(usually) a solutions/answers PDF. Proof-based rounds (power rounds, HMIC,
PUMaC individual finals, CMIMC TCS) and non-math events are excluded.
"""
from __future__ import annotations

import html
import re
from urllib.parse import urljoin

from common import WORK, cached_html, write_json

EXCLUDE_HINT = re.compile(
    r"power|hmic|integ|bee|tcs|programming|results|mathdash|answer_sheet|finals_[ab]|individual_finals|tiebreak.*answer_sheet",
    re.I,
)


def links(page_html: str, base: str) -> list[tuple[str, str]]:
    out = []
    for m in re.finditer(r'<a[^>]+href=["\']([^"\']+)["\'][^>]*>(.*?)</a>', page_html, re.S | re.I):
        href = html.unescape(m.group(1))
        text = re.sub(r"<[^>]+>", "", m.group(2)).strip()
        out.append((urljoin(base, href), text))
    return out


def paper(contest, year, round_key, round_name, *, event=None, prob=None, sol=None, ans=None, exclude=None, sort=0):
    cid = f"{contest}-{year}{'-' + event if event else ''}-{round_key}"
    return {
        "id": cid.lower(),
        "contest": contest,
        "year": year,
        "event": event,
        "round_key": round_key,
        "round": round_name,
        "problems_url": prob,
        "solutions_url": sol,
        "answers_url": ans,
        "exclude": exclude,
        "sort": sort,
    }


# --------------------------------------------------------------------- HMMT
HMMT_ROUNDS = {
    "alg": "Algebra", "algnt": "Algebra & Number Theory", "geo": "Geometry", "comb": "Combinatorics",
    "calc": "Calculus", "adv": "Advanced Topics", "gen": "General", "gen1": "General I", "gen2": "General II",
    "thm": "Theme", "team": "Team", "team1": "Team I", "team2": "Team II", "guts": "Guts", "oral": "Oral",
    "integ": "Integration Bee", "hmic": "HMIC", "power": "Power", "general": "General", "theme": "Theme",
    "pow": "Power", "combgeo": "Combinatorics & Geometry", "calccomb": "Calculus & Combinatorics",
    "calcgeo": "Calculus & Geometry", "algcomb": "Algebra & Combinatorics", "algcalc": "Algebra & Calculus",
    "alggeo": "Algebra & Geometry",
}


def crawl_hmmt():
    base = "https://www.hmmt.org/www/archive/problems"
    idx = cached_html(base)
    ids = sorted(set(re.findall(r"/www/archive/(\d+)", idx)), key=int)
    papers, unknown = [], set()
    for i in ids:
        url = f"https://www.hmmt.org/www/archive/{i}"
        page = cached_html(url)
        found: dict[tuple, dict] = {}
        for href, text in links(page, url):
            m = re.search(r"tournaments/(\d{4})/(feb|nov|hmic)/?([^/]*)/?(problems|solutions)\.pdf", href)
            if not m:
                continue
            year, event, slug, kind = int(m.group(1)), m.group(2), m.group(3) or m.group(2), m.group(4)
            if event == "hmic":
                slug = "hmic"
            key = (year, event, slug)
            d = found.setdefault(key, {})
            d[kind] = "https:" + href if href.startswith("//") else href.replace("http://", "https://")
        for (year, event, slug), d in found.items():
            name = HMMT_ROUNDS.get(slug)
            if name is None:
                unknown.add(slug)
                name = slug.title()
            excl = "proof/other" if slug in ("hmic", "integ", "power", "pow", "oral") else None
            ev = "Feb" if event in ("feb", "hmic") else "Nov"
            contest = "HMMT" if ev == "Feb" else "HMMT-Nov"
            papers.append(paper(contest, year, slug, name, event=ev.lower(), prob=d.get("problems"),
                                sol=d.get("solutions"), exclude=excl))
    if unknown:
        print("HMMT unknown slugs:", unknown)
    return papers


# -------------------------------------------------------------------- PUMaC
PUMAC_ROUNDS = {
    "Algebra_A": "Algebra A", "Algebra_B": "Algebra B", "Combinatorics_A": "Combinatorics A",
    "Combinatorics_B": "Combinatorics B", "Geometry_A": "Geometry A", "Geometry_B": "Geometry B",
    "Number_Theory_A": "Number Theory A", "Number_Theory_B": "Number Theory B", "Team_Round": "Team",
    "Live_Round": "Live Round", "Individual_Finals_A": "Individual Finals A",
    "Individual_Finals_B": "Individual Finals B", "Power_Round": "Power",
}


def crawl_pumac():
    url = "https://pumac.princeton.edu/archives"
    page = cached_html(url)
    found: dict[tuple, dict] = {}
    for href, _ in links(page, url):
        m = re.search(r"/s/PUMaC_(\d{4})_(.+?)\.pdf", href)
        if not m:
            continue
        year, stem = int(m.group(1)), m.group(2)
        kind = "problems"
        for suf, k in (("_Solutions", "solutions"), ("_Answers", "answers"), ("_Answer_Sheet", "sheet")):
            if stem.endswith(suf):
                stem, kind = stem[: -len(suf)], k
        if kind == "sheet":
            continue
        found.setdefault((year, stem), {})[kind] = href
    # Some years post one solutions file for both divisions (e.g. PUMaC_2008_Algebra_Solutions.pdf).
    for (year, stem), d in list(found.items()):
        if "problems" not in d:
            for div in ("A", "B"):
                twin = found.get((year, f"{stem}_{div}"))
                if twin is not None and "solutions" not in twin:
                    twin["solutions"] = d["solutions"] if "solutions" in d else d.get("answers")
            if (year, stem + "_A") in found or (year, stem + "_B") in found:
                del found[(year, stem)]
    papers = []
    for (year, stem), d in sorted(found.items()):
        name = PUMAC_ROUNDS.get(stem, stem.replace("_", " "))
        excl = "proof" if ("Finals" in stem or "Power" in stem) else None
        papers.append(paper("PUMaC", year, stem.lower(), name, prob=d.get("problems"), sol=d.get("solutions"),
                            ans=d.get("answers"), exclude=excl))
    return papers


# -------------------------------------------------------------------- CMIMC
def cmimc_round(stem: str, year: int = 0):
    s = stem.lower()
    if year >= 2019 and re.search(r"combo", s) and not re.search(r"combo.?cs", s):
        s = s.replace("combo", "combocs")
    table = [
        (r"alg.?nt|ant\b|^ant|_ant|alg-nt", "algnt", "Algebra & Number Theory"),
        (r"combo.?cs|ccs|combo-cs", "combocs", "Combinatorics & Computer Science"),
        (r"^combo|combinatorics", "combo", "Combinatorics"),
        (r"geo", "geo", "Geometry"),
        (r"algebra", "alg", "Algebra"),
        (r"numbertheory", "nt", "Number Theory"),
        (r"computerscience", "cs", "Computer Science"),
        (r"team", "team", "Team"),
        (r"finals", "finals", "Individual Finals"),
        (r"tcs", "tcs", "Theoretical CS"),
        (r"power", "power", "Power"),
        (r"integ|intbee", "intbee", "Integration Bee"),
        (r"mathdash", "mathdash", "MathDash"),
    ]
    for pat, key, name in table:
        if re.search(pat, s):
            day = re.search(r"_d([12])\b", s)
            if day:
                key += f"d{day.group(1)}"
                name += f" (Day {day.group(1)})"
            return key, name
    return None, None


def crawl_cmimc():
    url = "https://cmimc.com/archive"
    page = cached_html(url)
    found: dict[tuple, dict] = {}
    for href, _ in links(page, url):
        m = re.search(r"/archive/cmimc(\d{4})/(.+?)\.pdf$", href)
        if not m:
            continue
        year, fname = int(m.group(1)), m.group(2)
        low = fname.lower()
        if re.search(r"(_s|_sol|_solutions|answers)$", low):
            kind = "solutions"
            fname = re.sub(r"(?i)(_s|_sol|_solutions|_answers| answers)$", "", fname)
        else:
            kind = "problems"
            fname = re.sub(r"(?i)_problems$|_test$", "", fname)
        key, name = cmimc_round(fname, year)
        if not key:
            print("CMIMC unknown:", year, fname)
            continue
        found.setdefault((year, key, name), {})[kind] = href
    papers = []
    for (year, key, name), d in sorted(found.items()):
        excl = "proof/other" if key.startswith(("tcs", "power", "intbee", "mathdash")) else None
        papers.append(paper("CMIMC", year, key, name, prob=d.get("problems"), sol=d.get("solutions"), exclude=excl))
    return papers


# ---------------------------------------------------------------------- BMT
def bmt_round(fname: str):
    """Map BMT's many historical file names to (round_key, round_name, kind)."""
    f = fname.lower()
    m = re.match(r"([a-z-]+?)-(problems|solutions|answers)$", f)
    if m:
        stem, kind = m.group(1), m.group(2)
        tb = stem.endswith("-tiebreaker")
        stem = stem.replace("-tiebreaker", "")
        names = {"general": "General", "individual": "Individual", "algebra": "Algebra", "calculus": "Calculus",
                 "discrete": "Discrete", "geometry": "Geometry", "guts": "Guts", "team": "Team", "power": "Power",
                 "analysis": "Calculus", "focus": "Focus"}
        name = names.get(stem, stem.title())
        return stem + ("-tb" if tb else ""), name + (" Tiebreaker" if tb else ""), kind
    # 2012-2017 style: IS2013.pdf / IS2013S.pdf / IS2014A.pdf ; 2018: ALSP18.pdf / ALSP18A.pdf / ALSP18TB.pdf
    m = re.match(r"([a-z]+?)(?:s?)(20\d\d|sp\d\d)(tb)?([sa])?$", f)
    if m:
        code, _, tb, suf = m.groups()
        codes = {"i": ("individual", "Individual"), "t": ("team", "Team"), "tor": ("tournament", "Tournament"),
                 "pow": ("power", "Power"), "ana": ("calculus", "Calculus"), "dis": ("discrete", "Discrete"),
                 "geo": ("geometry", "Geometry"), "alg": ("algebra", "Algebra"), "al": ("algebra", "Algebra"),
                 "ca": ("calculus", "Calculus"), "co": ("discrete", "Discrete"), "nt": ("nt", "Number Theory"),
                 "te": ("team", "Team"), "pows": ("power", "Power"), "gu": ("guts", "Guts"), "gut": ("guts", "Guts")}
        code = code.rstrip("s") if code.rstrip("s") in codes else code
        if code not in codes:
            return None
        key, name = codes[code]
        kind = {"s": "solutions", "a": "answers", None: "problems"}[suf]
        if tb:
            key, name = key + "-tb", name + " Tiebreaker"
        return key, name, kind
    return None


def crawl_bmt():
    idx = cached_html("https://berkeley.mt/archives/")
    years = sorted(set(int(y) for y in re.findall(r"archives(?:/|&#x2F;)bmt-(\d{4})", idx)))
    papers = []
    for y in years:
        url = f"https://berkeley.mt/archives/bmt-{y}/"
        page = cached_html(url)
        found: dict[tuple, dict] = {}
        for href, _ in links(page, url):
            m = re.search(r"/archives/bmt-\d{4}/([^/]+)\.pdf$", href)
            if not m:
                continue
            r = bmt_round(m.group(1))
            if not r:
                if not m.group(1).startswith("results"):
                    print("BMT unknown:", y, m.group(1))
                continue
            key, name, kind = r
            found.setdefault((key, name), {})[kind] = href
        for (key, name), d in sorted(found.items()):
            excl = "proof" if key.startswith("power") else None
            papers.append(paper("BMT", y, key, name, prob=d.get("problems"), sol=d.get("solutions"),
                                ans=d.get("answers"), exclude=excl))
    return papers


# ---------------------------------------------------------------------- SMT
def crawl_smt():
    idx = cached_html("https://www.stanfordmathtournament.org/past-tests/problems")
    events = sorted(set(re.findall(r"/past-tests/(SMT|ASMT)/(\d{4})", idx)))
    papers = []
    for ev, y in events:
        url = f"https://www.stanfordmathtournament.org/past-tests/{ev}/{y}"
        page = cached_html(url)
        found: dict[tuple, dict] = {}
        for href, _ in links(page, url):
            m = re.search(r"/pdfs/a?smt\d{4}/([a-z-]+?)-(problems|solutions|answers)\.pdf$", href)
            if not m:
                continue
            stem, kind = m.groups()
            tb = stem.endswith("-tiebreaker")
            base = stem.replace("-tiebreaker", "")
            name = {"advanced": "Advanced Topics"}.get(base, base.title()) + (" Tiebreaker" if tb else "")
            found.setdefault((stem, name), {})[kind] = href
        for (stem, name), d in sorted(found.items()):
            excl = "proof/other" if stem.startswith(("power", "integration")) else None
            contest = "SMT"
            papers.append(paper(contest, int(y), stem + ("-asmt" if ev == "ASMT" else ""),
                                name + (" (ASMT)" if ev == "ASMT" else ""), prob=d.get("problems"),
                                sol=d.get("solutions"), ans=d.get("answers"), exclude=excl))
    return papers


# ----------------------------------------------------------------- HK prelim
def crawl_hk():
    url = "https://olimpicos.net/hk-prelim/"
    page = cached_html(url)
    found: dict[int, dict] = {}
    for href, _ in links(page, url):
        m = re.search(r"HKPrelim_(\d{4})_([QS])\.pdf$", href)
        if m:
            found.setdefault(int(m.group(1)), {})["problems" if m.group(2) == "Q" else "solutions"] = href
    return [paper("HK-Prelim", y, "prelim", "Preliminary Selection Contest", prob=d.get("problems"),
                  sol=d.get("solutions")) for y, d in sorted(found.items())]


# --------------------------------------------------------------- Math Prize for Girls
def crawl_mpfg():
    """Main 20-problem contest only; the Math Prize Olympiad is proof-based and excluded."""
    url = "https://mathprize.atfoundation.org/experience/past-events"
    page = cached_html(url)
    found: dict[int, dict] = {}
    for href, _ in links(page, url):
        m = re.search(r"/past-tests/(\d{4})/(?:mathprize|MathPrize)\d{4}(problems|solutions)\.pdf$", href)
        if m:
            found.setdefault(int(m.group(1)), {})[m.group(2)] = href
    return [paper("MPfG", y, "main", "Math Prize for Girls", prob=d.get("problems"), sol=d.get("solutions"))
            for y, d in sorted(found.items())]


def main():
    allp = []
    for name, fn in (("HMMT", crawl_hmmt), ("PUMaC", crawl_pumac), ("CMIMC", crawl_cmimc), ("BMT", crawl_bmt),
                     ("SMT", crawl_smt), ("HK", crawl_hk), ("MPfG", crawl_mpfg)):
        ps = fn()
        inc = [p for p in ps if not p["exclude"] and p["problems_url"]]
        print(f"{name}: {len(ps)} papers, {len(inc)} included")
        allp += ps
    write_json(WORK / "catalog.json", allp)
    print("total papers", len(allp), "included", sum(1 for p in allp if not p["exclude"] and p["problems_url"]))


if __name__ == "__main__":
    main()
