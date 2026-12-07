#!/usr/bin/env python3
"""Build the frozen self-contained candidate tarball for @ohos-ports-electron/electron-builder.

Only locked registry bytes are used as inputs:
  1. the electron-builder@27.0.0-alpha.15 baseline tarball (sha256 and sha512 verified);
  2. electron-oh/closure.lock.json: the exact registry tarballs of the production closure
     (flat node_modules layout, each verified against its registry sha512);
  3. patchs/0001-B01-platform-mapping.patch applied to the registry app-builder-lib dist file;
  4. electron-oh/PACKAGE_README.md, shipped as the package README.md.

The baseline package files and the files of every closure package travel verbatim,
including the upstream MIT LICENSE, TypeScript declarations and source maps. Nested
node_modules directories are never taken from a tarball. The package.json identity is
rewritten for the port and the tree is packed deterministically: sorted USTAR entries,
mtime 0, uid/gid 0, the upstream executable bits and gzip level 9 with mtime 0.

DEFLATE bytes depend on the zlib build, so a rebuild on another platform can produce different
gzip bytes for an identical file tree. When the rebuilt sha256 differs from the locked frozen
candidate and the lock names an https archiveUrl, the frozen bytes are downloaded, verified
against the lock and accepted only when their file tree equals the rebuilt tree. Any other
difference is recipe drift and fails the build.

Usage:
  python3 electron-oh/tools/build.py --port <port-dir> --output <out-dir> [--archive <baseline-tgz>] [--cache <dir>]
or ./build.sh with the same options.
"""
import argparse
import base64
import concurrent.futures
import gzip
import hashlib
import io
import json
import re
import sys
import tarfile
import urllib.request
from pathlib import Path, PurePosixPath

PKG_NAME = "@ohos-ports-electron/electron-builder"
PKG_VERSION = "27.0.0-alpha.15-electron-oh.0"
HUNK = re.compile(r"^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@")
USER_AGENT = "ohos-ports-electron/electron-builder port build"


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def integrity(data):
    return "sha512-" + base64.b64encode(hashlib.sha512(data).digest()).decode()


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def download(url, expected_integrity=None, cache=None):
    data = None
    key = None
    if cache is not None:
        key = Path(cache) / hashlib.sha256(url.encode()).hexdigest()
        if key.exists():
            data = key.read_bytes()
    if data is None:
        request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(request, timeout=120) as response:
            data = response.read()
        if key is not None:
            key.parent.mkdir(parents=True, exist_ok=True)
            key.write_bytes(data)
    if expected_integrity:
        algorithm, _, encoded = expected_integrity.partition("-")
        digest = hashlib.new(algorithm, data).digest()
        if algorithm + "-" + base64.b64encode(digest).decode() != expected_integrity:
            raise RuntimeError("integrity mismatch for " + url)
    return data


def tar_files(data, label):
    """Return {rel: (bytes, mode)} for the regular files of a registry tarball.

    npm tarballs use a single top-level directory, usually ``package/`` but some
    published packages name it differently; that directory name is stripped.
    """
    files = {}
    collisions = []
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        members = tar.getmembers()
        roots = {member.name.split("/", 1)[0] for member in members if member.name}
        if len(roots) != 1 or "" in roots or "." in roots or ".." in roots:
            raise RuntimeError(f"unexpected archive layout in {label}: {sorted(roots)}")
        root = roots.pop() + "/"
        for member in members:
            name = member.name
            if member.isdir() and name == root[:-1]:
                continue
            path = PurePosixPath(name)
            if not name.startswith(root) or ".." in path.parts or path.is_absolute() or "\\" in name:
                raise RuntimeError(f"unsafe tar member in {label}: {name}")
            if member.isdir():
                continue
            if not member.isfile():
                raise RuntimeError(f"unsupported tar member in {label}: {name}")
            # Some registry tarballs carry non-canonical member names such as package/./dist/index.js.
            rel_path = PurePosixPath(name[len(root):])
            if not rel_path.parts or "." in rel_path.parts:
                raise RuntimeError(f"empty or relative tar member in {label}: {name}")
            rel = rel_path.as_posix()
            if not rel or rel == "package.json/":
                raise RuntimeError(f"empty tar member in {label}: {name}")
            content = tar.extractfile(member).read()
            if rel in files:
                # Some registry tarballs list the same file twice (package/dist/index.js and
                # package/./dist/index.js). Archive extraction lets the later member win; do the same.
                if files[rel][0] == content:
                    continue
                collisions.append(label + ": " + rel)
            files[rel] = (content, 0o755 if member.mode & 0o111 else 0o644)
    if collisions:
        print("duplicate tar members with different bytes, later member kept: " + "; ".join(collisions))
    return files


def apply_patch(data, patch_text, label):
    """Apply one single-file unified diff with exact context matching."""
    eol = "\r\n" if b"\r\n" in data else "\n"
    lines = data.decode("utf-8").split(eol)
    if isinstance(patch_text, (bytes, bytearray)):
        source = bytes(patch_text).decode("utf-8")
    elif isinstance(patch_text, Path):
        source = patch_text.read_text(encoding="utf-8")
    else:
        source = patch_text
    rows = source.replace("\r\n", "\n").split("\n")
    index = 0
    offset = 0
    hunks = 0
    while index < len(rows):
        row = rows[index]
        match = HUNK.match(row)
        if not match:
            if row.startswith(("diff --git ", "--- ", "+++ ", "index ")) or row == "":
                index += 1
                continue
            raise RuntimeError(f"unexpected line in {label}: {row}")
        index += 1
        old, new = [], []
        while index < len(rows) and not rows[index].startswith("@@"):
            text = rows[index]
            index += 1
            if text.startswith("\\ No newline"):
                raise RuntimeError(f"{label}: files without a trailing newline are not supported")
            if text.startswith(" "):
                old.append(text[1:]); new.append(text[1:])
            elif text.startswith("-"):
                old.append(text[1:])
            elif text.startswith("+"):
                new.append(text[1:])
            elif text == "" and index == len(rows):
                break
            else:
                raise RuntimeError(f"unexpected hunk line in {label}: {text}")
        start = int(match.group(1)) - 1 + offset
        if lines[start:start + len(old)] != old:
            raise RuntimeError(f"{label}: hunk at line {match.group(1)} does not match the registry file")
        lines[start:start + len(old)] = new
        offset += len(new) - len(old)
        hunks += 1
    if not hunks:
        raise RuntimeError(f"{label}: no hunks")
    return eol.join(lines).encode("utf-8")


def rewrite_manifest(meta, lock):
    out = dict(meta)
    out["name"] = lock["candidate"]["name"]
    out["version"] = lock["candidate"]["version"]
    out["description"] = (meta.get("description") or "") + " (HarmonyOS PC / ohos-ports port of electron-builder)"
    out["repository"] = lock["repository"]
    out["bugs"] = "https://github.com/ohos-ports-electron/ohos-ports-electron/issues"
    out["publishConfig"] = {"tag": lock["distTag"], "access": "public"}
    scripts = dict(out.get("scripts") or {})
    for hook in ("preinstall", "install", "postinstall", "prepare"):
        scripts.pop(hook, None)
    out["scripts"] = scripts
    return json.dumps(out, indent=2, ensure_ascii=False) + "\n"


def pack(files):
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode="w", format=tarfile.USTAR_FORMAT) as tar:
        for rel in sorted(files):
            data, mode = files[rel]
            info = tarfile.TarInfo("package/" + rel)
            info.size = len(data)
            info.mode = mode
            info.mtime = 0
            info.uid = info.gid = 0
            info.uname = info.gname = ""
            tar.addfile(info, io.BytesIO(data))
    return gzip.compress(buffer.getvalue(), compresslevel=9, mtime=0)


def build(port, out, archive=None, cache=None):
    port = Path(port).resolve()
    out = Path(out).resolve()
    if out.exists():
        raise RuntimeError(f"output already exists: {out}")
    lock = read_json(port / "electron-oh/inputs.lock.json")
    closure_path = port / "electron-oh/closure.lock.json"
    closure = read_json(closure_path)
    if (lock["candidate"]["name"], lock["candidate"]["version"]) != (PKG_NAME, PKG_VERSION):
        raise RuntimeError("inputs.lock.json identity differs from the builder identity")
    out.mkdir(parents=True)

    baseline = lock["baseline"]
    data = Path(archive).read_bytes() if archive else download(baseline["url"], baseline["integrity"], cache)
    if sha256(data) != baseline["sha256"] or integrity(data) != baseline["integrity"]:
        raise RuntimeError("baseline tarball does not match inputs.lock.json")
    files = tar_files(data, baseline["url"])
    base_meta = json.loads(files["package.json"][0])
    if (base_meta["name"], base_meta["version"]) != (baseline["name"], baseline["version"]):
        raise RuntimeError("baseline package identity mismatch")
    if "LICENSE" not in files:
        raise RuntimeError("baseline LICENSE missing")

    def load(entry):
        return entry, download(entry["url"], entry["integrity"], cache)

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        loaded = list(pool.map(load, closure["packages"]))
    seen = set()
    for entry, tgz in loaded:
        target = entry["path"]
        parts = PurePosixPath(target).parts
        if parts[:1] != ("node_modules",) or ".." in parts or parts[-1] == "node_modules":
            raise RuntimeError("unexpected closure path: " + target)
        if "/node_modules/@aws-sdk/" in target:
            raise RuntimeError("nested copies below @aws-sdk exceed the host path limit: " + target)
        seen.add(target)
        dropped = 0
        for rel, (content, mode) in tar_files(tgz, entry["url"]).items():
            if "node_modules" in PurePosixPath(rel).parts:
                dropped += 1
                continue
            files[f"{target}/{rel}"] = (content, mode)
        meta = json.loads(files[f"{target}/package.json"][0])
        if (meta["name"], meta["version"]) != (entry["name"], entry["version"]):
            raise RuntimeError("closure package identity mismatch: " + target)
        if dropped:
            raise RuntimeError(f"{target}: tarball carries nested node_modules ({dropped} files)")

    for patch in lock["patches"]:
        patch_path = port / patch["file"]
        patch_bytes = patch_path.read_bytes()
        if sha256(patch_bytes) != patch["sha256"]:
            raise RuntimeError("patch differs from inputs.lock.json: " + patch["file"])
        target = patch["target"]
        content, mode = files[target]
        files[target] = (apply_patch(content, patch_bytes, patch["file"]), mode)

    files["README.md"] = ((port / "electron-oh/PACKAGE_README.md").read_bytes(), 0o644)
    mode = files["package.json"][1]
    files["package.json"] = (rewrite_manifest(base_meta, lock).encode("utf-8"), mode)

    tree = {rel: (sha256(content), mode) for rel, (content, mode) in files.items()}
    tgz = pack(files)
    frozen_applied = False
    locked = lock["candidate"]
    if locked.get("sha256") and sha256(tgz) != locked["sha256"]:
        url = locked.get("archiveUrl") or ""
        if not url.startswith("https://"):
            raise RuntimeError("rebuilt candidate differs from the locked candidate and no https archiveUrl is configured")
        frozen = download(url)
        if sha256(frozen) != locked["sha256"] or integrity(frozen) != locked["integrity"]:
            raise RuntimeError("frozen candidate archive does not match inputs.lock.json")
        frozen_tree = {rel: (sha256(content), mode) for rel, (content, mode) in tar_files(frozen, url).items()}
        if frozen_tree != tree:
            only_frozen = sorted(set(frozen_tree) - set(tree))[:5]
            only_fresh = sorted(set(tree) - set(frozen_tree))[:5]
            changed = sorted(rel for rel in set(tree) & set(frozen_tree) if tree[rel] != frozen_tree[rel])[:5]
            raise RuntimeError(f"recipe drift against the frozen candidate: onlyFrozen={only_frozen} onlyRebuilt={only_fresh} changed={changed}")
        tgz = frozen
        frozen_applied = True

    (out / "candidate.tgz").write_bytes(tgz)
    manifest = {
        "name": PKG_NAME,
        "version": PKG_VERSION,
        "sha256": sha256(tgz),
        "integrity": integrity(tgz),
        "fileCount": len(tree),
        "files": {rel: digest for rel, (digest, _) in tree.items()},
        "baselineSha256": baseline["sha256"],
        "closureSha256": sha256(closure_path.read_bytes()),
        "closurePackages": len(loaded),
        "frozenApplied": frozen_applied,
    }
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: v for k, v in manifest.items() if k != "files"}, indent=2))


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--port", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--archive", type=Path, help="use a local baseline tarball instead of downloading it")
    parser.add_argument("--cache", type=Path, help="directory for caching downloaded tarballs")
    args = parser.parse_args()
    try:
        build(args.port, args.output, args.archive, args.cache)
    except RuntimeError as error:
        print("build failed: " + str(error), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
