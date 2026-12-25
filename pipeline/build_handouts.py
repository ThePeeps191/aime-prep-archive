"""Build the sub-topic handouts: pipeline/handouts/*.md -> site/data/handouts.js

Each handout = summary, key facts, techniques, common traps, worked examples (written in the .md
files) + a practice set chosen from the archive: up to 4 problems in each of three tiers
(warm-up, core AIME, challenge), ranked by how strongly the statement matches the sub-topic,
preferring AIME problems and statements with clean LaTeX, and spreading picks across contests.
"""
from __future__ import annotations

import hashlib
import html
import json
import re
from collections import Counter

from common import ROOT, SITE_DATA
from taxonomy import SUBTOPICS, normalize

SRC = ROOT / "pipeline" / "handouts"
TIERS = [("warm", "Warm-up", 1, 5), ("core", "Core AIME", 6, 10), ("chal", "Challenge", 11, 18)]   # difficulty, both ends included
PER_TIER = 4


def slugify(name: str) -> str:
    s = name.lower().replace("&", "and")
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


# ------------------------------------------------------------------ markdown -> html
MATH_SPLIT = re.compile(r"(\$\$.+?\$\$|\$[^$\n]+\$)")


def md_inline(s: str) -> str:
    out = []
    for i, part in enumerate(MATH_SPLIT.split(s)):
        if i % 2:                       # math: only escape, KaTeX renders it in the page
            out.append(html.escape(part, quote=False))
            continue
        t = html.escape(part, quote=False)
        t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)
        t = re.sub(r"(?<![*\w])\*(?!\s)(.+?)(?<!\s)\*(?![*\w])", r"<em>\1</em>", t)
        out.append(t)
    return "".join(out)


def md_blocks(text: str) -> str:
    lines = text.strip("\n").split("\n")
    out, i = [], 0
    while i < len(lines):
        line = lines[i].rstrip()
        if not line.strip():
            i += 1
            continue
        if line.lstrip().startswith("$$"):
            buf = [line]
            while not buf[-1].rstrip().endswith("$$") or (len(buf) == 1 and buf[0].strip() == "$$"):
                i += 1
                buf.append(lines[i])
            out.append('<div class="math-block">' + html.escape("\n".join(buf), quote=False) + "</div>")
            i += 1
            continue
        m_ul = re.match(r"^\s*-\s+(.*)$", line)
        m_ol = re.match(r"^\s*\d+\.\s+(.*)$", line)
        if m_ul or m_ol:
            tag, rx = ("ul", r"^\s*-\s+(.*)$") if m_ul else ("ol", r"^\s*\d+\.\s+(.*)$")
            items = []
            while i < len(lines) and re.match(rx, lines[i]):
                items.append(re.match(rx, lines[i]).group(1))
                i += 1
            out.append(f"<{tag}>" + "".join(f"<li>{md_inline(x)}</li>" for x in items) + f"</{tag}>")
            continue
        buf = []
        while i < len(lines) and lines[i].strip() and not re.match(r"^\s*(-\s|\d+\.\s|\$\$)", lines[i]):
            buf.append(lines[i].strip())
            i += 1
        out.append("<p>" + md_inline(" ".join(buf)) + "</p>")
    return "\n".join(out)


def parse_file(path) -> list[dict]:
    text = path.read_text(encoding="utf-8")
    handouts = []
    for chunk in re.split(r"^# ", text, flags=re.M)[1:]:
        name, _, body = chunk.partition("\n")
        name = name.strip()
        summary = ""
        m = re.match(r"\s*>\s*(.+)\n", body)
        if m:
            summary = m.group(1).strip()
            body = body[m.end():]
        sections, examples = {}, []
        for sec in re.split(r"^## ", body, flags=re.M)[1:]:
            title, _, content = sec.partition("\n")
            title = title.strip()
            if title.lower().startswith("example:"):
                q, _, s = content.partition("### Solution")
                examples.append({"title": title.split(":", 1)[1].strip(), "q": md_blocks(q), "s": md_blocks(s)})
            else:
                sections[title.lower()] = md_blocks(content)
        handouts.append({"name": name, "summary": md_inline(summary), "facts": sections.get("key facts", ""),
                         "techniques": sections.get("techniques", ""), "traps": sections.get("common traps", ""),
                         "examples": examples})
    return handouts


# ------------------------------------------------------------------ practice selection
def load_problems():
    src = (SITE_DATA / "problems.js").read_text(encoding="utf-8")
    data = json.loads(src[src.index("=") + 1:].rstrip().rstrip(";"))
    return data["problems"], data["tags"]


# Sub-topics whose keyword tags are ambiguous ("game" in "after their game", "vertices" of a
# triangle): a practice problem must also match one of these stronger phrases.
STRONG = {
    "Games & Strategy": r"winning strategy|take turns|takes turns|taking turns|alternat\w* (turns|moves)|first player|second player|"
                        r"optimal(ly)? play|guarantee (a )?win|loses? the game|wins? the game|player who|game in which|nim\b",
    "Graphs & Networks": r"\bgraph\b|\bedges?\b|connected|friends?\b|acquaint|handshak|tournament|network|road|cities|airline",
    "Grids, Paths & Tilings": r"grid|lattice path|tiling|tiles?\b|tiled|domino|board|chessboard|checkerboard|rook|king\b|knight|"
                              r"unit squares|up and right|steps? (up|right)",
    "Recursion & States": r"recurs|states?\b|markov|frog|ant\b|token|steps?\b|moves?\b|jumps?\b|flips?\b|until",
    "Similarity & Ratios": r"similar|parallel|ratio|proportion|divides .{0,30}ratio|mass point",
    "Word Problems & Rates": r"miles|hours?\b|minutes|speed|mph|rate\b|walks?\b|runs?\b|train|dollars?|cents|years old|work",
    "Sets, Subsets & Colorings": r"subsets?|colou?r|partition|pigeonhole|committee",
    "Expected Value": r"expected|expectation|on average|average number",
}


def jitter(pid: str) -> float:
    return int(hashlib.md5(pid.encode()).hexdigest()[:6], 16) / 0xFFFFFF


def pick_practice(problems, tag_idx: int, topic: str, name: str, pattern: str):
    rx = re.compile(r"(?<![a-z])(?:" + pattern + ")")
    strong = re.compile(STRONG[name], re.I) if name in STRONG else None
    cands = []
    for p in problems:
        if tag_idx not in (p.get("g") or []) or p["t"] != topic or not p.get("a"):
            continue
        if p.get("f") and any(c in p["f"] for c in "pe"):
            continue
        if not (p.get("x") or p.get("m")):
            continue
        text = p.get("x") or p.get("p") or ""
        low = normalize(text) + " " + text.lower()
        hits = {m.group(0) for m in rx.finditer(low)}
        on_topic = strong.search(low) is not None if strong else True
        score = 3 * min(len(hits), 3) + (2 if p["c"] == "AIME" else 0) + (1 if p.get("x") else 0) \
            + (0.5 if p.get("af") else 0) + jitter(p["i"])
        cands.append((score, len(hits), on_topic, p))
    total = sum(1 for c in cands if c[2])
    chosen = {}
    for key, _, lo, hi in TIERS:
        tier = sorted((c for c in cands if lo <= c[3]["d"] <= hi), key=lambda c: -c[0])
        picks, papers, per_contest = [], set(), Counter()

        def take(pool, cap):
            for _, _, _, p in pool:
                if len(picks) == PER_TIER:
                    return
                if p in picks or p["q"] in papers or (cap and per_contest[p["c"]] >= 2):
                    continue
                picks.append(p)
                papers.add(p["q"])
                per_contest[p["c"]] += 1

        # best first: on-topic with 2+ keyword hits, then on-topic with 1, then (tiny sub-topics) anything tagged
        strong_pool = [c for c in tier if c[2] and c[1] >= 2]
        weak_pool = [c for c in tier if c[2]]
        take(strong_pool, cap=True)
        take(weak_pool, cap=True)
        take(weak_pool, cap=False)
        if len(picks) < PER_TIER and total < 40:
            take(tier, cap=False)
        chosen[key] = [p["i"] for p in sorted(picks, key=lambda p: p["d"])]
    return chosen, total


def main():
    problems, tags = load_problems()
    tag_index = {t["name"]: i for i, t in enumerate(tags)}
    patterns = {name: pat for name, _, pat in SUBTOPICS}
    items, order = {}, []
    for f in ["algebra.md", "combinatorics.md", "geometry.md", "number-theory.md", "calculus.md"]:
        for h in parse_file(SRC / f):
            name = h["name"]
            if name not in tag_index:
                raise SystemExit(f"handout '{name}' does not match a sub-topic name")
            g = tag_index[name]
            topic = tags[g]["topic"]
            practice, total = pick_practice(problems, g, topic, name, patterns[name])
            slug = slugify(name)
            items[slug] = {**h, "slug": slug, "tag": g, "topic": topic, "practice": practice, "pool": total}
            order.append(slug)
    missing = [n for n in tag_index if slugify(n) not in items]
    if missing:
        raise SystemExit(f"no handout written for: {missing}")
    data = {"order": order, "items": items, "tiers": [{"key": k, "name": n} for k, n, _, _ in TIERS]}
    js = "window.PREP_HANDOUTS = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n"
    (SITE_DATA / "handouts.js").write_text(js, encoding="utf-8")
    n_picks = sum(len(v) for h in items.values() for v in h["practice"].values())
    print(f"{len(items)} handouts, {n_picks} practice problems, {len(js) / 1e3:.0f} KB")
    for slug in order:
        h = items[slug]
        print(f"  {h['name']:36s} pool {h['pool']:4d}  " + "  ".join(f"{k}:{len(v)}" for k, v in h["practice"].items()))


if __name__ == "__main__":
    main()
