"""Split contest PDFs into individual problems.

For every included paper in data/work/catalog.json this script
  * finds where each numbered problem starts (longest consecutive 1,2,3,... chain
    of left-aligned "N." lines, ignoring numbered instruction lists),
  * crops each problem (text + diagrams) to a PNG under site/img/<contest>/,
  * extracts approximate plain text (with ^{} / _{} for raised/lowered spans),
  * reads the matching solutions/answers PDF to pull the official answer and the
    page the solution is on.

Output: data/work/pdf_problems.json
"""
from __future__ import annotations

import io
import json
import re
import sys
import traceback
from collections import Counter
from concurrent.futures import ProcessPoolExecutor, as_completed
from dataclasses import dataclass, field

import numpy as np
import pymupdf
from PIL import Image

from common import PDF, SITE_IMG, WORK, read_json, write_json

SCALE = 2.0          # render scale for crops (144 dpi)
PAD = 3.0            # points of padding around crops
MAX_IMG_W = 1100     # px; wider crops are downscaled

NUM_RE = re.compile(r"^\s*(?:Problem\s+)?(\d{1,2})\s*[.)](?!\d)\s*(.*)$", re.I)
NUM_ONLY_RE = re.compile(r"^\s*(?:Problem\s+)?(\d{1,2})\s*[.:)]?\s*$", re.I)
PROBLEM_WORD_RE = re.compile(r"^\s*Problem\s+(\d{1,2})\b\s*[.:]?\s*(.*)$", re.I)
INSTRUCTION_RE = re.compile(
    r"answer sheet|calculators?\b|proctor|do not (open|look|turn|begin)|this (test|round|exam|contest) (consists|contains|has|is)|"
    r"write your|pencils?\b|protractors?|contestants|bilingual|comprises|written test|answers must|simplest form|"
    r"time limit|computational aids|answer box|in the boxes|protest|team id|electronic devices|graph paper|"
    r"scratch paper|will be graded|be scored|no partial credit", re.I)
SEPARATOR_RE = re.compile(r"^[\s.·…_\-–—=*~]+$")
HEADER_WORD_RE = re.compile(
    r"(TOURNAMENT|HMMT|HARVARD|PUMAC|PRINCETON|CMIMC|CARNEGIE|BERKELEY|BMT\b|STANFORD|SMT\b|ROUND|"
    r"February|November|Spring|Fall)", re.I)
ROUND_HDR_RE = re.compile(r"^\s*(Round|Set|Part)\s+\d+\b|^\s*(Round|Set)\s+[IVX]+\b", re.I)
PAGE_NUM_RE = re.compile(r"^\s*(page\s*)?\d{1,3}(\s*(of|/)\s*\d{1,3})?\s*$|^\s*-\s*\d+\s*-\s*$", re.I)
ANSWER_RE = re.compile(r"^\s*(final\s+)?answers?\s*[:.]?\s*(.*)$", re.I)
CJK_RE = re.compile(r"[　-〿㐀-鿿＀-￯]")


@dataclass
class Line:
    page: int
    x0: float
    y0: float
    x1: float
    y1: float
    text: str
    spans: list = field(repr=False, default_factory=list)
    size: float = 10.0
    bold: bool = False

    @property
    def yc(self):
        return (self.y0 + self.y1) / 2


def span_text(spans: list) -> str:
    """Join spans, wrapping raised/lowered small spans as ^{..}/_{..}."""
    if not spans:
        return ""
    sizes = sorted((s["size"] for s in spans), reverse=True)
    main = sizes[0]
    base = None
    for s in spans:
        if s["size"] >= main * 0.95:
            base = s["origin"][1]
            break
    out = []
    for s in spans:
        t = s["text"]
        if not t:
            continue
        if base is not None and s["size"] < main * 0.85 and t.strip() and len(t.strip()) < 25:
            dy = s["origin"][1] - base
            if dy < -1.0:
                t = "^{" + t.strip() + "}"
            elif dy > 1.0:
                t = "_{" + t.strip() + "}"
        out.append(t)
    return "".join(out)


def page_lines(page, pno: int) -> list[Line]:
    d = page.get_text("dict")
    lines = []
    for b in d["blocks"]:
        if b.get("type") != 0:
            continue
        for l in b["lines"]:
            spans = [s for s in l["spans"] if s["text"].strip()]
            if not spans:
                continue
            x0 = min(s["bbox"][0] for s in spans)
            y0 = min(s["bbox"][1] for s in spans)
            x1 = max(s["bbox"][2] for s in spans)
            y1 = max(s["bbox"][3] for s in spans)
            txt = span_text(l["spans"]).strip()  # keep whitespace-only spans: they carry word gaps
            f0 = spans[0]
            bold = bool(f0["flags"] & 16) or "Bold" in f0["font"] or "BX" in f0["font"]
            lines.append(Line(pno, x0, y0, x1, y1, txt, spans, max(s["size"] for s in spans), bold))
    lines.sort(key=lambda L: (L.y0, L.x0))
    return lines


def junk_flags(doc_lines: list[list[Line]], heights: list[float]) -> set[int]:
    """ids of lines that are page furniture: repeated headers/footers, page numbers, separators."""
    junk: set[int] = set()
    seen: dict[tuple, int] = {}
    for lines in doc_lines:
        for L in lines:
            key = (re.sub(r"\d+", "#", L.text.strip())[:60], round(L.y0 / 4))
            seen[key] = seen.get(key, 0) + 1
    npages = len(doc_lines)
    # long lines repeated on 3+ pages anywhere (guts-sheet headers like "Organization ___ Team ___")
    pages_with: dict[str, set] = {}
    for pno, lines in enumerate(doc_lines):
        for L in lines:
            t = re.sub(r"\d+", "#", L.text.strip())
            if len(t) >= 12 and not NUM_RE.match(L.text):
                pages_with.setdefault(t, set()).add(pno)
    repeated = {t for t, ps in pages_with.items() if len(ps) >= 3}
    for pno, lines in enumerate(doc_lines):
        H = heights[pno]
        for L in lines:
            t = L.text.strip()
            band = L.y1 < 0.10 * H or L.y0 > 0.90 * H
            key = (re.sub(r"\d+", "#", t)[:60], round(L.y0 / 4))
            # a repeated header must have real words; "9." at the top of two pages is a problem number
            header_like = len(re.sub(r"[\d\W_]+", "", t)) >= 4 and not NUM_RE.match(t)
            if SEPARATOR_RE.match(t):
                junk.add(id(L))
            elif re.sub(r"\d+", "#", t) in repeated:
                junk.add(id(L))
            elif re.match(r"^\s*This is (set|round) \d+\.?\s*$", t, re.I) or re.match(r"^\s*(Organization|Name)\b.*\bTeam\b", t):
                junk.add(id(L))
            elif band and (PAGE_NUM_RE.match(t) or (npages > 1 and header_like and seen.get(key, 0) >= 2)):
                junk.add(id(L))
            elif band and HEADER_WORD_RE.search(t) and not NUM_RE.match(t):
                junk.add(id(L))
            elif ROUND_HDR_RE.match(t) and len(t) < 60:
                junk.add(id(L))
            elif t.isupper() and HEADER_WORD_RE.search(t) and L.size < 9:
                junk.add(id(L))
            elif re.match(r"^\s*(Instructions|Time limit)\b", t, re.I):
                junk.add(id(L))
    return junk


@dataclass
class Cand:
    idx: int
    line: Line
    num: int
    rest: str
    instr: bool
    weak: bool = False   # number with nothing to its right (answer-sheet boxes, tables)
    style: str = "."     # "." / ")" / "" / "P." ... numbering style must match within a chain


def candidates(all_lines: list[Line], junk: set[int]) -> list[Cand]:
    out = []
    for i, L in enumerate(all_lines):
        if id(L) in junk:
            continue
        t = L.text
        m = PROBLEM_WORD_RE.match(t) or NUM_RE.match(t) or NUM_ONLY_RE.match(t)
        if not m:
            continue
        num = int(m.group(1))
        if num == 0 or num > 60:
            continue
        rest = (m.group(2) if m.lastindex and m.lastindex >= 2 else "") or ""
        weak = False
        # a bare point value ("1. [3]") on an answer sheet still counts as "nothing to the right"
        bare = re.sub(r"^\s*[\[(]\s*\d+\s*(pts?|points?)?\s*[\])]\s*", "", rest)
        if not bare.strip():
            mates = [X for X in all_lines if X.page == L.page and X is not L and id(X) not in junk
                     and abs(X.yc - L.yc) < max(4.0, 0.6 * (L.y1 - L.y0)) and X.x0 > L.x1 - 2
                     and len(X.text.strip()) > 1]
            weak = not mates
        sm = re.match(r"^\s*(?:Problem\s+)?\d{1,2}\s*([.):]?)", t, re.I)
        style = ("P" if re.match(r"^\s*Problem", t, re.I) else "") + (sm.group(1) if sm else "")
        out.append(Cand(i, L, num, rest, bool(INSTRUCTION_RE.search(t)), weak, style))
    return out


def best_chain(cands: list[Cand]) -> list[Cand]:
    """Longest run 1,2,3,.. with consistent left x, not jumping over a restart."""
    n = len(cands)
    if n == 0:
        return []
    score = [0.0] * n
    prev = [-1] * n
    for i, c in enumerate(cands):
        gain = (0.45 if c.weak else 1.0) - (1.5 if c.instr else 0)
        base = (1.0 if c.num == 1 else 0.6) - (1.5 if c.instr else 0) - (0.55 if c.weak else 0)
        score[i] = base
        for j in range(i - 1, -1, -1):
            p = cands[j]
            if p.num != c.num - 1 or abs(p.line.x0 - c.line.x0) > 11 or p.style != c.style:
                continue
            # the next problem must start below the previous one (or on a later page)
            if c.line.page == p.line.page and c.line.y0 <= p.line.y0 + 3:
                continue
            # restart rule: a "1." at this x between j and i means j belongs to an earlier list
            restart = any(cands[k].num == 1 and cands[k].style == c.style and abs(cands[k].line.x0 - c.line.x0) <= 8
                          and not cands[k].weak for k in range(j + 1, i))
            if restart:
                continue
            s = score[j] + gain
            if s > score[i]:
                score[i] = s
                prev[i] = j
    best_i = max(range(n), key=lambda i: (score[i], i))
    chain = []
    i = best_i
    while i != -1:
        chain.append(cands[i])
        i = prev[i]
    return chain[::-1]


def visual_rows(lines: list[Line]) -> list[list[Line]]:
    rows: list[list[Line]] = []
    for L in sorted(lines, key=lambda L: (L.yc, L.x0)):
        if rows and abs(rows[-1][0].yc - L.yc) < max(3.0, 0.35 * (L.y1 - L.y0)):
            rows[-1].append(L)
        else:
            rows.append([L])
    for r in rows:
        r.sort(key=lambda L: L.x0)
    return rows


def lines_text(lines: list[Line]) -> str:
    rows = visual_rows(lines)
    txt = "\n".join(" ".join(L.text.strip() for L in r) for r in rows)
    txt = txt.replace(" ", " ").replace("ﬁ", "fi").replace("ﬂ", "fl").replace("ﬀ", "ff").replace("ﬃ", "ffi")
    txt = re.sub(r"[ \t]+", " ", txt)
    return txt.strip()


def clean_problem_text(txt: str) -> tuple[str, str]:
    """Strip leading number and point value; drop CJK lines (HK papers are bilingual)."""
    lines = [l for l in txt.split("\n") if not (CJK_RE.search(l) and len(CJK_RE.findall(l)) > 0.3 * max(1, len(l)))]
    txt = "\n".join(lines)
    txt = re.sub(r"^\s*(?:Problem\s+)?\d{1,2}\s*[.)]\s*", "", txt, flags=re.I)
    pts = ""
    m = re.match(r"^\s*[\[(]\s*(\d+)\s*(?:pts?|points?)?\s*[\])]\s*", txt, re.I)
    if m:
        pts = m.group(1)
        txt = txt[m.end():]
    txt = re.sub(r"\s*\n\s*", " ", txt).strip()
    return txt, pts


def drawing_rects(page) -> list[pymupdf.Rect]:
    rects = []
    W = page.rect.width
    try:
        for dr in page.get_drawings():
            r = pymupdf.Rect(dr["rect"])
            if r.is_empty and r.width < 0.5 and r.height < 0.5:
                continue
            if r.height < 2.5 and r.width > 0.55 * W:   # horizontal rule
                continue
            if r.width > 0.9 * W and r.height > 0.9 * page.rect.height:  # page frame
                continue
            rects.append(r)
    except Exception:
        pass
    try:
        for info in page.get_image_info():
            r = pymupdf.Rect(info["bbox"])
            if r.width > 4 and r.height > 4:
                rects.append(r)
    except Exception:
        pass
    return rects


def render(page, rect: pymupdf.Rect) -> Image.Image:
    clip = (rect + (-PAD, -PAD, PAD, PAD)) & page.rect
    pix = page.get_pixmap(matrix=pymupdf.Matrix(SCALE, SCALE), clip=clip, colorspace=pymupdf.csGRAY, alpha=False)
    return Image.frombytes("L", (pix.width, pix.height), pix.samples)


def save_png(images: list[Image.Image], path) -> None:
    if len(images) == 1:
        img = images[0]
    else:
        w = max(i.width for i in images)
        h = sum(i.height for i in images) + 12 * (len(images) - 1)
        img = Image.new("L", (w, h), 255)
        y = 0
        for im in images:
            img.paste(im, (0, y))
            y += im.height + 12
    if img.width > MAX_IMG_W:
        img = img.resize((MAX_IMG_W, round(img.height * MAX_IMG_W / img.width)), Image.LANCZOS)
    # 16 grey levels keeps anti-aliasing while making files small
    img = img.quantize(colors=16, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, optimize=True)


def segment(doc) -> tuple[list[dict], list[list[Line]]]:
    """Return problem segments: [{num, parts:[(pno, [lines], y_top, y_bot)], cand}]"""
    doc_lines = [page_lines(doc[p], p) for p in range(len(doc))]
    heights = [doc[p].rect.height for p in range(len(doc))]
    junk = junk_flags(doc_lines, heights)
    flat = [L for ls in doc_lines for L in ls]
    chain = best_chain(candidates(flat, junk))

    def start_top(S: Line) -> float:
        # small raised pieces just above a problem's first line (tower exponents, stacked
        # fractions) belong to that problem, not to the one before it
        top = S.y0
        h = S.y1 - S.y0
        for L in doc_lines[S.page]:      # tall glyphs on the same row (radicals, brackets)
            if L is not S and id(L) not in junk and abs(L.yc - S.yc) < 0.5 * h and L.y0 < top:
                top = L.y0
        for _ in range(3):
            for L in doc_lines[S.page]:
                if L is not S and id(L) not in junk and L.size < 0.88 * S.size and top - 6 < L.y1 and S.y0 - 22 < L.y0 < top:
                    top = L.y0
        return top - 1.5

    tops = [start_top(c.line) for c in chain]
    segs = []
    for k, c in enumerate(chain):
        start = c.line
        nxt = chain[k + 1].line if k + 1 < len(chain) else None
        parts = []
        last_page = nxt.page if nxt else start.page
        if nxt is None:
            # last problem: allow one continuation page if it has no title-like content
            if start.page + 1 < len(doc) and continuation_ok(doc_lines[start.page + 1], junk, start):
                last_page = start.page + 1
        for p in range(start.page, last_page + 1):
            top = tops[k] if p == start.page else 0
            bot = tops[k + 1] if (nxt and p == nxt.page) else heights[p]
            ls = [L for L in doc_lines[p] if id(L) not in junk and L.y0 >= top and L.yc < bot]
            if nxt is None or p != nxt.page or ls:
                parts.append((p, ls, top, bot))
        if parts and any(ls for _, ls, _, _ in parts):
            segs.append({"num": c.num, "parts": parts, "cand": c})
    return segs, doc_lines


def ink_lines(page, top_skip=0.03):
    """Text lines of a scanned/printed page found from the pixels: [(y0, y1, x0, x1)] in points."""
    Z = 2.0
    pix = page.get_pixmap(matrix=pymupdf.Matrix(Z, Z), colorspace=pymupdf.csGRAY, alpha=False)
    a = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.stride)[:, : pix.width]
    ink = a < 140
    rows = ink.any(axis=1)
    out, y, H, W = [], 0, pix.height, pix.width
    while y < H:
        if rows[y]:
            y0 = y
            while y < H and rows[y]:
                y += 1
            cols = np.where(ink[y0:y].any(axis=0))[0]
            # ignore page edges (scanner borders) and the very top strip
            if len(cols) and y0 > top_skip * H and y < 0.95 * H and cols[0] > 0.03 * W and (y - y0) >= 3:
                out.append((y0 / Z, y / Z, cols[0] / Z, cols[-1] / Z))
        else:
            y += 1
    # re-join fragments of one text line (superscripts, fraction bars) that overlap vertically / touch
    merged: list[list[float]] = []
    for l in out:
        if merged and l[0] - merged[-1][1] < 1.2 and ((l[1] - l[0]) < 6 or (merged[-1][1] - merged[-1][0]) < 6):
            m = merged[-1]
            merged[-1] = [m[0], max(m[1], l[1]), min(m[2], l[2]), max(m[3], l[3])]
        else:
            merged.append(list(l))
    return [tuple(m) for m in merged]


def image_segment(doc, expected: int | None = None, skip_first: bool = False) -> list[dict]:
    """Fallback for PDFs without a text layer: problem starts are lines at the hanging-indent margin."""
    pages = [[] if (skip_first and p == 0) else ink_lines(doc[p]) for p in range(len(doc))]

    def clusters(xs):
        out = []
        for x in sorted(xs):
            if out and x - out[-1][-1] <= 6:   # right-aligned "9." vs "10." differ by a digit width
                out[-1].append(x)
            else:
                out.append([x])
        return [c for c in out if len(c) >= 2]

    # per page (scans drift): number margin = leftmost cluster when a body-indent cluster sits 8-45pt to its right
    page_margin: dict[int, tuple[float, float]] = {}
    offsets = []
    for p, ls in enumerate(pages):
        W = doc[p].rect.width
        cl = clusters([l[2] for l in ls if 4 < (l[1] - l[0]) < 22 and l[2] < 0.35 * W])
        if len(cl) >= 2 and min(cl[1]) - max(cl[0]) >= 5 and min(cl[1]) - min(cl[0]) <= 45:
            page_margin[p] = (min(cl[0]) - 1, max(cl[0]) + 1)
            offsets.append(min(cl[1]) - min(cl[0]))
    if not page_margin:
        return []
    starts = [(p, l) for p, ls in enumerate(pages) if p in page_margin for l in ls
              if page_margin[p][0] <= l[2] <= page_margin[p][1] and 4 < (l[1] - l[0]) < 48]
    if expected and len(starts) > expected:
        starts = starts[len(starts) - expected:]      # drop cover-page instruction items
    segs = []
    for k, (p, l) in enumerate(starts):
        nxt = starts[k + 1] if k + 1 < len(starts) else None
        parts = []
        last_page = nxt[0] if nxt else p
        for q in range(p, last_page + 1):
            top = l[0] if q == p else 0
            bot = nxt[1][0] if (nxt and q == nxt[0]) else doc[q].rect.height
            ls = [x for x in pages[q] if x[0] >= top - 0.5 and x[1] <= bot + 0.5]
            if ls:
                parts.append((q, ls, top, bot))
        if parts:
            segs.append({"num": k + 1, "parts": parts})
    return segs


def crop_ink_parts(doc, parts) -> list[Image.Image]:
    images = []
    for q, ls, top, bot in parts:
        r = pymupdf.Rect(min(x[2] for x in ls), min(x[0] for x in ls), max(x[3] for x in ls), max(x[1] for x in ls))
        if r.height > 3 and r.width > 3:
            images.append(render(doc[q], r))
    return images


def text_quality(text: str) -> float:
    """Share of plain ASCII letters among letters (garbage glyph encodings land in Latin-1 Supplement)."""
    ascii_l = sum(1 for ch in text if ch.isascii() and ch.isalpha())
    junk_l = sum(1 for ch in text if "\u0080" <= ch <= "ÿ" or (ord(ch) < 32 and ch not in "\n\r\t"))
    return ascii_l / max(1, ascii_l + junk_l)


def has_text_layer(doc) -> bool:
    text = "".join(doc[p].get_text() for p in range(len(doc)))
    if len(text.strip()) < 60 * len(doc) or text_quality(text) < 0.8:
        return False
    sizes = [s["size"] for p in range(min(3, len(doc))) for b in doc[p].get_text("dict")["blocks"] if b.get("type") == 0
             for l in b["lines"] for s in l["spans"] if s["text"].strip()]
    return bool(sizes) and sorted(sizes)[len(sizes) // 2] >= 3   # degenerate 0.1pt Type3 text breaks layout


def continuation_ok(lines: list[Line], junk: set[int], start: Line) -> bool:
    body = [L for L in lines if id(L) not in junk]
    if not body or len(body) > 40:
        return False
    first = body[0]
    if INSTRUCTION_RE.search(first.text) or re.search(r"answer|solution|round|test|sheet|glossary|notes?\b", first.text, re.I):
        return False
    # a continuation is indented like the problem body (hanging indent) and is not a bold heading
    return first.x0 >= start.x0 + 4 and not first.bold


def crop_parts(doc, parts, *, max_bottom=None) -> list[Image.Image]:
    images = []
    for pno, ls, top, bot in parts:
        if not ls:
            continue
        page = doc[pno]
        r = pymupdf.Rect(min(L.x0 for L in ls), min(L.y0 for L in ls), max(L.x1 for L in ls), max(L.y1 for L in ls))
        for dr in drawing_rects(page):
            cy = (dr.y0 + dr.y1) / 2
            if top - 2 <= cy <= bot and dr.y0 >= top - 30:
                r |= dr
        r.y0 = max(r.y0, top - 1)
        r.y1 = min(r.y1, bot)
        if r.height < 4 or r.width < 4:
            continue
        images.append(render(page, r))
    return images


PROSE_RE = re.compile(r"^(Solution|Proof|Note|Both|We|The|Since|Let|Note|Then|This|If|By|First|Notice|Observe|Consider|Suppose|It|In|To|For|Because|Clearly|Each|There|Using|Thus|So|Answer)\b")


def trim_answer_row(page, label: Line, row: list[Line]) -> list[Line]:
    """Keep only the answer value: stop at a drawn answer box or at the first prose fragment."""
    rects = drawing_rects(page)
    # a box drawn as one rectangle
    for dr in rects:
        if dr.width > 8 and dr.height > 6 and dr.x0 >= label.x0 + 5 and dr.y0 - 4 <= label.yc <= dr.y1 + 4 \
                and dr.width < 0.7 * page.rect.width:
            inside = [X for X in row if X is label or (X.x0 >= dr.x0 - 2 and X.x1 <= dr.x1 + 2)]
            if len(inside) >= 2:
                return inside
    # a box drawn as four separate strokes: use the first two vertical strokes right of the label
    verts = sorted((dr for dr in rects if dr.width < 1.5 and dr.height > 6 and dr.y0 - 2 <= label.yc <= dr.y1 + 2
                    and dr.x0 >= label.x1 - 3), key=lambda r: r.x0)
    if len(verts) >= 2:
        left, right = verts[0].x0, verts[1].x1
        inside = [X for X in row if X is label or (X.x0 >= left - 2 and X.x1 <= right + 2)]
        if len(inside) >= 2:
            return inside
    out = []
    for X in row:
        t = X.text.strip()
        if X is not label and out and PROSE_RE.match(t) and len(t) > 12:
            break
        if X is not label and re.match(r"^\s*(Solution|Proof)\b", t):
            break
        out.append(X)
    return out


_BOX_CACHE: dict = {}


def page_boxes(page) -> list[pymupdf.Rect]:
    """Small framed rectangles on a page (answer boxes), whether drawn as one rect or four strokes."""
    key = (page.parent.name, page.number)
    if key in _BOX_CACHE:
        return _BOX_CACHE[key]
    rects = drawing_rects(page)
    boxes = [r for r in rects if 6 < r.width < 260 and 7 < r.height < 60]
    verts = sorted([r for r in rects if r.width < 1.5 and 7 < r.height < 60], key=lambda r: (round(r.y0), r.x0))
    used = set()
    for i, v in enumerate(verts):
        if i in used:
            continue
        for j in range(i + 1, len(verts)):
            w = verts[j]
            if j in used or abs(w.y0 - v.y0) > 1.5 or abs(w.y1 - v.y1) > 1.5:
                continue
            if 6 < w.x0 - v.x0 < 260:
                boxes.append(pymupdf.Rect(v.x0, v.y0, w.x1, v.y1))
                used.update((i, j))
                break
    # drop page frames / big figure boxes and keep reading order
    boxes = sorted({(round(b.x0, 1), round(b.y0, 1), round(b.x1, 1), round(b.y1, 1)) for b in boxes}, key=lambda b: (b[1], b[0]))
    out = [pymupdf.Rect(b) for b in boxes]
    _BOX_CACHE[key] = out
    return out


def find_answer(doc, seg) -> dict | None:
    """Look for an 'Answer:' row inside a solution segment."""
    for pno, ls, top, bot in seg["parts"]:
        for L in ls:
            m = ANSWER_RE.match(L.text)
            # a real label is "Answer:" / "Answer." / "ANSWER", or a bold "Answer"; a wrapped line of the
            # restated problem ("answer as a fraction in simplest form") is not
            t0 = L.text.strip()
            labelled = re.match(r"^(final\s+)?answers?\s*[:.]", t0, re.I) or t0.startswith("ANSWER") or \
                (L.bold and re.match(r"^answers?\b", t0, re.I) and not re.match(r"^answers?\s+[a-z]", t0))
            if not m or not labelled:
                continue
            if re.match(r"^\s*answers?\s+(to|for|of|is|are|will|must|should|in)\b", L.text, re.I):
                continue
            row = [X for X in ls if abs(X.yc - L.yc) < 9 and X.x0 >= L.x0 - 1 and X.y0 >= L.y0 - 9]
            row.sort(key=lambda X: X.x0)
            row = trim_answer_row(doc[pno], L, row)
            # tall row (stacked fraction) => keep everything overlapping vertically
            y0 = min(X.y0 for X in row)
            y1 = max(X.y1 for X in row)
            txt = " ".join(X.text.strip() for X in row)
            txt = ANSWER_RE.match(txt).group(2).strip() if ANSWER_RE.match(txt) else txt
            # cut off inline solution text ("Answer: 12 Solution: ...")
            txt = re.split(r"\s+(Solution|Proof)\b", txt)[0].strip(" .:")
            rect = pymupdf.Rect(min(X.x0 for X in row), y0, max(X.x1 for X in row), y1)
            return {"text": txt, "page": pno, "rect": rect, "stacked": (y1 - y0) > 1.8 * (L.y1 - L.y0)}
    # fallback 1: the last boxed value in the solution (\boxed{..} is drawn as a frame)
    boxed = None
    seg_boxes = [(pno, ls, top, bot, b) for pno, ls, top, bot in seg["parts"] for b in page_boxes(doc[pno])
                 if top - 2 <= b.y0 and b.y1 <= bot + 2]
    if len(seg_boxes) > 4:      # a grid/table figure, not an answer box
        seg_boxes = []
    for pno, ls, top, bot, box in seg_boxes:
        # spans (not whole lines) that sit inside the frame: "AP = [70]." keeps just "70"
        inside_spans, n_rows = [], set()
        for L in ls:
            if L.y1 < box.y0 - 3 or L.y0 > box.y1 + 3 or L.x1 < box.x0 or L.x0 > box.x1:
                continue
            for sp in L.spans:
                bx = sp["bbox"]
                if sp["text"].strip() and bx[0] >= box.x0 - 1.5 and bx[2] <= box.x1 + 1.5 and bx[1] >= box.y0 - 3 and bx[3] <= box.y1 + 3:
                    inside_spans.append(sp)
                    n_rows.add(round(L.yc / 3))
        if not inside_spans:
            continue
        txt = span_text(sorted(inside_spans, key=lambda s: (round(s["bbox"][1] / 3), s["bbox"][0]))).strip()
        if 0 < len(txt) <= 60 and not re.match(r"^\s*\d{1,2}\.\s+\S", txt):
            boxed = {"text": txt.strip(" ."), "page": pno, "rect": pymupdf.Rect(box), "stacked": len(n_rows) > 1}
    if boxed is None:
        txt = " ".join(L.text for _, ls, _, _ in seg["parts"] for L in ls)
        m = re.search(r"Solution[.:]\s*\$?(-?\d+)\s*\.\s+[A-Z]", txt)
        if m:
            boxed = {"text": m.group(1), "page": seg["parts"][0][0], "rect": None, "stacked": False}
    if boxed:
        return boxed
    # fallback 2: "the answer is N" in the prose
    txt = " ".join(L.text for _, ls, _, _ in seg["parts"] for L in ls)
    m = re.search(r"(?:the\s+(?:final\s+)?answer\s+is|answer:)\s*\$?\s*(-?\d[\d,]*)\b(?!\s*[/^_.]\d)", txt, re.I)
    if m:
        return {"text": m.group(1).replace(",", ""), "page": seg["parts"][0][0], "rect": None, "stacked": False}
    return None


def hk_answer_table(doc) -> dict[int, dict]:
    """HK prelim solutions open with a grid: '1. 4   2. 667   3. 6 ...'."""
    out: dict[int, dict] = {}
    for pno in range(min(2, len(doc))):
        lines = page_lines(doc[pno], pno)
        start = next((L for L in lines if re.match(r"^\s*Answers?\s*:?\s*$", L.text, re.I)), None)
        if not start and pno == 0:
            start = next((L for L in lines if re.match(r"^\s*Answers?\b", L.text, re.I)), None)
        if not start:
            continue
        stop = next((L for L in lines if L.y0 > start.y1 + 5 and re.match(r"^\s*Solutions?\s*:?\s*$", L.text, re.I)), None)
        ylim = stop.y0 if stop else doc[pno].rect.height * 0.92
        rows = visual_rows([L for L in lines if start.y1 - 1 < L.y0 < ylim])
        for row in rows:
            nums = [(i, L) for i, L in enumerate(row) if re.match(r"^\s*\d{1,2}\s*\.\s*$", L.text)]
            # also handle "1. 4" packed into one line
            for i, L in enumerate(row):
                m = re.match(r"^\s*(\d{1,2})\s*\.\s+(\S.*)$", L.text)
                if m and int(m.group(1)) <= 30:
                    out[int(m.group(1))] = {"text": m.group(2).strip(), "page": pno,
                                            "rect": pymupdf.Rect(L.x0, L.y0, L.x1, L.y1), "stacked": False}
            for k, (i, L) in enumerate(nums):
                n = int(L.text.strip().rstrip("."))
                j_end = nums[k + 1][0] if k + 1 < len(nums) else len(row)
                vals = row[i + 1:j_end]
                if not vals or n > 30:
                    continue
                rect = pymupdf.Rect(vals[0].x0, min(v.y0 for v in vals), max(v.x1 for v in vals), max(v.y1 for v in vals))
                # include stacked pieces (fractions) sitting above/below this cell
                cell = [X for X in lines if X.x0 >= vals[0].x0 - 2 and X.x1 <= (nums[k + 1][1].x0 if k + 1 < len(nums) else 9e9)
                        and abs(X.yc - L.yc) < 14 and start.y1 - 1 < X.y0 < ylim]
                if cell:
                    rect = pymupdf.Rect(min(X.x0 for X in cell), min(X.y0 for X in cell), max(X.x1 for X in cell), max(X.y1 for X in cell))
                out[n] = {"text": " ".join(v.text.strip() for v in vals), "page": pno, "rect": rect,
                          "stacked": len(cell) > len(vals)}
        if out:
            break
    return out


SIMPLE_ANS = re.compile(r"^-?\d+$")


def process_paper(paper: dict) -> dict:
    pid = paper["id"]
    folder = PDF / paper["contest"]
    res = {"id": pid, "problems": [], "warnings": []}
    ppath = folder / f"{pid}__problems.pdf"
    if not ppath.exists():
        res["warnings"].append("missing problems pdf")
        return res
    try:
        doc = pymupdf.open(ppath)
    except Exception as e:
        res["warnings"].append(f"open failed: {e}")
        return res
    img_dir = SITE_IMG / paper["contest"].lower()
    image_mode = not has_text_layer(doc)
    segs = []
    if image_mode:
        res["warnings"].append("image-only pdf")
    else:
        segs, _ = segment(doc)
        if not segs:
            res["warnings"].append("no problems found")

    answers: dict[int, dict] = {}
    sol_pages: dict[int, int] = {}
    for kind in ("solutions", "answers"):
        spath = folder / f"{pid}__{kind}.pdf"
        if not spath.exists():
            continue
        try:
            sdoc = pymupdf.open(spath)
        except Exception as e:
            res["warnings"].append(f"open {kind} failed: {e}")
            continue
        if not has_text_layer(sdoc):
            continue
        if paper["contest"] == "HK-Prelim":
            for n, a in hk_answer_table(sdoc).items():
                answers.setdefault(n, {**a, "doc": sdoc})
        ssegs, _ = segment(sdoc)
        for s in ssegs:
            n = s["num"]
            sol_pages.setdefault(n, s["parts"][0][0] + 1) if kind == "solutions" else None
            if n in answers:
                continue
            if kind == "answers":
                # some answer keys restate each problem: prefer a labelled/boxed answer, and only treat the
                # first row as the answer when the entry is short (a bare "7. 42" key line)
                a = find_answer(sdoc, s)
                if a:
                    answers[n] = {**a, "doc": sdoc}
                    continue
                ls = [L for _, lls, _, _ in s["parts"][:1] for L in lls]
                if ls and len(visual_rows(ls)) <= 3 and len(" ".join(L.text for L in visual_rows(ls)[0])) <= 45:
                    first = visual_rows(ls)[0]
                    txt = " ".join(L.text.strip() for L in first)
                    txt = re.sub(r"^\s*\d{1,2}\s*[.)]\s*", "", txt).strip()
                    rect = pymupdf.Rect(min(L.x0 for L in first), min(L.y0 for L in first),
                                        max(L.x1 for L in first), max(L.y1 for L in first))
                    if txt:
                        answers[n] = {"text": txt, "page": s["parts"][0][0], "rect": rect, "stacked": False, "doc": sdoc}
            else:
                a = find_answer(sdoc, s)
                if a:
                    answers[n] = {**a, "doc": sdoc}

    if image_mode:
        # scanned / printed-to-image PDF: cut problems from the pixels
        for s in image_segment(doc, 20 if paper["contest"] == "HK-Prelim" else None, skip_first=paper["contest"] == "HK-Prelim"):
            imgs = crop_ink_parts(doc, s["parts"])
            if not imgs:
                continue
            save_png(imgs, img_dir / f"{pid}-{s['num']}.png")
            # keep any readable text under the crop (old Word PDFs) for search/classification
            txt = " ".join(doc[q].get_text("text", clip=pymupdf.Rect(0, top, doc[q].rect.width, bot)) for q, _, top, bot in s["parts"])
            txt = re.sub(r"\s+", " ", txt).strip()
            if text_quality(txt) < 0.8:
                txt = ""
            txt = re.sub(r"^\s*\d{1,2}\s*[.)]\s*", "", txt)
            rec = {"n": s["num"], "text": txt, "pts": "", "img": f"img/{paper['contest'].lower()}/{pid}-{s['num']}.png",
                   "page": s["parts"][0][0] + 1, "sol_page": sol_pages.get(s["num"]), "image_only": True}
            a = answers.get(s["num"])
            if a:
                rec["answer"] = re.sub(r"\s+", " ", a["text"]).strip()
            res["problems"].append(rec)
        return res

    for s in segs:
        n = s["num"]
        all_ls = [L for _, ls, _, _ in s["parts"] for L in ls]
        if not all_ls:
            continue
        text, pts = clean_problem_text(lines_text(all_ls))
        imgs = crop_parts(doc, s["parts"])
        rel = None
        if imgs:
            out = img_dir / f"{pid}-{n}.png"
            save_png(imgs, out)
            rel = f"img/{paper['contest'].lower()}/{pid}-{n}.png"
        rec = {"n": n, "text": text, "pts": pts, "img": rel, "page": s["parts"][0][0] + 1,
               "sol_page": sol_pages.get(n)}
        a = answers.get(n)
        if a:
            atext = re.sub(r"\s+", " ", a["text"]).strip()
            rec["answer"] = atext
            simple = bool(SIMPLE_ANS.match(atext.replace(",", "").replace("−", "-").replace("–", "-"))) and not a["stacked"]
            if a.get("rect") is not None and not simple:
                try:
                    im = render(a["doc"][a["page"]], a["rect"])
                    out = img_dir / f"{pid}-{n}-ans.png"
                    save_png([im], out)
                    rec["answer_img"] = f"img/{paper['contest'].lower()}/{pid}-{n}-ans.png"
                except Exception as e:
                    res["warnings"].append(f"answer crop {n}: {e}")
        res["problems"].append(rec)
    nums = [p["n"] for p in res["problems"]]
    if nums and nums[0] != 1:
        res["warnings"].append(f"chain starts at {nums[0]}")
    return res


def main(argv):
    catalog = read_json(WORK / "catalog.json")
    papers = [p for p in catalog if not p["exclude"] and p["problems_url"]]
    if len(argv) > 1:
        papers = [p for p in papers if any(re.search(a, p["id"]) for a in argv[1:])]
    out_path = WORK / ("pdf_problems.json" if len(argv) == 1 else "pdf_problems_subset.json")
    results = []
    with ProcessPoolExecutor(max_workers=6) as ex:
        futs = {ex.submit(process_paper, p): p for p in papers}
        for i, f in enumerate(as_completed(futs), 1):
            p = futs[f]
            try:
                r = f.result()
            except Exception:
                r = {"id": p["id"], "problems": [], "warnings": ["crash: " + traceback.format_exc()[-300:]]}
            results.append(r)
            if i % 50 == 0:
                print(f"  {i}/{len(papers)}", flush=True)
    results.sort(key=lambda r: r["id"])
    write_json(out_path, results)
    tot = sum(len(r["problems"]) for r in results)
    ans = sum(1 for r in results for p in r["problems"] if p.get("answer"))
    print(f"{len(results)} papers, {tot} problems, {ans} with answers -> {out_path}")


if __name__ == "__main__":
    main(sys.argv)
