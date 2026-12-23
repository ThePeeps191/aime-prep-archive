"""Run the whole data pipeline in order. Safe to re-run: downloads are cached.

    python pipeline/run_all.py            # everything
    python pipeline/run_all.py --no-fetch # rebuild from what is already downloaded
"""
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
STEPS = [
    ("fetch_datasets.py", True),   # HuggingFace datasets (AIME, Omni-MATH, AoPS dump)
    ("catalog.py", True),          # crawl contest archives -> data/work/catalog.json
    ("fetch_pdfs.py", True),       # download ~1,500 official PDFs (polite, cached)
    ("fetch_book.py", True),       # LaTeX source of the book Three Digits
    ("ingest_datasets.py", False), # AIME -> data/work/aime.json
    ("extract_pdfs.py", False),    # split PDFs into problems + crops + answers
    ("draw_aime_figures.py", False),  # 6 AIME figures published only as Asymptote source
    ("qa.py", False),              # coverage report
    ("build.py", False),           # topics, difficulty, site/data/*.js
    ("build_handouts.py", False),  # sub-topic handouts + practice sets -> site/data/handouts.js
    ("build_book.py", False),      # the book -> site/data/book/*.js, site/img/book/*.svg
]

if __name__ == "__main__":
    no_fetch = "--no-fetch" in sys.argv
    for script, is_fetch in STEPS:
        if no_fetch and is_fetch:
            continue
        print(f"\n=== {script}", flush=True)
        r = subprocess.run([sys.executable, str(HERE / script)], cwd=HERE)
        if r.returncode != 0:
            sys.exit(f"{script} failed with exit code {r.returncode}")
    print("\nDone. Open site/index.html in a browser.")
