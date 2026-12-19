"""Download every problems/solutions/answers PDF listed in data/work/catalog.json.

Files land in data/raw/pdf/<contest>/<paper-id>__<kind>.pdf. Already-downloaded
files are skipped, so the script can be re-run safely.
"""
from __future__ import annotations

import sys

from common import PDF, WORK, http_get, read_json, write_json


def main():
    catalog = read_json(WORK / "catalog.json")
    todo = []
    for p in catalog:
        if p["exclude"] or not p["problems_url"]:
            continue
        for kind in ("problems", "solutions", "answers"):
            url = p.get(f"{kind}_url")
            if url:
                dest = PDF / p["contest"] / f"{p['id']}__{kind}.pdf"
                todo.append((p["id"], kind, url, dest))
    print(f"{len(todo)} files listed", flush=True)
    failures = []
    for i, (pid, kind, url, dest) in enumerate(todo, 1):
        if dest.exists() and dest.stat().st_size > 0:
            continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        try:
            data = http_get(url, delay=0.4)
            if not data.startswith(b"%PDF"):
                raise RuntimeError("not a PDF")
            dest.write_bytes(data)
        except Exception as e:  # keep going; report at the end
            failures.append({"id": pid, "kind": kind, "url": url, "error": str(e)[:200]})
            print(f"  FAIL {pid} {kind}: {e}", flush=True)
        if i % 50 == 0:
            print(f"  {i}/{len(todo)}", flush=True)
    write_json(WORK / "fetch_failures.json", failures)
    print(f"done; {len(failures)} failures", flush=True)


if __name__ == "__main__":
    sys.exit(main())
