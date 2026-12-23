"""Download the LaTeX source of "Three Digits" (second edition) to data/raw/three_digits/v2.

    python pipeline/fetch_book.py             # once; does nothing when the source is there
    python pipeline/fetch_book.py --update    # replace it with the newest version, then run build_book.py
"""
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REPO = "https://github.com/ThePeeps191/three_digits"
DEST = ROOT / "data/raw/three_digits/v2"

if __name__ == "__main__":
    if DEST.exists() and "--update" not in sys.argv:
        print(f"{DEST} is already there (--update to replace it)")
        sys.exit()
    DEST.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=DEST.parent, ignore_cleanup_errors=True) as tmp:
        subprocess.run(["git", "clone", "--quiet", "--depth", "1", REPO, tmp + "/repo"], check=True)
        if DEST.exists():
            shutil.rmtree(DEST)
        shutil.move(tmp + "/repo/v2", DEST)
    shutil.copyfile(DEST / "build/book.pdf", ROOT / "site/book/three-digits.pdf")
    print(f"book source in {DEST}")
