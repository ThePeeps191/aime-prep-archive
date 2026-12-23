"""Merge the public AIME datasets (HuggingFace mirrors of the AoPS wiki) into data/work/aime.json.

Every AIME problem 1983-2026 is keyed by (year, part, number). Text, answer and
community solutions are taken from whichever source has them, in priority order.
"""
from __future__ import annotations

import json
import re

import pandas as pd

from common import HF, WORK, write_json


def norm_part(year: int, part) -> str:
    if year < 2000:
        return ""
    return "II" if str(part).strip().upper() in ("II", "AIME_II", "2") else "I"


_CTRL_FIX = {"\x0c": "f", "\t": "t", "\x08": "b", "\x07": "a", "\x0b": "v", "\r": "r"}
_NL_CMDS = r"(?:neq|ne|nu|nabla|not|ni|newline|nmid|ngeq|nleq|neg|nexists|nsubseteq)"


def fix_escapes(t: str) -> str:
    """Undo a lost escaping level: '\\\x0crac' (backslash + form feed) was '\\frac', '\\\times' was '\\times', ..."""
    for ch, letter in _CTRL_FIX.items():
        t = t.replace("\\" + ch, "\\" + letter)
        # bare control characters glued to a command name
        t = re.sub(re.escape(ch) + r"(?=(rac|imes|heta|ext|an|frac|inom|eta|lpha|ec|ight|ho|au|riangle|oxed|ar|egin|f|dfrac)\b|imes\d|extbf\b)", "\\\\" + letter, t)
    t = re.sub(r"(?<!\\)\\\n(?=" + _NL_CMDS[3:-1] + r"\b)", r"\\n", t)
    t = re.sub(r"\n(?=(?:mid|eq) |u[_(])", r"\\n", t)       # the whole backslash went: "3 \nmid x", "\nu_3(x)"
    return t


def clean_latex(t: str) -> str:
    if not isinstance(t, str):
        return ""
    t = fix_escapes(t)
    t = t.replace("\r", "")
    t = re.sub(r"[ \t]+\.", ".", t)          # "$x$ ." -> "$x$."
    t = re.sub(r"[ \t]+,", ",", t)
    t = re.sub(r"\n{3,}", "\n\n", t)
    return t.strip()


def clean_answer(a) -> str | None:
    if a is None or (isinstance(a, float) and pd.isna(a)):
        return None
    s = str(a).strip()
    s = re.sub(r"^\$|\$$", "", s).strip()
    m = re.fullmatch(r"\\boxed\{(.*)\}", s)
    if m:
        s = m.group(1)
    if re.fullmatch(r"0*\d{1,3}(\.0)?", s):
        s = str(int(float(s)))
    return s or None


def boxed_answer(sol: str) -> str | None:
    m = re.findall(r"\\boxed\{\s*\\?(?:textbf\{)?\(?\s*(\d{1,3})\b", sol or "")
    return str(int(m[-1])) if m else None


def aops_legacy(t: str) -> str:
    """Old AoPS posts use \\minus{} \\plus{} \\equal{} macros that KaTeX doesn't know."""
    t = re.sub(r"\\minus(\{\})?", "-", t)
    t = re.sub(r"\\plus(\{\})?", "+", t)
    t = re.sub(r"\\equal(\{\})?", "=", t)
    return t


def words(t: str) -> set[str]:
    return set(w for w in re.findall(r"[a-z]{3,}|\d+", (t or "").lower()))


def sim(a: str, b: str) -> float:
    A, B = words(a), words(b)
    return len(A & B) / max(1, len(A | B))


def numina_answer(row) -> str | None:
    texts = [row.solution or ""] + list(row.candidates if row.candidates is not None else [])
    votes: dict[str, int] = {}
    for t in texts:
        a = boxed_answer(t)
        if a is None:
            m = re.findall(r"answer is\s*\$?\s*(\d{1,3})\b", t or "")
            a = str(int(m[-1])) if m else None
        if a is not None:
            votes[a] = votes.get(a, 0) + 1
    if not votes:
        return None
    best = max(votes.items(), key=lambda kv: kv[1])
    return best[0] if best[1] >= 1 and list(votes.values()).count(best[1]) == 1 else None


def numina_fill(probs: dict, expected: list, guides: dict) -> None:
    """Fill missing AIME problems / answers from the Numina AoPS contest-collection dump.

    `guides` maps still-missing keys to a lower-quality text (Prompt48, which drops
    hyperlinked words); it is only used to recognise which forum post is which problem.
    """
    df = pd.read_parquet(HF / "numina_aops.parquet", columns=["problem", "solution", "candidates", "tags", "metadata"])
    df["path"] = df.metadata.apply(lambda m: m.get("path", "") if isinstance(m, dict) else "")
    aime = df[df.path.str.contains(r"AIME Problems/\d{4} AIME", regex=True) |
              df.path.str.contains(r"\d{4} Contests/\d{4} AIME", regex=True)]
    by_year: dict[int, list] = {}
    for _, r in aime.iterrows():
        m = re.search(r"(\d{4}) AIME", r.path)
        if m:
            by_year.setdefault(int(m.group(1)), []).append(r)
    for y, rows in by_year.items():
        known = [k for k in probs if k[0] == y]
        missing = [k for k in expected if k[0] == y and k not in probs]
        unmatched = []
        for r in rows:
            scores = [(sim(r.problem, probs[k]["text"]), k) for k in known]
            best = max(scores, default=(0, None))
            if best[0] >= 0.45:
                k = best[1]
                if not probs[k]["answer"]:
                    a = numina_answer(r)
                    if a:
                        probs[k]["answer"] = a
                        probs[k]["sources"].append("numina-answer")
            else:
                unmatched.append(r)

        def adopt(k, r):
            probs[k] = {"year": k[0], "part": k[1], "n": k[2], "text": clean_latex(aops_legacy(r.problem)),
                        "answer": numina_answer(r),
                        "solutions": [clean_latex(aops_legacy(r.solution))] if isinstance(r.solution, str) and r.solution else [],
                        "sources": ["numina"]}

        # guided matches first (best pair wins), then the unambiguous 1-missing/1-unmatched case
        pairs = sorted(((sim(guides[k], r.problem), i, k) for k in missing if k in guides
                        for i, r in enumerate(unmatched)), reverse=True)
        used_rows, used_keys = set(), set()
        for s, i, k in pairs:
            if s < 0.3 or i in used_rows or k in used_keys:
                continue
            adopt(k, unmatched[i])
            used_rows.add(i)
            used_keys.add(k)
        rest_keys = [k for k in missing if k not in used_keys]
        rest_rows = [r for i, r in enumerate(unmatched) if i not in used_rows]
        if len(rest_keys) == 1 and len(rest_rows) == 1:
            adopt(rest_keys[0], rest_rows[0])


def main():
    probs: dict[tuple, dict] = {}

    def put(y, part, n, *, text=None, answer=None, solutions=None, src=""):
        y, n = int(y), int(n)
        if not (1983 <= y <= 2030 and 1 <= n <= 15):
            return
        key = (y, norm_part(y, part), n)
        r = probs.setdefault(key, {"year": key[0], "part": key[1], "n": key[2], "text": None, "answer": None,
                                   "solutions": [], "sources": []})
        if text and not r["text"]:
            r["text"] = clean_latex(text)
        a = clean_answer(answer)
        if a and not r["answer"]:
            r["answer"] = a
        for s in solutions or []:
            s = clean_latex(s)
            if s and s not in r["solutions"] and len(r["solutions"]) < 4:
                r["solutions"].append(s)
        r["sources"].append(src)

    # 1. zuom/AIME-solutions: text, answer, multiple AoPS solutions
    z = pd.read_parquet(HF / "zuom.parquet")
    for _, r in z.iterrows():
        sols = list(r.Solution) if r.Solution is not None and not isinstance(r.Solution, str) else (
            [r.Solution] if isinstance(r.Solution, str) else [])
        put(r.Year, r.Part, r["Problem Number"], text=r.Question, answer=r.Answer, solutions=sols, src="zuom")
    # 2. di-zhang-fdu/AIME_1983_2024
    d = pd.read_csv(HF / "aime_1983_2024.csv")
    for _, r in d.iterrows():
        put(r.Year, r.Part, r["Problem Number"], text=r.Question, answer=r.Answer, src="dz")
    # 3. allenai/aime-2022-2025 (urls carry the exact problem id)
    a = pd.read_parquet(HF / "ai2.parquet")
    for _, r in a.iterrows():
        m = re.search(r"(\d{4})_AIME_(I+)_Problems/Problem_(\d+)", r.url)
        if m:
            put(m.group(1), m.group(2), m.group(3), text=r.problem, answer=r.answer, solutions=[r.solution], src="ai2")
    # 4. Maxwell-Jia/AIME_2024
    mj = pd.read_parquet(HF / "mj2024.parquet")
    for _, r in mj.iterrows():
        y, p, n = r.ID.split("-")
        put(y, p, n, text=r.Problem, answer=r.Answer, solutions=[r.Solution], src="mj")
    # 5. MathArena 2025 / 2026 (problem_idx 1-30: I then II)
    for f, y in (("ma2025.parquet", 2025), ("ma2026.parquet", 2026)):
        m = pd.read_parquet(HF / f)
        for _, r in m.iterrows():
            i = int(r.problem_idx)
            put(y, "I" if i <= 15 else "II", (i - 1) % 15 + 1, text=r.problem, answer=r.answer, src="matharena")

    expected = [(y, "", n) for y in range(1983, 2000) for n in range(1, 16)] + \
               [(y, p, n) for y in range(2000, 2027) for p in ("I", "II") for n in range(1, 16)]

    # 6. Prompt48 drops hyperlinked words, so it is used last: as a guide for matching forum
    #    posts, then as a fallback text, and for extra solutions/answers.
    p48 = pd.read_parquet(HF / "p48.parquet")
    p48_rows = []
    for _, r in p48.iterrows():
        n = int(re.findall(r"\d+", r.Problem)[-1])
        y = int(r.Year)
        p48_rows.append(((y, norm_part(y, "II" if "II" in r.Type else "I"), n), r))
    guides = {k: r.Question for k, r in p48_rows if k not in probs}
    numina_fill(probs, expected, guides)
    for k, r in p48_rows:
        sol = r.Solution if isinstance(r.Solution, str) else ""
        put(k[0], k[1], k[2], text=r.Question, answer=boxed_answer(sol), solutions=[sol] if sol else [], src="p48")
    missing = [k for k in expected if k not in probs]
    no_ans = [k for k, v in probs.items() if not v["answer"]]
    out = [probs[k] for k in sorted(probs)]
    write_json(WORK / "aime.json", out)
    print(f"AIME: {len(out)} problems; missing {len(missing)}: {missing}")
    print(f"without answer: {len(no_ans)} {no_ans[:20]}")


if __name__ == "__main__":
    main()
