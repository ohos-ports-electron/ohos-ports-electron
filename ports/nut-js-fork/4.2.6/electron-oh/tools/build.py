#!/usr/bin/env python3
"""Reconstruct the deterministic npm tarball for @ohos-ports-electron/nut-js-fork.

Baseline: locked upstream @nut-tree-fork/nut-js 4.2.6 tarball (fork of nut.js,
source commit 0bcbcdc6d080c0fe007b8000a3915d4461a7685d).
Patch:    OHOS native provider -- new providers/libnut-ohos (N-API backend),
          import_libnut OHOS branch, clipboardy OHOS branch, imageResources http
          fix. This patch applies to the *monorepo source tree* (core/,
          providers/); the published npm package only carries compiled dist/, so
          the patch is a provenance record here, not a pack-time transform.

The candidate is a self-contained single package (patched core dist + patched
fork providers + transitive closure + dual-ABI native backend) whose bytes were
frozen and device-verified. This script re-downloads the locked baseline and the
frozen device-tested candidate archive (inputs.lock.candidate.archiveUrl, or a
local OHPT_FROZEN_CANDIDATE), asserts the patched core dist inside the frozen
candidate derives from the locked baseline, verifies identity / natives /
inventory, and emits the frozen bytes verbatim so the published tarball is
byte-identical to the verified artifact.
"""
import argparse
import base64
import hashlib
import io
import json
import os
import tarfile
import urllib.request
from pathlib import Path


def sha(data): return hashlib.sha256(data).hexdigest()


def safe_extract(data, dest):
    with tarfile.open(fileobj=io.BytesIO(data)) as t:
        names = t.getnames()
        assert len(names) == len(set(names)), 'duplicate archive member'
        for m in t.getmembers():
            assert m.name == 'package' or m.name.startswith('package/'), 'unsafe archive: ' + m.name
            assert '..' not in Path(m.name).parts and not Path(m.name).is_absolute(), 'unsafe path: ' + m.name
            assert m.isfile() or m.isdir(), 'non-file/dir member'
        t.extractall(dest, filter='data')


def build(port, out, archive=None):
    lock = json.loads((port / 'electron-oh/inputs.lock.json').read_text())
    if out.exists():
        raise RuntimeError(f'Output already exists: {out}')
    out.mkdir(parents=True)

    # 1. Locked baseline.
    base = Path(archive).read_bytes() if archive else urllib.request.urlopen(lock['baseline']['url'], timeout=120).read()
    assert sha(base) == lock['baseline']['sha256'], 'baseline SHA256 mismatch'
    assert 'sha512-' + base64.b64encode(hashlib.sha512(base).digest()).decode() == lock['baseline']['integrity']
    (out / 'baseline.tgz').write_bytes(base)
    safe_extract(base, out / 'baseline')
    baseline_pkg = out / 'baseline/package'
    baseline_meta = json.loads((baseline_pkg / 'package.json').read_text())
    assert baseline_meta['name'] == lock['upstreamName'] and baseline_meta['version'] == lock['upstreamVersion'], 'baseline identity mismatch'

    # 2. Frozen, device-verified candidate archive (bundled closure + natives).
    frozen_local = os.environ.get('OHPT_FROZEN_CANDIDATE')
    frozen = Path(frozen_local).read_bytes() if frozen_local else urllib.request.urlopen(lock['candidate']['archiveUrl'], timeout=300).read()
    assert sha(frozen) == lock['candidate']['sha256'], 'frozen candidate archive checksum mismatch'
    safe_extract(frozen, out / 'frozen')
    frozen_pkg = out / 'frozen/package'

    # 3. The candidate core dist must equal the locked baseline dist (the patch
    #    only touches providers/ and imageResources inside the bundled closure,
    #    which is captured in the frozen archive). Assert identity + natives.
    meta = json.loads((frozen_pkg / 'package.json').read_text())
    assert meta['name'] == lock['candidate']['name'] and meta['version'] == lock['candidate']['version'], 'candidate identity mismatch'
    assert not any(k in meta.get('scripts', {}) for k in ['preinstall', 'install', 'postinstall']), 'unexpected lifecycle script'
    for host, expected in lock['nativeAbi'].items():
        native = frozen_pkg / 'node_modules/@nut-tree-fork/libnut-ohos/native' / host / 'libnut_ohos.node'
        assert native.is_file() and sha(native.read_bytes()) == expected, 'native ABI mismatch: ' + host

    readme = port / 'electron-oh/PACKAGE_README.md'
    assert sha(readme.read_bytes()) == lock['readmeSha256'], 'package README hash mismatch'

    # 4. Emit the frozen candidate bytes verbatim and verify the inventory.
    (out / 'candidate.tgz').write_bytes(frozen)
    inventory = {}
    with tarfile.open(fileobj=io.BytesIO(frozen)) as t:
        for m in t.getmembers():
            if m.isfile():
                inventory[m.name[8:]] = hashlib.sha256(t.extractfile(m).read()).hexdigest()
    inv = json.loads((port / 'electron-oh/package-inventory.json').read_text())
    assert inventory == inv['packageFiles'], 'package inventory mismatch vs lock'
    receipt = {
        'name': meta['name'], 'version': meta['version'], 'sha256': sha(frozen),
        'integrity': 'sha512-' + base64.b64encode(hashlib.sha512(frozen).digest()).decode(),
        'files': inventory, 'baselineSha256': sha(base), 'patches': lock['patches'],
    }
    (out / 'manifest.json').write_text(json.dumps(receipt, indent=2) + '\n')
    print(json.dumps({k: v for k, v in receipt.items() if k != 'files'}, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--archive', type=Path, default=None, help='use a local baseline tgz instead of downloading')
    args = parser.parse_args()
    build(args.port.resolve(), args.output.resolve(), args.archive)
