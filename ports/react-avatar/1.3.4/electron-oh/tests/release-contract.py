from pathlib import Path
import sys, json
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
import release as r

def rejected(fn):
    try:
        fn()
    except ValueError:
        return
    raise AssertionError('unsafe input accepted')

valid = {
    'ENABLE_ELECTRON_OH_PUBLISH': '1',
    'GITHUB_REPOSITORY': r.REPO,
    'GITHUB_EVENT_NAME': 'push',
    'GITHUB_REF': 'refs/heads/main',
    'GITHUB_ENVIRONMENT': 'npm-publish',
    'GITHUB_WORKFLOW_REF': r.REPO + '/' + r.WORKFLOW + '@refs/heads/main',
}
r.guard(valid)
for key in valid:
    rejected(lambda: r.guard({**valid, key: 'untrusted'}))

lock = r.read(r.PORT / 'electron-oh/inputs.lock.json')
r.channel.check_config(lock, r.POLICY)
rejected(lambda: r.channel.check_config({**lock, 'distTag': 'electron-oh'}, r.POLICY))
rejected(lambda: r.channel.check_publish_command(['npm', 'publish', 'candidate.tgz', '--tag', 'electron-oh'], r.POLICY))
rejected(lambda: r.channel.check_tag_write('electron-oh', r.VERSION, r.POLICY))
rejected(lambda: r.channel.check_registry({'name': r.NAME, 'dist-tags': {'latest': r.VERSION}}, r.POLICY))
rejected(lambda: r.check_existing_tag('9.9.9', lock))
print('Trusted main guards and explicit beta channel contract passed')

# Fail closed on inaccessible registry metadata; only a real HTTP 404 means absent.
from unittest.mock import patch
import urllib.error
for status in [401, 403, 429, 500]:
    with patch.object(r.urllib.request, 'urlopen', side_effect=urllib.error.HTTPError('https://registry.npmjs.org', status, 'failure', {}, None)):
        try:
            r.get('https://registry.npmjs.org')
        except urllib.error.HTTPError:
            pass
        else:
            raise AssertionError('HTTP error treated as absent')
with patch.object(r.urllib.request, 'urlopen', side_effect=urllib.error.HTTPError('https://registry.npmjs.org', 404, 'missing', {}, None)):
    assert r.get('https://registry.npmjs.org') is None

for opts in [[], ['--tag', 'electron-oh'], ['--tag', 'beta', '--tag=beta']]:
    with patch.object(r.channel.subprocess, 'run') as process:
        rejected(lambda: r.channel.checked_publish(['npm', 'publish', 'candidate.tgz', *opts], [lock], r.POLICY))
        process.assert_not_called()

rejected(lambda: r.channel.check_catalog({'name': r.NAME, 'dist_tags': {'latest': r.VERSION, 'beta': r.VERSION}, 'electron_oh_version': r.VERSION}, r.POLICY))
print('Registry errors, beta channel, missing/duplicate tags and catalog guards passed')
