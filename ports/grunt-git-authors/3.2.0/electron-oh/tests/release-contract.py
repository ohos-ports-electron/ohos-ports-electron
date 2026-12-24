#!/usr/bin/env python3
"""Channel and publication guard rejection checks; no network or device execution."""
import contextlib
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
import unittest.mock

TOOLS = Path(__file__).resolve().parents[1] / 'tools'
sys.path.insert(0, str(TOOLS))
import release_channel as channel
import release

NAME = '@ohos-ports-electron/grunt-git-authors'
VERSION = '3.2.0-electron-oh.0'
CONFIG = {'packageName': NAME, 'version': VERSION, 'distTag': 'beta', 'requiredDistTags': ['latest', 'beta']}
ARGV = ['npm', 'publish', '/abs/candidate.tgz', '--tag', 'beta', '--access', 'public', '--ignore-scripts']


class Contract(unittest.TestCase):
    def test_locked_inputs_channel_matches_default_policy(self):
        policy = channel.resolve_policy(NAME, VERSION)
        lock = json.loads((TOOLS.parent / 'inputs.lock.json').read_text(encoding='utf-8'))
        channel.check_config(lock, policy)
        channel.check_config(CONFIG, policy)

    def test_mismatched_channel_and_publish_argv_are_rejected(self):
        policy = channel.resolve_policy(NAME, VERSION)
        bad = {**CONFIG, 'distTag': 'next', 'requiredDistTags': ['latest', 'next']}
        with self.assertRaises(ValueError):
            channel.check_config(bad, policy)
        for argv in (
            ['npm', 'publish', '/abs/candidate.tgz'],
            ['npm', 'publish', '/abs/candidate.tgz', '--tag', 'next'],
            ['npm', 'publish', '/abs/candidate.tgz', '--tag', 'beta', '--tag=beta'],
            ['npm', 'publish', '/abs/candidate.tgz', '--tag', 'beta', '--userconfig=x'],
        ):
            with self.subTest(argv=argv), self.assertRaises(ValueError):
                channel.check_publish_command(argv, policy)
        channel.check_publish_command(ARGV, policy)

    def test_tag_write_outside_policy_is_rejected(self):
        policy = channel.resolve_policy(NAME, VERSION)
        channel.check_tag_write('latest', VERSION, policy)
        channel.check_tag_write('beta', VERSION, policy)
        for tag, version in (('electron-oh', VERSION), ('latest', '2.0.0')):
            with self.subTest(tag=tag, version=version), self.assertRaises(ValueError):
                channel.check_tag_write(tag, version, policy)

    def test_already_published_without_beta_or_catalog_mismatch_fails_verification(self):
        policy = channel.resolve_policy(NAME, VERSION)
        registry = {'name': NAME, 'versions': {VERSION: {}}, 'dist-tags': {'latest': VERSION}}
        with self.assertRaises(ValueError):
            channel.check_registry(registry, policy)
        registry['dist-tags']['beta'] = VERSION
        channel.check_registry(registry, policy)
        catalog = {'name': NAME, 'dist_tags': dict(registry['dist-tags']), 'beta_version': VERSION}
        channel.check_catalog(catalog, policy)
        for bad in ({**catalog, 'beta_version': '0.0.0'}, {**catalog, 'beta_version': None}, {**catalog, 'dist_tags': {'latest': VERSION}}):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                channel.check_catalog(bad, policy)

    def test_publication_guard_rejects_untrusted_context(self):
        good = {
            'ENABLE_ELECTRON_OH_PUBLISH': '1', 'GITHUB_REPOSITORY': release.REPO,
            'GITHUB_EVENT_NAME': 'push', 'GITHUB_REF': 'refs/heads/main',
            'GITHUB_ENVIRONMENT': 'npm-publish',
            'GITHUB_WORKFLOW_REF': release.REPO + '/' + release.WORKFLOW + '@refs/heads/main',
        }
        release.guard(good)
        for key, value in (
            ('ENABLE_ELECTRON_OH_PUBLISH', '0'), ('GITHUB_EVENT_NAME', 'pull_request'),
            ('GITHUB_REF', 'refs/heads/topic'), ('GITHUB_ENVIRONMENT', 'other'),
            ('GITHUB_REPOSITORY', 'fork/repo'), ('GITHUB_WORKFLOW_REF', release.REPO + '/other.yml@refs/heads/main'),
        ):
            env = dict(good); env[key] = value
            with self.subTest(key=key, value=value), self.assertRaises(AssertionError):
                release.guard(env)

    def test_channel_cli_check_and_verify_are_data_driven(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            config = root / 'config.json'; config.write_text(json.dumps(CONFIG), encoding='utf-8')
            registry = {'name': NAME, 'dist-tags': {'latest': VERSION, 'beta': VERSION}}
            reg = root / 'registry.json'; reg.write_text(json.dumps(registry), encoding='utf-8')
            cat = root / 'catalog.json'; cat.write_text(json.dumps({'name': NAME, 'dist_tags': registry['dist-tags'], 'beta_version': VERSION}), encoding='utf-8')
            for args, status in (
                (['check', '--package', NAME, '--version', VERSION, '--config', str(config)], 'passed'),
                (['verify', '--package', NAME, '--version', VERSION, '--config', str(config), '--registry-document', str(reg), '--catalog-document', str(cat)], 'passed'),
            ):
                with unittest.mock.patch.object(sys, 'argv', ['release_channel.py', *args]), contextlib.redirect_stdout(io.StringIO()) as out:
                    self.assertEqual(channel.main(), 0)
                    self.assertEqual(json.loads(out.getvalue())['status'], status)
            registry['dist-tags'].pop('beta')
            reg.write_text(json.dumps(registry), encoding='utf-8')
            args = ['verify', '--package', NAME, '--version', VERSION, '--config', str(config), '--registry-document', str(reg), '--catalog-document', str(cat)]
            with unittest.mock.patch.object(sys, 'argv', ['release_channel.py', *args]), contextlib.redirect_stdout(io.StringIO()) as out:
                self.assertEqual(channel.main(), 1)
                self.assertEqual(json.loads(out.getvalue())['status'], 'failed')


if __name__ == '__main__':
    unittest.main()
