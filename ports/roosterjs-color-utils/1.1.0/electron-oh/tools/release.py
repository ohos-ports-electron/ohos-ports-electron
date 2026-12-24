#!/usr/bin/env python3
"""Verify a frozen roosterjs-color-utils candidate build and confirm the published registry/site state on main."""
import argparse, base64, hashlib, io, json, os, tarfile, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path
PORT = Path(__file__).resolve().parents[2]
LOCK = PORT / 'electron-oh/inputs.lock.json'
INVENTORY = PORT / 'electron-oh/package-inventory.json'
EVIDENCE = PORT / 'electron-oh/release-evidence.json'
NAME = '@ohos-ports-electron/roosterjs-color-utils'
VERSION = '1.1.0-electron-oh.0'
REPO = 'ohos-ports-electron/ohos-ports-electron'
WORKFLOW = '.github/workflows/roosterjs-color-utils-electron-oh.yml'
REGISTRY = 'https://registry.npmjs.org/'
CATALOG = 'https://ohos-ports-electron.github.io/ohos-ports-electron/data/packages.jsonl'
def sha(b): return hashlib.sha256(b).hexdigest()
def read(p): return json.loads(Path(p).read_text(encoding='utf-8'))
def get(url, attempts=1, delay=5):
    for i in range(attempts):
        try:
            with urllib.request.urlopen(url, timeout=60) as r: return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            raise
        except urllib.error.URLError:
            if i + 1 == attempts: raise
            time.sleep(delay)
    return None
def verify_bundle(bundle):
    bundle = Path(bundle); lock = read(LOCK); manifest = read(bundle / 'manifest.json')
    assert manifest['name'] == NAME and manifest['version'] == VERSION, 'wrong candidate identity'
    assert manifest['baselineSha256'] == lock['baseline']['sha256'], 'baseline mismatch'
    assert manifest['files'] == read(INVENTORY), 'candidate file inventory mismatch'
    data = (bundle / 'candidate.tgz').read_bytes()
    assert manifest['sha256'] == sha(data), 'candidate SHA256 mismatch'
    assert manifest['integrity'] == 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode()
    with tarfile.open(fileobj=io.BytesIO(data)) as t: meta = json.load(t.extractfile('package/package.json'))
    assert meta['name'] == NAME and meta['version'] == VERSION, 'wrong package identity'
    assert meta['repository']['url'] == 'git+https://github.com/ohos-ports-electron/ohos-ports-electron.git'
    assert meta['repository']['directory'] == 'ports/roosterjs-color-utils/1.1.0'
    evidence = read(EVIDENCE)
    assert evidence['status'] == 'ready' and evidence['candidateSha256'] == lock['candidate']['sha256'], 'device evidence mismatch'
    assert set(evidence['targets']) == {'node-24', 'electron34', 'electron37', 'electron40'}, 'incomplete device matrix'
    for target in evidence['targets'].values(): assert target['candidate'] == 'passed', 'device target not passed'
    print('Candidate build, inventory and four-target evidence are consistent.')
def guard(env=None):
    env = env or os.environ
    expected = {'ENABLE_ELECTRON_OH_PUBLISH': '1', 'GITHUB_REPOSITORY': REPO, 'GITHUB_EVENT_NAME': 'push', 'GITHUB_REF': 'refs/heads/main', 'GITHUB_ENVIRONMENT': 'npm-publish', 'GITHUB_WORKFLOW_REF': f'{REPO}/{WORKFLOW}@refs/heads/main'}
    for k, v in expected.items(): assert env.get(k) == v, 'untrusted publication context: ' + k
def verify_published():
    lock = read(LOCK); doc = get(REGISTRY + urllib.parse.quote(NAME, safe=''))
    assert doc is not None, 'package is not published yet; merge only after the manual npm publish'
    registry = json.loads(doc); candidate = registry['versions'].get(VERSION)
    assert candidate is not None, 'target version is not published yet'
    tarball = get(candidate['dist']['tarball'], attempts=20, delay=15)
    assert tarball is not None, 'published tarball is not visible yet'
    assert sha(tarball) == lock['candidate']['sha256'], 'published bytes differ from the frozen candidate'
    assert 'sha512-' + base64.b64encode(hashlib.sha512(tarball).digest()).decode() == lock['candidate']['integrity'], 'published integrity mismatch'
    tags = registry.get('dist-tags', {})
    for tag in lock['requiredDistTags']: assert tags.get(tag) == VERSION, f'dist-tag {tag} does not point at {VERSION}'
    raw = get(CATALOG, attempts=10, delay=10)
    if raw is not None:
        found = None
        for line in raw.decode('utf-8').splitlines():
            line = line.strip()
            if not line: continue
            row = json.loads(line)
            if row.get('name') == NAME: found = row; break
        assert found is not None, 'website catalog has no row for the package yet'
        assert found.get('beta_version') == VERSION, 'website beta_version does not match the published version'
    print('Registry bytes, latest/beta tags and website catalog are consistent.')
def main():
    parser = argparse.ArgumentParser(); sub = parser.add_subparsers(dest='command', required=True)
    v = sub.add_parser('verify'); v.add_argument('--bundle', type=Path, required=True)
    p = sub.add_parser('publish'); p.add_argument('--bundle', type=Path)
    args = parser.parse_args()
    if args.command == 'verify': verify_bundle(args.bundle)
    else:
        if args.bundle: verify_bundle(args.bundle)
        guard(); verify_published()
if __name__ == '__main__': main()
