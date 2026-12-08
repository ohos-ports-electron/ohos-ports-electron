#!/usr/bin/env python3
"""Verify a frozen sheetjs-npm-publisher build, run the host suite, and publish behind CI guards."""
import argparse
import base64
import hashlib
import io
import json
import os
import pathlib
import shutil
import subprocess
import tarfile
import tempfile
import urllib.error
import urllib.parse
import urllib.request

PORT = pathlib.Path(__file__).resolve().parents[2]
REGISTRY = 'https://registry.npmjs.org/'
REPO = 'ohos-ports-electron/ohos-ports-electron'
WORKFLOW = '.github/workflows/sheetjs-npm-publisher-electron-oh.yml'
NAME = '@ohos-ports-electron/sheetjs-npm-publisher'
VERSION = '1.0.0-electron-oh.0'
ROLES = ['node-24', 'electron34', 'electron37', 'electron40']


def sha(path):
    return hashlib.sha256(pathlib.Path(path).read_bytes()).hexdigest()


def read(path):
    return json.loads(pathlib.Path(path).read_text())


def require(value, message):
    if not value:
        raise ValueError(message)


def npm_run(argv, **kwargs):
    if os.name == 'nt':
        executable = shutil.which('npm') or 'npm.cmd'
        return subprocess.run(subprocess.list2cmdline([executable, *argv]), shell=True, **kwargs)
    return subprocess.run(['npm', *argv], **kwargs)


def recipe_hashes():
    ignored = {'__pycache__', 'node_modules', '.local', '.build', 'dist'}
    return {f.relative_to(PORT).as_posix(): sha(f) for f in sorted(PORT.rglob('*'))
            if f.is_file() and not any(part in ignored for part in f.relative_to(PORT).parts)}


def verify(bundle, evidence=True):
    bundle = pathlib.Path(bundle)
    lock = read(PORT / 'electron-oh' / 'inputs.lock.json')
    manifest = read(bundle / 'manifest.json')
    require(manifest['name'] == NAME and manifest['version'] == VERSION, 'wrong candidate identity')
    data = (bundle / 'candidate.tgz').read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    require(digest == lock['candidate']['sha256'] == manifest['sha256'], 'candidate SHA256 mismatch')
    integrity = 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode()
    require(integrity == lock['candidate']['integrity'] == manifest['integrity'], 'integrity mismatch')
    with tarfile.open(fileobj=io.BytesIO(data)) as archive:
        names = archive.getnames()
        require(len(names) == len(set(names)), 'duplicate archive members')
        files = {}
        for member in archive.getmembers():
            require(member.isfile() and member.name.startswith('package/') and '..' not in pathlib.PurePosixPath(member.name).parts, 'unsafe archive')
            files[member.name[8:]] = hashlib.sha256(archive.extractfile(member).read()).hexdigest()
        require(files == manifest['files'] == read(PORT / 'electron-oh' / 'package-inventory.json'), 'package inventory mismatch')
        meta = json.loads(archive.extractfile('package/package.json').read())
        require(meta['repository'] == lock['repository'], 'wrong repository identity')
        require(not any(k in meta.get('scripts', {}) for k in ('preinstall', 'install', 'postinstall')), 'unexpected lifecycle script')
    if (bundle / 'recipe-hashes.json').exists():
        require(read(bundle / 'recipe-hashes.json') == recipe_hashes(), 'artifact recipe differs from current checkout')
    if evidence:
        release = read(PORT / 'electron-oh' / 'release-evidence.json')
        require(release['status'] == 'ready', 'device evidence blocked')
        require(release['candidateSha256'] == manifest['sha256'], 'evidence candidate mismatch')
        require(set(release['targets']) == set(ROLES), 'incomplete device matrix')
        for role in ROLES:
            require(release['targets'][role]['candidate']['status'] == 'passed', 'candidate device phase failed: ' + role)
    print('Verified frozen bytes, current recipe and four-target device evidence')
    return manifest


def host(bundle):
    manifest = verify(bundle)
    bundle = pathlib.Path(bundle).resolve()
    with tempfile.TemporaryDirectory(prefix='sjp-host-') as directory:
        root = pathlib.Path(directory)
        (root / 'package.json').write_text(json.dumps({'private': True, 'name': 'sjp-host-regression', 'version': '1.0.0',
                                                       'dependencies': {NAME: str(bundle / 'candidate.tgz')}}))
        (root / 'suite.cjs').write_bytes((PORT / 'electron-oh' / 'tests' / 'suite.cjs').read_bytes())
        for name in ('stub_driver.mjs',):
            (root / name).write_bytes((PORT / 'electron-oh' / 'tests' / name).read_bytes())
        (root / 'fixtures').mkdir()
        for item in (PORT / 'electron-oh' / 'tests' / 'fixtures').iterdir():
            (root / 'fixtures' / item.name).write_bytes(item.read_bytes())
        config = {'phase': 'candidate', 'targetId': 'host-' + subprocess.check_output(['node', '--version'], text=True).strip(),
                  'packageName': NAME, 'packageVersion': VERSION, 'packageSha256': manifest['sha256']}
        (root / 'config.json').write_text(json.dumps(config))
        (root / 'run.cjs').write_text("require('./suite.cjs').run(require('./config.json'), require('path').join(__dirname,'results')).then(r=>{if(r.status!=='passed')process.exitCode=1}).catch(e=>{console.error(e);process.exitCode=1})")
        npm_run(['install', '--no-audit', '--no-fund', '--registry=' + REGISTRY], cwd=root, check=True)
        subprocess.run(['node', 'run.cjs'], cwd=root, check=True)


def guard():
    require(os.environ.get('ENABLE_ELECTRON_OH_PUBLISH') == '1', 'publication disabled')
    for key, value in {'GITHUB_REPOSITORY': REPO, 'GITHUB_EVENT_NAME': 'push', 'GITHUB_REF': 'refs/heads/main',
                       'GITHUB_ENVIRONMENT': 'npm-publish', 'GITHUB_WORKFLOW_REF': REPO + '/' + WORKFLOW + '@refs/heads/main'}.items():
        require(os.environ.get(key) == value, 'untrusted publication context: ' + key)


def registry_get(path):
    request = urllib.request.Request(REGISTRY + path, headers={'Accept': 'application/json'})
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            return json.loads(response.read())
    except urllib.error.HTTPError as error:
        if error.code == 404:
            return None
        raise


def publish(bundle):
    guard()
    bundle = pathlib.Path(bundle)
    manifest = verify(bundle)
    lock = read(PORT / 'electron-oh' / 'inputs.lock.json')
    existing = registry_get(urllib.parse.quote(NAME, safe='') + '/' + urllib.parse.quote(VERSION, safe=''))
    if existing:
        require(existing['dist']['integrity'] == lock['candidate']['integrity'] == manifest['integrity'],
                'same version already exists with different bytes; refusing to overwrite')
        print('Already published with the same bytes; skipping upload')
    else:
        npm_run(['publish', str(bundle / 'candidate.tgz'), '--tag', 'beta', '--access', 'public', '--ignore-scripts'], check=True)
    tags = registry_get('-/package/' + urllib.parse.quote(NAME, safe='') + '/dist-tags') or {}
    for tag in ('latest', 'beta'):
        if tags.get(tag) != VERSION:
            npm_run(['dist-tag', 'add', NAME + '@' + VERSION, tag], check=True)
    observed = registry_get('-/package/' + urllib.parse.quote(NAME, safe='') + '/dist-tags') or {}
    require(observed.get('latest') == VERSION and observed.get('beta') == VERSION,
            'latest/beta tags do not point at the target version')
    print('Verified latest and beta tags point at ' + VERSION)


def bind(bundle):
    bundle = pathlib.Path(bundle)
    (bundle / 'recipe-hashes.json').write_text(json.dumps(recipe_hashes(), indent=2) + '\n')
    commit = os.environ.get('GITHUB_SHA') or subprocess.check_output(['git', '-C', str(PORT), 'rev-parse', 'HEAD'], text=True).strip()
    (bundle / 'build-identity.json').write_text(json.dumps({'commit': commit, 'name': NAME, 'version': VERSION}, indent=2) + '\n')
    print('Bound current recipe and commit ' + commit)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('command', choices=['bind', 'verify', 'host', 'publish'])
    parser.add_argument('--bundle', required=True)
    args = parser.parse_args()
    try:
        if args.command == 'bind':
            bind(args.bundle)
        elif args.command == 'verify':
            verify(args.bundle)
        elif args.command == 'host':
            host(args.bundle)
        else:
            publish(args.bundle)
        return 0
    except (ValueError, KeyError, TypeError, OSError) as error:
        print(json.dumps({'status': 'failed', 'error': str(error)}, ensure_ascii=False))
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
