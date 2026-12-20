"""Download AIME problem-statement figures from the Random Math wiki (wiki.randommath.com).

AIME text comes from AoPS-wiki mirrors, which keep diagrams only as Asymptote code (or drop
them). Random Math has a page per problem with the figure as an image; we take the images
between "Problem:" and "Solution:" and save them as site/img/aime/<id>-<k>.<ext>.

Output: data/work/aime_figures.json  {problem id: [image path, ...]} (paths relative to site/).
Re-runs skip pages already fetched (cached in data/raw/html/randommath/).
"""
from __future__ import annotations

import json
import re
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "data" / "raw" / "html" / "randommath"
IMG_DIR = ROOT / "site" / "img" / "aime"
OUT = ROOT / "data" / "work" / "aime_figures.json"
BASE = "https://wiki.randommath.com"
UA = {"User-Agent": "aime-prep-builder/1.0 (personal study site)"}
DELAY = 0.5


def get(url: str) -> bytes:
    req = urllib.request.Request(url, headers=UA)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            if attempt == 2:
                raise
            print("  retry", url, e, file=sys.stderr)
            time.sleep(3)
    return b""


def problem_urls() -> list[str]:
    sm = get(BASE + "/sitemap-aime.xml").decode("utf8")
    return [u for u in re.findall(r"<loc>([^<]+)</loc>", sm) if "/problem-" in u]


def url_to_id(url: str) -> str | None:
    m = re.search(r"/aime/(\d{4})(?:/part-(i+))?/problem-(\d+)$", url)
    if not m:
        return None
    y, part, n = m.groups()
    return f"aime-{y}-{part}-{n}" if part else f"aime-{y}-{n}"


def statement_images(page: str) -> list[str]:
    page = re.sub(r"<script.*?</script>|<style.*?</style>", "", page, flags=re.S)
    i = page.find("Problem:")
    j = page.find("Solution", i + 1) if i >= 0 else -1
    if i < 0:
        return []
    seg = page[i:j if j > 0 else len(page)]
    return [s for s in re.findall(r'<img[^>]*src="([^"]+)"', seg) if not s.endswith("rmlogo.png")]


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    IMG_DIR.mkdir(parents=True, exist_ok=True)
    out: dict[str, list[str]] = {}
    urls = problem_urls()
    print("problem pages:", len(urls))
    for k, url in enumerate(urls):
        pid = url_to_id(url)
        if not pid:
            continue
        cf = CACHE / (pid + ".html")
        if cf.exists():
            page = cf.read_text(encoding="utf8")
        else:
            try:
                page = get(url).decode("utf8", "replace")
            except Exception as e:  # noqa: BLE001
                print("  FAILED", url, e, file=sys.stderr)
                continue
            cf.write_text(page, encoding="utf8")
            time.sleep(DELAY)
        paths = []
        for n, src in enumerate(statement_images(page), 1):
            ext = Path(src.split("?")[0]).suffix.lower() or ".png"
            dest = IMG_DIR / f"{pid}-{n}{ext}"
            if not dest.exists():
                src_url = src if src.startswith("http") else BASE + urllib.parse.quote(src, safe="/()")
                try:
                    dest.write_bytes(get(src_url))
                except Exception as e:  # noqa: BLE001
                    print("  IMG FAILED", src_url, e, file=sys.stderr)
                    continue
                time.sleep(DELAY)
            paths.append(f"img/aime/{dest.name}")
        if paths:
            out[pid] = paths
        if k % 50 == 0:
            print(f"{k}/{len(urls)}  with figures so far: {len(out)}", flush=True)
    OUT.write_text(json.dumps(out, indent=1), encoding="utf8")
    print("problems with figures:", len(out), "images:", sum(map(len, out.values())))


if __name__ == "__main__":
    import urllib.parse  # noqa: F401  (used above)
    main()
