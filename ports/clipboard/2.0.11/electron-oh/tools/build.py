#!/usr/bin/env python3
"""Build candidate bytes for @ohos-ports-electron/clipboard from the locked npm baseline."""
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
import urllib.request

PORT = Path(__file__).resolve().parents[2]
LOCK = PORT / 'electron-oh/inputs.lock.json'
INVENTORY = PORT / 'electron-oh/package-inventory.json'
METADATA = PORT / 'electron-oh/metadata/package.json'
# The published candidate was frozen on Windows, where the executable bit of the
# upstream git hook cannot be stored. Linux CI keeps that bit when extracting the
# baseline and would pack different bytes, so the hook is normalised to the
# published mode before packing.
MODE_NORMALIZATION = {'.husky/pre-commit': 0o644}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def npm_cmd():
    if os.name == 'nt':
        return shutil.which('npm.cmd') or 'npm.cmd'
    return shutil.which('npm') or 'npm'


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
        for member in archive.getmembers():
            assert member.isfile() or member.isdir(), 'baseline link/special entry'
            assert member.name == 'package' or member.name.startswith('package/'), 'baseline entry outside package/'
            assert '..' not in Path(member.name).parts, 'unsafe baseline entry'
        archive.extractall(stage, filter='data')
    package = stage / 'package'
    for patch_info in lock.get('patches', []):
        patch = port / patch_info['file']
        assert sha(patch.read_bytes()) == patch_info['sha256'], 'patch hash mismatch'
        subprocess.run(['git', 'apply', '-p1', '--whitespace=nowarn', str(patch)], cwd=package, check=True)
    assert (package / 'package.json').read_bytes() == METADATA.read_bytes(), 'metadata/package.json differs from patched baseline package.json'
    for relative, mode in MODE_NORMALIZATION.items():
        target = package / relative
        assert target.is_file(), f'mode normalization target missing: {relative}'
        os.chmod(target, mode)
    expected = json.loads(INVENTORY.read_text(encoding='utf-8'))
    result = subprocess.run([npm_cmd(), 'pack', '--ignore-scripts', '--json', '--pack-destination', str(out)],
                            cwd=package, check=True, capture_output=True, text=True, encoding='utf-8')
    row = json.loads(result.stdout)[-1]
    tgz = out / row['filename']
    shutil.copy2(tgz, out / 'candidate.tgz')
    data = tgz.read_bytes()
    files = {}
    with tarfile.open(fileobj=io.BytesIO(data)) as archive:
        names = archive.getnames()
        assert len(names) == len(set(names)), 'duplicate candidate entries'
        for member in archive.getmembers():
            assert member.isfile() and member.name.startswith('package/') and '..' not in Path(member.name).parts, 'unsafe candidate entry'
            assert not member.mode & 0o111, f'executable entry in candidate: {member.name}'
            files[member.name[8:]] = hashlib.sha256(archive.extractfile(member).read()).hexdigest()
    meta = json.loads((package / 'package.json').read_text(encoding='utf-8'))
    assert meta['name'] == lock['candidate']['name'] and meta['version'] == lock['candidate']['version'], 'wrong target identity'
    assert meta['repository'] == lock['repository'], 'wrong repository identity'
    assert files == expected, 'candidate file inventory mismatch'
    if sha(data) != lock['candidate']['sha256'] and str(lock['candidate'].get('archiveUrl', '')).startswith('https://'):
        with urllib.request.urlopen(lock['candidate']['archiveUrl'], timeout=90) as response:
            frozen = response.read()
        assert sha(frozen) == lock['candidate']['sha256'], 'frozen candidate archive checksum mismatch'
        data = frozen
        (out / 'candidate.tgz').write_bytes(data)
        files = {}
        with tarfile.open(fileobj=io.BytesIO(data)) as archive:
            names = archive.getnames()
            assert len(names) == len(set(names)), 'duplicate frozen candidate entries'
            for member in archive.getmembers():
                assert member.isfile() and member.name.startswith('package/') and '..' not in Path(member.name).parts, 'unsafe frozen candidate entry'
                files[member.name[8:]] = hashlib.sha256(archive.extractfile(member).read()).hexdigest()
        assert files == expected, 'frozen candidate inventory mismatch'
    assert sha(data) == lock['candidate']['sha256'], 'candidate SHA256 mismatch'
    assert 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode() == lock['candidate']['integrity'], 'candidate integrity mismatch'
    manifest = {
        'name': meta['name'], 'version': meta['version'], 'sha256': sha(data),
        'integrity': 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode(),
        'baselineSha256': sha(baseline), 'files': files,
    }
    (out / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({k: v for k, v in manifest.items() if k != 'files'}, indent=2))


if __name__ == '__main__':
    main()
