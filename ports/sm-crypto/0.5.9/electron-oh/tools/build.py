#!/usr/bin/env python3
"""Build candidate bytes for @ohos-ports-electron/sm-crypto from the locked upstream tarball."""
import argparse
import base64
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile
import urllib.request

PORT = Path(__file__).resolve().parents[2]
LOCK = PORT / 'electron-oh/inputs.lock.json'
INVENTORY = PORT / 'electron-oh/package-inventory.json'
METADATA = PORT / 'electron-oh/metadata/package.json'


def sha(data):
    return hashlib.sha256(data).hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=Path, default=PORT)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--archive', type=Path)
    args = parser.parse_args()
    port = args.port.resolve()
    out = args.output.resolve()
    if out.exists():
        raise SystemExit(f'output already exists: {out}')
    out.mkdir(parents=True)
    lock = json.loads(LOCK.read_text(encoding='utf-8'))
    baseline = args.archive.read_bytes() if args.archive else urllib.request.urlopen(lock['baseline']['url'], timeout=90).read()
    assert sha(baseline) == lock['baseline']['sha256'], 'baseline SHA256 mismatch'
    assert 'sha512-' + base64.b64encode(hashlib.sha512(baseline).digest()).decode() == lock['baseline']['integrity'], 'baseline integrity mismatch'
    (out / 'baseline.tgz').write_bytes(baseline)
    stage = out / 'stage'
    stage.mkdir()
    with tarfile.open(fileobj=io.BytesIO(baseline)) as archive:
        names = archive.getnames()
        assert len(names) == len(set(names)), 'duplicate baseline entries'
        for m in archive.getmembers():
            assert m.isfile() or m.isdir(), 'baseline link/special entry'
            assert m.name == 'package' or m.name.startswith('package/'), 'baseline entry outside package/'
            assert '..' not in Path(m.name).parts, 'unsafe baseline entry'
        for member in archive.getmembers():
            if member.name in ('package/README.md', 'package/LICENCE_MIT') or member.name.startswith('package/src/'):
                archive.extract(member, stage, filter='data')
    shutil.copy2(METADATA, stage / 'package/package.json')
    for name in ('LICENCE_MIT', 'README.md'):
        assert (stage / 'package' / name).is_file(), f'missing {name}'
    npm = shutil.which('npm') or shutil.which('npm.cmd') or 'npm'
    result = subprocess.run([npm, 'pack', '--ignore-scripts', '--json', '--pack-destination', str(out)],
                            cwd=stage / 'package', check=True, capture_output=True, text=True, encoding='utf-8')
    row = json.loads(result.stdout)[-1]
    tgz = out / row['filename']
    candidate = out / 'candidate.tgz'
    os.replace(tgz, candidate)
    data = candidate.read_bytes()
    files = {}
    with tarfile.open(fileobj=io.BytesIO(data)) as archive:
        names = archive.getnames()
        assert len(names) == len(set(names)), 'duplicate candidate entries'
        for m in archive.getmembers():
            assert m.isfile() and m.name.startswith('package/') and '..' not in Path(m.name).parts, 'unsafe candidate entry'
            files[m.name[8:]] = hashlib.sha256(archive.extractfile(m).read()).hexdigest()
    meta = json.loads((stage / 'package/package.json').read_text(encoding='utf-8'))
    assert meta['name'] == lock['candidate']['name'] and meta['version'] == lock['candidate']['version'], 'wrong target identity'
    assert files == json.loads(INVENTORY.read_text(encoding='utf-8')), 'candidate file inventory mismatch'
    manifest = {
        'name': meta['name'], 'version': meta['version'], 'sha256': sha(data),
        'integrity': 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode(),
        'baselineSha256': sha(baseline), 'files': files,
    }
    (out / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    shutil.rmtree(stage, ignore_errors=True)
    print(json.dumps({k: v for k, v in manifest.items() if k != 'files'}, indent=2))


if __name__ == '__main__':
    main()
