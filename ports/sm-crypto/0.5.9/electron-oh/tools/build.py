#!/usr/bin/env python3
"""Build candidate bytes for @ohos-ports-electron/sm-crypto from the locked upstream tarball."""
import argparse
import base64
import hashlib
import io
import json
from pathlib import Path
import shutil
import tarfile
import urllib.request

PORT = Path(__file__).resolve().parents[2]
LOCK = PORT / 'electron-oh/inputs.lock.json'
INVENTORY = PORT / 'electron-oh/package-inventory.json'
METADATA = PORT / 'electron-oh/metadata/package.json'


def sha(data):
    return hashlib.sha256(data).hexdigest()


def delivery_files(stage):
    package = stage / 'package'
    files = {}
    for name in ('LICENCE_MIT', 'README.md', 'package.json'):
        files[name] = (package / name).read_bytes()
    for path in sorted((package / 'src').rglob('*')):
        if path.is_file():
            files[path.relative_to(package).as_posix()] = path.read_bytes()
    return files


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
        for member in archive.getmembers():
            if member.name in ('package/README.md', 'package/LICENCE_MIT') or member.name.startswith('package/src/'):
                archive.extract(member, stage, filter='data')
    shutil.copy2(METADATA, stage / 'package/package.json')
    files = delivery_files(stage)
    metadata = json.loads(files['package.json'].decode('utf-8'))
    assert metadata['name'] == lock['candidate']['name'], 'wrong target name'
    assert metadata['version'] == lock['candidate']['version'], 'wrong target version'
    expected = json.loads(INVENTORY.read_text(encoding='utf-8'))
    assert {name: sha(data) for name, data in files.items()} == expected, 'candidate file inventory mismatch'

    candidate = out / 'candidate.tgz'
    with tarfile.open(candidate, 'w:gz', format=tarfile.PAX_FORMAT) as archive:
        for name in sorted(files):
            data = files[name]
            info = tarfile.TarInfo('package/' + name)
            info.size = len(data)
            info.mode = 0o644
            info.mtime = 0
            info.uid = info.gid = 0
            info.uname = info.gname = ''
            archive.addfile(info, io.BytesIO(data))
    data = candidate.read_bytes()
    manifest = {
        'name': metadata['name'],
        'version': metadata['version'],
        'sha256': sha(data),
        'integrity': 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode(),
        'baselineSha256': sha(baseline),
        'files': expected,
    }
    (out / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    shutil.rmtree(stage, ignore_errors=True)
    print(json.dumps({k: v for k, v in manifest.items() if k != 'files'}, indent=2))


if __name__ == '__main__':
    main()
