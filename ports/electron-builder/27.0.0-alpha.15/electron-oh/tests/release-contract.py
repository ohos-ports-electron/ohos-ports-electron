#!/usr/bin/env python3
"""Synthetic rejection checks for the publication controls of this port; not device evidence."""
import base64
import contextlib
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import sys
import tarfile
import tempfile
import unittest
from unittest.mock import patch
import urllib.error

TOOLS = Path(__file__).resolve().parents[1] / 'tools'


def load(name, file):
    spec = importlib.util.spec_from_file_location(name, TOOLS / file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


channel = load('electron_builder_release_channel', 'release_channel.py')
release = load('electron_builder_release', 'release.py')


def tar_gz(members):
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode='w:gz') as tar:
        for name, data in members.items():
            info = tarfile.TarInfo(name)
            info.size = len(data)
            tar.addfile(info, io.BytesIO(data))
    return buffer.getvalue()


def registry_root(tags):
    return json.dumps({'name': release.NAME, 'dist-tags': tags}).encode()


class PublicationContract(unittest.TestCase):
    def context(self):
        return {'ENABLE_ELECTRON_OH_PUBLISH': '1', 'GITHUB_REPOSITORY': release.REPO, 'GITHUB_EVENT_NAME': 'push',
                'GITHUB_REF': 'refs/heads/main', 'GITHUB_ENVIRONMENT': 'npm-publish',
                'GITHUB_WORKFLOW_REF': release.REPO + '/' + release.WORKFLOW + '@refs/heads/main'}

    def policy(self):
        return channel.resolve_policy(release.NAME, release.VERSION)

    def test_exact_trusted_main_context_is_accepted(self):
        release.guard(self.context())

    def test_publish_is_disabled_by_default(self):
        env = self.context()
        env.pop('ENABLE_ELECTRON_OH_PUBLISH')
        with self.assertRaisesRegex(ValueError, 'disabled'):
            release.guard(env)

    def test_pr_fork_branch_workflow_and_environment_are_rejected(self):
        for field, value in [('GITHUB_EVENT_NAME', 'pull_request'), ('GITHUB_REPOSITORY', 'fork/repo'),
                             ('GITHUB_REF', 'refs/heads/topic'), ('GITHUB_ENVIRONMENT', 'other'),
                             ('GITHUB_WORKFLOW_REF', release.REPO + '/other.yml@refs/heads/main')]:
            with self.subTest(field=field):
                env = self.context()
                env[field] = value
                with self.assertRaisesRegex(ValueError, 'untrusted'):
                    release.guard(env)

    def test_registry_404_is_missing_but_other_errors_are_not(self):
        missing = urllib.error.HTTPError('https://example.test', 404, 'missing', {}, None)
        with patch.object(release.urllib.request, 'urlopen', side_effect=missing):
            self.assertIsNone(release.get('https://example.test'))
        for code in [401, 403, 429, 500]:
            with self.subTest(code=code), patch.object(release.urllib.request, 'urlopen', side_effect=urllib.error.HTTPError('https://example.test', code, 'failure', {}, None)):
                with self.assertRaises(urllib.error.HTTPError):
                    release.get('https://example.test')

    def test_missing_artifact_is_rejected(self):
        with self.assertRaises(FileNotFoundError):
            release.verify(Path('/nonexistent/electron-builder-build'))

    def test_tarball_visibility_is_retried_without_changing_the_version(self):
        with patch.object(release, 'get', side_effect=[None, b'frozen']), patch.object(release.time, 'sleep') as sleep:
            self.assertEqual(release.published_bytes('https://example.test', attempts=2), b'frozen')
            sleep.assert_called_once_with(15)
        with patch.object(release, 'get', return_value=None):
            with self.assertRaisesRegex(ValueError, 'still processing'):
                release.published_bytes('https://example.test', attempts=1)

    def run_publish(self, metadata_side_effect, registry_documents):
        raw = b'frozen'
        manifest = {'sha256': hashlib.sha256(raw).hexdigest(), 'integrity': 'locked', 'files': {}}
        with tempfile.TemporaryDirectory() as d, contextlib.ExitStack() as stack:
            bundle = Path(d)
            (bundle / 'candidate.tgz').write_bytes(raw)
            stack.enter_context(patch.object(release, 'guard'))
            stack.enter_context(patch.object(release, 'verify', return_value=manifest))
            stack.enter_context(patch.object(release, 'metadata', side_effect=metadata_side_effect))
            stack.enter_context(patch.object(release, 'published_bytes', return_value=raw))
            stack.enter_context(patch.object(release, 'get', side_effect=registry_documents))
            stack.enter_context(patch.object(release, 'npm_cmd', return_value='npm'))
            stack.enter_context(patch.object(release.time, 'sleep'))
            run = stack.enter_context(patch.object(release.subprocess, 'run'))
            stack.enter_context(contextlib.redirect_stdout(io.StringIO()))
            release.publish(bundle)
        return [call.args[0] for call in run.call_args_list]

    def test_new_upload_goes_through_the_checked_channel_entry_with_an_explicit_beta_tag(self):
        current = {'dist': {'integrity': 'locked', 'tarball': 'https://example.test/tarball'}}
        commands = self.run_publish([None, current], [registry_root({}), registry_root({'latest': release.VERSION, 'beta': release.VERSION})])
        checks = [c for c in commands if c[2] == 'check']
        uploads = [c for c in commands if c[2] == 'run-publish']
        tags = [c for c in commands if c[1] == 'dist-tag']
        self.assertEqual(len(checks), 1)
        self.assertEqual(len(uploads), 1)
        self.assertEqual(uploads[0][:6], [sys.executable, str(TOOLS / 'release_channel.py'), 'run-publish', '--package', release.NAME, '--version'])
        argv = uploads[0][uploads[0].index('--') + 1:]
        self.assertEqual(argv[:3], ['npm', 'publish', argv[2]])
        self.assertTrue(argv[2].endswith('candidate.tgz'))
        self.assertEqual(argv[3:], ['--tag', 'beta', '--access', 'public', '--ignore-scripts'])
        self.assertEqual([c[4] for c in tags], ['latest', 'beta'])

    def test_already_published_bytes_still_verify_tags_without_uploading(self):
        current = {'dist': {'integrity': 'locked', 'tarball': 'https://example.test/tarball'}}
        commands = self.run_publish([current], [registry_root({'latest': release.VERSION}), registry_root({'latest': release.VERSION, 'beta': release.VERSION})])
        self.assertFalse([c for c in commands if c[2] == 'run-publish'])
        self.assertEqual([c[4] for c in commands if c[1] == 'dist-tag'], ['latest', 'beta'])

    def test_a_tag_pointing_to_another_release_blocks_every_tag_write(self):
        current = {'dist': {'integrity': 'locked', 'tarball': 'https://example.test/tarball'}}
        with self.assertRaisesRegex(ValueError, 'refusing automatic rollback'):
            self.run_publish([current], [registry_root({'latest': '0.0.0-stage'})])

    def test_run_publish_rejects_missing_duplicate_or_other_tags(self):
        policy = self.policy()
        for argv in [['npm', 'publish', 'x.tgz'],
                     ['npm', 'publish', 'x.tgz', '--tag', 'latest'],
                     ['npm', 'publish', 'x.tgz', '--tag', 'beta', '--tag', 'beta'],
                     ['npm', 'publish', 'x.tgz', '--tag', 'beta', '--t', 'beta'],
                     ['npm.cmd', '/c', 'npm', 'publish', 'x.tgz', '--tag', 'beta'],
                     ['npm', 'publish', 'a.tgz', 'b.tgz', '--tag', 'beta']]:
            with self.subTest(argv=argv):
                with self.assertRaises(ValueError):
                    channel.check_publish_command(argv, policy)
        channel.check_publish_command(['npm', 'publish', 'x.tgz', '--tag', 'beta', '--access', 'public', '--ignore-scripts'], policy)
        channel.check_publish_command(['npm', 'publish', 'x.tgz', '--tag=beta'], policy)

    def test_run_publish_never_invokes_npm_for_a_rejected_command(self):
        with patch.object(channel.subprocess, 'run') as run:
            with self.assertRaises(ValueError):
                channel.checked_publish(['npm', 'publish', 'x.tgz'], [{'distTag': 'beta', 'requiredDistTags': ['latest', 'beta'], 'candidate': {'name': release.NAME, 'version': release.VERSION}}], self.policy())
            run.assert_not_called()

    def test_channel_configuration_must_match_the_port_policy(self):
        policy = self.policy()
        good = {'distTag': 'beta', 'requiredDistTags': ['latest', 'beta'], 'candidate': {'name': release.NAME, 'version': release.VERSION}}
        channel.check_config(good, policy)
        for bad in [{**good, 'distTag': 'latest'}, {**good, 'requiredDistTags': ['latest']},
                    {**good, 'candidate': {'name': release.NAME, 'version': '9.9.9'}},
                    {**good, 'candidate': {'name': '@ohos-ports-electron/other', 'version': release.VERSION}}]:
            with self.subTest(bad=bad):
                with self.assertRaises(ValueError):
                    channel.check_config(bad, policy)

    def test_tag_writes_outside_the_policy_are_rejected(self):
        policy = self.policy()
        for tag, version in [('electron-oh', release.VERSION), ('next', release.VERSION), ('beta', '9.9.9')]:
            with self.subTest(tag=tag, version=version):
                with self.assertRaises(ValueError):
                    channel.check_tag_write(tag, version, policy)
        channel.check_tag_write('latest', release.VERSION, policy)

    def test_registry_without_beta_fails_even_when_the_upload_was_skipped(self):
        policy = self.policy()
        with self.assertRaisesRegex(ValueError, 'required tags'):
            channel.check_registry({'name': release.NAME, 'dist-tags': {'latest': release.VERSION}}, policy)
        channel.check_registry({'name': release.NAME, 'dist-tags': {'latest': release.VERSION, 'beta': release.VERSION}}, policy)

    def test_catalog_must_show_the_beta_version_of_the_registry(self):
        policy = self.policy()
        good = {'name': release.NAME, 'beta_version': release.VERSION, 'dist_tags': {'latest': release.VERSION, 'beta': release.VERSION}}
        channel.check_catalog(good, policy)
        for bad in [{k: v for k, v in good.items() if k != 'beta_version'}, {**good, 'beta_version': '0.0.0-stage'},
                    {**good, 'dist_tags': {'latest': release.VERSION}}]:
            with self.subTest(bad=bad):
                with self.assertRaises(ValueError):
                    channel.check_catalog(bad, policy)

    def fixture(self, root, status='ready', report_status='passed', override=None):
        """A minimal frozen bundle plus port inputs for verify(); the evidence archive is built here too."""
        files = {
            'package.json': json.dumps({'name': release.NAME, 'version': release.VERSION, 'engines': {'node': '>=22.12.0'},
                                        'repository': {'type': 'git', 'url': 'x'}, 'scripts': {}}).encode(),
            'LICENSE': b'MIT License\n', 'README.md': b'readme\n',
            release.PATCHED: b'case "ohos":\ncase "openharmony":\ncase Platform.LINUX.nodeName:\n',
        }
        files.update(override or {})
        inventory, buffer = {}, io.BytesIO()
        with tarfile.open(fileobj=buffer, mode='w') as tar:
            for name, data in sorted(files.items()):
                info = tarfile.TarInfo('package/' + name)
                info.size = len(data)
                tar.addfile(info, io.BytesIO(data))
                inventory[name] = hashlib.sha256(data).hexdigest()
        tgz = buffer.getvalue()
        sha = hashlib.sha256(tgz).hexdigest()
        integrity = 'sha512-' + base64.b64encode(hashlib.sha512(tgz).digest()).decode()
        bundle = root / 'bundle'
        bundle.mkdir()
        (bundle / 'candidate.tgz').write_bytes(tgz)
        (bundle / 'manifest.json').write_text(json.dumps({'name': release.NAME, 'version': release.VERSION, 'sha256': sha, 'integrity': integrity, 'files': inventory}))
        port = root / 'port'
        (port / 'electron-oh').mkdir(parents=True)
        (port / 'electron-oh/inputs.lock.json').write_text(json.dumps({'candidate': {'sha256': sha, 'integrity': integrity}, 'repository': {'type': 'git', 'url': 'x'}}))
        (port / 'electron-oh/package-inventory.json').write_text(json.dumps({'packageFiles': inventory}))
        (port / 'electron-oh/PACKAGE_README.md').write_bytes(b'readme\n')
        reports, targets = {}, {}
        for index, role in enumerate(release.ROLES):
            runs = [{'pid': 100 + index * 10 + i, 'runId': 'run-%s-%d' % (role, i), 'packageSha256': sha, 'pass': 8, 'total': 8,
                     'expectedTotal': 8, 'fail': 0, 'results': [{'status': 'passed'}] * 8} for i in range(2)]
            member = 'reports/candidate/%s/report.json' % role
            reports[member] = json.dumps({'status': report_status if role == 'node' else 'passed', 'execution': 'device',
                                          'packageSha256': sha, 'runs': runs}).encode()
            targets[role] = {'candidate': {'reportSha256': hashlib.sha256(reports[member]).hexdigest()}}
        archive = tar_gz(reports)
        (port / 'electron-oh/release-evidence.json').write_text(json.dumps({
            'status': status, 'candidateSha256': sha, 'archive': {'url': 'https://example.test/evidence.tar.gz', 'sha256': hashlib.sha256(archive).hexdigest()}, 'targets': targets}))
        return bundle, port, archive

    def test_verify_accepts_bound_three_target_evidence(self):
        with tempfile.TemporaryDirectory() as d:
            bundle, port, archive = self.fixture(Path(d))
            with patch.object(release, 'PORT', port), patch.object(release, 'get', return_value=archive), contextlib.redirect_stdout(io.StringIO()):
                release.verify(bundle)

    def test_verify_rejects_blocked_or_failing_evidence(self):
        for status, report_status, expected in [('blocked', 'passed', 'device evidence blocked'), ('ready', 'failed', 'device phase failed')]:
            with self.subTest(status=status, report_status=report_status), tempfile.TemporaryDirectory() as d:
                bundle, port, archive = self.fixture(Path(d), status, report_status)
                with patch.object(release, 'PORT', port), patch.object(release, 'get', return_value=archive):
                    with self.assertRaisesRegex(ValueError, expected):
                        release.verify(bundle)

    def test_verify_rejects_a_changed_evidence_archive(self):
        with tempfile.TemporaryDirectory() as d:
            bundle, port, archive = self.fixture(Path(d))
            with patch.object(release, 'PORT', port), patch.object(release, 'get', return_value=archive + b'x'):
                with self.assertRaisesRegex(ValueError, 'archive SHA256'):
                    release.verify(bundle)

    def test_verify_rejects_a_tarball_that_lost_the_patch_or_the_license(self):
        for override, expected in [({release.PATCHED: b'case Platform.LINUX.nodeName:\n'}, 'B-01 platform mapping missing'),
                                   ({'LICENSE': b''}, 'upstream LICENSE missing')]:
            with self.subTest(member=next(iter(override))), tempfile.TemporaryDirectory() as d:
                bundle, port, archive = self.fixture(Path(d), override=override)
                with patch.object(release, 'PORT', port), patch.object(release, 'get', return_value=archive):
                    with self.assertRaisesRegex(ValueError, expected):
                        release.verify(bundle)


if __name__ == '__main__':
    unittest.main()
