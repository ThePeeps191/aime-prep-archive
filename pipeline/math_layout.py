"""Read a small piece of typeset maths off a PDF page as LaTeX, using glyph positions and drawn rules.

Plain text extraction loses fraction bars and radicals ("8/3" comes out as "8 3", or "83"), so answers are
rebuilt from geometry instead: thin rules are fraction bars or the tops of radicals, small raised or
lowered glyphs are exponents or indices. `region_tex` returns None when the layout is not understood.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

import pymupdf

GLYPHS = {
    "−": "-", "–": "-", "—": "-", "·": r"\cdot ", "×": r"\times ", "÷": r"\div ", "±": r"\pm ", "∓": r"\mp ",
    "π": r"\pi ", "𝜋": r"\pi ", "𝝅": r"\pi ", "θ": r"\theta ", "φ": r"\varphi ", "ϕ": r"\phi ", "α": r"\alpha ",
    "β": r"\beta ", "γ": r"\gamma ", "λ": r"\lambda ", "ω": r"\omega ", "∞": r"\infty ", "≤": r"\le ", "≥": r"\ge ",
    "≈": r"\approx ", "∪": r"\cup ", "∩": r"\cap ", "∈": r"\in ", "∠": r"\angle ", "◦": r"\circ ", "°": r"^\circ ",
    "…": r"\ldots ", "→": r"\to ", "≡": r"\equiv ", "∗": "*", "{": r"\{", "}": r"\}", "%": r"\%", "$": r"\$",
    "ﬁ": "fi", "ﬂ": "fl", "ﬀ": "ff", "′": "'", "⌊": r"\lfloor ", "⌋": r"\rfloor ", "⌈": r"\lceil ", "⌉": r"\rceil ",
    "ℓ": r"\ell ", "#": r"\#", "&": r"\&", "\u2061": "", "\u200b": "", "\u00a0": " ", "√": "√", "≠": r"\ne ",
}
FUNCS = ("arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "sin", "cos", "tan", "cot", "sec", "csc", "log", "ln", "max", "min", "gcd")


# Computer Modern's extension font: code -> (delimiter, height in em). Older PDFs carry the same glyphs shifted to 0xA1..
_DELIMS = ["(", ")", "[", "]", r"\lfloor ", r"\rfloor ", r"\lceil ", r"\rceil ", r"\{", r"\}"]
CMEX: dict[int, tuple[str, float]] = {}
for _i, _d in enumerate(_DELIMS):
    CMEX[_i] = (_d, 1.2)
    CMEX[0x12 + _i] = (_d, 2.4)
    CMEX[0x20 + _i] = (_d, 3.0)
    if _i >= 2:
        CMEX[0x66 + _i] = (_d, 1.8)
CMEX[0x10], CMEX[0x11] = ("(", 1.8), (")", 1.8)
_SHIFTED = {**{0xA1 + k: k for k in range(10)}, **{0xB3 + k: 0x10 + k for k in range(12)}, 0xC3: 0x20, 0xC4: 0x21}


def _cmex(ch: str, x0: float, x1: float, oy: float, sz: float) -> "Atom | None":
    o = ord(ch)
    if ch in "pqrst√":
        return Atom(x0, x1, oy + 0.4 * sz, oy, sz, "√", "radical", oy, oy + 1.2 * sz)
    if ch in "()" and o in CMEX:         # re-encoded fonts name the parentheses directly
        d, h = ch, 2.4
    else:
        o = _SHIFTED.get(o, o)
        if o not in CMEX:
            return None
        d, h = CMEX[o]
    size = {1.2: r"\big", 1.8: r"\Big", 2.4: r"\bigg", 3.0: r"\Bigg"}[h]
    yc = oy + h * sz / 2
    return Atom(x0, x1, yc, yc + 0.28 * sz, sz, size + d, "delim", oy, oy + h * sz)


def _plain(ch: str) -> str:
    """Mathematical Alphanumeric Symbols -> ordinary letters and digits."""
    import unicodedata
    if 0x1D400 <= ord(ch) <= 0x1D7FF:
        ch = unicodedata.normalize("NFKD", ch)
    return ch


_DRAW: dict = {}


@dataclass
class Atom:
    x0: float
    x1: float
    yc: float        # visual middle
    base: float      # baseline
    size: float
    tex: str
    kind: str = "char"      # char | radical | frac | sqrt
    y0: float = 0.0
    y1: float = 0.0
    roman: bool = field(default=False)

    @property
    def xc(self):
        return (self.x0 + self.x1) / 2


def _chars(page, rect) -> list[Atom]:
    out = []
    for b in page.get_text("rawdict", clip=rect + (-1, -14, 1, 14))["blocks"]:
        for l in b.get("lines", []):
            if abs(l["dir"][1]) > 0.1:
                continue
            for s in l["spans"]:
                it = "Italic" in s["font"] or "CMMI" in s["font"] or "MI" in s["font"][-6:]
                for c in s["chars"]:
                    if "CMEX" in s["font"]:
                        a = _cmex(c["c"], c["bbox"][0], c["bbox"][2], c["origin"][1], s["size"])
                        if a and a.x0 >= rect.x0 - 1 and a.x1 <= rect.x1 + (12 if a.kind == "delim" else 1.5) \
                                and a.y0 < rect.y1 - 2 and a.y1 > rect.y0 + 2:
                            out.append(a)
                            continue
                    ch = _plain(c["c"])
                    if not ch.strip():
                        continue
                    x0, _, x1, _ = c["bbox"]
                    oy = c["origin"][1]
                    if x0 < rect.x0 - 1 or x1 > rect.x1 + 1.5:
                        continue
                    sz = s["size"]
                    a = Atom(x0, x1, oy - 0.33 * sz, oy, sz, GLYPHS.get(ch, ch), y0=oy - 0.72 * sz, y1=oy + 0.05 * sz,
                             roman=ch.isalpha() and ch.isascii() and not it)
                    if ch == "√":
                        # TeX radicals hang from the baseline; others stand on it
                        a.kind = "radical"
                        if re.search(r"CMB?SY|SY\d+$", s["font"]):
                            a.yc, a.y0, a.y1 = oy + 0.4 * sz, oy, oy + sz
                    if len(ch) == 1 and (0xE000 <= ord(ch) <= 0xF8FF or ord(ch) < 32):
                        a.tex = "\ufffd"
                    out.append(a)
    return out


def _bars(page, rect) -> tuple[list[pymupdf.Rect], pymupdf.Rect | None]:
    """Horizontal rules near rect, and the box printed round the answer if there is one."""
    key = (page.parent.name, page.number)
    if key not in _DRAW:
        if len(_DRAW) > 40:
            _DRAW.clear()
        _DRAW[key] = page.get_drawings()
    out, sides = [], []
    near = rect + (-7, -4, 14, 4)
    for dr in _DRAW[key]:
        for it in dr["items"]:
            if it[0] == "re":
                r = pymupdf.Rect(it[1])
            elif it[0] == "l":
                r = pymupdf.Rect(min(it[1].x, it[2].x), min(it[1].y, it[2].y), max(it[1].x, it[2].x), max(it[1].y, it[2].y))
            else:
                continue
            if r.height > 7 and r.height < 90 and r.y0 < rect.y1 - 2 and r.y1 > rect.y0 + 2 and near.x0 < r.x0 < near.x1:
                if r.width < 1.5:
                    sides.append(r)
                elif r.x1 < near.x1 + 4 and r.width > 6:
                    sides += [pymupdf.Rect(r.x0, r.y0, r.x0, r.y1), pymupdf.Rect(r.x1, r.y0, r.x1, r.y1)]
            if r.height < 1.3 and r.width > 2 and r.x0 >= rect.x0 - 1.5 and r.x1 <= rect.x1 + 14 \
                    and rect.y0 - 6 <= r.y0 <= rect.y1 + 6:
                if not any(abs(r.x0 - q.x0) < 0.6 and abs(r.x1 - q.x1) < 0.6 and abs(r.y0 - q.y0) < 1.2 for q in out):
                    out.append(r)
    box = None
    sides.sort(key=lambda r: r.x0)
    for a in sides:                      # leftmost pair of equal uprights
        q = next((q for q in sides if q.x0 > a.x0 + 5 and abs(q.y0 - a.y0) < 1.5 and abs(q.y1 - a.y1) < 1.5), None)
        if q:
            box = pymupdf.Rect(a.x0, a.y0, q.x1, a.y1)
            break
    if box:
        out = [r for r in out if box.x0 < r.x0 and r.x1 < box.x1 and box.y0 + 1.6 < r.y0 < box.y1 - 1.6]
    else:
        out = [r for r in out if r.x1 <= rect.x1 + 2]
    return out, box


def _join(atoms: list[Atom]) -> str | None:
    """One horizontal run of atoms -> LaTeX, with ^{} and _{} from baselines."""
    if not atoms:
        return None
    # a tall delimiter printed over other glyphs belongs to the line above or below
    atoms = sorted((a for a in atoms if a.kind != "delim" or not any(b is not a and b.x0 < a.xc < b.x1 for b in atoms)),
                   key=lambda a: a.x0)
    if all(a.kind == "delim" for a in atoms):
        return None
    main = max([a.size for a in atoms if a.kind != "delim" and a.tex not in ("(", ")")] or [a.size for a in atoms if a.kind != "delim"])
    on_line = [a for a in atoms if a.size >= 0.88 * main and a.kind != "delim"]
    bases = sorted(a.base for a in on_line)
    base = bases[len(bases) // 2]
    if any(abs(a.base - base) > 0.45 * main for a in on_line if a.kind == "char"):
        return None                      # two rows with no rule between them (binomial, matrix, several lines)
    out, script, mode, prev = [], [], None, None

    def flush():
        nonlocal script, mode
        if script:
            t = _join(script)
            if t is None:
                raise ValueError
            t = t.strip()
            if mode == "^" and t == r"\circ":
                out.append(r"^\circ ")
            else:
                out.append(f"{mode}{{{t}}}")
        script, mode = [], None

    word: list[str] = []

    def end_word():
        if word:
            w = "".join(word)
            tail = r"\ " if w.endswith(" ") else ""
            w = w.strip()
            word.clear()
            f = next((f for f in FUNCS if w == f), None)
            if f:
                out.append("\\" + f + " ")
            elif len(w) > 1:
                out.append(r"\text{ " + w + " }" if w in ("or", "and", "OR") else r"\text{" + w + "}")
            else:
                out.append(w)
            if tail and not f and w not in ("or", "and", "OR"):
                out.append(tail)

    for a in atoms:
        if a.size < 0.88 * main and a.kind != "delim":
            m = "^" if (a.yc < base - 0.36 * main) else "_" if a.yc > base - 0.22 * main else None
            if m is None:
                m = "^" if a.base < base - 1 else "_"
            if a.kind in ("frac", "sqrt") and abs(a.yc - (base - 0.28 * main)) < 0.22 * main:
                m = None                 # an inline \frac is set smaller but sits on the line
            if m:
                end_word()
                if mode and m != mode:
                    if a.x0 < prev.x1 - 0.3 * a.size and len(script) + 1 > 1 and prev.x0 - a.x0 < a.size and not out:
                        return None
                    flush()
                mode = m
                script.append(a)
                prev = a
                continue
        flush()
        gap = a.x0 - prev.x1 if prev else 0
        if a.roman and len(a.tex) == 1:
            if prev and gap > 0.18 * main:
                end_word()
                out.append(r"\ ")
            word.append(a.tex)
        else:
            if word and gap > 0.18 * main:
                word.append(" ")
            end_word()
            out.append(a.tex)
        prev = a
    end_word()
    flush()
    return "".join(out)


def _row(atoms: list[Atom], down: bool) -> list[Atom]:
    """The one typeset row next to a rule: baselines that follow each other closely, starting at the rule."""
    if not atoms:
        return []
    delims = [a for a in atoms if a.kind == "delim"]
    order = sorted((a for a in atoms if a.kind != "delim"), key=lambda a: a.base if down else -a.base)
    if not order:
        return []
    got = [order[0]]
    for a in order[1:]:
        step = 0.52 * max(min(a.size, 11) if a.kind == "char" else 9, 6.0)
        if a.kind != "char" or abs(a.base - got[-1].base) <= step:
            got.append(a)
        else:
            break
    big = max(got, key=lambda a: a.size)
    return got + [d for d in delims if d.y0 - 1 <= big.yc <= d.y1 + 1 and not any(a.x0 < d.xc < a.x1 for a in got)]


def _strip_label(atoms: list[Atom], rect, num: int | None = None, again: bool = True) -> list[Atom]:
    """Drop a leading 'Answer:' / 'Final answer:' from the row."""
    mid = sorted((a for a in atoms if rect.y0 - 1 <= a.yc <= rect.y1 + 1 and a.kind == "char"), key=lambda a: a.x0)
    txt = "".join(a.tex if len(a.tex) == 1 else "?" for a in mid)
    m = num is not None and re.match(rf"{num}[.)]", txt)
    if m and len(mid) > m.end() and mid[m.end()].x0 - mid[m.end() - 1].x1 > 2:
        return _strip_label([a for a in atoms if a.xc > mid[m.end() - 1].x1 - 0.3], rect)
    m = re.match(r"(final)?answers?[:.?]?", txt, re.I)
    if not m:
        return atoms
    x = mid[m.end() - 1].x1 - 0.3
    atoms = [a for a in atoms if a.xc > x]
    return _strip_label(atoms, rect, None, False) if again else atoms


def region_tex(page, rect, num: int | None = None) -> tuple[str | None, pymupdf.Rect]:
    """LaTeX of an answer row (or None) and the area it really occupies."""
    bars, box = _bars(page, rect)
    found = _chars(page, pymupdf.Rect(box) if box else rect)
    for a in found:                      # a radical whose origin is level with its rule hangs below it
        if a.kind == "radical" and a.yc < a.base and any(abs(a.x1 - b.x0) < 2.2 and abs(a.base - b.y0) < 1.5 for b in bars):
            a.yc, a.y0, a.y1 = a.base + 0.4 * a.size, a.base, a.base + a.size
    if box:
        rect = pymupdf.Rect(box)
        atoms = [a for a in found if box.y0 < a.yc < box.y1 and a.x0 > box.x0 and a.x1 < box.x1]
    else:
        atoms = _strip_label(found, rect, num)
    used: list[Atom] = []
    tex = _region(atoms, bars, rect, used)
    if used and not box:
        rect = pymupdf.Rect(rect.x0, min(rect.y0, *(a.y0 - 1 for a in used)), max(rect.x1, *(a.x1 for a in used)),
                            max(rect.y1, *(a.y1 + 1 for a in used)))
    return tex, rect


def _binomials(pool: list[Atom], bars) -> list[Atom]:
    """Two stacked rows between tall parentheses, with no rule between them, are a binomial coefficient."""
    for close in sorted((a for a in pool if a.tex.endswith(")") and a.kind in ("delim", "char")), key=lambda a: a.x0):
        opens = [a for a in pool if a.kind == close.kind and a.tex.endswith("(") and a.x0 < close.x0 and abs(a.yc - close.yc) < 3]
        if not opens:
            continue
        op = max(opens, key=lambda a: a.x0)
        if op.kind == "char":            # script-size binomials use ordinary parentheses
            op.y0, op.y1 = op.yc - 0.6 * op.size, op.yc + 0.6 * op.size
        body = [a for a in pool if op.x0 < a.xc < close.x0 and a is not op and op.y0 - 2 < a.yc < op.y1 + 2]
        if not body or any(op.x0 < (r.x0 + r.x1) / 2 < close.x0 and op.y0 < r.y0 < op.y1 for r in bars):
            continue
        up, dn = [a for a in body if a.yc < op.yc], [a for a in body if a.yc >= op.yc]
        if not up or not dn or min(a.base for a in dn) - max(a.base for a in up) < 0.45 * max(a.size for a in body):
            continue
        tu, td = _join(up), _join(dn)
        if tu is None or td is None:
            continue
        sz = close.size if close.kind == "delim" else max(a.size for a in body) * 1.4
        n = Atom(op.x0, close.x1, op.yc, op.yc + 0.28 * sz, sz, r"\binom{" + tu.strip() + "}{" + td.strip() + "}", "frac", op.y0, op.y1)
        gone = {id(a) for a in body + [op, close]}
        pool = [a for a in pool if id(a) not in gone] + [n]
    return pool


def _region(atoms: list[Atom], bars, rect, used: list[Atom]) -> str | None:
    # rows clearly outside the requested band (neighbouring text lines) are not part of it unless a rule ties them in
    band = [a for a in atoms if rect.y0 - 2 <= a.yc <= rect.y1 + 2]
    if not band:
        return None
    bars.sort(key=lambda r: r.width)
    pool = list(atoms)
    try:
        pool = _binomials(pool, bars)
        for b in bars:
            by = (b.y0 + b.y1) / 2
            rad = [a for a in pool if a.kind == "radical" and abs(a.x1 - b.x0) < 2.2 and
                   (abs(a.base - by) < 3.0 or 0 < a.base - by < 2.2 * a.size)]
            wider = [q for q in bars if q is not b and q.x0 <= b.x0 + 0.5 and q.x1 >= b.x1 - 0.5 and q.width > b.width]
            lo = max([(q.y0 + q.y1) / 2 for q in wider if q.y0 < by - 1.5], default=by - 26)
            hi = min([(q.y0 + q.y1) / 2 for q in wider if q.y0 > by + 1.5], default=by + 26)
            inx = [a for a in pool if b.x0 - 1 <= a.xc <= b.x1 + 1]
            if rad:
                r = min(rad, key=lambda a: abs(a.x1 - b.x0))
                body = _row([a for a in inx if by < a.yc < hi and a.yc < by + 2.4 * r.size and a is not r], True)
                t = _join(body)
                if t is None:
                    return None
                deep = max(0.75 * r.size, 0.62 * (max(a.y1 for a in body) - by))
                small = sorted((a for a in pool if a.size < 0.8 * r.size and (a.tex.isalnum() or a.tex == r"\pi ") and a is not r
                                and by - 0.6 * r.size < a.yc < by + deep and not any(a is q for q in body)), key=lambda a: a.x0)
                idx = [a for a in small if r.x0 - 0.5 < a.xc < r.x0 + 0.62 * (r.x1 - r.x0)]
                for a in reversed(small):    # a longer index runs out to the left of the sign
                    if idx and a not in idx and abs(a.base - idx[0].base) < 0.3 and -0.5 < idx[0].x0 - a.x1 < 0.5:
                        idx.insert(0, a)
                tex = (r"\sqrt[" + _join(idx) + "]{" if idx else r"\sqrt{") + t.strip() + "}"
                sz = max(a.size for a in body)
                n = Atom(min([r.x0] + [a.x0 for a in idx]), b.x1, sum(a.yc for a in body) / len(body), max(a.base for a in body if a.size >= .88 * sz),
                         sz, tex, "sqrt", by - 1, max(a.y1 for a in body))
                gone = {id(a) for a in body + idx + [r]}
            else:
                up = [a for a in inx if lo < a.yc < by and a.kind != "radical"]
                dn = [a for a in inx if by < a.yc < hi]
                up, dn = _row(up, False), _row(dn, True)
                # nothing on one side, or only the next line of text far away: an underline or a box edge
                if not up or not dn or by - max(a.y1 for a in up) > 7 or min(a.y0 for a in dn) - by > 8:
                    continue
                su, sd = max(a.size for a in up), max(a.size for a in dn)
                tu, td = _join(up), _join(dn)
                if tu is None or td is None:
                    return None
                sz = max(su, sd)
                n = Atom(b.x0, b.x1, by, by + 0.28 * sz, sz, r"\frac{" + tu.strip() + "}{" + td.strip() + "}", "frac",
                         min(a.y0 for a in up), max(a.y1 for a in dn))
                gone = {id(a) for a in up + dn}
            pool = [a for a in pool if id(a) not in gone] + [n]
        if any(a.kind == "radical" for a in pool if rect.y0 - 2 <= a.yc <= rect.y1 + 2):
            return None
        pool = [a for a in pool if rect.y0 - 1 <= a.yc <= rect.y1 + 1]
        t = _join(pool)
        used += pool
    except (ValueError, TypeError):
        return None
    if t is None or "\ufffd" in t:
        return None
    t = re.sub(r"(?<=\d),(?=\d{3}(?!\d))", "", t) if re.fullmatch(r"-?\d{1,3}(,\d{3})+\.?", t.strip()) else t
    t = re.sub(r"\s+", " ", t).strip()
    t = re.sub(r"(\\ )+(?=\\text\{ |\\(?:ln|log|sin|cos|tan|arc)|[-+=)\],;:])|(?<= \})(\\ )+", "", t)
    t = re.sub(r"(?:\\ )*\(\\text\{mod\}(?:\\ )*([^()]+)\)", r"\\pmod{\1}", t)
    t = re.sub(r"(\\[A-Za-z]+) (?=[^A-Za-z])", r"\1", t)
    return t.rstrip(".").strip()
