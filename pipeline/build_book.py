"""Three Digits (the book) -> site/data/book/*.js and site/img/book/*.svg.

Reads the LaTeX source of the second edition (data/raw/three_digits/v2, see fetch_book.py), so every
formula on the site is the one its author typed. Items are numbered the way LaTeX numbers them, which
keeps "Theorem 5.12" on the site equal to "Theorem 5.12" in the PDF.

  site/data/book/index.js   parts, chapters, sections; for each AIME problem its place in the book, and for each
                            problem of another contest that has a solution ("more") its chapter and hint count
  site/data/book/chNN.js    one chapter: the lessons, walkthroughs and the list of problems, as HTML, then the
                            "Non-AIME Problems", which only the site has (chosen by hand: pipeline/book_extra.json)
  site/data/book/solNN.js   solutions and hints for that chapter's problems, by site id; those for other contests'
                            problems were written for the first edition
  site/img/book/*.svg       figures, compiled from their TikZ source (needs pdflatex; cached by content)

HTML keeps formulas as $...$ / $$...$$ for KaTeX, which gets the book's macros (MACROS) at run time.

Usage: python pipeline/build_book.py            build everything
       python pipeline/build_book.py --no-figs  text only: do not compile missing figures
Then:  node pipeline/check_book.mjs             parse every formula with the site's KaTeX
"""
from __future__ import annotations

import hashlib
import html
import json
import re
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import book_ratings

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data/raw/three_digits/v2"
OUT = ROOT / "site/data/book"
IMG = ROOT / "site/img/book"
WORK = ROOT / "data/work/book"
EXTRA = ROOT / "pipeline/book_extra.json"      # chapter -> problems from other contests, by site id
OLD_REFS = ROOT / "pipeline/book_old_refs.json"   # references to first-edition lessons -> what to say instead

# The book's own shorthands, handed to KaTeX as macros.
MACROS = {
    r"\abs": r"\left\lvert #1\right\rvert", r"\norm": r"\left\lVert #1\right\rVert",
    r"\floor": r"\left\lfloor #1\right\rfloor", r"\ceil": r"\left\lceil #1\right\rceil",
    r"\ceiling": r"\left\lceil #1\right\rceil", r"\cbrt": r"\sqrt[3]{#1}",
    r"\ol": r"\overline{#1}", r"\ul": r"\underline{#1}", r"\seg": r"\overline{#1}", r"\ray": r"\overrightarrow{#1}",
    r"\arc": r"\overset{\frown}{#1}", r"\wideparen": r"\overset{\frown}{#1}",
    r"\eps": r"\varepsilon", r"\half": r"\frac{1}{2}", r"\dang": r"\measuredangle", r"\dg": r"^\circ",
    r"\vp": r"\nu_p", r"\inv": r"^{-1}", r"\defeq": r"\overset{\mathrm{def}}{=}",
    r"\cis": r"\operatorname{cis}", r"\lcm": r"\operatorname*{lcm}", r"\Pr": r"\operatorname{P}", r"\ord": r"\operatorname{ord}",
    r"\Area": r"\operatorname{Area}", r"\Vol": r"\operatorname{Vol}", r"\id": r"\operatorname{id}", r"\sign": r"\operatorname{sign}",
    r"\CC": r"\mathbb{C}", r"\EE": r"\mathbb{E}", r"\FF": r"\mathbb{F}", r"\NN": r"\mathbb{N}", r"\QQ": r"\mathbb{Q}",
    r"\RR": r"\mathbb{R}", r"\ZZ": r"\mathbb{Z}",
    r"\cycsum": r"\sum_{\mathrm{cyc}}", r"\symsum": r"\sum_{\mathrm{sym}}",
}
ACCENTS = {('"', "o"): "ö", ('"', "u"): "ü", ('"', "a"): "ä", ('"', "O"): "Ö", ("'", "e"): "é", ("'", "a"): "á", ("'", "o"): "ó",
           ("`", "e"): "è", ("H", "o"): "ő", ("c", "c"): "ç", ("^", "o"): "ô", ("~", "n"): "ñ"}
THM = {"theorem": ("Theorem", "thm"), "lemma": ("Lemma", "thm"), "proposition": ("Proposition", "thm"), "corollary": ("Corollary", "thm"),
       "claim": ("Claim", "claim"), "remark": ("Remark", "remark"), "definition": ("Definition", "plain"), "fact": ("Fact", "plain"),
       "exercise": ("Exercise", "plain")}
MATH_ENVS = {"align*", "gather*", "equation", "equation*", "align", "gather"}
IGNORE = {"small", "footnotesize", "normalsize", "large", "centering", "noindent", "smallskip", "medskip", "bigskip", "raggedright",
          "allowbreak", "nobreak", "qedhere", "displaystyle", "leavevmode", "ignorespaces", "unskip", "/", "-", "@", "sloppy", "clearpage", "newpage"}
SYMBOL = {"%": "%", "&": "&amp;", "#": "#", "_": "_", "{": "{", "}": "}", "$": "<span>$</span>", ",": "\u2009", ";": " ", " ": " ", ":": " ", "!": "",
          "\n": " ", "quad": "\u2003", "qquad": "\u2003\u2003", "dots": "…", "ldots": "…", "textcopyright": "©", "LaTeX": "LaTeX",
          "hfill": " ", "textbackslash": "\\", "S": "§", "P": "¶", "textendash": "–", "textemdash": "—"}


# Two 2026 AIME II questions are worded differently in the book than on the site (11th terms instead of 10th in
# #1, the greatest BC instead of the sum in #10). The site's versions are used: file -> [(book, site)].
CORRECTIONS = {
    "problems/aime/2026-II-01.tex": [("the $11$th terms", "the $10$th terms")],
    "solutions/2026-II-01.tex": [
        ("The $11$th term is $4 + 10d$ (ten steps after", "The $10$th term is $4 + 9d$ (nine steps after"),
        (r"(4 + 10d) = 4\cdot 4 + 10(1 + 2 + 5 + 10) = 16 + 180 = 196.", r"(4 + 9d) = 4\cdot 4 + 9(1 + 2 + 5 + 10) = 16 + 162 = 178."),
        (r"\ans{196}", r"\ans{178}")],
    "generated/hints.tex": [("the $11$th term is $10$ steps after the first", "the $10$th term is $9$ steps after the first")],
    "problems/aime/2026-II-10.tex": [("the greatest possible value of $BC$", "the sum of all possible values of $BC$")],
    "solutions/2026-II-10.tex": [
        (r"""says the same. For $k = 4$: $BD = 160$,
$CD = 180$, $AE = 72$, $AF = 81$, and $BC = 340$, a valid triangle.
\ans{340}""", r"""says the same. Each of $k = 1, 2, 3, 4$
works: $AE = 200 - 8k^2$ and $AF = 225 - 9k^2$ are positive integers, and $BC = 85k > 25$ gives a valid
triangle. So $BC$ is $85$, $170$, $255$ or $340$, and the sum is $85(1 + 2 + 3 + 4) = 850$.
\ans{850}""")],
    "generated/meta.tex": [("{2026-II-01}{1}{196}", "{2026-II-01}{1}{178}"), ("{2026-II-10}{8}{340}", "{2026-II-10}{8}{850}")],
}


# ---------------------------------------------------------------- source
class Source:
    def __init__(self, root: Path):
        names = [f for d in ("chapters", "solutions", "problems", "data", "generated", "front") for f in (root / d).rglob("*") if f.suffix in (".tex", ".json")]
        if not names:
            sys.exit(f"No book source in {root}. Run: python pipeline/fetch_book.py")
        with ThreadPoolExecutor(16) as ex:
            text = list(ex.map(lambda f: f.read_text(encoding="utf-8"), names))
        self.files = {f.relative_to(root).as_posix(): t for f, t in zip(names, text)}
        for name, pairs in CORRECTIONS.items():
            for old, new in pairs:
                if self.files[name].count(old) != 1:
                    sys.exit(f"CORRECTIONS: {name} no longer has {old!r} once; check whether the book was corrected")
                self.files[name] = self.files[name].replace(old, new)

    def tex(self, name: str) -> str:
        return strip_comments(self.files[name])


def strip_comments(t: str) -> str:
    # a comment takes its line end and the next line's indentation with it, but never a blank line
    t = re.sub(r"(?m)^[ \t]*%.*\n", "", t)
    t = re.sub(r"(?<!\\)%.*\n[ \t]*", "", t)
    t = re.sub(r"(?<!\\)%.*", "", t)
    return re.sub(r"\\iffalse.*?\\fi\b", "", t, flags=re.S)


def site_id(book_id: str) -> str | None:
    """The archive's id, for AIME problems only."""
    i = book_ratings.site_id(book_id)
    return i if i.startswith("aime-") else None


def group_end(s: str, i: int, op="{", cl="}") -> int:
    """s[i] opens a group: the index just past its end."""
    depth = 0
    while i < len(s):
        c = s[i]
        if c == "\\":
            i += 2
            continue
        if c == op:
            depth += 1
        elif c == cl:
            depth -= 1
            if not depth:
                return i + 1
        elif cl == "]" and c == "{":
            i = group_end(s, i)
            continue
        i += 1
    raise ValueError("unclosed group: " + s[max(0, i - 80):i])


def split_top(s: str, sep: str) -> list[str]:
    """Split at sep ("&" or "\\\\") outside braces, math and nested environments."""
    out, start, i, depth = [], 0, 0, 0
    while i < len(s):
        if s.startswith("\\begin{", i):
            depth += 1
            i += 7
        elif s.startswith("\\end{", i):
            depth -= 1
            i += 5
        elif not depth and s.startswith(sep, i):
            out.append(s[start:i])
            i += len(sep)
            if sep == "\\\\":
                m = re.compile(r"\s*\[[^\]]*\]").match(s, i)
                i = m.end() if m else i
            start = i
        elif s[i] == "\\":
            i += 2
        elif s[i] == "{":
            i = group_end(s, i)
        elif s[i] == "$":
            i = math_end(s, i + 1) + 1
        else:
            i += 1
    out.append(s[start:])
    return out


def math_end(s: str, i: int) -> int:
    """The $ that closes inline math whose contents start at i (a $ inside \\text{...} does not)."""
    while s[i] != "$":
        i = i + 2 if s[i] == "\\" else group_end(s, i) if s[i] == "{" else i + 1
    return i


def env_body(s: str, name: str, i: int) -> tuple[str, int]:
    """Body of the environment whose \\begin{name} ends at i, and the index after its \\end."""
    depth = 1
    for m in re.compile(r"\\(begin|end)\{" + re.escape(name) + r"\}").finditer(s, i):
        depth += 1 if m[1] == "begin" else -1
        if not depth:
            return s[i:m.start()], m.end()
    raise ValueError(f"no \\end{{{name}}}: " + s[i:i + 80])


# ---------------------------------------------------------------- LaTeX -> HTML
class Counter:
    """Numbers inside one chapter of the PDF; the solutions share the appendix's, "A"."""

    def __init__(self, chapter: str):
        self.ch, self.item, self.eq, self.sec = chapter, 0, 0, [0, 0, 0]
        self.last = ("", "")                       # number and anchor a stray \label refers to

    def next_item(self) -> str:
        self.item += 1
        return f"{self.ch}.{self.item}"


class Book:
    def __init__(self, src: Source):
        self.src = src
        self.labels: dict[str, tuple[str, str]] = {}   # label -> (number, route)
        self.items: dict[str, tuple[str, str]] = {}    # book problem id -> (number, route)
        self.figs: dict[str, str] = {}                 # name -> TikZ source
        self.odd: list[tuple[str, str]] = []
        self.where = ""
        self.used = {"paragraph": 0, "altsolution": 0, "keyidea": 0, "ans": 0, "proofend": 0}   # commands met, for check_book.mjs
        self.meta = {}
        for m in re.finditer(r"\\setprobmeta\{([^}]*)\}\{(\d+)\}\{", src.files["generated/meta.tex"]):
            s = src.files["generated/meta.tex"]
            j = group_end(s, m.end() - 1)
            k = group_end(s, j)
            self.meta[m[1]] = (int(m[2]), s[m.end():j - 1], s[j + 1:k - 1])

    def report(self, what: str):
        self.odd.append((self.where, what))

    def pips(self, i: str) -> int:
        d = self.meta[i][0]
        return 0 if d > 15 or d < 1 else min(5, (d + 2) // 3)

    def source_of(self, i: str) -> str:
        return Text(self, self.meta[i][2], Counter("0"), "").inline()


class Text:
    def __init__(self, book: Book, src: str, count: Counter, route: str, depth: int = 0, walk: bool = False):
        self.b, self.s, self.c, self.route, self.depth, self.walk = book, src, count, route, depth, walk
        self.i = 0
        self.out: list[str] = []
        self.para: list[str] = []

    # -- helpers
    def sub(self, src: str, **kw) -> "Text":
        return Text(self.b, src, self.c, self.route, kw.get("depth", self.depth), kw.get("walk", self.walk))

    def inl(self, src: str) -> str:
        return self.sub(src).inline()

    def inline(self) -> str:
        """Convert as running text: one line, no paragraphs."""
        h = self.blocks()
        return re.sub(r"</p>\s*<p[^>]*>", "<br>", re.sub(r"^<p[^>]*>|</p>$", "", h.strip())).strip()

    def flush(self, cls: str = ""):
        t = "".join(self.para).strip()
        self.para.clear()                          # the same list: command() keeps a reference to it
        if t:
            self.out.append(f'<p{cls}>{t}</p>')

    def block(self, h: str):
        self.flush()
        self.out.append(h)

    def arg(self) -> str:
        s = self.s
        while s[self.i].isspace():
            self.i += 1
        if s[self.i] == "{":
            j = group_end(s, self.i)
            a = s[self.i + 1:j - 1]
        else:
            m = re.compile(r"\\[a-zA-Z]+|\\.|.", re.S).match(s, self.i)
            a, j = m[0], m.end()
        self.i = j
        return a

    def opt(self) -> str | None:
        m = re.compile(r"[ \t]*\n?[ \t]*\[").match(self.s, self.i)
        if not m:
            return None
        j = group_end(self.s, m.end() - 1, "[", "]")
        a = self.s[m.end():j - 1]
        self.i = j
        return a

    def label_here(self) -> list[str]:
        """Labels written directly after a heading or \\begin{theorem}."""
        got = []
        while m := re.compile(r"\s*\\label\{([^}]*)\}").match(self.s, self.i):
            got.append(m[1])
            self.i = m.end()
        return got

    def name(self, labels: list[str], num: str, anchor: str):
        for lab in labels:
            if lab in self.b.labels:
                self.b.report("label defined twice: " + lab)
            self.b.labels[lab] = (num, self.route + ("/" + anchor if anchor and self.route.startswith("/book/") else ""))

    # -- maths
    def math(self, src: str, display: bool = False) -> str:
        t = src.strip()
        t = re.sub(r"\\(?:eq)?ref\{([^}]*)\}", lambda m: "\x02" + m[0][1:4] + ":" + m[1] + "\x02", t)
        t = t.replace(r"\begin{psmallmatrix}", r"\left(\begin{smallmatrix}").replace(r"\end{psmallmatrix}", r"\end{smallmatrix}\right)")
        t = re.sub(r"\\\\(?:\[[^\]]*\])?\s*\\multicolumn\{\d+\}\{[^}]*\}\{\}\s*(?=\\end)", "", t)
        t = re.sub(r"(\\begin\{array\})\{((?:[^{}]|\{(?:[^{}]|\{[^}]*\})*\})*)\}", lambda m: m[1] + "{" + colspec(m[2]) + "}", t)
        t = t.replace(r"\qedhere", "").replace(r"\nonumber", "").replace(r"\hfill", "")
        t = re.sub(r"\s*\n\s*", " ", t)
        e = html.escape(t, quote=False)
        return f'<div class="bk-math">$${e}$$</div>' if display else f"${e}$"

    def display(self, env: str, body: str):
        labels = re.findall(r"\\label\{([^}]*)\}", body)
        body = re.sub(r"\\label\{[^}]*\}", "", body)
        own = re.search(r"\\tag\{((?:[^{}]|\{[^}]*\})*)\}", body)
        anchor = ""
        if env == "equation" and not own:
            self.c.eq += 1
            num = f"{self.c.ch}.{self.c.eq}"
            body += rf" \tag{{{num}}}"
        else:
            num = re.sub(r"^\$|\$$", "", own[1]) if own else ""
            num = {r"\ast": "∗", "*": "∗", r"\dagger": "†"}.get(num, num)
        if labels:
            anchor = "e" + (num if re.fullmatch(r"[\w.]+", num) else labels[0].split(":", 1)[-1])
            if not num:
                self.b.report("label on an unnumbered formula: " + labels[0])
            self.name(labels, num, anchor)
        if env in ("align*", "gather*", "align", "gather"):
            body = rf"\begin{{{env.rstrip('*')}*}}{body}\end{{{env.rstrip('*')}*}}"
        h = self.math(body, True)
        self.block(h.replace('class="bk-math"', f'class="bk-math" id="{anchor}"') if anchor else h)

    # -- figures
    def figure(self, tikz: str, scale: float = .85, inline: bool = False) -> str:
        tikz = tikz.strip().strip("%").strip()
        name = hashlib.sha1(tikz.encode()).hexdigest()[:12]
        self.b.figs[name] = tikz
        return f"\x03{name}:{scale}\x03" if inline else f'<div class="bk-fig">\x03{name}:{scale}\x03</div>'

    # -- the scanner
    STUCK = re.compile(r"(?:[,.;:?!)]|(?:st|nd|rd|th|s)\b)+")
    PLAIN = re.compile(r"[^\\${}~`'\-\n<>&]+")

    def blocks(self) -> str:
        while self.i < len(self.s):
            s = self.s                             # \\aimestatement splices text in
            m = self.PLAIN.match(s, self.i)
            if m:
                self.para.append(m[0])
                self.i = m.end()
                continue
            c = s[self.i]
            if c == "\n":
                m = re.compile(r"\n[ \t]*(\n\s*)?").match(s, self.i)
                self.i = m.end()
                if m[1]:
                    self.flush()
                else:
                    self.para.append("\n")
            elif c == "$":
                j = math_end(s, self.i + 1)
                t = s[self.i + 1:j].rstrip()
                self.i = j + 1
                # browsers may break a line between a formula and the comma after it, so the comma goes inside
                if m := self.STUCK.match(s, self.i):
                    t += r"\text{" + m[0] + "}"
                    self.i = m.end()
                if self.para and self.para[-1].endswith("("):
                    self.para[-1] = self.para[-1][:-1]
                    t = r"\text{(}" + t
                if self.para and self.para[-1].endswith("$"):
                    self.para.append("\u2060")     # $a$$b$ would read as display maths
                self.para.append(self.math(t))
            elif c in "{}":
                self.i += 1
            elif c == "~":
                self.para.append("\u00a0")
                self.i += 1
            elif c in "`'-":
                for a, b in (("``", "“"), ("''", "”"), ("---", "—"), ("--", "–"), ("`", "‘"), ("'", "’"), ("-", "-")):
                    if s.startswith(a, self.i):
                        self.para.append(b)
                        self.i += len(a)
                        break
            elif c in "<>&":
                if c == "&":
                    self.b.report("stray &")
                self.para.append(html.escape(c))
                self.i += 1
            else:
                m = re.compile(r"\\([a-zA-Z]+\*?|.)", re.S).match(s, self.i)
                self.i = m.end()
                self.command(m[1])
        self.flush()
        return "\n".join(self.out)

    def command(self, c: str):
        s, p = self.s, self.para
        if c in self.b.used:
            self.b.used[c] += 1
        if c.isalpha() and c not in ("begin", "item"):
            m = re.compile(r"[ \t]*\n?[ \t]*(?!\s*\n)").match(s, self.i)     # TeX drops the space after a command word
            if m and c in SYMBOL or c in IGNORE:
                self.i = m.end() if m else self.i
        if c in SYMBOL:
            p.append(SYMBOL[c])
        elif c in IGNORE:
            pass
        elif c in ("par", "\\"):
            self.opt() if c == "\\" else None
            p.append("<br>") if c == "\\" else self.flush()
        elif c == "[":
            j = s.index("\\]", self.i)
            body, self.i = s[self.i:j], j + 2
            self.display("", body)
        elif c == "(":
            j = s.index("\\)", self.i)
            p.append(self.math(s[self.i:j]))
            self.i = j + 2
        elif c in ("emph", "textit"):
            p.append(f"<em>{self.inl(self.arg())}</em>")
        elif c == "textbf":
            p.append(f"<b>{self.inl(self.arg())}</b>")
        elif c == "texttt":
            p.append(f"<code>{self.inl(self.arg())}</code>")
        elif c in ("text", "textrm", "mbox", "textnormal", "textsf"):
            p.append(self.inl(self.arg()))
        elif c == "vocab":
            p.append(f"<dfn>{self.inl(self.arg())}</dfn>")
        elif c == "ts":
            p.append(f"<sup>{self.inl(self.arg())}</sup>")
        elif c == "underline":
            p.append(f"<u>{self.inl(self.arg())}</u>")
        elif c == "texorpdfstring":
            p.append(self.inl(self.arg()))
            self.arg()
        elif c in "\"'`^H" or c == "c" and s[self.i] == "{":
            a = self.arg()
            if (c, a) not in ACCENTS:
                self.b.report(f"accent \\{c}{{{a}}}")
            p.append(ACCENTS.get((c, a), a))
        elif c in ("ref", "eqref"):
            p.append(f"\x01{c}:{self.arg()}\x01")
        elif c == "probref":
            p.append(f"\x01prob:{self.arg()}\x01")
        elif c == "probcite":
            i = self.arg()
            p.append(f"{self.b.source_of(i)} (\x01prob:{i}\x01)")
        elif c == "probsrc":
            p.append(self.b.source_of(self.arg()))
        elif c == "label":
            lab = self.arg()
            if not self.c.last[0]:
                self.b.report("label with nothing to point at: " + lab)
            self.name([lab], *self.c.last)
        elif c == "index":
            self.arg()
        elif c in ("vspace", "vspace*", "hspace", "hspace*"):
            self.arg()
        elif c == "setlength" or c == "renewcommand":
            self.arg(), self.arg()
        elif c in ("section", "subsection", "subsubsection", "addsec"):
            self.heading(c)
        elif c == "paragraph":
            self.flush()
            p.append(f'<b class="bk-run">{self.inl(self.arg())}</b> ')
        elif c == "aimestatement":
            i = self.arg()
            self.s = s[:self.i] + self.b.statement(i).strip() + s[self.i:]
        elif c == "aimefigure":
            self.block(self.figure(self.b.src.tex(f"problems/fig/{self.arg()}.tex")))
        elif c == "tdfig":
            self.block(self.figure(self.arg()))
        elif c == "Pexample":
            self.example(self.arg())
        elif c == "exsoln":
            self.solution(self.b.src.tex(f"solutions/{self.arg()}.tex"))
        elif c in ("Pproblem", "Pwalk"):
            self.problem(self.arg(), c == "Pwalk")
        elif c == "ans":
            p.append(f' <span class="bk-ans">The answer is {self.math(chr(92) + "boxed{" + self.arg() + "}")}.</span>')
            self.flush()
        elif c == "keyidea":
            self.block(f'<div class="bk-key"><b>Key idea.</b> {self.inl(self.arg())}</div>')
        elif c == "altsolution":
            o = self.opt()
            self.flush()
            p.append(f"<em>Alternate solution{f' ({self.inl(o)})' if o else ''}.</em> ")
        elif c == "proofend":
            p.append(' <span class="bk-qed">∎</span>')
        elif c == "diffpips":
            p.append(pip_html(min(5, (int(self.arg()) + 2) // 3)))
        elif c == "begin":
            self.environment(self.arg())
        else:
            self.b.report("command \\" + c)

    def heading(self, c: str):
        short = self.opt()
        title = self.inl(self.arg())
        labels = self.label_here()
        if c == "addsec":
            return self.block(f'<h3 class="bk-h3">{title}</h3>')
        lv = {"section": 0, "subsection": 1, "subsubsection": 2}[c]
        sec = self.c.sec
        sec[lv] += 1
        sec[lv + 1:] = [0] * (2 - lv)
        num = ".".join([self.c.ch, *map(str, sec[:lv + 1])])
        self.name(labels, num, "s" + num)
        self.c.last = (num, "s" + num)
        if lv < 2:
            self.b.toc.append([lv, num, self.inl(short) if short else title])
        self.block(f'<h{lv + 2} id="s{num}" class="bk-h{lv + 2}"><span class="bk-no">{num}</span> {title}</h{lv + 2}>')

    def environment(self, env: str):
        s, b = self.s, self.b
        if env in THM or env.rstrip("*") in THM:
            body, end = env_body(s, env, self.i)
            t = self.sub(body)
            title = t.opt()
            labels = t.label_here()
            word, cls = THM[env.rstrip("*")]
            num = "" if env.endswith("*") else self.c.next_item()
            if num:
                self.name(labels, num, num)
            head = f'{word}{" " + num if num else ""}{f" ({self.inl(title)})" if title else ""}'
            outer, self.c.last = self.c.last, (num, num)
            h = t.blocks()
            self.c.last = outer
            self.block(f'<div class="bk-box {cls}"{f""" id="{num}" """.rstrip() if num else ""}><div class="bk-bt">{head}</div>{h}</div>')
        elif env in ("strategy", "pitfall"):
            body, end = env_body(s, env, self.i)
            t = self.sub(body)
            title = t.opt()
            t.para.append(f'<b class="bk-lead">{self.inl(title) if title else env.capitalize()}.</b> ')
            self.block(f'<div class="bk-box {env}">{t.blocks()}</div>')
        elif env == "proof":
            body, end = env_body(s, env, self.i)
            t = self.sub(body)
            title = t.opt()
            t.para.append(f"<em>{self.inl(title) if title else 'Proof'}.</em> ")
            h = t.blocks()
            q = ' <span class="bk-qed">∎</span>'
            self.block(f'<div class="bk-proof">{h[:-4] + q + "</p>" if h.endswith("</p>") else h + "<p>" + q + "</p>"}</div>')
        elif env == "soln":
            body, end = env_body(s, env, self.i)
            t = self.sub(body)
            t.opt()
            self.solution(t.s[t.i:])
        elif env == "walkthrough":
            body, end = env_body(s, env, self.i)
            self.block(f'<details class="bk-sol"><summary>Walkthrough</summary><div>{self.sub("{}" + body.strip(), walk=True).blocks()}</div></details>')
        elif env in ("center", "quote"):
            body, end = env_body(s, env, self.i)
            h = self.sub(body).blocks()
            self.block(f'<div class="bk-{env}">{h}</div>')
        elif env in ("enumerate", "itemize", "description"):
            body, end = env_body(s, env, self.i)
            self.block(self.list_html(env, body))
        elif env in ("tabular", "tabularx"):
            body, end = env_body(s, env, self.i)
            h = self.table(env, body)
            self.block(h)
        elif env in MATH_ENVS:
            body, end = env_body(s, env, self.i)
            self.display(env, body)
        elif env == "tikzpicture":
            body, end = env_body(s, env, self.i)
            pic = "\\begin{tikzpicture}" + body + "\\end{tikzpicture}"
            alone = not "".join(self.para).strip() and re.match(r"\s*(\\par|\n\s*\n|$)", s[end:])
            self.block(self.figure(pic, 1)) if alone else self.para.append(self.figure(pic, 1, True))
        else:
            b.report("environment " + env)
            body, end = env_body(s, env, self.i)
            self.block(self.sub(body).blocks())
        self.i = end

    def lead(self, h: str) -> str:
        self.para.append(h)
        return self.blocks()

    def list_html(self, env: str, body: str) -> str:
        t = self.sub(body)
        opts = t.opt() or ""
        body = t.s[t.i:]
        # \item at this level only
        starts, depth = [], 0
        for m in re.finditer(r"\\begin\{(?:enumerate|itemize|description)\}|\\end\{(?:enumerate|itemize|description)\}|\\item\b", body):
            if m[0] == "\\item":
                if not depth:
                    starts.append(m)
            else:
                depth += 1 if m[0].startswith("\\begin") else -1
        rows = []
        for a, z in zip(starts, starts[1:] + [None]):
            it = self.sub(body[a.end():z.start() if z else len(body)], depth=self.depth + (env == "enumerate"), walk=False)
            lab = it.opt()
            h = it.lead(f'<b class="bk-lab">{self.inl(lab)}</b> ' if lab is not None else "")
            if h.count("<p") == 1 and h.startswith("<p>") and h.endswith("</p>"):
                h = h[3:-4]
            rows.append(f'<li{" class=nolab" if lab is not None else ""}>{h}</li>')
        if env != "enumerate":
            return f'<ul class="bk-ul{" desc" if env == "description" else ""}">{"".join(rows)}</ul>'
        kind = "alpha" if "alph" in opts or "(a)" in opts else "roman" if "roman" in opts else "alpha strong" if self.walk else "num" if not self.depth else "alpha"
        return f'<ol class="bk-ol {kind}">{"".join(rows)}</ol>'

    def table(self, env: str, body: str) -> str:
        t = self.sub(body)
        t.opt()
        if env == "tabularx":
            t.arg()
        cols = columns(t.arg())
        rows, rule, out = split_top(t.s[t.i:], "\\\\"), False, []
        for k, r in enumerate(rows):
            m = re.match(r"\s*((?:\\(?:hline|toprule|midrule|bottomrule|addlinespace)(?:\[[^\]]*\])?|\\cmidrule(?:\([^)]*\))?\{[^}]*\})\s*)*", r)
            rule = bool(m[0].strip())
            r = r[m.end():]
            if k == len(rows) - 1 and not r.strip():
                if rule and out:
                    out[-1] = out[-1].replace("<tr", '<tr data-last="1"', 1)
                break
            cells, c = [], 0
            for cell in split_top(r, "&"):
                span, col = 1, cols[min(c, len(cols) - 1)]
                x = re.match(r"\s*\\multicolumn\{(\d+)\}\{([^}]*)\}", cell)
                if x:
                    u = self.sub(cell[x.end():])
                    span, col, cell = int(x[1]), columns(x[2])[0], u.arg()
                cells.append(f'<td{f" colspan={span}" if span > 1 else ""} class="{col}">{self.inl(cell)}</td>')
                c += span
            out.append(f'<tr{" class=rule" if rule else ""}>{"".join(cells)}</tr>')
        return f'<div class="bk-tablewrap"><table class="bk-table">{"".join(out)}</table></div>'

    # -- examples and problems
    def register(self, i: str, kind: str) -> str:
        num = self.c.next_item()
        self.b.items[i] = (num, f"{self.route}/{num}", kind, self.c.ch)
        self.b.labels["prob:" + i] = self.b.items[i][:2]
        return num

    def example(self, i: str):
        num = self.register(i, "e")
        sid = site_id(i)
        src = self.b.source_of(i)
        name = f'<a href="#/p/{sid}" data-p="{sid}">{src}</a>' if sid else src
        self.block(f'<div class="bk-box ex" id="{num}"><div class="bk-bt">Example {num} <span class="bk-src">({name})</span></div>{self.sub(self.b.statement(i)).blocks()}</div>')

    def problem(self, i: str, walk: bool):
        num = self.register(i, "w" if walk else "p")
        self.block(f'<div class="bk-prob" id="{num}" data-p="{site_id(i)}"></div>')

    def solution(self, src: str):
        self.block(f'<details class="bk-sol"><summary>Solution</summary><div>{self.sub(src).blocks()}</div></details>')


def columns(spec: str) -> list[str]:
    """Classes for each column of a tabular: alignment, and v for a rule on its left."""
    spec = re.sub(r"\*\{(\d+)\}\{([^}]*)\}", lambda m: m[2] * int(m[1]), spec)
    out, bar, i = [], False, 0
    while i < len(spec):
        c = spec[i]
        if c in "@><!":
            i = group_end(spec, i + 1)
            continue
        if c == "|":
            bar = True
        elif c in "lcrXp":
            out.append({"X": "l", "p": "l"}.get(c, c) + (" v" if bar else ""))
            bar = False
            if c == "p":
                i = group_end(spec, i + 1)
                continue
        i += 1
    return out or ["l"]


def colspec(spec: str) -> str:
    """Array columns KaTeX understands: l c r | only."""
    spec = re.sub(r"\*\{(\d+)\}\{([^}]*)\}", lambda m: m[2] * int(m[1]), spec)
    out, i = "", 0
    while i < len(spec):
        if spec[i] in "@><!":
            i = group_end(spec, i + 1)
            continue
        out += spec[i] if spec[i] in "lcr|" else ""
        i += 1
    return out


def pip_html(k: int) -> str:
    return f'<span class="bk-pips" title="{k} of 5">' + "●" * k + "<i>" + "●" * (5 - k) + "</i></span>"


# ---------------------------------------------------------------- figures
PREAMBLE = r"""\documentclass[10pt,multi=bkfig,border=1pt]{standalone}
\usepackage[T1]{fontenc}\usepackage[utf8]{inputenc}\usepackage{lmodern}\usepackage{amsmath,amssymb}
\usepackage[svgnames,dvipsnames]{xcolor}
\usepackage{tikz}\usepackage{pgfplots}\pgfplotsset{compat=1.18}
\usetikzlibrary{calc,intersections,angles,quotes,arrows.meta,decorations.markings,patterns,through,3d,positioning,shapes.geometric}
\colorlet{tdblue}{MidnightBlue}\colorlet{tdbluelight}{TealBlue!5}\colorlet{tdred}{RawSienna}\colorlet{tdgreen}{ForestGreen!70!black}
\colorlet{tdgold}{Goldenrod!80!black}\colorlet{tdgray}{black!60}\colorlet{tdpurple}{purple}
\tikzset{geo/.style={line width=0.6pt,line cap=round,line join=round},aux/.style={line width=0.45pt,dashed,black!55},
 hl/.style={line width=0.9pt,blue},hlred/.style={line width=0.9pt,RawSienna},dot/.style={circle,fill=black,inner sep=0pt,minimum size=3pt},
 fillA/.style={fill=TealBlue!15},fillB/.style={fill=Salmon!25},fillC/.style={fill=Goldenrod!20}}
\newcommand{\abs}[1]{\left\lvert #1\right\rvert}\newcommand{\floor}[1]{\left\lfloor #1\right\rfloor}\newcommand{\ceil}[1]{\left\lceil #1\right\rceil}
\newcommand{\ol}{\overline}\newcommand{\ul}{\underline}\newcommand{\dg}{^\circ}\newcommand{\eps}{\varepsilon}\newcommand{\ZZ}{\mathbb Z}\newcommand{\RR}{\mathbb R}
\newcommand{\vp}{\nu_p}\renewcommand{\Pr}{\operatorname{P}}\DeclareMathOperator{\cis}{cis}
\newenvironment{bkfig}{}{}
\begin{document}
"""


def compile_chunk(job: tuple[int, list[tuple[str, str]]]) -> list[str]:
    """One pdflatex run for several figures, one page each -> SVG files. Returns the names that failed."""
    import pymupdf
    n, figs = job
    d = WORK / f"f{n}"
    shutil.rmtree(d, ignore_errors=True)
    d.mkdir(parents=True)
    (d / "f.tex").write_text(PREAMBLE + "\n".join(f"\\begin{{bkfig}}{t}\\end{{bkfig}}" for _, t in figs) + "\n\\end{document}\n", encoding="utf-8")
    subprocess.run(["pdflatex", "-no-shell-escape", "-interaction=nonstopmode", "-halt-on-error", "f.tex"], cwd=d,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=240)
    doc = pymupdf.open(d / "f.pdf") if (d / "f.pdf").exists() else []
    if len(doc) != len(figs):
        if len(figs) == 1:
            return [figs[0][0]]
        return [x for k, f in enumerate(figs) for x in compile_chunk((n * 1000 + k, [f]))]
    for (name, _), page in zip(figs, doc):
        svg = page.get_svg_image(text_as_path=True)
        svg = re.sub(r"(\d+\.\d{3})\d+", r"\1", svg)
        svg = re.sub(r' (?:data-text|xmlns:inkscape|inkscape:[a-z]+|id="page\d+")="[^"]*"', "", svg)
        (IMG / f"{name}.svg").write_text(re.sub(r">\s*\n\s*<", "><", svg), encoding="utf-8", newline="\n")
    return []


def build_figures(figs: dict[str, str]):
    IMG.mkdir(parents=True, exist_ok=True)
    todo = [(k, t) for k, t in figs.items() if not (IMG / f"{k}.svg").exists()]
    size = 30
    jobs = [(n, todo[a:a + size]) for n, a in enumerate(range(0, len(todo), size))]
    if jobs and compile_chunk((9999, [("probe", "\\begin{tikzpicture}\\draw (0,0)--(1,1);\\end{tikzpicture}")])):
        sys.exit(f"pdflatex cannot compile the figures; see {WORK / 'f9999/f.log'}")
    (IMG / "probe.svg").unlink(missing_ok=True)
    bad: list[str] = []
    with ThreadPoolExecutor(6) as ex:
        for r in ex.map(compile_chunk, jobs):
            bad += r
    for f in IMG.glob("*.svg"):
        if f.stem not in figs:
            f.unlink()
    print(f"figures: {len(figs)}, compiled {len(todo)}, failed {bad}")


# ---------------------------------------------------------------- the whole book
def statement(self: Book, i: str) -> str:
    k = "aime" if site_id(i) else "extra"
    return self.src.tex(f"problems/{k}/{i}.tex")


Book.statement = statement


def write(name: str, var: str, key: str | None, data):
    body = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    t = f"window.{var} = {body};\n" if key is None else f"(window.{var} = window.{var} || {{}})[{json.dumps(key)}] = {body};\n"
    (OUT / name).write_text(t, encoding="utf-8", newline="\n")


def howto(b: Book) -> str:
    t = b.src.tex("front/howtouse.tex")
    t = re.sub(r"\\chapter\{[^}]*\}\\label\{([^}]*)\}", "", t)
    for old, new in (   # sentences about the printed book
            (r"Solutions to walkthroughs and problems are collected.*?only then read the next\.\n",
             "Open a problem to answer it. Its page has the book's hints, one at a time, and the book's solution; read one hint, work a while, and only then read the next.\n"),
            (r"skip their\s+problems when you meet them \(the Index of AIME Problems shows where they are\)", "skip their problems when you meet them"),
            (r"and grade it with the Answer Key", "or take it under Mock AIME, which times and grades it")):
        t, n = re.subn(old, lambda m: new, t, flags=re.S)
        if n != 1:
            b.report("front/howtouse.tex changed: " + old)
    out, n = re.subn(r"(<b class=\"bk-lab\">Problems</b>.*?</li>)", lambda m: m[1] + '<li class=nolab><b class="bk-lab">Non-AIME Problems</b> '
                     "Ten to fifteen problems from other contests on the same techniques, also in increasing order of difficulty. "
                     "The printed book does not have them. Those that its first edition used have its solution, and often its hints, on their pages.</li>", Text(b, t, Counter("0"), "/book").blocks(), flags=re.S)
    if n != 1:
        b.report("front/howtouse.tex changed: the list of what is in a chapter")
    return out


def without_old_refs(b: Book, t: str, reworded: dict[str, str], met: set[str]) -> str:
    """A first-edition solution without its references to lessons that the second edition dropped."""
    for old, new in reworded.items():
        t, n = re.subn(r"\s+".join(map(re.escape, old.split(" "))), lambda m: new, t)
        if n:
            met.add(old)
    known = set(b.labels) | set(re.findall(r"\\label\{([^}]*)\}", t))
    one = r"[A-Z][a-z]+~\\ref\{([^}]*)\}(?:\([a-d\d]\))?"          # "(Theorem 5.12)" on its own can simply go
    return re.sub(rf"\s*\({one}(?:\s+and\s+{one})?\)", lambda m: m[0] if any(x in known for x in m.groups() if x) else "", t)


def extra_section(k: int, ids: list[str]) -> tuple[list, str]:
    """The "Non-AIME Problems" of chapter k: its entry in the chapter's contents, and its HTML. The section has no
    number and its problems are N1, N2, ..., so that every book number still means the same thing in the PDF."""
    return ([0, f"{k}.extra", "Non-AIME Problems"],
            f' <h2 id="s{k}.extra" class="bk-h2">Non-AIME Problems</h2> <p>These come from other contests, in increasing order of difficulty. The printed book does not have them.</p> '
            + " ".join(f'<div class="bk-prob" id="{k}.N{j}" data-p="{i}"></div>' for j, i in enumerate(ids, 1)))


def main(figs: bool = True):
    b = Book(Source(SRC))
    hints_text = {int(m[1]): (m[2], m.end()) for m in re.finditer(r"\\printhint\{(\d+)\}\{([^}]*)\}(?=\{)", b.src.files["generated/hints.tex"])}
    hint_nums = {m[1]: [int(x) for x in m[2].split(",")] for m in re.finditer(r"\\csdef\{td@hints@([^}]*)\}\{([^}]*)\}", b.src.files["generated/hintnums.tex"])}
    raw = b.src.files["generated/hints.tex"]
    parts, chapters, n = [], {}, 0
    for m in re.finditer(r"\\part\{([^}]*)\}|\\input\{chapters/(\w+)/chapter\.tex\}", b.src.files["generated/mainmatter.tex"]):
        if m[1]:
            parts.append({"name": m[1], "ch": []})
            continue
        n += 1
        cid, d = m[2], b.src.tex(f"chapters/{m[2]}/chapter.tex")
        b.where, b.toc = f"chapter {cid}", []
        route = f"/book/{n}"
        title = re.search(r"\\chapter\{([^}]*)\}((?:\\label\{[^}]*\})*)", d)
        for lab in re.findall(r"\\label\{([^}]*)\}", title[2]):
            b.labels[lab] = (str(n), route)
        body = "\n\n".join(b.src.tex(f) for f in re.findall(r"\\input\{([^}]*)\}", d))
        t = Text(b, body, Counter(str(n)), route)
        chapters[n] = {"id": cid, "title": t.inl(title[1]), "html": t.blocks(), "toc": b.toc}
        parts[-1]["ch"].append(n)
    # solutions at the back, numbered in one run as in the PDF
    app, sols = Counter("A"), {k: {} for k in chapters}
    for k, ch in chapters.items():
        for m in re.finditer(r"\\begin\{solution\}\{([^}]*)\}\s*\\input\{([^}]*)\}", b.src.files.get(f"chapters/{ch['id']}/sols.tex", "")):
            b.where = m[2]
            sols[k][m[1]] = Text(b, b.src.tex(m[2]), app, f"/p/{site_id(m[1])}").blocks()
    for i, (num, _, kind, k) in b.items.items():       # examples: the same solution, on the problem's page too
        if kind == "e" and site_id(i):
            b.where = f"solutions/{i}.tex (example)"
            keep = dict(b.labels)
            b.labels = {}
            sols[int(k)][i] = Text(b, b.src.tex(f"solutions/{i}.tex"), Counter("·"), f"/p/{site_id(i)}").blocks()
            b.labels = keep
    b.where = "hints"
    out_sol = {}
    for k, group in sols.items():
        out_sol[k] = {}
        for i, h in group.items():
            hs = []
            for x in hint_nums.get(i, []):
                owner, e = hints_text[x]
                if owner != i:
                    b.report(f"hint {x} belongs to {owner}, not {i}")
                hs.append(Text(b, strip_comments(raw[e + 1:group_end(raw, e) - 1]), Counter("0"), "").inline())
            out_sol[k][site_id(i)] = {"h": h, "t": hs}
    # where the book prints another version of a question than the site does, its solution needs the question
    site = json.loads((ROOT / "site/data/problems.js").read_text(encoding="utf-8").split("window.PREP_DATA = ", 1)[1].rstrip().rstrip(";"))
    site_answer = {p["i"]: re.findall(r"\d+", p["a"] or "") for p in site["problems"] if p["c"] == "AIME"}
    for i in b.items:
        sid = site_id(i)
        if sid and int(b.meta[i][1]) not in map(int, site_answer[sid]):
            out_sol[int(b.items[i][3])][sid]["alt"] = Text(b, b.statement(i), Counter("0"), "").blocks()
            print(f"  other version in the book: {sid} (book {b.meta[i][1]}, site {'/'.join(site_answer[sid])})")
    # problems from other contests: the list for each chapter, and the hints and solutions the first edition had
    by_id = {p["i"]: p for p in site["problems"]}
    extra = {int(k): sorted(ids, key=lambda i: (by_id[i]["d"], i)) for k, ids in json.loads(EXTRA.read_text(encoding="utf-8")).items()}
    place = {i: (f"N{j}", k) for k, ids in extra.items() for j, i in enumerate(ids, 1)}
    source, hints = json.loads(b.src.files["data/source.json"]), json.loads(b.src.files["data/hints.json"])
    first = {i: k for k, c in enumerate(json.loads(b.src.files["data/chapters.json"]), 1) for s in c["sources"]
             for ids in source[s].values() if isinstance(ids, list) for i in ids}
    more, notes = {}, Counter("N")
    reworded, met = json.loads(OLD_REFS.read_text(encoding="utf-8")), set()
    for i in sorted(f[len("problems/extra/"):-len(".tex")] for f in b.src.files if f.startswith("problems/extra/")):
        sid = book_ratings.site_id(i)
        if sid not in by_id or i not in first:
            continue
        label, k = place.get(sid, ("", first[i]))
        b.where = f"solutions/{i}.tex"
        out_sol[k][sid] = {"h": Text(b, without_old_refs(b, b.src.tex(f"solutions/{i}.tex"), reworded, met), notes, f"/p/{sid}").blocks(),
                           "t": [Text(b, strip_comments(h), Counter("0"), "").inline() for h in hints.get(i, [])]}
        more[sid] = [label, k, len(out_sol[k][sid]["t"])]
    for old in reworded.keys() - met:
        b.report("in book_old_refs.json, but not in a solution: " + old)
    b.where = "how to use"
    how = howto(b)
    if figs:
        build_figures(b.figs)

    # references and figures, now that every number and size is known
    dims = {}
    for name in b.figs:
        f = IMG / f"{name}.svg"
        m = f.exists() and re.search(r'width="([\d.]+)[a-z]*" height="([\d.]+)', f.read_text(encoding="utf-8")[:600])
        if m:
            dims[name] = (float(m[1]), float(m[2]))

    def ref(m):
        kind, lab = m[1].split(":", 1)
        if kind == "prob":
            if lab not in b.items:                      # a problem of another contest
                return f'<a href="#/p/{book_ratings.site_id(lab)}">{b.source_of(lab)}</a>'
            num, route, k, _ = b.items[lab]
            return f'<a href="#{route if k != "p" else "/p/" + site_id(lab)}">Problem\u00a0{num}</a>'
        if lab not in b.labels:
            b.report("unresolved reference " + lab)
            return "??"
        num, route = b.labels[lab]
        return f'<a href="#{route}">{"(" + num + ")" if kind == "eqref" else num}</a>'

    def fig(m):
        name, scale = m[1].split(":")
        if name not in dims:
            b.report("figure missing: " + name)
            return ""
        w, h = dims[name]
        s = float(scale)
        return f'<img class="stmt-img bk-img" src="img/book/{name}.svg" alt="Figure" loading="lazy" width="{w * s * 1.5:.0f}" height="{h * s * 1.5:.0f}">'

    def finish(h: str, where: str) -> str:
        b.where = where
        h = re.sub("\x02(...):([^\x02]*)\x02", lambda m: f"({b.labels[m[2]][0]})" if m[1] == "eqr" else b.labels[m[2]][0], h)
        h = re.sub("\x01([^\x01]*)\x01", ref, h)
        h = re.sub("\x03([^\x03]*)\x03", fig, h)
        return re.sub(r"[ \n]+", " ", h)

    OUT.mkdir(parents=True, exist_ok=True)
    where = {}
    for i, (num, _, kind, k) in b.items.items():
        if sid := site_id(i):
            where[sid] = [num, kind, b.pips(i), len(hint_nums.get(i, []))]
    index = {"title": "Three Digits", "subtitle": "A Course for the AIME", "parts": parts, "macros": MACROS, "how": finish(how, "how to use"),
             "ch": {k: {"title": c["title"], "toc": [x for x in c["toc"] if x[0] == 0]} for k, c in chapters.items()}, "items": where, "more": more}
    write("index.js", "PREP_BOOK", None, index)
    for k, c in chapters.items():
        entry, tail = extra_section(k, extra[k])
        write(f"ch{k:02d}.js", "PREP_BOOK_CH", str(k), {"title": c["title"], "toc": c["toc"] + [entry], "html": finish(c["html"], f"chapter {c['id']}") + tail})
        write(f"sol{k:02d}.js", "PREP_BOOK_SOL", str(k),
              {i: {"h": finish(s["h"], i), "t": [finish(x, i) for x in s["t"]], **({"alt": finish(s["alt"], i)} if "alt" in s else {})}
               for i, s in out_sol[k].items()})
    kinds = [v[1] for v in where.values()]
    print(f"{len(chapters)} chapters, {len(where)} AIME problems ({kinds.count('e')} examples, {kinds.count('w')} walkthroughs, {kinds.count('p')} problems), "
          f"{len(more)} others with a solution, {sum(len(s['t']) for g in out_sol.values() for s in g.values())} hints, {len(b.odd)} oddities")
    for o in sorted(set(b.odd)):
        print("  ", *o)
    # answers in the book, for the comparison with the site's
    (WORK / "answers.json").parent.mkdir(parents=True, exist_ok=True)
    marks = {"paragraph": '<b class="bk-run">', "altsolution": "<em>Alternate solution", "keyidea": '<div class="bk-key">', "ans": '<span class="bk-ans">'}
    (WORK / "expect.json").write_text(json.dumps({c: [b.used[c], m] for c, m in marks.items()}), encoding="utf-8")
    (WORK / "answers.json").write_text(json.dumps({site_id(i): v[1] for i, v in b.meta.items() if site_id(i)}), encoding="utf-8")


if __name__ == "__main__":
    main("--no-figs" not in sys.argv)
