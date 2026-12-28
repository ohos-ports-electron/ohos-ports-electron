#!/usr/bin/env python3
"""Rebuild @ohos-ports-electron/ping from the locked upstream npm tarball.

Two package patches: (1) map openharmony+ohos to the Linux platform family,
(2) npm identity/metadata. Deterministic archive; falls back to the locked
candidate archiveUrl when the local zlib emits different gzip bytes.
"""
import argparse
import base64
import gzip
import hashlib
import io
import json
import os
import shutil
import subprocess
import tarfile
import tempfile
import time
import urllib.request
from pathlib import Path

PORT = Path(__file__).resolve().parents[2]
E = PORT / 'electron-oh'
LOCK = json.loads((E / 'inputs.lock.json').read_text(encoding='utf-8'))


def sha(data):
    return hashlib.sha256(data).hexdigest()


def fetch(url, integrity):
    last = None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=60) as response:
                data = response.read()
            algorithm, digest = integrity.split('-', 1)
            assert base64.b64encode(hashlib.new(algorithm, data).digest()).decode() == digest, 'integrity mismatch: ' + url
            return data
        except (OSError, TimeoutError) as error:
            last = error
            if attempt == 2:
                raise
            time.sleep(attempt + 1)
    raise last


def unpack(data, dest):
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as archive:
        seen = set()
        for member in archive:
            name = member.name.rstrip('/')
            assert name not in seen and (name == 'package' or name.startswith('package/')), 'unsafe registry archive: ' + name
            seen.add(name)
            parts = Path(name).parts
            assert '..' not in parts and not name.startswith('/') and (member.isfile() or member.isdir()), 'unsafe registry archive: ' + name
            if member.isdir():
                continue
            target = dest / '/'.join(parts[1:])
            target.parent.mkdir(parents=True, exist_ok=True)
            with archive.extractfile(member) as stream:
                target.write_bytes(stream.read())


def apply(root, items):
    for item in items:
        patch_file = PORT / item['path']
        assert sha(patch_file.read_bytes()) == item['sha256'], 'patch hash mismatch: ' + item['path']
        applied = False
        tool = shutil.which('patch')
        if tool:
            applied = subprocess.run([tool, '--batch', '--fuzz=0', '--no-backup-if-mismatch', '-p1', '-i', str(patch_file)],
                                     cwd=root).returncode == 0
        if not applied:
            subprocess.run(['git', 'apply', '--whitespace=nowarn', str(patch_file)], cwd=root, check=True)


def archive(root):
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode='w', format=tarfile.PAX_FORMAT) as archive_file:
        for rel, expected in sorted(LOCK['packageFiles'].items()):
            data = (root / rel).read_bytes()
            assert sha(data) == expected, 'generated file mismatch: ' + rel
            info = tarfile.TarInfo('package/' + rel)
            info.size = len(data)
            info.mode = 0o644
            info.mtime = 0
            info.uid = info.gid = 0
            info.uname = info.gname = ''
            archive_file.addfile(info, io.BytesIO(data))
    out = io.BytesIO()
    with gzip.GzipFile(filename='', mode='wb', fileobj=out, mtime=0, compresslevel=9) as gz:
        gz.write(buffer.getvalue())
    return out.getvalue()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--archive', type=Path, help='optional pre-downloaded baseline tgz (verified by integrity/SHA256)')
    args = parser.parse_args()
    if args.archive:
        blob = args.archive.read_bytes()
        algorithm, digest = LOCK['baseline']['integrity'].split('-', 1)
        assert base64.b64encode(hashlib.new(algorithm, blob).digest()).decode() == digest, 'baseline archive integrity mismatch'
    else:
        blob = fetch(LOCK['baseline']['url'], LOCK['baseline']['integrity'])
    assert sha(blob) == LOCK['baseline']['sha256'], 'baseline SHA256 mismatch'
    with tempfile.TemporaryDirectory(prefix='gsof-system-token-port-') as temp:
        root = Path(temp) / 'package'
        root.mkdir()
        unpack(blob, root)
        apply(root, LOCK['packagePatches'])
        result = archive(root)
        if sha(result) != LOCK['candidate']['sha256']:
            archive_url = LOCK['candidate'].get('archiveUrl')
            assert archive_url, 'frozen candidate mismatch and no archiveUrl fallback is locked'
            fallback = fetch(archive_url, LOCK['candidate']['integrity'])
            assert sha(fallback) == LOCK['candidate']['sha256'], 'archived candidate SHA256 mismatch'
            with tarfile.open(fileobj=io.BytesIO(fallback), mode='r:gz') as archived:
                members = archived.getmembers()
                names = [member.name for member in members]
                assert len(names) == len(set(names)), 'duplicate archived candidate members'
                files = {}
                for member in members:
                    assert member.isfile() and member.name.startswith('package/') and '..' not in Path(member.name).parts, 'unsafe archived candidate member'
                    with archived.extractfile(member) as stream:
                        files[member.name[len('package/'):]] = sha(stream.read())
                assert files == LOCK['packageFiles'], 'archived candidate inventory mismatch'
            result = fallback
        assert sha(result) == LOCK['candidate']['sha256'], 'frozen candidate mismatch'
        args.output.mkdir(parents=True, exist_ok=True)
        (args.output / 'candidate.tgz').write_bytes(result)
        manifest = {
            'name': LOCK['candidate']['name'],
            'version': LOCK['candidate']['version'],
            'baselineSha256': sha(blob),
            'sha256': sha(result),
            'integrity': 'sha512-' + base64.b64encode(hashlib.sha512(result).digest()).decode(),
            'files': LOCK['packageFiles'],
        }
        (args.output / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
        print(json.dumps({k: v for k, v in manifest.items() if k != 'files'}, indent=2))


if __name__ == '__main__':
    main()
