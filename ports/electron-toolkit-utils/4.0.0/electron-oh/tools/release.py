#!/usr/bin/env python3
import argparse, base64, hashlib, io, json, os, tarfile, urllib.error, urllib.parse, urllib.request
from pathlib import Path
PORT = Path(__file__).resolve().parents[2]
LOCK = PORT / 'electron-oh/inputs.lock.json'
INV = PORT / 'electron-oh/package-inventory.json'
NAME = '@ohos-ports-electron/electron-toolkit-utils'; VERSION = '4.0.0-electron-oh.0'; REGISTRY = 'https://registry.npmjs.org/'
def sha(b): return hashlib.sha256(b).hexdigest()
def read(p): return json.loads(Path(p).read_text(encoding='utf-8'))
def get(url):
    try:
        with urllib.request.urlopen(url, timeout=60) as r: return r.read()
    except urllib.error.HTTPError as e:
        if e.code == 404: return None
        raise
def verify(bundle):
    lock = read(LOCK); manifest = read(bundle / 'manifest.json')
    assert manifest['name'] == NAME and manifest['version'] == VERSION
    assert manifest['files'] == read(INV)
    data = (bundle / 'candidate.tgz').read_bytes(); assert manifest['sha256'] == sha(data)
    assert manifest['integrity'] == 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode()
    with tarfile.open(fileobj=io.BytesIO(data)) as t:
        meta = json.load(t.extractfile('package/package.json'))
    assert meta['name'] == NAME and meta['version'] == VERSION
    print('candidate bytes and inventory consistent')
def guard(env=None):
    env = env or os.environ
    for k, v in {'ENABLE_ELECTRON_OH_PUBLISH': '1', 'GITHUB_REPOSITORY': 'ohos-ports-electron/ohos-ports-electron', 'GITHUB_EVENT_NAME': 'push', 'GITHUB_REF': 'refs/heads/main', 'GITHUB_ENVIRONMENT': 'npm-publish'}.items():
        assert env.get(k) == v, 'untrusted publication context: ' + k
def publish():
    lock = read(LOCK); doc = get(REGISTRY + urllib.parse.quote(NAME, safe=''))
    assert doc is not None, 'package not published yet'
    registry = json.loads(doc); cand = registry['versions'].get(VERSION); assert cand is not None, 'version not published'
    tgz = get(cand['dist']['tarball']); assert tgz is not None
    assert sha(tgz) == lock['candidate']['sha256']
    assert 'sha512-' + base64.b64encode(hashlib.sha512(tgz).digest()).decode() == lock['candidate']['integrity']
    tags = registry.get('dist-tags', {})
    for tag in lock['requiredDistTags']: assert tags.get(tag) == VERSION, f'tag {tag} mismatch'
    print('published bytes and latest/beta tags consistent')
def main():
    p = argparse.ArgumentParser(); s = p.add_subparsers(dest='cmd', required=True)
    v = s.add_parser('verify'); v.add_argument('--bundle', type=Path, required=True)
    q = s.add_parser('publish'); q.add_argument('--bundle', type=Path)
    a = p.parse_args()
    if a.cmd == 'verify': verify(a.bundle)
    else: guard(); publish()
if __name__ == '__main__': main()
