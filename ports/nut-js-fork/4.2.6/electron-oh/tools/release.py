#!/usr/bin/env python3
"""Verify a frozen nut-js-fork build, run host install/identity regression, and publish behind CI guards."""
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
REGISTRY = 'https://registry.npmjs.org/'
REPO = 'ohos-ports-electron/ohos-ports-electron'
WORKFLOW = '.github/workflows/nut-js-fork-electron-oh.yml'
NAME = '@ohos-ports-electron/nut-js-fork'
VERSION = '4.2.6-electron-oh.0'
BASELINE_SHA = 'd7c7bfc56abb75e3a5491c97e92b584e156029ea39c44791521ae5f606530cfc'
ROLES = ['node', 'electron34', 'electron37', 'electron40']
DIST_TAG = 'beta'
REQUIRED_TAGS = ['latest', 'beta']


def sha(p): return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def read(p): return json.loads(Path(p).read_text())


def require(value, message):
    if not value:
        raise ValueError(message)


def npm_cmd():
    import shutil
    if os.name == 'nt':
        return shutil.which('npm.cmd') or 'npm'
    return 'npm'


def get(url):
    try:
        with urllib.request.urlopen(url, timeout=45) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise


def metadata():
    raw = get(REGISTRY + urllib.parse.quote(NAME, safe='') + '/' + VERSION)
    return json.loads(raw) if raw else None


def recipe_hashes():
    skip = {'__pycache__', 'node_modules', '.local', '.build', 'dist', 'host-results.json'}
    return {f.relative_to(PORT).as_posix(): sha(f) for f in sorted(PORT.rglob('*'))
            if f.is_file() and not any(s in f.relative_to(PORT).parts for s in skip)}


def verify(bundle, evidence=True):
    lock = read(PORT / 'electron-oh/inputs.lock.json')
    manifest = read(bundle / 'manifest.json')
    require(manifest['name'] == NAME and manifest['version'] == VERSION, 'wrong candidate identity')
    require(sha(bundle / 'candidate.tgz') == lock['candidate']['sha256'] == manifest['sha256'], 'candidate SHA256 mismatch')
    data = (bundle / 'candidate.tgz').read_bytes()
    require('sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode() == lock['candidate']['integrity'] == manifest['integrity'], 'integrity mismatch')
    with tarfile.open(fileobj=io.BytesIO(data)) as t:
        names = t.getnames()
        require(len(names) == len(set(names)), 'duplicate archive members')
        for m in t.getmembers():
            require(m.name == 'package' or m.name.startswith('package/'), 'unsafe archive: ' + m.name)
            require('..' not in Path(m.name).parts and not Path(m.name).is_absolute(), 'unsafe path: ' + m.name)
            require(m.isfile() or m.isdir(), 'non-file/dir member')
        files = {m.name[8:]: hashlib.sha256(t.extractfile(m).read()).hexdigest() for m in t.getmembers() if m.isfile()}
        require(files == manifest['files'] == read(PORT / 'electron-oh/package-inventory.json')['packageFiles'], 'package inventory mismatch')
        meta = json.load(t.extractfile('package/package.json'))
        require(meta['repository'] == lock['repository'], 'wrong repository identity')
        require(not any(k in meta.get('scripts', {}) for k in ['preinstall', 'install', 'postinstall']), 'unexpected lifecycle script')
        for host in ['node', 'electron-oh']:
            require(files.get('node_modules/@nut-tree-fork/libnut-ohos/native/%s/libnut_ohos.node' % host), 'missing native ABI: ' + host)
    if (bundle / 'recipe-hashes.json').exists():
        require(read(bundle / 'recipe-hashes.json') == recipe_hashes(), 'artifact recipe differs from current checkout')
    if (bundle / 'build-identity.json').exists() and os.environ.get('GITHUB_SHA'):
        require(read(bundle / 'build-identity.json')['commit'] == os.environ['GITHUB_SHA'], 'artifact from another commit')
    if evidence:
        rel = read(PORT / 'electron-oh/release-evidence.json')
        require(rel['status'] == 'ready', 'device evidence blocked')
        require(rel['candidateSha256'] == manifest['sha256'], 'evidence candidate mismatch')
        require(set(rel['targets']) == set(ROLES), 'incomplete device matrix')
        for role in ROLES:
            cand = rel['targets'][role]['candidate']
            require(cand['status'] == 'passed' and cand['packageSha256'] == manifest['sha256'], 'candidate device evidence failed: ' + role)
            require(cand.get('coldStarts', 0) >= 2, 'missing cold starts: ' + role)
    print('Verified frozen bytes, current recipe and four-target candidate device evidence')
    return manifest


def host(bundle):
    """Host install + identity regression. The OHOS native .node cannot dlopen on a
    Linux/Windows CI host, so this verifies normal install into node_modules, the
    installed package identity, the bundled closure presence and the JS entry
    resolution without executing the native backend (which is device-verified)."""
    manifest = verify(bundle)
    with tempfile.TemporaryDirectory(prefix='nut-js-fork-host-') as d:
        root = Path(d)
        (root / 'package.json').write_text(json.dumps({
            'private': True, 'name': 'nut-js-fork-host-regression', 'version': '1.0.0',
            'dependencies': {NAME: str((bundle / 'candidate.tgz').resolve())}
        }))
        subprocess.run([npm_cmd(), 'install', '--no-audit', '--no-fund', '--registry=' + REGISTRY], cwd=root, check=True)
        installed = root / 'node_modules' / NAME
        require(installed.is_dir(), 'package not installed')
        meta = json.loads((installed / 'package.json').read_text())
        require(meta['name'] == NAME and meta['version'] == VERSION, 'wrong installed identity')
        # JS main entry resolves and exports the public surface (no native execution).
        check = ('const p=require.resolve(%r);'
                 'const src=require("fs").readFileSync(p,"utf8");'
                 'console.log(JSON.stringify({main:p, len:src.length}));' % NAME)
        out = subprocess.run(['node', '-e', check], cwd=root, capture_output=True, text=True)
        if out.returncode != 0:
            raise RuntimeError('host resolve check failed: ' + out.stdout + out.stderr)
        ident = json.loads(out.stdout.strip())
        require(ident['len'] > 0, 'empty main entry')
        for host in ['node', 'electron-oh']:
            native = installed / 'node_modules/@nut-tree-fork/libnut-ohos/native' / host / 'libnut_ohos.node'
            require(native.is_file() and hashlib.sha256(native.read_bytes()).hexdigest() == read(PORT / 'electron-oh/inputs.lock.json')['nativeAbi'][host], 'installed native ABI mismatch: ' + host)
        print('Host install + identity regression passed: ' + ident['main'])


def guard(env=None):
    env = env or os.environ
    require(env.get('ENABLE_ELECTRON_OH_PUBLISH') == '1', 'publication disabled')
    expected = {
        'GITHUB_REPOSITORY': REPO,
        'GITHUB_EVENT_NAME': 'push',
        'GITHUB_REF': 'refs/heads/main',
        'GITHUB_ENVIRONMENT': 'npm-publish',
        'GITHUB_WORKFLOW_REF': REPO + '/' + WORKFLOW + '@refs/heads/main'
    }
    for k, v in expected.items():
        require(env.get(k) == v, 'untrusted publication context: ' + k)


def publish(bundle):
    guard()
    manifest = verify(bundle)
    current = metadata()
    uploaded = False
    channel = PORT / 'electron-oh/tools/release_channel.py'
    if current:
        require(current['dist']['integrity'] == manifest['integrity'], 'version exists with other bytes')
        print('already-published; continue byte and tag verification')
    else:
        subprocess.run([sys.executable, str(channel), 'run-publish', '--package', NAME, '--version', VERSION,
                        '--config', str(PORT / 'electron-oh/inputs.lock.json'), '--',
                        npm_cmd(), 'publish', str(bundle / 'candidate.tgz'), '--tag', DIST_TAG,
                        '--access', 'public', '--ignore-scripts'], check=True)
        uploaded = True
        for attempt in range(40):
            current = metadata()
            if current:
                break
            print('Waiting for registry processing', attempt + 1, flush=True)
            time.sleep(15)
        require(current is not None, 'published package not visible')
    raw = get(current['dist']['tarball'])
    require(raw is not None and hashlib.sha256(raw).hexdigest() == manifest['sha256'], 'registry tarball changed frozen bytes')
    # npm publish --tag beta only writes beta; the @ohos-ports-electron channel
    # requires latest and beta on the same frozen version.
    for tag in REQUIRED_TAGS:
        subprocess.run([sys.executable, str(channel), 'check', '--package', NAME, '--version', VERSION,
                        '--config', str(PORT / 'electron-oh/inputs.lock.json')], check=True)
        subprocess.run([npm_cmd(), 'dist-tag', 'add', NAME + '@' + VERSION, tag], check=True)
    package = json.loads(get(REGISTRY + urllib.parse.quote(NAME, safe='')))
    for tag in REQUIRED_TAGS:
        require(package['dist-tags'].get(tag) == VERSION, 'required dist-tag not on target version: ' + tag)
    print(json.dumps({'uploaded': uploaded, 'registrySha256': hashlib.sha256(raw).hexdigest(),
                      'distTags': {t: package['dist-tags'].get(t) for t in REQUIRED_TAGS}}, indent=2))


def main():
    p = argparse.ArgumentParser()
    p.add_argument('action', choices=['verify', 'host', 'bind', 'publish'])
    p.add_argument('--bundle', type=Path, required=True)
    a = p.parse_args()
    bundle = a.bundle.resolve()
    if a.action == 'bind':
        (bundle / 'recipe-hashes.json').write_text(json.dumps(recipe_hashes(), indent=2) + '\n')
        try:
            commit = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=PORT, text=True).strip()
        except subprocess.CalledProcessError:
            commit = None
        (bundle / 'build-identity.json').write_text(json.dumps({'commit': commit, 'recipeSha256': sha(bundle / 'recipe-hashes.json')}, indent=2) + '\n')
    elif a.action == 'verify':
        verify(bundle)
    elif a.action == 'host':
        host(bundle)
    else:
        publish(bundle)


if __name__ == '__main__':
    main()
