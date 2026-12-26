#!/usr/bin/env python3
"""Verify a frozen @ohos-ports-electron/gsof-system-token bundle and publish/verify npm beta state."""
import argparse
import base64
import hashlib
import io
import json
import os
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

PORT = Path(__file__).resolve().parents[2]
LOCK = PORT / 'electron-oh/inputs.lock.json'
INVENTORY = PORT / 'electron-oh/package-inventory.json'
EVIDENCE = PORT / 'electron-oh/release-evidence.json'
CHANNEL = PORT / 'electron-oh/tools/release_channel.py'
sys.path.insert(0, str(Path(__file__).resolve().parent))
import release_channel as channel

NAME = '@ohos-ports-electron/gsof-system-token'
VERSION = '0.2.6-electron-oh.0'
REPO = 'ohos-ports-electron/ohos-ports-electron'
WORKFLOW = 'gsof-system-token-electron-oh.yml'
REGISTRY = 'https://registry.npmjs.org/'
CATALOG = 'https://ohos-ports-electron.github.io/ohos-ports-electron/data/packages.jsonl'
POLICY = channel.resolve_policy(NAME, VERSION, None)
ROLES = ['node-24', 'electron34', 'electron37', 'electron40']


def sha(data):
    return hashlib.sha256(data).hexdigest()


def read(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def get(url, attempts=1, delay=5):
    last = None
    for attempt in range(attempts):
        try:
            with urllib.request.urlopen(url, timeout=60) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return None
            raise
        except (urllib.error.URLError, TimeoutError, OSError) as error:
            last = error
            if attempt + 1 == attempts:
                raise
            time.sleep(delay)
    raise last


def verify_bundle(bundle):
    bundle = Path(bundle)
    lock = read(LOCK)
    channel.check_config(lock, POLICY)
    assert lock['candidate']['name'] == NAME and lock['candidate']['version'] == VERSION, 'wrong candidate identity in lock'
    assert lock['distTag'] == 'beta' and lock['requiredDistTags'] == ['latest', 'beta'], 'active beta channel required'
    manifest = read(bundle / 'manifest.json')
    assert manifest['name'] == NAME and manifest['version'] == VERSION, 'wrong candidate identity'
    assert manifest['baselineSha256'] == lock['baseline']['sha256'], 'baseline mismatch'
    assert manifest['files'] == read(INVENTORY), 'candidate file inventory mismatch'
    data = (bundle / 'candidate.tgz').read_bytes()
    assert manifest['sha256'] == sha(data) == lock['candidate']['sha256'], 'candidate SHA256 mismatch'
    integrity = 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode()
    assert manifest['integrity'] == integrity == lock['candidate']['integrity'], 'candidate integrity mismatch'
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as archive:
        members = archive.getmembers()
        names = [member.name for member in members]
        assert len(names) == len(set(names)), 'duplicate candidate entries'
        assert all(member.isfile() and member.name.startswith('package/') and '..' not in Path(member.name).parts for member in members), 'unsafe candidate archive'
        meta = json.load(archive.extractfile('package/package.json'))
    assert meta['name'] == NAME and meta['version'] == VERSION, 'wrong package identity'
    assert meta['repository'] == lock['repository'], 'wrong repository identity'
    assert not any(script in meta.get('scripts', {}) for script in ('preinstall', 'install', 'postinstall')), 'unexpected lifecycle script'
    evidence = read(EVIDENCE)
    assert evidence['status'] == 'ready' and evidence['candidateSha256'] == lock['candidate']['sha256'], 'device evidence mismatch'
    assert set(evidence['targets']) == set(ROLES), 'incomplete device matrix'
    for target in evidence['targets'].values():
        assert target['candidate'] == 'passed', 'device target not passed'
    print('Candidate build, inventory, beta channel and four-target evidence are consistent.')


def guard(env=None):
    env = env or os.environ
    expected = {
        'ENABLE_ELECTRON_OH_PUBLISH': '1',
        'GITHUB_REPOSITORY': REPO,
        'GITHUB_EVENT_NAME': 'push',
        'GITHUB_REF': 'refs/heads/main',
        'GITHUB_ENVIRONMENT': 'npm-publish',
        'GITHUB_WORKFLOW_REF': f'{REPO}/.github/workflows/{WORKFLOW}@refs/heads/main',
    }
    for key, value in expected.items():
        assert env.get(key) == value, 'untrusted publication context: ' + key


def catalog_row():
    found = None
    last = None
    for attempt in range(12):
        try:
            raw = get(CATALOG, attempts=3, delay=5)
            if raw is not None:
                for line in raw.decode('utf-8').splitlines():
                    line = line.strip()
                    if not line:
                        continue
                    row = json.loads(line)
                    if row.get('name') == NAME:
                        found = row
                        break
        except (urllib.error.URLError, TimeoutError, OSError) as error:
            last = error
        if found is not None:
            return found
        if attempt < 11:
            time.sleep(10)
    if last is not None:
        raise last
    raise AssertionError('website catalog has no row for the package yet')


def verify_published(expect_tags=True):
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
    if not expect_tags:
        return
    found = catalog_row()
    with tempfile.TemporaryDirectory(prefix='gsof-system-token-release-') as temp:
        temp = Path(temp)
        registry_file = temp / 'registry.json'
        catalog_file = temp / 'catalog.json'
        registry_file.write_text(json.dumps(registry), encoding='utf-8')
        catalog_file.write_text(json.dumps(found), encoding='utf-8')
        subprocess.run([sys.executable, str(CHANNEL), 'verify', '--package', NAME, '--version', VERSION,
                        '--config', str(LOCK), '--registry-document', str(registry_file),
                        '--catalog-document', str(catalog_file)], check=True)
    print('Registry bytes, latest/beta tags and website catalog are consistent.')


def oidc_write_tag(tag):
    guard()
    channel.check_tag_write(tag, VERSION, POLICY)
    url = os.environ.get('ACTIONS_ID_TOKEN_REQUEST_URL')
    credential = os.environ.get('ACTIONS_ID_TOKEN_REQUEST_TOKEN')
    assert url and credential and urllib.parse.urlsplit(url).scheme == 'https', 'GitHub OIDC request identity missing'
    parts = urllib.parse.urlsplit(url)
    query = [(k, v) for k, v in urllib.parse.parse_qsl(parts.query, keep_blank_values=True) if k != 'audience']
    query.append(('audience', 'npm:registry.npmjs.org'))
    request = urllib.request.Request(urllib.parse.urlunsplit(parts._replace(query=urllib.parse.urlencode(query))),
                                     headers={'Authorization': 'Bearer ' + credential, 'Accept': 'application/json'})
    with urllib.request.urlopen(request, timeout=45) as response:
        identity = json.load(response)
    assert isinstance(identity.get('value'), str) and identity['value'], 'GitHub OIDC token response missing'
    exchange = REGISTRY + '-/npm/v1/oidc/token/exchange/package/' + urllib.parse.quote(NAME, safe='')
    request = urllib.request.Request(exchange, method='POST',
                                     headers={'Authorization': 'Bearer ' + identity['value'], 'Accept': 'application/json'})
    with urllib.request.urlopen(request, timeout=45) as response:
        exchanged = json.load(response)
    assert isinstance(exchanged.get('token'), str) and exchanged['token'], 'npm OIDC token response missing'
    channel.check_tag_write(tag, VERSION, POLICY)
    endpoint = REGISTRY + '-/package/' + urllib.parse.quote(NAME, safe='') + '/dist-tags/' + tag
    request = urllib.request.Request(endpoint, data=json.dumps(VERSION).encode(), method='PUT',
                                     headers={'Authorization': 'Bearer ' + exchanged['token'], 'Content-Type': 'application/json'})
    with urllib.request.urlopen(request, timeout=45) as response:
        assert 200 <= response.status < 300, 'npm rejected OIDC dist-tag write'


def ensure_tags():
    doc = get(REGISTRY + urllib.parse.quote(NAME, safe=''))
    assert doc is not None, 'package metadata is not visible'
    package = json.loads(doc)
    missing = [tag for tag in POLICY.required_tags if package.get('dist-tags', {}).get(tag) != VERSION]
    for tag in missing:
        oidc_write_tag(tag)
    for attempt in range(20):
        package = json.loads(get(REGISTRY + urllib.parse.quote(NAME, safe='')))
        if all(package.get('dist-tags', {}).get(tag) == VERSION for tag in POLICY.required_tags):
            channel.check_registry(package, POLICY)
            return
        time.sleep(10)
    raise AssertionError('required dist-tags did not converge to latest and beta')


def publish_bundle(bundle):
    verify_bundle(bundle)
    guard()
    sha_env = os.environ.get('GITHUB_SHA')
    if sha_env:
        head = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=PORT, text=True).strip()
        assert sha_env == head, 'publish checkout SHA mismatch'
    doc = get(REGISTRY + urllib.parse.quote(NAME, safe=''))
    lock = read(LOCK)
    if doc is None:
        argv = ['npm', 'publish', str(Path(bundle) / 'candidate.tgz'), '--tag', 'beta', '--access', 'public', '--provenance', '--ignore-scripts']
        subprocess.run([sys.executable, str(CHANNEL), 'run-publish', '--package', NAME, '--version', VERSION,
                        '--config', str(LOCK), '--', *argv], check=True)
        for attempt in range(40):
            doc = get(REGISTRY + urllib.parse.quote(NAME, safe=''))
            if doc is not None:
                break
            time.sleep(15)
        assert doc is not None, 'published package not visible after bounded wait'
    package = json.loads(doc)
    entry = package.get('versions', {}).get(VERSION)
    if entry is not None:
        assert entry['dist']['integrity'] == lock['candidate']['integrity'], 'version exists with different bytes'
    else:
        raise AssertionError('target version missing from registry metadata')
    tarball = get(entry['dist']['tarball'], attempts=20, delay=15)
    assert tarball is not None and sha(tarball) == lock['candidate']['sha256'], 'registry tarball differs from frozen candidate'
    ensure_tags()
    verify_published(expect_tags=True)


def main():
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest='command', required=True)
    v = sub.add_parser('verify')
    v.add_argument('--bundle', type=Path, required=True)
    p = sub.add_parser('publish')
    p.add_argument('--bundle', type=Path, required=True)
    args = parser.parse_args()
    if args.command == 'verify':
        verify_bundle(args.bundle)
    else:
        publish_bundle(args.bundle)


if __name__ == '__main__':
    main()
