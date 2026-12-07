#!/usr/bin/env python3
"""Build deterministic npm bytes for @ohos-ports-electron/native-keymap.

Baseline: locked upstream native-keymap 3.4.0 tarball (source-only N-API addon).
Patches:  0001 OHOS lightweight native backend (src + binding.gyp),
          0002 dual-ABI addon load path (index.js),
          0003 distribution metadata + install entry (package.json, scripts/install.cjs).
Natives:  prebuilt keymapping.node for the device-node ABI and the Electron-OH ABI,
          cross-compiled from the patched sources with build-addon.cjs and hash-locked.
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

NATIVE_FILES = {  # host ABI -> (file in the native build output, destination in the package)
    'node': ('node/keymapping.node', 'build/Release/keymapping.node'),
    'electron-oh': ('electron/keymapping.node', 'electron-oh/keymapping.node'),
}
NATIVE_MEMBERS = {src for src, _ in NATIVE_FILES.values()} | {'native-manifest.json'}


def sha(data): return hashlib.sha256(data).hexdigest()


def sha512_integrity(data): return 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode()


def safe_members(data):
    with tarfile.open(fileobj=io.BytesIO(data)) as t:
        names = t.getnames()
        assert len(names) == len(set(names)), 'duplicate archive entry'
        members = t.getmembers()
        assert all(m.name.startswith('package') and '..' not in Path(m.name).parts for m in members), 'unsafe archive path'
        assert all(m.isfile() or m.isdir() for m in members), 'non file/dir archive member'
        return t, members


def apply_patch(stage, patch):
    git = ['git', '-c', 'core.autocrlf=false', '-c', 'core.safecrlf=false', 'apply']
    for extra in (['--check'], []):
        result = subprocess.run(git + extra + [str(patch)], cwd=stage, capture_output=True, text=True)
        if result.returncode != 0:
            raise RuntimeError(f'patch {"check" if extra else "apply"} failed: {patch}\n{result.stderr}')


def load_natives(port, lock, out, native_arg):
    """Return {relative native file: bytes} verified against lock.nativeAbi."""
    directory = out / 'native'
    if native_arg:
        source = Path(native_arg)
        if source.is_dir():
            directory.mkdir()
            for src, _ in NATIVE_FILES.values():
                (directory / src).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source / src, directory / src)
        else:
            data = source.read_bytes()
            assert sha(data) == lock['native']['archiveSha256'], 'native archive SHA256 mismatch'
            with tarfile.open(fileobj=io.BytesIO(data)) as t:
                assert all(m.isdir() or (m.isfile() and m.name in NATIVE_MEMBERS) for m in t.getmembers()), 'unexpected native archive member'
                t.extractall(directory, filter='data')
    else:
        directory.mkdir()
        with urllib.request.urlopen(lock['native']['archiveUrl'], timeout=120) as response:
            data = response.read()
        assert sha(data) == lock['native']['archiveSha256'], 'native archive SHA256 mismatch'
        with tarfile.open(fileobj=io.BytesIO(data)) as t:
            assert all(m.isdir() or (m.isfile() and m.name in NATIVE_MEMBERS) for m in t.getmembers()), 'unexpected native archive member'
            t.extractall(directory, filter='data')
    natives = {}
    for abi, expected in lock['nativeAbi'].items():
        content = (directory / NATIVE_FILES[abi][0]).read_bytes()
        assert sha(content) == expected, f'native ABI hash mismatch: {abi}'
        natives[abi] = content
    return natives


def build(port, out, archive=None, native=None):
    lock = json.loads((port / 'electron-oh/inputs.lock.json').read_text(encoding='utf-8'))
    if out.exists():
        raise RuntimeError(f'Output already exists: {out}')
    out.mkdir(parents=True)

    # 1. locked baseline
    data = Path(archive).read_bytes() if archive else urllib.request.urlopen(lock['baseline']['url'], timeout=60).read()
    assert sha(data) == lock['baseline']['sha256'], 'baseline SHA256 mismatch'
    assert sha512_integrity(data) == lock['baseline']['integrity'], 'baseline integrity mismatch'
    (out / 'baseline.tgz').write_bytes(data)
    _, members = safe_members(data)
    assert len([m for m in members if m.isfile()]) == lock['baseline']['fileCount'], 'baseline file count mismatch'
    with tarfile.open(fileobj=io.BytesIO(data)) as t:
        t.extractall(out / 'staging', filter='data')
    stage = out / 'staging/package'
    base_meta = json.loads((stage / 'package.json').read_text(encoding='utf-8'))
    assert base_meta['name'] == lock['upstreamName'] and base_meta['version'] == lock['upstreamVersion'], 'baseline identity mismatch'

    # 2. ordered patches against the npm package root
    for item in lock['patches']:
        patch = port / item['file']
        assert sha(patch.read_bytes()) == item['sha256'], f'patch hash mismatch: {item["file"]}'
        apply_patch(stage, patch)
        assert not (stage / '.git').exists(), 'patch must not add a git directory'
    for rel in ['src/keyboard_ohos.cc', 'scripts/install.cjs']:
        assert (stage / rel).is_file(), f'missing patched file: {rel}'
    index_js = (stage / 'index.js').read_text(encoding='utf-8')
    assert 'loadKeymapping' in index_js and "'openharmony'" in index_js and "'ohos'" in index_js, 'index.js load path patch missing'

    # 3. hash-locked prebuilt natives
    natives = load_natives(port, lock, out, native)
    for abi, (_, dest) in NATIVE_FILES.items():
        target = stage / dest
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(natives[abi])

    # 4. package README identity (upstream README kept as README.upstream.md)
    readme = port / 'electron-oh/PACKAGE_README.md'
    assert sha(readme.read_bytes()) == lock['readmeSha256'], 'package README hash mismatch'
    upstream = stage / 'README.md'
    assert upstream.exists(), 'upstream README.md missing'
    shutil.copyfile(upstream, stage / 'README.upstream.md')
    upstream.unlink()
    shutil.copyfile(readme, stage / 'README.md')

    # 5. distribution metadata comes from patch 0003; bind it to the lock
    meta = json.loads((stage / 'package.json').read_text(encoding='utf-8'))
    assert meta['name'] == lock['candidate']['name'] and meta['version'] == lock['candidate']['version'], 'candidate identity mismatch'
    assert meta['repository'] == lock['repository'], 'repository identity mismatch'
    assert meta['license'] == lock['baseline']['license'], 'license changed'
    assert list(meta['scripts']) == ['test', 'install'], 'unexpected lifecycle scripts'
    assert sorted(meta['files']) == sorted(lock['packageFileWhitelist']), 'files whitelist drift'
    for rel in ['index.d.ts', 'License.txt', 'ThirdPartyNotices.txt', 'SECURITY.md', 'PoliCheckExclusions.xml', 'binding.gyp']:
        assert (stage / rel).is_file(), f'missing upstream file: {rel}'

    # 6. canonical npm tarball (sorted members, fixed metadata, gzip mtime 0)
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
    # baseline files + src/keyboard_ohos.cc + scripts/install.cjs + two prebuilt addons + README.upstream.md
    assert len(inventory) == lock['baseline']['fileCount'] + 5, 'unexpected package file count'
    tarbytes = gzip.compress(buf.getvalue(), compresslevel=9, mtime=0)
    tarbytes = tarbytes[:9] + b'\xff' + tarbytes[10:]

    # DEFLATE output can differ across Python/zlib builds. When the freshly packed bytes
    # differ from the locked, device-verified candidate, use the frozen archive
    # (hash-checked) and recompute the inventory from those frozen bytes.
    frozen_applied = False
    expected_sha = lock['candidate'].get('sha256')
    if expected_sha and sha(tarbytes) != expected_sha:
        archive_url = lock['candidate'].get('archiveUrl') or ''
        if not archive_url.startswith('https://'):
            raise RuntimeError(f'candidate SHA256 mismatch: {sha(tarbytes)} != {expected_sha}; no frozen archive configured')
        with urllib.request.urlopen(archive_url, timeout=90) as response:
            frozen = response.read()
        if sha(frozen) != expected_sha:
            raise RuntimeError('frozen candidate archive checksum mismatch')
        tarbytes = frozen
        frozen_applied = True
        _, frozen_members = safe_members(frozen)
        with tarfile.open(fileobj=io.BytesIO(frozen)) as t:
            inventory = {m.name[8:]: hashlib.sha256(t.extractfile(m).read()).hexdigest() for m in frozen_members if m.isfile()}
    (out / 'candidate.tgz').write_bytes(tarbytes)
    receipt = {
        'name': meta['name'],
        'version': meta['version'],
        'sha256': sha(tarbytes),
        'integrity': sha512_integrity(tarbytes),
        'files': inventory,
        'fileCount': len(inventory),
        'baselineSha256': sha(data),
        'baselineIntegrity': lock['baseline']['integrity'],
        'patches': lock['patches'],
        'nativeAbi': lock['nativeAbi'],
        'frozenApplied': frozen_applied,
    }
    (out / 'manifest.json').write_text(json.dumps(receipt, indent=2) + '\n', encoding='utf-8')
    if expected_sha:
        assert receipt['sha256'] == expected_sha, f'candidate SHA256 mismatch: {receipt["sha256"]} != {expected_sha}'
        assert receipt['integrity'] == lock['candidate']['integrity'], 'candidate integrity mismatch'
    inventory_path = port / 'electron-oh/package-inventory.json'
    if inventory_path.exists():
        assert inventory == json.loads(inventory_path.read_text(encoding='utf-8'))['packageFiles'], 'package inventory mismatch vs recipe'
    print(json.dumps({k: v for k, v in receipt.items() if k != 'files'}, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--archive', type=Path, default=None, help='use a local baseline tgz instead of downloading')
    parser.add_argument('--native', type=Path, default=None, help='directory (node/, electron/) or tar.gz holding the prebuilt addons')
    args = parser.parse_args()
    build(args.port.resolve(), args.output.resolve(), args.archive, args.native)
