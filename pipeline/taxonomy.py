"""Topic taxonomy, text normalisation, keyword sub-topic tagging and the primary-topic classifier."""
from __future__ import annotations

import re

TOPICS = {
    "A": "Algebra",
    "C": "Combinatorics",
    "G": "Geometry",
    "N": "Number Theory",
    "X": "Calculus",
}

# sub-topic -> (topic, regex over normalised text). Order matters only for display.
SUBTOPICS: list[tuple[str, str, str]] = [
    # Algebra
    ("Polynomials & Vieta", "A", r"polynomial|vieta|\broots?\b|monic|degree|coefficient|quadratic|cubic|quartic|zeros? of"),
    ("Equations & Systems", "A", r"system of equations|satisfy (the|both)|solve|solutions? to|real solutions?|ordered (pairs|triples)|simultaneous"),
    ("Functions & Functional Equations", "A", r"functional equation|function f|f\s*\(\s*x\s*\)|f\s*\(\s*f|for all real|for all (positive )?integers? x|f\s*:\s*|composition"),
    ("Sequences & Series", "A", r"sequence|series|arithmetic progression|geometric progression|recursive|recurrence|telescop|a_\{?n|\bterms?\b|\bsum_|sum of the first"),
    ("Inequalities & Optimization", "A", r"maximum|minimum|maximi[sz]e|minimi[sz]e|largest possible|smallest possible|greatest possible|least possible|inequalit|am-?gm|cauchy"),
    ("Logarithms & Exponents", "A", r"\blog|logarithm|\bln\b|exponent|\be\^|power of"),
    ("Complex Numbers", "A", r"complex|imaginary|\bi\^2|root of unity|roots of unity|argument|modulus|\\overline|conjugate|omega|zeta"),
    ("Trigonometry", "A", r"\b(?:sin|cos|tan|cot|sec|csc)\b|trig|arcsin|arccos|arctan|radians?"),
    ("Floor, Ceiling & Absolute Value", "A", r"floor|ceil|lfloor|rfloor|greatest integer|\|x\||absolute value"),
    ("Word Problems & Rates", "A", r"miles|hours?|minutes|speed|rate|walks?|runs?|travels?|train|car\b|price|dollars?|cents|ages?\b|years old|work(ers)? (together|alone)"),
    # Combinatorics
    ("Counting & Casework", "C", r"how many|number of ways|count|ways to|distinct (ways|arrangements)|in how many"),
    ("Probability", "C", r"probabilit|random|chosen at random|uniformly|fair coin|dice|\bdie\b|flips?|independently|chance"),
    ("Expected Value", "C", r"expected|expectation|on average|average number"),
    ("Recursion & States", "C", r"recurs|states?\b|markov|step|moves?|jumps?|frog|ant\b|token|after \d+ (steps|moves|seconds|minutes)|process"),
    ("Grids, Paths & Tilings", "C", r"grid|lattice path|path|tiling|tile|domino|board|chessboard|checkerboard|squares? of a|unit squares|rook|king|knight"),
    ("Graphs & Networks", "C", r"graph|vertices|vertex|edges?|tournament|connected|friends?|handshake|network|tree"),
    ("Games & Strategy", "C", r"game|players?|winning strategy|wins?\b|turns?\b|alternate|takes? turns"),
    ("Permutations & Arrangements", "C", r"permutation|arrange|ordering|line up|seated|seat|circular table|anagram|rearrang"),
    ("Binomial Coefficients & Identities", "C", r"binom|choose|\\binom|pascal|binomial|combination"),
    ("Sets, Subsets & Colorings", "C", r"subsets?|colou?r|colou?ring|partition|pigeonhole|committee|teams?\b"),
    # Geometry
    ("Triangles", "G", r"triangle|\\triangle|incircle|circumcircle|incenter|circumcenter|orthocenter|centroid|altitude|median|angle bisector|isosceles|equilateral|right triangle|hypotenuse"),
    ("Circles", "G", r"circle|radius|radii|diameter|chord|tangent|arc\b|inscribed|circumscribed|cyclic|sector|concentric|power of a point"),
    ("Polygons & Area", "G", r"area|polygon|hexagon|pentagon|octagon|quadrilateral|trapezoid|rectangle|square\b|rhombus|parallelogram|kite|regular \w+-?gon"),
    ("Coordinate & Vector Geometry", "G", r"coordinate|cartesian|xy-?plane|\(\s*-?\d+\s*,\s*-?\d+\s*\)|vector|parabola|ellipse|hyperbola|line y\s*=|graph of|lattice point"),
    ("3D Geometry & Solids", "G", r"cube|sphere|cylinder|cone|pyramid|tetrahedron|prism|volume|surface area|three-dimensional|3d|octahedron|polyhedr|faces?\b"),
    ("Angles & Trigonometry in Geometry", "G", r"angle|\\angle|∠|law of (sines|cosines)|degrees|perpendicular|parallel"),
    ("Similarity & Ratios", "G", r"similar|ratio|proportion|midpoint|divides|segment"),
    # Number theory
    ("Divisibility & Divisors", "N", r"divisor|divisible|divides|factor|multiple of|\\mid|number of divisors|τ|sigma"),
    ("Modular Arithmetic", "N", r"remainder|modulo|\bmod\b|\\pmod|\\equiv|≡|congruen|last (two|three) digits|units digit"),
    ("Primes & Factorization", "N", r"prime|factori[sz]|composite|squarefree|square-free|relatively prime|coprime"),
    ("Digits & Bases", "N", r"digit|base[- ]?\d|in base|decimal|palindrom|written in base|_\{?(2|3|4|5|6|7|8|9|10|b)\}?\b"),
    ("GCD & LCM", "N", r"gcd|lcm|greatest common|least common|\\gcd|\\operatorname\{lcm"),
    ("Diophantine Equations", "N", r"integer solutions|positive integers? (x|a|m|n)|diophantine|pythagorean|perfect square|perfect cube|integers? such that"),
    # Calculus
    ("Limits", "X", r"\blim\b|limit|\\lim|tends to|approaches"),
    ("Derivatives", "X", r"derivative|differentiab|f'|tangent line|rate of change|d/dx|\\frac\{d"),
    ("Integrals", "X", r"integral|\\int|∫|integrate|antiderivative|area under"),
    ("Infinite Series", "X", r"\\sum_\{n=1\}\^\{?\\infty|sum_\{?\w+=\d+\}?\^\{?\\infty|infinite (sum|series)|converge|taylor"),
]

ROUND_TOPICS = [
    # (regex on round name, allowed topic codes)
    (r"^algebra & number theory|^alg.*nt|algebra and number theory", "AN"),
    (r"^algebra & combinatorics", "AC"),
    (r"^algebra & geometry", "AG"),
    (r"^algebra & calculus", "AX"),
    (r"^calculus & combinatorics", "XC"),
    (r"^calculus & geometry", "XG"),
    (r"^combinatorics & geometry", "CG"),
    (r"^combinatorics & computer science|^computer science", "C"),
    (r"^algebra", "A"),
    (r"^combinatorics|^combo", "C"),
    (r"^discrete", "CN"),
    (r"^geometry", "G"),
    (r"^number theory", "N"),
    (r"^calculus", "X"),
]


def round_topics(round_name: str) -> str | None:
    r = round_name.lower().replace("tiebreaker", "").strip()
    for pat, codes in ROUND_TOPICS:
        if re.search(pat, r):
            return codes
    return None


SYMBOLS = {
    "√": " sqrt ", "∠": " angle ", "△": " triangle ", "π": " pi ", "≡": " mod ", "⌊": " floor ", "⌋": " ",
    "⌈": " ceil ", "⌉": " ", "∑": " sum ", "Σ": " sum ", "∫": " integral ", "∞": " infinity ", "≤": " le ",
    "≥": " ge ", "°": " degrees ", "◦": " degrees ", "|": " | ", "·": " times ", "×": " times ", "∪": " union ",
    "∩": " intersect ", "∈": " in ", "⊂": " subset ", "⊆": " subset ", "→": " to ", "≠": " ne ", "⊥": " perp ",
    "∥": " parallel ", "ω": " omega ", "α": " alpha ", "β": " beta ", "θ": " theta ", "∆": " triangle ",
    "Δ": " triangle ", "−": "-", "–": "-", "ﬁ": "fi", "ﬂ": "fl",
}
LATEX_WORDS = {
    r"\frac": " frac ", r"\dfrac": " frac ", r"\sqrt": " sqrt ", r"\triangle": " triangle ", r"\angle": " angle ",
    r"\pi": " pi ", r"\equiv": " mod ", r"\pmod": " mod ", r"\lfloor": " floor ", r"\rfloor": " ",
    r"\lceil": " ceil ", r"\rceil": " ", r"\sum": " sum ", r"\int": " integral ", r"\infty": " infinity ",
    r"\binom": " binom choose ", r"\log": " log ", r"\ln": " ln ", r"\sin": " sin ", r"\cos": " cos ",
    r"\tan": " tan ", r"\gcd": " gcd ", r"\lim": " lim ", r"\cdot": " times ", r"\times": " times ",
    r"\overline": " overline ", r"\le": " le ", r"\ge": " ge ", r"\circ": " degrees ", r"\mid": " divides ",
    r"\omega": " omega ", r"\theta": " theta ", r"\prod": " product ",
}


def normalize(text: str) -> str:
    """Lower-case plain words from either LaTeX or PDF-extracted text."""
    t = text or ""
    t = re.sub(r"\[asy\].*?\[/asy\]", " diagram ", t, flags=re.S)
    for k, v in LATEX_WORDS.items():
        t = t.replace(k, v)
    for k, v in SYMBOLS.items():
        t = t.replace(k, v)
    t = t.replace("^{", " ^").replace("_{", " _")
    t = re.sub(r"\\[a-zA-Z]+", " ", t)
    t = re.sub(r"[{}$\\]", " ", t)
    t = t.lower()
    t = re.sub(r"\s+", " ", t)
    return t.strip()


_COMPILED = [(name, code, re.compile(r"(?<![a-z])(?:" + pat + ")")) for name, code, pat in SUBTOPICS]


def keyword_hits(text: str) -> dict[str, list[str]]:
    """topic code -> matched sub-topic names (word-start anchored, so 'constant' doesn't match 'ant')."""
    t = normalize(text) + " " + (text or "").lower()
    out: dict[str, list[str]] = {}
    for name, code, rx in _COMPILED:
        if rx.search(t):
            out.setdefault(code, []).append(name)
    return out


def subtopics(text: str, topic: str, round_codes: str | None = None) -> list[str]:
    hits = keyword_hits(text)
    allowed = set(topic) | set(round_codes or "")
    out = [name for name, code, _ in _COMPILED if code in allowed and name in hits.get(code, [])]
    # keep it focused: tags of the primary topic first, at most 3
    out.sort(key=lambda s: 0 if next(c for n, c, _ in SUBTOPICS if n == s) == topic else 1)
    return out[:3]


PROOF_RE = re.compile(r"\b(prove|proof|show that|show how|demonstrate that|justify|explain why|determine,? with proof|"
                      r"find,? with proof|prove or disprove)\b", re.I)
ESTIMATION_RE = re.compile(r"\bestimate\b|your score|points? will be awarded|max\s*\(\s*0|score (of|for|will)|"
                           r"closest to the (correct|true)|scored according", re.I)
