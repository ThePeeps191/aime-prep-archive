"""Download the public HuggingFace datasets the build uses into data/raw/hf/ (skips files already present)."""
from __future__ import annotations

from common import HF, http_get

HF_BASE = "https://huggingface.co/datasets/{repo}/resolve/main/{path}"

DATASETS = {
    # AIME 1983-2026 (mirrors of the AoPS Wiki)
    "zuom.parquet": ("zuom/AIME-solutions", "data/train-00000-of-00001.parquet"),
    "aime_1983_2024.csv": ("di-zhang-fdu/AIME_1983_2024", "AIME_Dataset_1983_2024.csv"),
    "ai2.parquet": ("allenai/aime-2022-2025", "data/train-00000-of-00001.parquet"),
    "mj2024.parquet": ("Maxwell-Jia/AIME_2024", "aime_2024_problems.parquet"),
    "p48.parquet": ("Prompt48/AIME_Problem_Set_1983-2024", "data/train-00000-of-00001.parquet"),
    "ma2025.parquet": ("MathArena/aime_2025", "data/train-00000-of-00001.parquet"),
    "ma2026.parquet": ("MathArena/aime_2026", "data/train-00000-of-00001.parquet"),
    # Omni-MATH: LaTeX statements, answers, solutions and domain labels (incl. ~2,300 HMMT problems)
    "omni.jsonl": ("KbsdJames/Omni-MATH", "test.jsonl"),
    # AoPS contest-collection dump (fills AIME gaps)
    "numina_aops.parquet": ("project-numina/aops", "data/train-00000-of-00001.parquet"),
}


def main():
    for name, (repo, path) in DATASETS.items():
        dest = HF / name
        if dest.exists() and dest.stat().st_size > 0:
            print("have", name)
            continue
        url = HF_BASE.format(repo=repo, path=path)
        print("fetch", repo, "->", name, flush=True)
        dest.write_bytes(http_get(url, timeout=600))


if __name__ == "__main__":
    main()
