#!/usr/bin/env python3
"""Build the Electron-OH candidate tarball from the locked upstream npm tarball.

The candidate keeps every baseline entry (name, mode, mtime, uid, gid) and replaces only
``package/package.json`` with ``electron-oh/metadata/package.json`` after applying the
ordered patches listed in ``inputs.lock.json`` (if any).
"""
import argparse
import base64
import copy
import gzip
import hashlib
import io
import json
import subprocess
import tarfile
import tempfile
import urllib.request
from pathlib import Path

PORT = Path(__file__).resolve().parents[2]
LOCK = PORT / 'electron-oh/inputs.lock.json'
METADATA = PORT / 'electron-oh/metadata/package.json'
INVENTORY = PORT / 'electron-oh/package-inventory.json'
MANIFEST_ENTRY = 'package/package.json'


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def integrity(data):
    return 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode()


def read(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def load_baseline(lock, archive):
    if archive:
        return Path(archive).read_bytes()
    request = urllib.request.Request(lock['baseline']['url'], headers={'User-Agent': 'electron-oh-port-build'})
    with urllib.request.urlopen(request, timeout=120) as response:
        return response.read()


def stage_baseline(baseline, work):
    members = []
    seen = set()
    with tarfile.open(fileobj=io.BytesIO(baseline), mode='r:gz') as source:
        for member in source.getmembers():
            if member.name in seen:
                raise SystemExit('duplicate baseline entry: ' + member.name)
            seen.add(member.name)
            parts = Path(member.name).parts
            if not member.isfile() or parts[0] != 'package' or '..' in parts or len(parts) < 2:
                raise SystemExit('unsafe baseline entry: ' + member.name)
            data = source.extractfile(member).read()
            target = work / Path(*parts[1:])
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
            target.chmod((member.mode & 0o777) or 0o644)
            members.append(copy.copy(member))
    return members


def apply_patches(work, port, lock):
    for info in lock.get('patches', []):
        patch_file = port / info['file']
        if not patch_file.is_file():
            raise SystemExit('missing patch: ' + str(patch_file))
        if sha256(patch_file.read_bytes()) != info['sha256']:
            raise SystemExit('patch hash mismatch: ' + info['file'])
        subprocess.run(['git', 'apply', '-p1', '--whitespace=nowarn', str(patch_file)], cwd=work, check=True)


def repack(members, work, manifest):
    files = {}
    output = io.BytesIO()
    with gzip.GzipFile(filename='', mode='wb', compresslevel=9, mtime=0, fileobj=output) as gz:
        with tarfile.open(fileobj=gz, mode='w', format=tarfile.USTAR_FORMAT) as target:
            for member in members:
                if member.name == MANIFEST_ENTRY:
                    data = manifest
                else:
                    data = (work / Path(*Path(member.name).parts[1:])).read_bytes()
                member.tobuf(format=tarfile.USTAR_FORMAT, encoding='utf-8')
                info = copy.copy(member)
                info.pax_headers = {}
                info.size = len(data)
                target.addfile(info, io.BytesIO(data))
                files[member.name[len('package/'):]] = sha256(data)
    return output.getvalue(), files


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=Path, default=PORT)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--archive', type=Path)
    args = parser.parse_args()
    port = args.port.resolve()
    out = args.output.resolve()
    lock = read(port / LOCK.relative_to(PORT))
    manifest = (port / METADATA.relative_to(PORT)).read_bytes()
    meta = json.loads(manifest)
    if meta.get('name') != lock['candidate']['name'] or meta.get('version') != lock['candidate']['version']:
        raise SystemExit('metadata identity does not match inputs.lock.json')
    baseline = load_baseline(lock, args.archive)
    if sha256(baseline) != lock['baseline']['sha256'] or integrity(baseline) != lock['baseline']['integrity']:
        raise SystemExit('baseline SHA256/integrity mismatch')
    with tempfile.TemporaryDirectory(prefix='electron-oh-build-') as temp:
        work = Path(temp) / 'stage'
        work.mkdir()
        members = stage_baseline(baseline, work)
        apply_patches(work, port, lock)
        (work / 'package.json').write_bytes(manifest)
        tgz, files = repack(members, work, manifest)
    inventory_path = port / INVENTORY.relative_to(PORT)
    if inventory_path.is_file() and json.loads(inventory_path.read_text(encoding='utf-8')) != files:
        raise SystemExit('candidate file inventory mismatch')
    if lock['candidate'].get('sha256') and lock['candidate']['sha256'] != sha256(tgz):
        raise SystemExit('candidate SHA256 differs from inputs.lock.json')
    if lock['candidate'].get('integrity') and lock['candidate']['integrity'] != integrity(tgz):
        raise SystemExit('candidate integrity differs from inputs.lock.json')
    if out.exists():
        raise SystemExit(f'output already exists: {out}')
    out.mkdir(parents=True)
    (out / 'baseline.tgz').write_bytes(baseline)
    (out / 'candidate.tgz').write_bytes(tgz)
    summary = {
        'name': meta['name'],
        'version': meta['version'],
        'sha256': sha256(tgz),
        'integrity': integrity(tgz),
        'baselineSha256': sha256(baseline),
        'fileCount': len(files),
        'files': files,
    }
    (out / 'manifest.json').write_text(json.dumps(summary, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({k: v for k, v in summary.items() if k != 'files'}, indent=2))


if __name__ == '__main__':
    main()
