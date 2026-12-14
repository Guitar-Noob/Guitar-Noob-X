"""Compare Git history through v1.1.0 and local build inputs against installed files.

Run from the repository root on Windows with Python 3.11+. This detects
identical whole files only. It does not measure source-code similarity.
"""
import hashlib
import os
import subprocess
from collections import defaultdict
from pathlib import Path

REVISION = "03071106a225fdca9ffbd66c73d1f4ccffd64f5a"


def git(*args):
    return subprocess.check_output(["git", *args])


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").digest()


def files(root, optional=False):
    paths = []
    if root.is_dir():
        for folder, _, names in os.walk(root, onerror=fail):
            for name in names:
                path = Path(folder, name)
                if path.stat().st_size:
                    paths.append(path)
    if not paths and not optional:
        raise SystemExit(f"No files under {root}")
    return paths


def fail(error):
    raise error


def historical_blobs():
    seen = set()
    for rev in git("rev-list", REVISION).decode().splitlines():
        for line in git("ls-tree", "-r", rev).decode().splitlines():
            meta, name = line.split("\t", 1)
            oid = meta.split()[-1]
            if oid not in seen:
                seen.add(oid)
                yield name, git("cat-file", "blob", oid)


def main():
    roots = [Path(os.environ["ProgramFiles"]) / "Arobas Music/Guitar Pro 8",
             Path(os.environ["ProgramData"]) / "Arobas Music/Soundbanks"]
    reference = defaultdict(list)
    for root in roots:
        paths = files(root)
        print(root.name, len(paths))
        for path in paths:
            reference[path.stat().st_size].append(path)

    # Unequal lengths already rule out byte-for-byte identity.
    candidates = defaultdict(list)
    count = 0
    for name, data in historical_blobs():
        count += 1
        if len(data) in reference:
            candidates[len(data)].append((name, hashlib.sha256(data).digest()))
    print("Historical blobs", count)

    obj = Path("Desktop/obj")
    build = Path("GuitarNoobX-Desktop")
    stage = [p for p in files(obj / "setupapp") if p.suffix not in (".pdb", ".xml")]
    stage.extend(files(build / "www"))
    stage.extend(p for p in files(build / "audio")
                 if p.suffix != ".pyc" and "__pycache__" not in p.parts)
    stage.extend([Path("README.md"), obj / "installer/vc.exe", obj / "installer/boot.exe"])
    smoke = files(obj / "smoke-app", optional=True)
    print("Local build inputs", len(stage), "optional test installation", len(smoke))
    for path in stage + smoke:
        size = path.stat().st_size
        if size in reference:
            candidates[size].append((str(path), digest(path)))

    print("Reference files with matching sizes", sum(len(reference[n]) for n in candidates))
    matches = []
    for size, entries in candidates.items():
        for path in reference[size]:
            sha = digest(path)
            matches.extend((path.name, name) for name, other in entries if sha == other)
    print("Identical pairs", len(matches))
    for pair in matches:
        print(*pair)
    return int(bool(matches))


if __name__ == "__main__":
    raise SystemExit(main())
