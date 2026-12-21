"""Draw the AIME figures that the wiki publishes only as Asymptote source (coordinates taken from that source).

Writes site/img/aime/<id>-1.png; build.py picks them up through pipeline/corrections.json ("figs").
"""
from __future__ import annotations

import sys
from math import cos, pi, radians, sin, sqrt, tan
from pathlib import Path

import pymupdf

OUT = Path(__file__).resolve().parent.parent / "site" / "img" / "aime"
RED, BLUE, GRAY = (0.85, 0, 0), (0, 0, 0.85), (0.8, 0.8, 0.8)


class Fig:
    def __init__(self, unit, box):
        x0, y0, x1, y1 = box
        self.u, self.x0, self.y1 = unit, x0, y1
        self.doc = pymupdf.open()
        self.page = self.doc.new_page(width=(x1 - x0) * unit, height=(y1 - y0) * unit)

    def p(self, q):
        return pymupdf.Point((q[0] - self.x0) * self.u, (self.y1 - q[1]) * self.u)

    def line(self, *pts, w=0.8, color=(0, 0, 0), dash=None, close=False, fill=None):
        self.page.draw_polyline([self.p(q) for q in pts], color=color, width=w, dashes=dash, closePath=close, fill=fill,
                                lineCap=0 if dash else 1, lineJoin=1)

    def circle(self, c, r, **kw):
        self.page.draw_circle(self.p(c), r * self.u, color=kw.get("color", (0, 0, 0)), width=kw.get("w", 0.8), dashes=kw.get("dash"))

    def dot(self, *pts, r=1.9):
        for q in pts:
            self.page.draw_circle(self.p(q), r, color=(0, 0, 0), fill=(0, 0, 0))

    def label(self, text, q, d, size=11, sub=None):
        """Letter centred `d` = (dx, dy) points away from q."""
        c = self.p(q)
        font = "symbol" if text == "w" else "tiit"
        w = pymupdf.get_text_length(text, font, size)
        at = pymupdf.Point(c.x + d[0] - w / 2, c.y - d[1] + size * 0.33)
        self.page.insert_text(at, text, fontname=font, fontsize=size)
        if sub:
            self.page.insert_text(pymupdf.Point(at.x + w, at.y + 2.5), sub, fontname="tiro", fontsize=size * 0.7)

    def save(self, name, out):
        self.page.get_pixmap(dpi=200, colorspace=pymupdf.csGRAY if name.startswith(("aime-2025-ii-5", "aime-2025-ii-6", "aime-2024-ii")) else pymupdf.csRGB).save(out / f"{name}.png")


def circumcircle(a, b, c):
    d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]))
    s = [q[0] ** 2 + q[1] ** 2 for q in (a, b, c)]
    o = ((s[0] * (b[1] - c[1]) + s[1] * (c[1] - a[1]) + s[2] * (a[1] - b[1])) / d,
         (s[0] * (c[0] - b[0]) + s[1] * (a[0] - c[0]) + s[2] * (b[0] - a[0])) / d)
    return o, sqrt((a[0] - o[0]) ** 2 + (a[1] - o[1]) ** 2)


def on_circle(p, q, o, r):
    """Intersections of line pq with a circle, ordered from p to q."""
    dx, dy, fx, fy = q[0] - p[0], q[1] - p[1], p[0] - o[0], p[1] - o[1]
    a, b, c = dx * dx + dy * dy, 2 * (fx * dx + fy * dy), fx * fx + fy * fy - r * r
    root = sqrt(max(0, b * b - 4 * a * c))
    return [(p[0] + t * dx, p[1] + t * dy) for t in ((-b - root) / (2 * a), (-b + root) / (2 * a))]


def main(out=OUT):
    f = Fig(34, (-0.6, -0.25, 10.6, 1.25))
    f.line((0, 0), (0, 1))
    for i in range(10):
        f.line((i, 1), (i + 1, 1), (i + 1, 0), (i, 0), (i + 1, 1))
    f.line((0, 0), (0, 1), (2, 1), (2, 0), (3, 1), (3, 0), (4, 1), (4, 0), (5, 0), (5, 1), (6, 1), (6, 0), (7, 1), (8, 1), (8, 0),
           (10, 0), (10, 1), color=RED, w=2.4)
    f.label("A", (0, 0), (-10, 0))
    f.label("B", (10, 1), (10, 0))
    f.save("aime-2026-ii-2-1", out)

    f = Fig(56, (-0.12, -0.12, 2.12, 2.12))
    for s in (((0, 0), (2, 0), (2, 1)), ((0, 1), (1, 1), (1, 2), (2, 2))):
        f.line(*s, color=RED, w=1.8)
    for s in (((0, 0), (0, 1)), ((1, 0), (1, 1), (2, 1), (2, 2)), ((0, 1), (0, 2), (1, 2))):
        f.line(*s, color=BLUE, w=1.8, dash="[5 4] 0")
    f.save("aime-2025-ii-3-1", out)

    a, b, c = (cos(pi / 3), sin(pi / 3)), (0, 0), (cos(pi / 3) + sin(pi / 3) / tan(radians(36)), 0)
    mid = lambda p, q: ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
    d, e, g = mid(b, c), mid(a, c), mid(a, b)          # g is the problem's F
    o, r = circumcircle(d, e, g)
    G = on_circle(b, d, o, r)[0]
    J = on_circle(a, g, o, r)[0]
    H = on_circle(a, e, o, r)[0]
    f = Fig(150, (-0.12, -0.13, 1.82, 1.0))
    f.line(b, a, c, close=True)
    f.line(d, e, g, close=True)
    f.circle(o, r)
    f.dot(a, b, c, d, e, g, G, H, J)
    for t, q, off in (("A", a, (0, 9)), ("B", b, (-8, -8)), ("C", c, (8, -8)), ("D", d, (0, -10)), ("E", e, (9, 4)), ("F", g, (-9, 4)),
                      ("G", G, (0, 9)), ("H", H, (-3, -10)), ("J", J, (6, -8))):
        f.label(t, q, off)
    f.save("aime-2025-ii-5-1", out)

    A, B, C, D = (9, 0), (15, 0), (-15, 0), (9, 12)
    x, y = 12 / sqrt(5), 6 / sqrt(5)
    E, F, G, H = (9 + x, -y), (9 + x, y), (9 - x, y), (9 - x, -y)
    f = Fig(8.2, (-17.5, -16, 17.5, 16))
    for tri in ((G, H, C), (D, G, F)):
        f.line(*tri, close=True, fill=GRAY)
    f.line(B, C)
    f.line(A, D)
    f.line(E, F, G, H, close=True)
    f.circle((0, 0), 15)
    f.circle(A, 6)
    f.dot(A, B, C, D, E, F, G, H)
    for t, q, off in (("A", A, (8, -8)), ("B", B, (10, 0)), ("C", C, (-10, 0)), ("D", D, (4, 9)), ("E", E, (8, -8)), ("F", F, (8, 8)),
                      ("G", G, (-8, 8)), ("H", H, (-8, -8))):
        f.label(t, q, off)
    f.label("w", (9, -5), (-3, 0), sub="1")
    f.label("w", (-1, -13.5), (-3, 0), sub="2")
    f.save("aime-2025-ii-6-1", out)

    C, A, B = (0, 0), (10, 0), (7.8, 4.4899)
    o, r = circumcircle(A, B, C)
    # tangents at B and C meet at D
    n1, n2 = (B[0] - o[0], B[1] - o[1]), (C[0] - o[0], C[1] - o[1])
    k1, k2 = n1[0] * B[0] + n1[1] * B[1], 0
    det = n1[0] * n2[1] - n1[1] * n2[0]
    D = ((k1 * n2[1] - n1[1] * k2) / det, (n1[0] * k2 - k1 * n2[0]) / det)
    P = on_circle(D, A, o, r)[0]
    f = Fig(22, (D[0] - 0.9, o[1] - r - 0.3, 10.9, D[1] + 0.9))
    f.line(A, B, C, close=True)
    f.circle(o, r, color=RED, dash="[1.5 3] 0")
    f.line(B, D, C, D, A)
    f.dot(A, B, C, D, P)
    for t, q, off in (("A", A, (9, -4)), ("B", B, (6, 9)), ("C", C, (-10, -4)), ("D", D, (-7, 8)), ("P", P, (-7, -9))):
        f.label(t, q, off)
    f.save("aime-2024-i-10-1", out)

    v = lambda deg: (cos(radians(deg)), sin(radians(deg)))
    f = Fig(78, (-1.08, -1.08, 1.08, 1.08))
    f.line(v(210), v(240), v(30), v(60), close=True, fill=(0.7, 0.7, 0.7), w=1.6)
    f.line(*[v(t) for t in range(0, 360, 30)], close=True)
    f.dot(*[v(t) for t in range(0, 360, 30)], r=2.4)
    f.line(v(120), v(330))
    f.line((0, 0.366), (0.366, 0), w=1.6)
    f.save("aime-2024-ii-15-1", out)


if __name__ == "__main__":
    main(Path(sys.argv[1]) if len(sys.argv) > 1 else OUT)
