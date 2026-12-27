"""Fit ROUND_LEVELS in build.py: the 1-18 level of the first and last problem of each kind of round. Then fit BLEND, which
mixes that level with the reading of the same problem by Claude Sonnet 5.5 (difficulty_readings.json, nearly every problem).

Two sources: the problems the book Three Digits rates, and difficulty_review.json, 496 problems read and rated from the
statement alone, without the site's own number. 76 of those the book rates too; they put the readings on the book's scale.
Prints the table and the weights to paste into build.py, and how far the levels are off on problems left out of the fit.
"""
import json
from collections import defaultdict
from pathlib import Path

import numpy as np

from build import YEAR_SLOPE, round_kind, round_positions
from book_ratings import book_ratings

HERE = Path(__file__).parent
# the old hand-made levels, so that a kind with few ratings doesn't follow one or two odd problems
START = {
    "BMT general": (1.3, 9.2), "BMT guts": (1.3, 9.8), "BMT subject": (2.4, 9.6), "BMT team": (2.6, 10.7),
    "BMT tiebreaker": (7.2, 10.2), "CMIMC general": (5.2, 12.2), "CMIMC subject": (5.5, 12.2), "CMIMC team": (5.5, 12.3),
    "HK-Prelim subject": (4.0, 10.5), "HMMT general": (4.0, 9.4), "HMMT guts": (5.4, 12.4), "HMMT subject": (7.4, 14.2),
    "HMMT old subject": (6.5, 12.1), "HMMT team": (7.4, 14.2), "HMMT old team": (7.6, 14.0),
    "HMMT-Nov general": (2.4, 9.6), "HMMT-Nov guts": (2.7, 10.7), "HMMT-Nov subject": (3.9, 9.5),
    "HMMT-Nov team": (5.5, 11.5), "MPfG subject": (2.9, 11.5), "PUMaC division b": (4.1, 9.2), "PUMaC live": (5.2, 11.5),
    "PUMaC subject": (6.3, 12.2), "PUMaC team": (5.4, 12.4), "SMT general": (1.3, 9.3), "SMT guts": (1.3, 9.8),
    "SMT subject": (2.6, 9.7), "SMT team": (2.6, 10.7), "SMT tiebreaker": (7.2, 10.2),
}


def load():
    text = (HERE.parent / "site/data/problems.js").read_text(encoding="utf-8")
    probs = json.JSONDecoder().raw_decode(text[text.index("{"):])[0]["problems"]
    return [{"id": p["i"], "contest": p["c"], "round": p["r"], "year": p["y"], "n": p["n"], "paper": p["q"],
             "estimation": "e" in (p.get("f") or "")} for p in probs]


def fit(data):
    out = {}
    for kind, (lo, hi) in START.items():
        d = [x for x in data if x["kind"] == kind]
        weight = 1.3 if len(d) >= 5 else 2.7       # of each of the three points that stand for the old levels
        rows = [(x["at"], x["level"] - x["year"], 1) for x in d] + [(t, lo + (hi - lo) * t, weight) for t in (0, 0.5, 1)]
        at, y, w = np.array(rows, float).T
        s = np.sqrt(w)
        out[kind] = np.linalg.lstsq(np.stack([1 - at, at], 1) * s[:, None], y * s, rcond=None)[0]
    return out


def fit_blend(data, levels):
    """Weights for (1, level of the round, reading), from the problems the book rates."""
    d = [x for x in data if x["book"] and x["reading"]]
    return np.linalg.lstsq(np.array([(1, raw_level(x, levels), x["reading"]) for x in d], float),
                           np.array([x["level"] for x in d], float), rcond=None)[0]


def raw_level(x, levels):
    lo, hi = levels[x["kind"]]
    return lo + (hi - lo) * x["at"] + x["year"]


def blended(x, levels, blend):
    level = raw_level(x, levels)
    return blend @ (1, level, x["reading"]) if x["reading"] else level


def main():
    recs, rated = load(), book_ratings()
    read = json.loads((HERE / "difficulty_review.json").read_text(encoding="utf-8"))
    readings = json.loads((HERE / "difficulty_readings.json").read_text(encoding="utf-8"))
    both = [(read[i], rated[i]) for i in read if i in rated]
    slope, base = np.polyfit(*zip(*both), 1)
    # few problems anchor the low end; there the readings stand almost as they are
    to_book = lambda v: float(np.interp(v, [1, 3, 6, 14], [1.2, 3.7, base + 6 * slope, base + 14 * slope]))
    place, data = round_positions(recs), []
    for r in recs:
        if r["contest"] == "AIME" or r["id"] not in place or (r["id"] not in rated and r["id"] not in read):
            continue
        data.append({"kind": round_kind(r["contest"], r["round"], r["year"]), "at": place[r["id"]],
                     "year": YEAR_SLOPE.get(r["contest"], 0) * (r["year"] - 2016), "book": r["id"] in rated, "reading": readings.get(r["id"]),
                     "level": rated.get(r["id"]) or to_book(read[r["id"]])})
    fold = np.random.RandomState(0).randint(0, 10, len(data))
    off = {(book, way): [] for book in (True, False) for way in ("round only", "blend")}
    for f in range(10):
        train = [x for x, g in zip(data, fold) if g != f]
        levels = fit(train)
        blend = fit_blend(train, levels)
        for x in (x for x, g in zip(data, fold) if g == f):
            for way, v in (("round only", raw_level(x, levels)), ("blend", blended(x, levels, blend))):
                off[x["book"], way].append(x["level"] - np.clip(round(v), 1, 16))
    for (book, way), e in off.items():
        e = np.array(e)
        print(f"# left out, {'rated in the book' if book else 'read'}, {way}: {len(e)} problems, mean {e.mean():+.2f}, "
              f"within 1: {(abs(e) < 1.5).mean():.0%}, within 2: {(abs(e) < 2.5).mean():.0%}")
    print("BLEND = (%.2f, %.2f, %.2f)" % tuple(fit_blend(data, fit(data))))
    for kind, (lo, hi) in sorted(fit(data).items()):
        print(f'    "{kind}": ({lo:.1f}, {hi:.1f}),')


if __name__ == "__main__":
    main()
