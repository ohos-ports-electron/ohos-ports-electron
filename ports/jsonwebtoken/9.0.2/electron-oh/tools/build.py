#!/usr/bin/env python3
"""Build candidate bytes for @ohos-ports-electron/jsonwebtoken from the locked upstream npm tarball."""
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


def integrity(data):
    return 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode()


def npm_command():
    if os.name == 'nt':
        return ['cmd', '/c', 'npm']
    npm = shutil.which('npm')
    if not npm:
        raise SystemExit('npm executable not found')
    return [npm]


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
    lock = json.loads((port / 'electron-oh/inputs.lock.json').read_text(encoding='utf-8'))
    baseline = args.archive.read_bytes() if args.archive else urllib.request.urlopen(lock['baseline']['url'], timeout=90).read()
    assert sha(baseline) == lock['baseline']['sha256'], 'baseline SHA256 mismatch'
    assert integrity(baseline) == lock['baseline']['integrity'], 'baseline integrity mismatch'
    (out / 'baseline.tgz').write_bytes(baseline)
    stage = out / 'stage'
    stage.mkdir()
    with tarfile.open(fileobj=io.BytesIO(baseline), mode='r:gz') as archive:
        names = archive.getnames()
        assert len(names) == len(set(names)), 'duplicate baseline entries'
        for member in archive.getmembers():
            assert member.isfile() or member.isdir(), 'baseline link/special entry'
            assert member.name == 'package' or member.name.startswith('package/'), 'baseline entry outside package/'
            assert '..' not in Path(member.name).parts, 'unsafe baseline entry'
        archive.extractall(stage, filter='data')
    package = stage / 'package'
    assert lock.get('patches', []) == [], 'this port carries no runtime patch; patch list must stay empty'
    metadata_bytes = (port / 'electron-oh/metadata/package.json').read_bytes()
    (package / 'package.json').write_bytes(metadata_bytes)
    meta = json.loads(metadata_bytes.decode('utf-8'))
    assert meta['name'] == lock['candidate']['name'], 'wrong target name'
    assert meta['version'] == lock['candidate']['version'], 'wrong target version'
    assert meta['repository'] == lock['repository'], 'wrong repository identity'

    with tempfile.TemporaryDirectory(prefix='jsonwebtoken-pack-') as pack_dir:
        pack_dir = Path(pack_dir)
        for path in sorted(package.rglob('*')):
            if path.is_file():
                target = pack_dir / path.relative_to(package)
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(path, target)
        result = subprocess.run(
            npm_command() + ['pack', '--ignore-scripts', '--json', '--pack-destination', str(out)],
            cwd=pack_dir, check=True, capture_output=True, text=True, encoding='utf-8',
        )
        row = json.loads(result.stdout)[-1]
        packed = out / row['filename']
        candidate = out / 'candidate.tgz'
        if packed != candidate:
            packed.replace(candidate)

    data = candidate.read_bytes()
    files = {}
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as archive:
        names = archive.getnames()
        assert len(names) == len(set(names)), 'duplicate candidate entries'
        for member in archive.getmembers():
            assert member.isfile() and member.name.startswith('package/') and '..' not in Path(member.name).parts, 'unsafe candidate entry'
            files[member.name[8:]] = sha(archive.extractfile(member).read())
    expected = json.loads((port / 'electron-oh/package-inventory.json').read_text(encoding='utf-8'))
    assert files == expected, 'candidate file inventory mismatch'
    assert sha(data) == lock['candidate']['sha256'], 'candidate SHA256 does not match the frozen lock'
    assert integrity(data) == lock['candidate']['integrity'], 'candidate integrity does not match the frozen lock'
    manifest = {
        'name': meta['name'],
        'version': meta['version'],
        'sha256': sha(data),
        'integrity': integrity(data),
        'baselineSha256': sha(baseline),
        'files': expected,
    }
    (out / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    shutil.rmtree(stage, ignore_errors=True)
    print(json.dumps({k: v for k, v in manifest.items() if k != 'files'}, indent=2))


if __name__ == '__main__':
    main()
