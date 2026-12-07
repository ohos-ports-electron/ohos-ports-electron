#!/usr/bin/env python3
"""Verify a frozen electron-builder build, run the host regression, and publish behind CI guards."""
import argparse
import base64
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import shutil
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
WORKFLOW = '.github/workflows/electron-builder-electron-oh.yml'
NAME = '@ohos-ports-electron/electron-builder'
VERSION = '27.0.0-alpha.15-electron-oh.0'
ROLES = ['node', 'electron37', 'electron40']
DIST_TAG = 'beta'
REQUIRED_TAGS = ['latest', 'beta']
PATCHED = 'node_modules/app-builder-lib/dist/core.js'


def sha(p): return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def read(p): return json.loads(Path(p).read_text(encoding='utf-8'))


def require(value, message):
    if not value:
        raise ValueError(message)


def npm_cmd():
    if os.name == 'nt':
        return shutil.which('npm.cmd') or 'npm'
    return 'npm'


def channel(action, *args):
    """Run the shared release-channel checker of the port with the port identity."""
    tool = PORT / 'electron-oh/tools/release_channel.py'
    return [sys.executable, str(tool), action, '--package', NAME, '--version', VERSION, *args]


def channel_api():
    spec = importlib.util.spec_from_file_location('release_channel', PORT / 'electron-oh/tools/release_channel.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def get(url):
    try:
        with urllib.request.urlopen(url, timeout=60) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise


def metadata():
    raw = get(REGISTRY + urllib.parse.quote(NAME, safe='') + '/' + VERSION)
    return json.loads(raw) if raw else None


def published_bytes(url, attempts=40):
    for attempt in range(attempts):
        raw = get(url)
        if raw is not None:
            return raw
        if attempt + 1 < attempts:
            print('Waiting for published tarball visibility', attempt + 1, flush=True)
            time.sleep(15)
    raise ValueError('version metadata is visible but the npm tarball is still processing after bounded observation')


def recipe_hashes():
    return {f.relative_to(PORT).as_posix(): sha(f) for f in sorted(PORT.rglob('*'))
            if f.is_file() and '__pycache__' not in f.relative_to(PORT).parts}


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
            require(m.isfile() and (m.name == 'package' or m.name.startswith('package/')) and '..' not in Path(m.name).parts, 'unsafe archive')
        files = {m.name[8:]: hashlib.sha256(t.extractfile(m).read()).hexdigest() for m in t.getmembers() if m.isfile()}
        meta = json.load(t.extractfile('package/package.json'))
        patched = t.extractfile('package/' + PATCHED).read().decode('utf-8')
        license_text = t.extractfile('package/LICENSE').read()
        readme = t.extractfile('package/README.md').read()
    require(files == manifest['files'] == read(PORT / 'electron-oh/package-inventory.json')['packageFiles'], 'package inventory mismatch')
    require(meta['repository'] == lock['repository'], 'wrong repository identity')
    require(meta['engines']['node'] == '>=22.12.0', 'upstream engine floor changed')
    require(not any(k in meta.get('scripts', {}) for k in ['preinstall', 'install', 'postinstall']), 'unexpected lifecycle script')
    require('case "openharmony":' in patched and 'case "ohos":' in patched and 'case Platform.LINUX.nodeName:' in patched, 'B-01 platform mapping missing')
    require(license_text.startswith(b'Copyright (c)') or b'MIT License' in license_text, 'upstream LICENSE missing')
    require(readme == (PORT / 'electron-oh/PACKAGE_README.md').read_bytes(), 'package README differs from the recipe')
    if (bundle / 'recipe-hashes.json').exists():
        require(read(bundle / 'recipe-hashes.json') == recipe_hashes(), 'artifact recipe differs from current checkout')
    if (bundle / 'build-identity.json').exists() and os.environ.get('GITHUB_SHA'):
        require(read(bundle / 'build-identity.json')['commit'] == os.environ['GITHUB_SHA'], 'artifact from another commit')
    if evidence:
        rel = read(PORT / 'electron-oh/release-evidence.json')
        require(rel['status'] == 'ready', 'device evidence blocked')
        require(rel['candidateSha256'] == manifest['sha256'], 'evidence candidate mismatch')
        require(set(rel['targets']) == set(ROLES), 'incomplete device matrix')
        archive = rel['archive']
        raw = get(archive['url'])
        require(raw is not None, 'evidence archive missing')
        require(hashlib.sha256(raw).hexdigest() == archive['sha256'], 'evidence archive SHA256 mismatch')
        with tarfile.open(fileobj=io.BytesIO(raw)) as t:
            members = t.getnames()
            require(len(members) == len(set(members)), 'duplicate evidence member')
            for role in ROLES:
                member = 'reports/candidate/%s/report.json' % role
                report = json.load(t.extractfile(member))
                summary = rel['targets'][role]['candidate']
                require(report['status'] == 'passed' and report.get('execution') == 'device', 'device phase failed: ' + role)
                require(report['packageSha256'] == manifest['sha256'], 'device report bound to other bytes: ' + role)
                runs = report['runs']
                require(len(runs) >= 2 and len({r['pid'] for r in runs}) >= 2 and len({r['runId'] for r in runs}) >= 2, 'missing cold starts: ' + role)
                for r in runs:
                    require(r['packageSha256'] == manifest['sha256'] and r['pass'] == r['total'] == r['expectedTotal'] and r['fail'] == 0, 'incomplete assertions: ' + role)
                    require(len(r['results']) == r['total'] and all(c['status'] == 'passed' for c in r['results']), 'assertions not passed: ' + role)
                require(summary['reportSha256'] == hashlib.sha256(t.extractfile(member).read()).hexdigest(), 'report differs from checked release evidence: ' + role)
    print('Verified frozen bytes, current recipe and three-target candidate device evidence')
    return manifest


def host(bundle):
    """Host install + functional regression on the same tgz (not a HarmonyOS device run)."""
    manifest = verify(bundle)
    with tempfile.TemporaryDirectory(prefix='electron-builder-host-') as d:
        root = Path(d)
        (root / 'package.json').write_text(json.dumps({
            'private': True, 'name': 'electron-builder-host-regression', 'version': '1.0.0',
            'dependencies': {NAME: str((bundle / 'candidate.tgz').resolve())}}))
        subprocess.run([npm_cmd(), 'install', '--no-audit', '--no-fund', '--ignore-scripts', '--registry=' + REGISTRY], cwd=root, check=True)
        installed = root / 'node_modules' / NAME
        meta = json.loads((installed / 'package.json').read_text(encoding='utf-8'))
        require(meta['name'] == NAME and meta['version'] == VERSION, 'wrong installed identity')
        require(sha(installed / PATCHED) == manifest['files'][PATCHED], 'installed patched file differs from the frozen candidate')
        require((installed / 'LICENSE').is_file() and (installed / 'README.md').is_file(), 'installed package lacks LICENSE/README')
        (root / 'suite.cjs').write_bytes((PORT / 'electron-oh/tests/host-suite.cjs').read_bytes())
        (root / 'config.json').write_text(json.dumps({
            'packageName': NAME, 'packageVersion': VERSION, 'packageSha256': manifest['sha256'], 'node': process_node()}))
        subprocess.run(['node', 'suite.cjs', 'config.json'], cwd=root, check=True)
    print('Host install + functional regression passed on node ' + process_node())


def process_node():
    return subprocess.check_output(['node', '--version'], text=True).strip()


def guard(env=None):
    env = env or os.environ
    require(env.get('ENABLE_ELECTRON_OH_PUBLISH') == '1', 'publication disabled')
    expected = {
        'GITHUB_REPOSITORY': REPO,
        'GITHUB_EVENT_NAME': 'push',
        'GITHUB_REF': 'refs/heads/main',
        'GITHUB_ENVIRONMENT': 'npm-publish',
        'GITHUB_WORKFLOW_REF': REPO + '/' + WORKFLOW + '@refs/heads/main',
    }
    for k, v in expected.items():
        require(env.get(k) == v, 'untrusted publication context: ' + k)


def publish(bundle):
    guard()
    manifest = verify(bundle)
    api = channel_api()
    policy = api.resolve_policy(NAME, VERSION)
    lock_path = str(PORT / 'electron-oh/inputs.lock.json')
    subprocess.run(channel('check', '--config', lock_path), check=True)
    current = metadata()
    uploaded = False
    if current:
        require(current['dist']['integrity'] == manifest['integrity'], 'version exists with other bytes')
        print('already-published; continue byte and tag verification')
    else:
        subprocess.run(channel('run-publish', '--config', lock_path, '--',
                               npm_cmd(), 'publish', str(bundle / 'candidate.tgz'),
                               '--tag', DIST_TAG, '--access', 'public', '--ignore-scripts'), check=True)
        uploaded = True
        for attempt in range(40):
            current = metadata()
            if current:
                break
            print('Waiting for registry processing', attempt + 1, flush=True)
            time.sleep(15)
        require(current is not None, 'published package not visible after ten minutes')
    require(current['dist']['integrity'] == manifest['integrity'], 'registry integrity mismatch')
    raw = published_bytes(current['dist']['tarball'])
    require(hashlib.sha256(raw).hexdigest() == manifest['sha256'], 'registry tarball changed frozen bytes')
    package = json.loads(get(REGISTRY + urllib.parse.quote(NAME, safe='')))
    for tag in REQUIRED_TAGS:
        value = package['dist-tags'].get(tag)
        require(value in (None, VERSION), 'tag points to another release; refusing automatic rollback: ' + tag)
    # npm publish --tag beta only writes beta; the channel requires latest and beta on the same version.
    for tag in REQUIRED_TAGS:
        api.check_tag_write(tag, VERSION, policy)
        subprocess.run([npm_cmd(), 'dist-tag', 'add', NAME + '@' + VERSION, tag], check=True)
    for attempt in range(12):
        package = json.loads(get(REGISTRY + urllib.parse.quote(NAME, safe='')))
        try:
            api.check_registry(package, policy)
            break
        except ValueError:
            if attempt == 11:
                raise
            print('Waiting for dist-tag visibility', attempt + 1, flush=True)
            time.sleep(10)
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
