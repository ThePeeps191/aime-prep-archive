"""Difficulty ratings from the book Three Digits: an integer from 1 to 18.

A problem rated d <= 15 "would be a natural problem #d on a modern AIME" (2015-2026); 16-18 are olympiad
problems. The book rates every AIME problem and a few hundred others, many from contests in this archive.
"""
import re
from pathlib import Path

META = Path(__file__).resolve().parent.parent / "data/raw/three_digits/v2/generated/meta.tex"
MISNUMBERED = {"pumac-2012-team-5": "pumac-2012-team_round-2"}      # the book has the right problem under another number
SUBJECT = {"alg": "algebra", "geo": "geometry", "comb": "combinatorics", "nt": "number_theory"}


def site_id(i: str) -> str:
    """The archive's id for a problem of the book, e.g. 2019-II-07 -> aime-2019-ii-7."""
    if i in MISNUMBERED:
        return MISNUMBERED[i]
    if m := re.fullmatch(r"(\d{4})-(?:(I{1,2})-)?(\d\d)", i):
        return f"aime-{m[1]}-" + (f"{m[2].lower()}-" if m[2] else "") + str(int(m[3]))
    if m := re.fullmatch(r"hmmt-(\d+)-nov-(\w+)-(\d+)", i):
        return f"hmmt-nov-{m[1]}-nov-{'thm' if m[2] == 'theme' else m[2]}-{m[3]}"
    if m := re.fullmatch(r"pumac-(\d+)-(\w+)-([ab])-(\d+)", i):
        return f"pumac-{m[1]}-{SUBJECT[m[2]]}_{m[3]}-{m[4]}"
    if m := re.fullmatch(r"pumac-(\d+)-team-(\d+)", i):
        return f"pumac-{m[1]}-team_round-{m[2]}"
    return i


def book_ratings() -> dict[str, int]:
    """{archive id: rating}. Problems the archive doesn't have (IMO, Putnam, ...) keep the book's id."""
    if not META.exists():
        raise SystemExit(f"{META} is missing: run fetch_book.py first")
    return {site_id(m[1]): int(m[2])
            for m in re.finditer(r"\\setprobmeta\{([^}]*)\}\{(\d+)\}", META.read_text(encoding="utf-8"))}
