"""Verify the distributable campus files without local work logs or dependencies."""
import hashlib
import json
from pathlib import Path


def main():
    root = Path(__file__).resolve().parents[1] / "campus"
    manifest = json.loads((root / "release_manifest.json").read_text(encoding="utf-8"))
    for relative, expected in manifest["files"].items():
        path = (root / relative).resolve()
        if not path.is_relative_to(root.resolve()):
            raise ValueError(f"Path escapes campus: {relative}")
        data = path.read_bytes()
        if len(data) != expected["bytes"] or hashlib.sha256(data).hexdigest() != expected["sha256"]:
            raise ValueError(f"Runtime file differs: {relative}")
    print(json.dumps({"status": "passed", "version": manifest["version"],
                      "runtimeFiles": len(manifest["files"])}, ensure_ascii=False))


if __name__ == "__main__":
    main()
