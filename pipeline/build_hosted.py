"""Package site/ for hosting as a claude.ai artifact.

The artifact host allows inline scripts/styles, fetch() of files published next to the page and
data: images, and a version may hold at most 511 files. So:
  index.html          page content (no <html>/<head>/<body>): app CSS + KaTeX CSS (fonts as data
                      URIs) inline, KaTeX + app JS inline
  data/problems.json  the problem database (local-PDF links removed, image pack index added)
  data/sol/<c>.json   worked solutions per contest
  data/handouts.json  the sub-topic handouts (only when App.HANDOUTS is true in site/js/core.js)
  data/book/*.json    the book: index, chapters, solutions
  data/img/pN.json    problem/answer images as base64 PNG, ~2.5 MB of images per pack

Usage: python pipeline/build_hosted.py <output dir>
"""
from __future__ import annotations

import base64
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
PACK_BYTES = 2_500_000


def load_js_json(path: Path, marker: str) -> dict:
    src = path.read_text(encoding="utf-8")
    start = src.index(marker) + len(marker)
    body = src[start:].rstrip().rstrip(";").rstrip()
    if body.endswith(")"):
        body = body[:-1]
    return json.loads(body)


def inline_js(path: Path) -> str:
    return path.read_text(encoding="utf-8").replace("</script", "<\\/script")


def katex_css() -> str:
    css = (SITE / "vendor/katex/katex.min.css").read_text(encoding="utf-8")
    fonts = SITE / "vendor/katex/fonts"

    def font_src(m):
        name = m.group(1)
        data = base64.b64encode((fonts / f"{name}.woff2").read_bytes()).decode()
        return f'src:url(data:font/woff2;base64,{data}) format("woff2")'

    return re.sub(r'src:url\(fonts/(KaTeX_[A-Za-z0-9_-]+)\.woff2\) format\("woff2"\)[^;}]*', font_src, css)


def main(out: Path):
    (out / "data/sol").mkdir(parents=True, exist_ok=True)
    (out / "data/img").mkdir(parents=True, exist_ok=True)

    data = load_js_json(SITE / "data/problems.js", "window.PREP_DATA = ")
    # images -> packs, in site order so a paper's problems share a pack
    packs: list[dict] = [{}]
    size = 0
    for p in data["problems"]:
        p.pop("u", None)      # local PDF copies are not published
        p.pop("sp", None)
        paths = [x for x in (p.get("m"), p.get("ai"), *p.get("fg", [])) if x]
        if not paths:
            continue
        if size > PACK_BYTES:
            packs.append({})
            size = 0
        for rel in paths:
            raw = (SITE / rel).read_bytes()
            packs[-1][rel] = base64.b64encode(raw).decode()
            size += len(raw)
        p["mp"] = len(packs) - 1
    # the book: its data files as JSON, its figures in packs of their own
    (out / "data/book").mkdir(parents=True, exist_ok=True)
    figs: dict[str, int] = {}
    packs.append({})
    size = 0
    for f in sorted((SITE / "img/book").glob("*.svg")):
        if size > PACK_BYTES:
            packs.append({})
            size = 0
        rel, raw = f"img/book/{f.name}", f.read_bytes()
        packs[-1][rel] = base64.b64encode(raw).decode()
        size += len(raw)
        figs[rel] = len(packs) - 1
    for f in sorted((SITE / "data/book").glob("*.js")):
        part = load_js_json(f, "] = " if f.stem != "index" else "window.PREP_BOOK = ")
        if f.stem == "index":
            part["figs"] = figs
        (out / f"data/book/{f.stem}.json").write_text(json.dumps(part, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    for k, pack in enumerate(packs):
        (out / f"data/img/p{k}.json").write_text(json.dumps(pack, separators=(",", ":")), encoding="utf-8")
    (out / "data/problems.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # handouts follow the App.HANDOUTS switch in core.js; when off, their data is not published
    core_src = (SITE / "js/core.js").read_text(encoding="utf-8")
    flag = re.search(r"App\.HANDOUTS\s*=\s*(true|false)", core_src)
    if not flag:
        raise SystemExit("App.HANDOUTS switch not found in site/js/core.js")
    with_handouts = flag.group(1) == "true"
    ho_file = out / "data/handouts.json"
    if with_handouts:
        handouts = load_js_json(SITE / "data/handouts.js", "window.PREP_HANDOUTS = ")
        ho_file.write_text(json.dumps(handouts, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    elif ho_file.exists():
        ho_file.unlink()

    for f in sorted((SITE / "data/sol").glob("*.js")):
        sols = load_js_json(f, "Object.assign(window.PREP_SOL, ")
        (out / f"data/sol/{f.stem}.json").write_text(json.dumps(sols, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # page: reuse the local index.html markup between <body> and the first script
    html = (SITE / "index.html").read_text(encoding="utf-8")
    body = html[html.index("<body>") + len("<body>"): html.index('<script src="vendor/katex/katex.min.js">')]
    theme_boot = html[html.index("<script>"): html.index("</script>") + len("</script>")]
    desc = re.search(r'<meta name="description" content="([^"]+)">', html).group(1)
    app_css = (SITE / "css/app.css").read_text(encoding="utf-8")
    scripts = ["core.js", "views.js", "tests.js", "practice.js", "progress.js", *(["handouts.js"] if with_handouts else []), "book.js", "sync.js", "app.js"]
    page = "\n".join([
        "<title>AIME Prep Archive</title>",
        '<meta name="claude:viewport-fit-sides" content="cover">',
        f'<meta name="description" content="{desc}">',
        "<style>" + katex_css() + "</style>",
        "<style>" + app_css + "</style>",
        theme_boot,
        body.strip(),
        "<script>" + inline_js(SITE / "vendor/katex/katex.min.js") + "</script>",
        "<script>" + inline_js(SITE / "vendor/katex/contrib/auto-render.min.js") + "</script>",
        "<script>window.PREP_HOSTED = true;</script>",
        *["<script>" + inline_js(SITE / "js" / s) + "</script>" for s in scripts],
    ])
    (out / "index.html").write_text(page, encoding="utf-8")

    total = sum(f.stat().st_size for f in out.rglob("*") if f.is_file())
    files = [f for f in out.rglob("*") if f.is_file()]
    biggest = max(files, key=lambda f: f.stat().st_size)
    print(f"{len(files)} files, {total / 1e6:.1f} MB total; page {(out / 'index.html').stat().st_size / 1e6:.2f} MB; "
          f"{len(packs)} image packs; largest file {biggest.name} {biggest.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main(Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "hosted")
