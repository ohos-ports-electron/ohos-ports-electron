#!/usr/bin/env python3
"""Bundle / lock contract checks for the native-keymap port (no network)."""
import argparse
import base64
import hashlib
import io
import json
import tarfile
from pathlib import Path, PurePosixPath

PORT = Path(__file__).resolve().parents[2]
PKG_FILES = ['index.js', 'index.d.ts', 'src', 'deps', 'binding.gyp', 'build/Release/keymapping.node',
             'electron-oh/keymapping.node', 'scripts/install.cjs', 'License.txt', 'ThirdPartyNotices.txt',
             'SECURITY.md', 'PoliCheckExclusions.xml']


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--bundle', type=Path, required=True)
    a = ap.parse_args()
    bundle = a.bundle.resolve()

    plan_channel = Path(__file__).resolve().parent.parent / 'tools' / 'release_channel.py'
    lock = json.loads((PORT / 'electron-oh/inputs.lock.json').read_text(encoding='utf-8'))
    manifest = json.loads((bundle / 'manifest.json').read_text(encoding='utf-8'))

    assert manifest['name'] == lock['candidate']['name']
    assert manifest['version'] == lock['candidate']['version']
    assert manifest['sha256'] == lock['candidate']['sha256'] == sha(bundle / 'candidate.tgz')

    data = (bundle / 'candidate.tgz').read_bytes()
    assert 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode() == lock['candidate']['integrity']

    files = {}
    with tarfile.open(fileobj=io.BytesIO(data)) as t:
        names = t.getnames()
        assert len(names) == len(set(names)), 'duplicate archive members'
        for m in t.getmembers():
            parts = PurePosixPath(m.name)
            assert parts.parts[0] == 'package' and '..' not in parts.parts, 'unsafe archive member'
            assert m.isfile() or m.isdir(), 'non file/dir member'
            if m.isfile():
                files['/'.join(parts.parts[1:])] = hashlib.sha256(t.extractfile(m).read()).hexdigest()

    inv = json.loads((PORT / 'electron-oh/package-inventory.json').read_text(encoding='utf-8'))
    assert files == inv['packageFiles'], 'inventory mismatch'
    meta = json.loads(data and tarfile.open(fileobj=io.BytesIO(data)).extractfile('package/package.json').read())
    assert meta['name'] == lock['candidate']['name']
    assert meta['repository'] == lock['repository']
    assert sorted(meta['scripts']) == ['install', 'test']
    assert sorted(meta['files']) == sorted(PKG_FILES)
    for rel, expected in lock['nativeAbi'].items():
        member = 'build/Release/keymapping.node' if rel == 'node' else 'electron-oh/keymapping.node'
        assert files.get(member) == expected, 'native ABI mismatch: ' + rel
    assert plan_channel.is_file(), 'release_channel.py missing from tools'
    print(json.dumps({'status': 'passed', 'phase': 'release-contract',
                      'sha256': manifest['sha256'], 'files': len(files)}, indent=2))


if __name__ == '__main__':
    main()
