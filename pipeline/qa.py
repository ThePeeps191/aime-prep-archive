"""Quality report for the PDF extraction: per-contest coverage and suspicious papers."""
from __future__ import annotations

import re
import sys
from collections import Counter, defaultdict

from common import WORK, read_json

EXPECTED = [
    # (contest, round regex, expected count range)
    ("HMMT", r"^(alg|geo|comb|algnt|calc|adv|algcalc|algcomb|alggeo|calccomb|calcgeo|combgeo)$", (8, 10)),
    ("HMMT", r"^guts$", (32, 48)),
    ("HMMT", r"^team", (8, 15)),
    ("HMMT", r"^gen", (8, 12)),
    ("HMMT-Nov", r"^(gen|gen1|gen2|thm)$", (8, 10)),
    ("HMMT-Nov", r"^guts$", (32, 40)),
    ("HMMT-Nov", r"^team$", (8, 10)),
    ("PUMaC", r"_(a|b)$", (8, 8)),
    ("PUMaC", r"team", (10, 20)),
    ("PUMaC", r"live", (10, 40)),
    ("CMIMC", r"team", (10, 15)),
    ("CMIMC", r".", (8, 12)),
    ("BMT", r"-tb$", (3, 3)),
    ("BMT", r".", (8, 30)),
    ("SMT", r"tiebreaker", (3, 3)),
    ("SMT", r".", (8, 30)),
    ("HK-Prelim", r".", (20, 20)),
    ("MPfG", r".", (20, 20)),
]


def expected(contest, key):
    for c, pat, rng in EXPECTED:
        if c == contest and re.search(pat, key):
            return rng
    return (1, 99)


def main(verbose=False):
    cat = {p["id"]: p for p in read_json(WORK / "catalog.json")}
    res = read_json(WORK / "pdf_problems.json")
    per = defaultdict(lambda: Counter())
    bad = []
    for r in res:
        meta = cat[r["id"]]
        c = meta["contest"]
        ps = r["problems"]
        nums = [p["n"] for p in ps]
        per[c]["papers"] += 1
        per[c]["problems"] += len(ps)
        per[c]["answers"] += sum(1 for p in ps if p.get("answer"))
        per[c]["has_sol_pdf"] += 1 if meta.get("solutions_url") or meta.get("answers_url") else 0
        lo, hi = expected(c, meta["round_key"])
        issues = []
        if not ps:
            issues.append("EMPTY")
        else:
            if nums[0] != 1:
                issues.append(f"starts@{nums[0]}")
            if not (lo <= len(ps) <= hi):
                issues.append(f"count {len(ps)} not in {lo}-{hi}")
            if (meta.get("solutions_url") or meta.get("answers_url")):
                miss = sum(1 for p in ps if not p.get("answer"))
                if miss > len(ps) / 2 and "team" not in meta["round_key"]:
                    issues.append(f"answers {len(ps) - miss}/{len(ps)}")
            short = [p["n"] for p in ps if len(p["text"]) < 25]
            if short:
                issues.append(f"short text #{short[:5]}")
        if issues:
            bad.append((r["id"], issues, r["warnings"]))
    print(f"{'contest':10s} {'papers':>6s} {'problems':>8s} {'answers':>8s}")
    for c, v in per.items():
        print(f"{c:10s} {v['papers']:6d} {v['problems']:8d} {v['answers']:8d}")
    print(f"\n{len(bad)} papers flagged")
    by_issue = Counter(i.split()[0] for _, iss, _ in bad for i in iss)
    print(by_issue)
    if verbose:
        for pid, iss, w in bad:
            print(" ", pid, iss, w[:2])


if __name__ == "__main__":
    main("-v" in sys.argv)
