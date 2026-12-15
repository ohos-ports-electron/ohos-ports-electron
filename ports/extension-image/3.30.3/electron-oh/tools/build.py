#!/usr/bin/env python3
"""Build deterministic npm bytes for @ohos-ports-electron/tiptap-pm.

The upstream @tiptap/pm 3.30.3 package is re-packed with the scoped identity and
the frozen metadata (dependency ranges) used by the device evidence. No source or
dist file changes.
"""
import argparse
import base64
import hashlib
import io
import json
from pathlib import Path
import shutil
import subprocess
import tarfile
import urllib.request


def sha(data):
    return hashlib.sha256(data).hexdigest()


def build(port, out, archive=None):
    lock = json.loads((port / 'electron-oh/inputs.lock.json').read_text(encoding='utf-8'))
    if out.exists():
        raise RuntimeError(f'Output already exists: {out}')
    out.mkdir(parents=True)
    data = Path(archive).read_bytes() if archive else urllib.request.urlopen(lock['baseline']['url'], timeout=60).read()
    assert sha(data) == lock['baseline']['sha256'], 'baseline SHA256 mismatch'
    assert 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode() == lock['baseline']['integrity']
    (out / 'baseline.tgz').write_bytes(data)
    with tarfile.open(fileobj=io.BytesIO(data)) as archive_file:
        names = archive_file.getnames()
        assert len(names) == len(set(names))
        assert all(name.startswith('package/') and '..' not in Path(name).parts for name in names)
        assert all(member.isfile() or member.isdir() for member in archive_file.getmembers())
        archive_file.extractall(out / 'staging', filter='data')
    stage = out / 'staging/package'
    frozen = port / 'electron-oh/dist-frozen'
    if frozen.is_dir():
        dist_dir = stage / 'dist'
        if dist_dir.exists():
            shutil.rmtree(dist_dir)
        shutil.copytree(frozen, dist_dir)
    src_frozen = port / 'electron-oh/src-frozen'
    if src_frozen.is_dir():
        src_dir = stage / 'src'
        if src_dir.exists():
            shutil.rmtree(src_dir)
        shutil.copytree(src_frozen, src_dir)
    shutil.copyfile(port / 'electron-oh/metadata/package.json', stage / 'package.json')
    metadata = json.loads((stage / 'package.json').read_text(encoding='utf-8'))
    assert metadata['name'] == lock['candidate']['name']
    assert metadata['version'] == lock['candidate']['version']
    assert not any(key in (metadata.get('scripts') or {}) for key in ('preinstall', 'install', 'postinstall'))
    packer = port / 'electron-oh/tools/pack-candidate.cjs'
    result = subprocess.run(['node', str(packer), str(stage), str(out / 'candidate.tgz')],
                            check=True, capture_output=True, text=True, encoding='utf-8')
    packed = json.loads(result.stdout)
    assert packed['sha256'] == lock['candidate']['sha256'], 'candidate SHA256 mismatch'
    assert packed['integrity'] == lock['candidate']['integrity'], 'candidate integrity mismatch'
    manifest = {
        'name': metadata['name'], 'version': metadata['version'], 'sha256': packed['sha256'],
        'integrity': packed['integrity'], 'files': packed['inventory'], 'baselineSha256': sha(data),
    }
    (out / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({key: value for key, value in manifest.items() if key != 'files'}, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--archive', type=Path, default=None)
    args = parser.parse_args()
    build(args.port.resolve(), args.output.resolve(), args.archive)
