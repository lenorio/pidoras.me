"""Split guest archives into static assets small enough for GitHub Pages."""

import hashlib
import json
from pathlib import Path
import sys

source, dest = map(Path, sys.argv[1:3])
images = {}
for name in ("alpine", "alpine-dev", "debian"):
    archive_path = source / f"{name}.gz"
    parts = []
    checksum = hashlib.sha256()
    with archive_path.open("rb") as archive:
        while chunk := archive.read(42 * 1024 * 1024):
            part = f"{name}.{len(parts)}.bin"
            (dest / part).write_bytes(chunk)
            parts.append(part)
            checksum.update(chunk)
    images[name] = {
        "parts": parts,
        "size": archive_path.stat().st_size,
        "digest": checksum.hexdigest(),
    }

(dest / "images.json").write_text(json.dumps(images, indent=2) + "\n", encoding="utf-8")
