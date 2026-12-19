"""Shared paths and a polite, cached HTTP helper for the data pipeline."""
from __future__ import annotations

import hashlib
import json
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
HF = RAW / "hf"
PDF = RAW / "pdf"
HTML_CACHE = RAW / "html"
WORK = ROOT / "data" / "work"
SITE = ROOT / "site"
SITE_DATA = SITE / "data"
SITE_IMG = SITE / "img"

for p in (RAW, HF, PDF, HTML_CACHE, WORK, SITE_DATA, SITE_IMG):
    p.mkdir(parents=True, exist_ok=True)

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) aime-prep-archiver/1.0 (personal study use)"
_last_request = [0.0]


def http_get(url: str, *, retries: int = 3, delay: float = 0.35, timeout: int = 60) -> bytes:
    """GET a URL with a small delay between requests and simple retries."""
    last_err: Exception | None = None
    for attempt in range(retries):
        wait = delay - (time.time() - _last_request[0])
        if wait > 0:
            time.sleep(wait)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                data = r.read()
            _last_request[0] = time.time()
            return data
        except urllib.error.HTTPError as e:
            _last_request[0] = time.time()
            if e.code in (403, 404, 410):
                raise
            last_err = e
        except Exception as e:  # network hiccup
            _last_request[0] = time.time()
            last_err = e
        time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"failed to fetch {url}: {last_err}")


def cached_html(url: str) -> str:
    """Fetch an HTML page once and keep it on disk so re-runs don't hit the site."""
    key = hashlib.sha1(url.encode()).hexdigest()[:16]
    f = HTML_CACHE / f"{key}.html"
    if f.exists():
        return f.read_text(encoding="utf-8", errors="ignore")
    text = http_get(url).decode("utf-8", errors="ignore")
    f.write_text(text, encoding="utf-8")
    return text


def write_json(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(path)


def read_json(path: Path, default=None):
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding="utf-8"))
