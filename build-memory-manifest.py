#!/usr/bin/env python3
"""
Build memories-manifest.json from assets/memories.

All supported image/video files are included. Order is based on file
modification time (oldest first), which normally follows the order in which
files are copied into the folder. If timestamps match, filename is the
deterministic tie-breaker. Names do not need a particular format.
"""
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parent
MEDIA_DIR = ROOT / "assets" / "memories"
OUTPUT = ROOT / "memories-manifest.json"

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"}
VIDEO_EXTS = {".mp4", ".mov", ".m4v", ".webm"}

MEDIA_DIR.mkdir(parents=True, exist_ok=True)
files = [
    p for p in MEDIA_DIR.iterdir()
    if p.is_file() and p.suffix.lower() in IMAGE_EXTS | VIDEO_EXTS
]
files.sort(key=lambda p: (p.stat().st_mtime_ns, p.name.casefold()))

items = []
for path in files:
    kind = "video" if path.suffix.lower() in VIDEO_EXTS else "image"
    items.append({
        "type": kind,
        "src": f"assets/memories/{path.name}",
        "duration": 4500 if kind == "image" else None,
        "position": "center"
    })

OUTPUT.write_text(
    json.dumps({"items": items}, ensure_ascii=False, indent=2) + "\n",
    encoding="utf-8"
)
print(f"Готово: найдено {len(items)} файлов. Список: {OUTPUT.name}")
