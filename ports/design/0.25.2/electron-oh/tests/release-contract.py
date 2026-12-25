#!/usr/bin/env python3
"""Publication guard and beta channel contract checks; no network or device execution."""
from pathlib import Path
import json
import sys
from unittest.mock import patch
import urllib.error

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
import release as r

NAME = r.NAME
VERSION = r.VERSION
CONFIG = {'packageName': NAME, 'version': VERSION, 'distTag': 'beta', 'requiredDistTags': ['latest', 'beta']}


def rejected(fn):
    try:
        fn()
    except (ValueError, AssertionError):
        return
    raise AssertionError('unsafe input accepted')


policy = r.channel.resolve_policy(NAME, VERSION)
lock = r.read(r.LOCK)
r.channel.check_config(lock, policy)
r.channel.check_config(CONFIG, policy)
assert lock['candidate']['name'] == NAME and lock['candidate']['version'] == VERSION
rejected(lambda: r.channel.check_config({**CONFIG, 'distTag': 'electron-oh'}, policy))
rejected(lambda: r.channel.check_config({**CONFIG, 'requiredDistTags': ['latest']}, policy))
rejected(lambda: r.channel.check_publish_command(['npm', 'publish', 'candidate.tgz', '--tag', 'electron-oh'], policy))
for argv in (
    ['npm', 'publish', 'candidate.tgz'],
    ['npm', 'publish', 'candidate.tgz', '--tag', 'beta', '--tag=beta'],
    ['npm', 'publish', 'candidate.tgz', '--tag', 'beta', '--userconfig=x'],
    ['npm', 'apply', 'candidate.tgz', '--tag', 'beta'],
):
    rejected(lambda argv=argv: r.channel.check_publish_command(argv, policy))
r.channel.check_publish_command(['npm', 'publish', 'candidate.tgz', '--tag', 'beta', '--access', 'public', '--provenance', '--ignore-scripts'], policy)
for tag, version in (('electron-oh', VERSION), ('latest', '9.9.9')):
    rejected(lambda tag=tag, version=version: r.channel.check_tag_write(tag, version, policy))
rejected(lambda: r.channel.check_registry({'name': NAME, 'dist-tags': {'latest': VERSION}}, policy))
rejected(lambda: r.channel.check_catalog({'name': NAME, 'dist_tags': {'latest': VERSION, 'beta': VERSION}, 'beta_version': '0.0.0'}, policy))

valid = {
    'ENABLE_ELECTRON_OH_PUBLISH': '1',
    'GITHUB_REPOSITORY': r.REPO,
    'GITHUB_EVENT_NAME': 'push',
    'GITHUB_REF': 'refs/heads/main',
    'GITHUB_ENVIRONMENT': 'npm-publish',
    'GITHUB_WORKFLOW_REF': r.REPO + '/.github/workflows/' + r.WORKFLOW + '@refs/heads/main',
}
r.guard(valid)
for key in valid:
    rejected(lambda key=key: r.guard({**valid, key: 'untrusted'}))
for status in (401, 403, 429, 500):
    with patch.object(r.urllib.request, 'urlopen', side_effect=urllib.error.HTTPError('https://registry.npmjs.org', status, 'failure', {}, None)):
        try:
            r.get('https://registry.npmjs.org')
        except urllib.error.HTTPError:
            pass
        else:
            raise AssertionError('HTTP error treated as absent')
with patch.object(r.urllib.request, 'urlopen', side_effect=urllib.error.HTTPError('https://registry.npmjs.org', 404, 'missing', {}, None)):
    assert r.get('https://registry.npmjs.org') is None
print('Publication guard, beta channel, argv, registry/catalog and fail-closed checks passed')
