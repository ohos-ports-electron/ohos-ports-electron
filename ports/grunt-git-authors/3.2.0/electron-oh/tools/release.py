#!/usr/bin/env python3
"""Verify a frozen @ohos-ports-electron/grunt-git-authors bundle and the published registry/site state."""
import argparse
import base64
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

PORT = Path(__file__).resolve().parents[2]
LOCK = PORT / 'electron-oh/inputs.lock.json'
INVENTORY = PORT / 'electron-oh/package-inventory.json'
EVIDENCE = PORT / 'electron-oh/release-evidence.json'
CHANNEL = PORT / 'electron-oh/tools/release_channel.py'
NAME = '@ohos-ports-electron/grunt-git-authors'
VERSION = '3.2.0-electron-oh.0'
REPO = 'ohos-ports-electron/ohos-ports-electron'
WORKFLOW = '.github/workflows/grunt-git-authors-electron-oh.yml'
REGISTRY = 'https://registry.npmjs.org/'
CATALOG = 'https://ohos-ports-electron.github.io/ohos-ports-electron/data/packages.jsonl'


def sha(data):
    return hashlib.sha256(data).hexdigest()


def read(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def get(url, attempts=1, delay=5):
    for i in range(attempts):
        try:
            with urllib.request.urlopen(url, timeout=60) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return None
            raise
        except urllib.error.URLError:
            if i + 1 == attempts:
                raise
            time.sleep(delay)
    return None


def verify_bundle(bundle):
    bundle = Path(bundle)
    lock = read(LOCK)
    manifest = read(bundle / 'manifest.json')
    assert manifest['name'] == NAME and manifest['version'] == VERSION, 'wrong candidate identity'
    assert manifest['baselineSha256'] == lock['baseline']['sha256'], 'baseline mismatch'
    assert manifest['files'] == read(INVENTORY), 'candidate file inventory mismatch'
    data = (bundle / 'candidate.tgz').read_bytes()
    assert manifest['sha256'] == sha(data) == lock['candidate']['sha256'], 'candidate SHA256 mismatch'
    assert manifest['integrity'] == 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode() == lock['candidate']['integrity']
    with tarfile.open(fileobj=io.BytesIO(data)) as archive:
        names = archive.getnames()
        assert len(names) == len(set(names)), 'duplicate candidate entries'
        meta = json.load(archive.extractfile('package/package.json'))
    assert meta['name'] == NAME and meta['version'] == VERSION, 'wrong package identity'
    assert meta['repository'] == lock['repository'], 'wrong repository identity'
    evidence = read(EVIDENCE)
    assert evidence['status'] == 'ready' and evidence['candidateSha256'] == candidate_sha(lock), 'device evidence mismatch'
    assert set(evidence['targets']) == {'node-24', 'electron34', 'electron37', 'electron40'}, 'incomplete device matrix'
    for target in evidence['targets'].values():
        assert target['candidate'] == 'passed', 'device target not passed'
    print('Candidate build, inventory and four-target evidence are consistent.')


def candidate_sha(lock):
    return lock['candidate']['sha256']


def guard(env=None):
    env = env or os.environ
    expected = {
        'ENABLE_ELECTRON_OH_PUBLISH': '1',
        'GITHUB_REPOSITORY': REPO,
        'GITHUB_EVENT_NAME': 'push',
        'GITHUB_REF': 'refs/heads/main',
        'GITHUB_ENVIRONMENT': 'npm-publish',
        'GITHUB_WORKFLOW_REF': f'{REPO}/{WORKFLOW}@refs/heads/main',
    }
    for key, value in expected.items():
        assert env.get(key) == value, 'untrusted publication context: ' + key


def verify_published():
    lock = read(LOCK)
    doc = get(REGISTRY + urllib.parse.quote(NAME, safe=''))
    assert doc is not None, 'package is not published yet; manual npm publish must happen before merge'
    registry = json.loads(doc)
    candidate = registry.get('versions', {}).get(VERSION)
    assert candidate is not None, 'target version is not published yet'
    tarball = get(candidate['dist']['tarball'], attempts=20, delay=15)
    assert tarball is not None, 'published tarball is not visible yet'
    assert sha(tarball) == lock['candidate']['sha256'], 'published bytes differ from the frozen candidate'
    assert 'sha512-' + base64.b64encode(hashlib.sha512(tarball).digest()).decode() == lock['candidate']['integrity'], 'published integrity mismatch'
    raw = get(CATALOG, attempts=10, delay=10)
    assert raw is not None, 'website catalog is not reachable'
    found = None
    for line in raw.decode('utf-8').splitlines():
        line = line.strip()
        if not line:
            continue
        row = json.loads(line)
        if row.get('name') == NAME:
            found = row
            break
    assert found is not None, 'website catalog has no row for the package yet'
    with tempfile.TemporaryDirectory(prefix='grunt-git-authors-release-') as temp:
        temp = Path(temp)
        registry_file = temp / 'registry.json'
        catalog_file = temp / 'catalog.json'
        registry_file.write_text(json.dumps(registry), encoding='utf-8')
        catalog_file.write_text(json.dumps(found), encoding='utf-8')
        subprocess.run([sys.executable, str(CHANNEL), 'verify', '--package', NAME, '--version', VERSION,
                        '--config', str(LOCK), '--registry-document', str(registry_file),
                        '--catalog-document', str(catalog_file)], check=True)
    print('Registry bytes, latest/beta tags and website catalog are consistent.')


def main():
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest='command', required=True)
    v = sub.add_parser('verify')
    v.add_argument('--bundle', type=Path, required=True)
    p = sub.add_parser('publish')
    p.add_argument('--bundle', type=Path)
    args = parser.parse_args()
    if args.command == 'verify':
        verify_bundle(args.bundle)
    else:
        if args.bundle:
            verify_bundle(args.bundle)
        guard()
        verify_published()


if __name__ == '__main__':
    main()
