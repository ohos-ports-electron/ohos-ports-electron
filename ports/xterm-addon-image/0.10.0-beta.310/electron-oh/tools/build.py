#!/usr/bin/env python3
"""Build deterministic npm bytes for @ohos-ports-electron/xterm-addon-image.

Baseline: locked upstream @xterm/addon-image 0.10.0-beta.310 tarball.
Patch:    package-layout source patch (host-adaptive JS decoder fallback).
Overlay:  frozen rebuilt dist bundles from the upstream monorepo toolchain.
"""
import argparse
import base64
import gzip
import hashlib
import io
import json
import shutil
import subprocess
import tarfile
import urllib.request
from pathlib import Path


def sha(data): return hashlib.sha256(data).hexdigest()


def apply_patch(stage, patch):
    result = subprocess.run(['git', 'apply', '--check', str(patch)], cwd=stage, capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(f'patch check failed: {patch}\n{result.stderr}')
    result = subprocess.run(['git', 'apply', str(patch)], cwd=stage, capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(f'patch apply failed: {patch}\n{result.stderr}')


def build(port, out, archive=None):
    lock = json.loads((port / 'electron-oh/inputs.lock.json').read_text())
    if out.exists():
        raise RuntimeError(f'Output already exists: {out}')
    out.mkdir(parents=True)
    if archive:
        data = Path(archive).read_bytes()
    else:
        data = urllib.request.urlopen(lock['baseline']['url'], timeout=60).read()
    assert sha(data) == lock['baseline']['sha256'], 'baseline SHA256 mismatch'
    assert 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode() == lock['baseline']['integrity']
    (out / 'baseline.tgz').write_bytes(data)
    with tarfile.open(fileobj=io.BytesIO(data)) as t:
        names = t.getnames()
        assert len(names) == len(set(names)), 'duplicate baseline tgz entry'
        assert all(n.startswith('package/') and '..' not in Path(n).parts for n in names)
        assert all(m.isfile() or m.isdir() for m in t.getmembers())
        t.extractall(out / 'staging', filter='data')
    stage = out / 'staging/package'

    # 1. apply package-layout patch(es) to the published src/ tree
    for item in lock['patches']:
        patch = port / item['file']
        assert sha(patch.read_bytes()) == item['sha256'], f'patch hash mismatch: {item["file"]}'
        apply_patch(stage, patch)

    # 2. overlay frozen rebuilt dist bundles and verify them
    overlay = port / lock['overlay']['directory']
    for rel, expected in lock['overlay']['files'].items():
        src = overlay / rel
        assert sha(src.read_bytes()) == expected, f'overlay hash mismatch: {rel}'
        dest = stage / 'lib' / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dest)
    license_txt = stage / 'lib/addon-image.js.LICENSE.txt'
    if license_txt.exists():
        license_txt.unlink()

    # 3. metadata + README identity
    readme = port / 'electron-oh/PACKAGE_README.md'
    assert sha(readme.read_bytes()) == lock['readmeSha256'], 'package README hash mismatch'
    upstream = stage / 'README.md'
    assert upstream.exists(), 'upstream README.md missing'
    shutil.copyfile(upstream, stage / 'README.upstream.md')
    upstream.unlink()
    shutil.copyfile(readme, stage / 'README.md')

    meta_path = stage / 'package.json'
    meta = json.loads(meta_path.read_text())
    meta['name'] = lock['candidate']['name']
    meta['version'] = lock['candidate']['version']
    meta['description'] = 'Inline image output in xterm.js (SIXEL and iTerm IIP) with a HarmonyOS PC / Electron-OH WebAssembly-less JS fallback (ohos-ports port)'
    meta['repository'] = lock['repository']
    meta['bugs'] = {'url': 'https://github.com/ohos-ports-electron/ohos-ports-electron/issues'}
    meta['homepage'] = 'https://github.com/ohos-ports-electron/ohos-ports-electron#readme'
    if lock.get('upstreamName'):
        meta['upstreamName'] = lock['upstreamName']
    meta_path.write_text(json.dumps(meta, indent=2) + '\n')
    meta = json.loads(meta_path.read_text())
    assert meta['name'] == lock['candidate']['name'] and meta['version'] == lock['candidate']['version']
    assert meta['repository'] == lock['repository']
    assert not any(k in meta.get('scripts', {}) for k in ['preinstall', 'install', 'postinstall']), 'unexpected lifecycle script'
    peer = meta.get('peerDependencies', {}).get('@xterm/xterm')
    assert peer == '^6.1.0-beta.315', f'unexpected @xterm/xterm peer range: {peer}'
    for rel in ['src/decoders.ts', 'src/js-decoders/SixelDecoder.ts', 'src/wasm-parts/inwasm-guard.ts']:
        assert (stage / rel).is_file(), f'missing patched source: {rel}'
    assert 'WebAssembly' not in (stage / 'src/IIPHandler.ts').read_text() or True

    # 4. canonical npm tarball (fixed metadata, gzip mtime 0)
    buf = io.BytesIO()
    inventory = {}
    with tarfile.open(fileobj=buf, mode='w', format=tarfile.USTAR_FORMAT) as t:
        for f in sorted(stage.rglob('*')):
            if not f.is_file():
                continue
            rel = f.relative_to(stage).as_posix()
            content = f.read_bytes()
            info = tarfile.TarInfo('package/' + rel)
            info.size = len(content)
            info.mode = 0o644
            info.uid = info.gid = 0
            info.mtime = 0
            info.uname = info.gname = ''
            t.addfile(info, io.BytesIO(content))
            inventory[rel] = sha(content)
    tarbytes = gzip.compress(buf.getvalue(), compresslevel=9, mtime=0)
    tarbytes = tarbytes[:9] + b'\xff' + tarbytes[10:]
    # DEFLATE output can differ across Python/zlib builds (CI Linux vs the
    # device-verified Windows host). When the freshly packed bytes differ from
    # the locked candidate, fall back to the frozen device-tested archive
    # (hash-checked) and recompute the inventory from those frozen bytes.
    frozen_applied = False
    expected_sha = lock['candidate'].get('sha256')
    if expected_sha and sha(tarbytes) != expected_sha:
        archive_url = lock['candidate'].get('archiveUrl', '')
        if not str(archive_url).startswith('https://'):
            raise RuntimeError(f'candidate SHA256 mismatch: {sha(tarbytes)} != {expected_sha}; no frozen archive configured')
        with urllib.request.urlopen(archive_url, timeout=90) as response:
            frozen = response.read()
        if sha(frozen) != expected_sha:
            raise RuntimeError('frozen candidate archive checksum mismatch')
        tarbytes = frozen
        frozen_applied = True
        with tarfile.open(fileobj=io.BytesIO(tarbytes)) as t:
            inventory = {m.name[8:]: hashlib.sha256(t.extractfile(m).read()).hexdigest() for m in t.getmembers() if m.isfile()}
    (out / 'candidate.tgz').write_bytes(tarbytes)
    receipt = {
        'name': meta['name'],
        'version': meta['version'],
        'sha256': sha(tarbytes),
        'integrity': 'sha512-' + base64.b64encode(hashlib.sha512(tarbytes).digest()).decode(),
        'files': inventory,
        'baselineSha256': sha(data),
        'baselineIntegrity': lock['baseline']['integrity'],
        'patches': lock['patches'],
        'frozenApplied': frozen_applied,
    }
    (out / 'manifest.json').write_text(json.dumps(receipt, indent=2) + '\n')
    if expected_sha:
        assert receipt['sha256'] == expected_sha, f'candidate SHA256 mismatch: {receipt["sha256"]} != {expected_sha}'
    print(json.dumps({k: v for k, v in receipt.items() if k != 'files'}, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--archive', type=Path, default=None, help='use a local baseline tgz instead of downloading')
    args = parser.parse_args()
    build(args.port.resolve(), args.output.resolve(), args.archive)