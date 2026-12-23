#!/usr/bin/env python3
"""Build the Electron-OH candidate tarball from the locked upstream npm tarball.

The candidate is the upstream tarball with every entry preserved byte for byte
(name, mode, mtime, uid, gid, content) except ``package/package.json``, which is
replaced by ``electron-oh/metadata/package.json`` (target npm identity only).
"""
import argparse
import base64
import copy
import gzip
import hashlib
import io
import json
import tarfile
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


def rebase(baseline, manifest):
    files = {}
    output = io.BytesIO()
    seen = set()
    replaced = False
    with tarfile.open(fileobj=io.BytesIO(baseline), mode='r:gz') as source:
        with gzip.GzipFile(filename='', mode='wb', compresslevel=9, mtime=0, fileobj=output) as gz:
            with tarfile.open(fileobj=gz, mode='w', format=tarfile.USTAR_FORMAT) as target:
                for member in source.getmembers():
                    if member.name in seen:
                        raise SystemExit('duplicate baseline entry: ' + member.name)
                    seen.add(member.name)
                    parts = Path(member.name).parts
                    if not member.isfile() or parts[0] != 'package' or '..' in parts:
                        raise SystemExit('unsafe baseline entry: ' + member.name)
                    data = source.extractfile(member).read()
                    if member.name == MANIFEST_ENTRY:
                        data = manifest
                        replaced = True
                    member.tobuf(format=tarfile.USTAR_FORMAT, encoding='utf-8')
                    info = copy.copy(member)
                    info.pax_headers = {}
                    info.size = len(data)
                    target.addfile(info, io.BytesIO(data))
                    files[member.name[len('package/'):]] = sha256(data)
    if not replaced:
        raise SystemExit('baseline has no ' + MANIFEST_ENTRY)
    return output.getvalue(), files


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=Path, default=PORT)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--archive', type=Path)
    args = parser.parse_args()
    port = args.port.resolve()
    lock = read(port / LOCK.relative_to(PORT))
    manifest = (port / METADATA.relative_to(PORT)).read_bytes()
    meta = json.loads(manifest)
    if meta.get('name') != lock['candidate']['name'] or meta.get('version') != lock['candidate']['version']:
        raise SystemExit('metadata identity does not match inputs.lock.json')
    baseline = load_baseline(lock, args.archive)
    if sha256(baseline) != lock['baseline']['sha256'] or integrity(baseline) != lock['baseline']['integrity']:
        raise SystemExit('baseline SHA256/integrity mismatch')
    tgz, files = rebase(baseline, manifest)
    inventory_path = port / INVENTORY.relative_to(PORT)
    if inventory_path.is_file() and json.loads(inventory_path.read_text(encoding='utf-8')) != files:
        raise SystemExit('candidate file inventory mismatch')
    if lock['candidate'].get('sha256') and lock['candidate']['sha256'] != sha256(tgz):
        raise SystemExit('candidate SHA256 differs from inputs.lock.json')
    if lock['candidate'].get('integrity') and lock['candidate']['integrity'] != integrity(tgz):
        raise SystemExit('candidate integrity differs from inputs.lock.json')
    out = args.output.resolve()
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
