"""Repair LaTeX that lost pieces on its way into the source datasets, so the site can typeset it.

Two losses are common: Omni-MATH statements miss the opening "$" of an expression that starts with a command
("let \\frac{x}{y}=4$ be"), and AoPS solutions miss everything around the boxed answer ("so the answer is $504. ~user").
"""
from __future__ import annotations

import re

ENVS = r"align\*?|aligned|gather\*?|alignat\*?|equation\*?|eqnarray\*?|array|cases|[bpv]?matrix"
WORDY = re.compile(r"\b[A-Za-z]{3,}\s+[A-Za-z]{3,}\b|\b[A-Za-z]{4,}\b")
TEXT_ARG = re.compile(r"\\(?:text[a-z]*|mbox|mathrm|mathbf|operatorname\*?|begin|end|hspace\*?|color|overarc|label|tag)\s*\{[^{}]*\}")


def _group_end(s: str, i: int) -> int:
    """Index after the {...} group that opens at s[i]."""
    depth = 0
    while i < len(s):
        if s[i] == "\\":
            i += 2
            continue
        depth += (s[i] == "{") - (s[i] == "}")
        i += 1
        if depth == 0:
            return i
    return len(s)


def _prose(math: str) -> bool:
    t = re.sub(r"\\[A-Za-z]+", " ", TEXT_ARG.sub(" ", math))
    return bool(WORDY.search(t))


def _run_end(s: str, i: int) -> int:
    """End of the bare maths expression that starts at s[i]."""
    n = len(s)
    while i < n:
        c = s[i]
        if c == "\\":
            m = re.match(r"\\(?:begin|end|item|section|textbf|textit|\\)", s[i:])
            if m:
                break
            m = re.match(r"\\(?:left|right|[Bb]ig+[lr]?)(?![A-Za-z])\s*(?:\\[A-Za-z]+|\\.|.)|\\(?:text|mathrm|operatorname)\s*(?=\{)|\\[A-Za-z]+|\\.", s[i:])
            if not m:
                break
            i += m.end()
        elif c == "{":
            i = _group_end(s, i)
        elif c.isalpha():
            m = re.match(r"[A-Za-z]+", s[i:])
            if not m or (len(m[0]) > 1 and not m[0].isupper()) or len(m[0]) > 6:
                break
            if m[0] in ("a", "A", "I") and re.match(r"\s+[a-z]{2,}", s[i + 1:]) and s[i - 1] == " " and not re.search(r"[=+\-*/(,\\a-z]\s*$", s[:i]):
                break
            i += m.end()
        elif c in "$~\n;?!\"" or ord(c) > 0x2100:
            break
        elif c == "." and not re.match(r"\.\d", s[i:]):
            break
        elif c == ":" and re.match(r":\s*[A-Z]?[a-z]{2}", s[i:]):
            break
        else:
            i += 1
    return i


def _close_after(body: str, answer: str) -> int | None:
    """Where the lost "$" belongs: right after the known answer, if only maths comes before it."""
    for m in re.finditer(rf"(?<![\d.])0*{re.escape(answer)}(?![\d])", body):
        before = body[:m.start()]
        if _prose(before):
            return None
        flat = re.sub(r"\\[{}]", "", before)
        depth, k = 0, len(flat) - 1
        while k >= 0 and depth <= 0:             # innermost group still open before the number
            depth += (flat[k] == "{") - (flat[k] == "}")
            k -= 1
        if depth > 0 and not re.search(r"\\(?:implies|equiv|Rightarrow|Longrightarrow|text\w*|mathbf|boxed)\s*$", flat[:k + 1]):
            continue                             # a numerator, radicand or exponent, not the final value
        if len(re.findall(r"\\left(?![a-z])", before)) != len(re.findall(r"\\right(?![a-z])", before)):
            continue
        rest = body[m.end():]
        if re.match(r"\s*(?:$|[.!,;)\]?}]|\\\]|[~(—]|-\s*[A-Za-z]|\s[A-Za-z\\])", rest):
            return m.start()
    return None


def _mend_commands(t: str) -> str:
    t = re.sub(r"\\(?:mbox|hbox)\b\s*", r"\\text", t)
    t = re.sub(r"\\overarc\b", r"\\overgroup", t)
    t = re.sub(r"\\framebox(?:\[[^\]]*\])*", r"\\boxed", t)
    t = re.sub(r"\\tri(?![a-z])", r"\\triangle", t)
    t = re.sub(r"\\O(?![A-Za-z])", "O", t)
    t = re.sub(r"\\vspace\*?\{[^{}]*\}", "", t)
    t = re.sub(r"\\\\\s*\[-?[\d.]+\s*(?:ex|em|pt|mm|cm|in)\]", r"\\\\", t)
    t = re.sub(r"\\multicolumn\{(\d+)\}\{[^{}]*\}\{((?:[^{}]|\{[^{}]*\})*)\}", lambda m: m[2] + " &" * (int(m[1]) - 1), t)
    t = re.sub(r"\\tag\*?\{\$?([^{}$]*)\$?\}", r"\\quad(\1)", t)
    t = re.sub(r"\\label\{[^{}]*\}", "", t)
    t = re.sub(r"\\textsc\b", r"\\text", t)
    t = re.sub(r"([_^])(\\boxed\{[^{}]*\})", r"\1{\2}", t)
    t = re.sub(r"(?<!\\)#(?=\\left)", r"\\#", t)
    t = re.sub(r"\\begin\{(array|enumerate|itemize)\*?\}\[[^\]]*\]", r"\\begin{\1}", t)
    t = re.sub(r"\\(begin|end)\{(?:enumerate|itemize)\*\}", r"\\\1{itemize}", t)
    i = 0
    while (i := t.find("\\begin{array}{", i)) >= 0:     # column specs: KaTeX knows only l, c, r and |
        a = i + len("\\begin{array}")
        e = _group_end(t, a)
        spec = t[a + 1:e - 1]
        while re.search(r"[@!]\{", spec):
            k = re.search(r"[@!]\{", spec).start()
            spec = spec[:k] + spec[_group_end(spec, k + 1):]
        t = t[:a + 1] + spec + t[e - 1:]
        i = a
    t = re.sub(r"\$\$\s*\\begin\{equation\*?\}(.*?)\\end\{equation\*?\}\s*\$\$", r"$$\1$$", t, flags=re.S)
    t = re.sub(r"\\begin\{equation\*?\}(.*?)\\end\{equation\*?\}", r"$$\1$$", t, flags=re.S)
    t = re.sub(r"\\begin\{eqnarray\*?\}(.*?)\\end\{eqnarray\*?\}", r"\\begin{align*}\1\\end{align*}", t, flags=re.S)
    return t


def _mend_markup(t: str) -> str:
    t = re.sub(r"<summary>.*?</summary>", " ", t, flags=re.S)
    t = re.sub(r"</?(?:details|summary|blockquote|center|div|span|p|b|i|u|br)\b[^<>]*>", " ", t)
    t = re.sub(r"\[(b|i|u|hide|center|quote)(?:=[^\]]*)?\](.*?)\[/\1\]", r"\2", t, flags=re.S)
    t = re.sub(r"\*\*(?=\S)(.+?)(?<=\S)\*\*", r"\1", t)
    t = re.sub(r"\\begin\{(?:itemize|enumerate|center|flushleft)\}(?:\[[^\]]*\])?|\\end\{(?:itemize|enumerate|center|flushleft)\}", "\n", t)
    return t


def _tables(t: str) -> str:
    def conv(m):
        rows = m[2].split("\\hline")                # a row that lost its "\\\\" before the next line
        body = "\\hline".join(r + " \\\\ " if k < len(rows) - 1 and r.strip() and not re.search(r"\\\\(?:\[[^\]]*\])?\s*$", r) else r for k, r in enumerate(rows))
        cells = []
        for row in re.split(r"(\\\\(?:\[[^\]]*\])?|\\hline)", body):
            if row is None or re.match(r"\\\\|\\hline", row):
                cells.append(row or "")
                continue
            out = []
            for c in re.split(r"(?<!\\)&", row):
                c = c.strip()
                if not c:
                    out.append("")
                elif re.fullmatch(r"\$[^$]*\$", c):
                    out.append(c.strip("$"))
                elif re.fullmatch(r"[\w\s.+\-=()]{1,12}", c) and not re.search(r"[A-Za-z]{2}", c):
                    out.append(c)
                else:                            # $ inside \text{} is fine for KaTeX
                    out.append("\\text{" + c + "}")
            cells.append(" & ".join(out))
        spec = re.sub(r"[@!]\{[^{}]*\}|[pmb]\{[^{}]*\}", lambda x: "l" if x[0][0] in "pmb" else "", m[1])
        wrap = "" if re.search(r"\\\[\s*$", t[:m.start()]) else "$$"
        return wrap + "\\begin{array}{" + spec + "}" + " ".join(cells) + "\\end{array}" + wrap
    return re.sub(r"\$*\s*\\begin\{tabular\}(?:\[[^\]]*\])?\s*\{((?:[^{}]|\{[^{}]*\})*)\}(.*?)\\end\{tabular\}\s*\$*", conv, t, flags=re.S)


OPEN = re.compile(rf"\x01(?:\d[\d,]*(?:\.\d+)?)?|\$\$|\$|\\\[|\\\(|\\begin\{{({ENVS})\}}"
                  r"|\\[A-Za-z]+|\\[{|]|\\\\|\\[#%&]"
                  r"|(?<![A-Za-z0-9/_~@.\-=&?])[A-Za-z0-9]{1,4}[_^](?:\{|\d+\b|[a-z]\b)")
PLAIN = {"item": "\n• ", "noindent": "", "newline": "\n", "par": "\n", "centering": "", "hline": "", "qquad": " ", "quad": " ",
         "smallskip": "", "medskip": "", "bigskip": "", "newpage": ""}


def _scan(t: str, answer: str | None) -> str:
    out, i = [], 0
    while True:
        m = OPEN.search(t, i)
        if not m:
            out.append(t[i:])
            return "".join(out)
        out.append(t[i:m.start()])
        s, i = m[0], m.start()
        if s[0] == "\x01":                       # a dollar sign in prose would open maths on the page
            s = s.rstrip(",")
            out.append("$" + s + "$")
            i += len(s)
            continue
        if s in ("$", "$$", "\\[", "\\("):
            end = {"$": "$", "$$": "$$", "\\[": "\\]", "\\(": "\\)"}[s]
            j = i + len(s)
            while j < len(t) and not t.startswith(end, j):
                j = _group_end(t, j) if t[j] == "{" and _group_end(t, j) < len(t) else j + (2 if t[j] == "\\" else 1)
            closed = j < len(t)
            body = t[i + len(s):j]
            if (not closed or _prose(body)) and answer:
                k = _close_after(t[i + len(s):], answer)
                if k is not None and k <= len(body):
                    num = re.match(r"\d+", t[i + len(s) + k:])[0]
                    before = re.sub(r"\\(?:textbf|text|mathbf|boxed)\s*\{\s*\(?\s*$", "", body[:k])
                    end = "}" * max(0, before.replace("\\{", "").count("{") - before.replace("\\}", "").count("}")) + end
                    out.append(f"{s}{before}\\boxed{{{num}}}{end}")
                    i += len(s) + k + len(num)
                    if before != body[:k]:
                        i += re.match(r"\s*\)?\s*\}?", t[i:]).end()
                    continue
            if not closed:
                if s == "$" and re.match(r"\s*[.,;)]?\s*$", body):
                    out.append(body.strip() if not "".join(out).rstrip().endswith(".") else "")
                    return "".join(out)
                e = _run_end(t, i + len(s))
                run = t[i + len(s):e].rstrip(" ,:")
                if run and (s != "$" or not re.match(r"\d[\d,.]*\s+[a-z]", t[i + 1:])):
                    out.append(s + run + end)
                    i += len(s) + len(run)
                else:
                    out.append(s)
                    i += len(s)
                continue
            out.append(s + body + end)
            i = j + len(end)
        elif m[1]:
            e = t.find(f"\\end{{{m[1]}}}", i)
            k = _close_after(t[i + len(s):], answer) if e < 0 and answer else None
            if k is not None:                    # the answer was the last thing in the environment
                k += i + len(s)
                num = re.match(r"\d+", t[k:])[0]
                t = t[:k] + f"\\boxed{{{num}}}\\end{{{m[1]}}}" + t[k + len(num):]
                continue
            if e < 0:
                out.append(s)
                i += len(s)
                continue
            e += len(f"\\end{{{m[1]}}}")
            body = t[i:e]
            if "\\text" not in body and "\\mathrm{" not in body:
                body = body.replace("$", "")
            if m[1].startswith("alignat"):
                body = "$$" + body.replace("{alignat*}", "{alignedat}").replace("{alignat}", "{alignedat}") + "$$"
            elif not re.match(r"align\*?$|aligned$|gather", m[1]):
                body = "$$" + body + "$$"
            out.append(body)
            i = e
        elif s == "\\\\":
            out.append("\n")
            i += 2
        elif re.fullmatch(r"\\[#%&]", s):
            out.append(s[1])
            i += 2
        elif s[0] == "\\" and s[1:] in PLAIN:
            out.append(PLAIN[s[1:]])
            i += len(s)
        elif re.match(r"\\(?:textbf|textit|emph|underline|section|subsection|text|textrm|texttt|textsc)$", s) and re.match(r"\*?\{", t[i + len(s):]) \
                and not (s == "\\underline" and re.match(r"\{\w\}", t[i + len(s):])):
            a = t.index("{", i)
            e = _group_end(t, a)
            t = t[:i] + t[a + 1:e - 1] + t[e:]    # plain text: keep the words, scan them again
        else:
            e = _run_end(t, i)
            run = t[i:e].rstrip()
            tail = re.match(r"\s*\$(?!\$)", t[i + len(run):])
            if tail and not re.search(r"[,.:]$", run):   # its closing "$" survived
                out.append("$" + run + "$")
                i += len(run) + tail.end()
            else:
                run = run.rstrip(" ,:;(")
                if not run:
                    out.append(s)
                    i += len(s)
                    continue
                if answer:
                    k = re.search(rf"(?<![\d.]){re.escape(answer)}$", run)
                    if k and k.start():
                        run = run[:k.start()] + f"\\boxed{{{answer}}}"
                        out.append("$" + run + "$")
                        i += len(run) - len("\\boxed{}")
                        continue
                out.append("$" + run + "$")
                i += len(run)


def repair(text: str, answer: str | None = None) -> str:
    """`answer` (AIME solutions only): the known integer answer, used to close the final expression."""
    if not text or not re.search(r"[\\$^_<\[*]", text):
        return text
    parts = re.split(r"(\[asy\].*?\[/asy\])", text, flags=re.S)
    for k in range(0, len(parts), 2):
        t = _tables(_mend_markup(_mend_commands(parts[k])))
        t = t.replace("\\$", "\x01")
        t = _scan(t, answer)
        parts[k] = re.sub(r"[ \t]{2,}", " ", t).replace("\x01", "\\$") if t != parts[k] else t
    return "".join(parts)
