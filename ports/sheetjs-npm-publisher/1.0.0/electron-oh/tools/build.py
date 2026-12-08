#!/usr/bin/env python3
"""Build or freeze the sheetjs-npm-publisher candidate tarball.

The publisher is a source-based port. Cross-platform gzip bytes differ, so the
release path uses a frozen tarball (ELECTRON_OH_FROZEN_TGZ) verified against
inputs.lock. Without it, the recipe stages files/ and repacks; if the resulting
bytes do not equal the frozen candidate SHA256 the build refuses to continue.
"""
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

PORT = pathlib.Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser()
parser.add_argument('--port', default=str(PORT))
parser.add_argument('--output')
parser.add_argument('--frozen')
args = parser.parse_args()
port = pathlib.Path(args.port).resolve()
out = pathlib.Path(args.output or (port / 'dist' / 'build')).resolve()
out.mkdir(parents=True, exist_ok=True)
lock = json.loads((port / 'electron-oh' / 'inputs.lock.json').read_text())
name = lock['candidate']['name']
version = lock['candidate']['version']
expected = lock['candidate']['sha256']


def inventory(data):
    files = {}
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as archive:
        for member in archive:
            if member.isdir():
                continue
            if not member.isfile() or not member.name.startswith('package/'):
                raise SystemExit('unsafe candidate member: ' + member.name)
            with archive.extractfile(member) as stream:
                files[member.name[8:]] = hashlib.sha256(stream.read()).hexdigest()
    return files


def write_manifest(data):
    digest = hashlib.sha256(data).hexdigest()
    integrity = 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode()
    (out / 'candidate.tgz').write_bytes(data)
    (out / 'manifest.json').write_text(json.dumps({
        'name': name, 'version': version, 'sha256': digest, 'integrity': integrity,
        'files': inventory(data),
    }, indent=2) + '\n')
    print(json.dumps({'status': 'frozen', 'tarball': str(out / 'candidate.tgz'), 'sha256': digest}, indent=2))


frozen = args.frozen or os.environ.get('ELECTRON_OH_FROZEN_TGZ')
if frozen:
    data = pathlib.Path(frozen).read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    if expected and digest != expected:
        raise SystemExit('frozen tarball does not match inputs.lock candidate sha256')
    write_manifest(data)
    raise SystemExit(0)

if expected:
    # Frozen-asset fallback: after the first publication the exact bytes are
    # available from the npm registry and CI can rebuild without repacking.
    import urllib.request
    url = ('https://registry.npmjs.org/' + name + '/-/' +
           name.split('/')[-1] + '-' + version + '.tgz')
    try:
        with urllib.request.urlopen(url, timeout=45) as response:
            data = response.read()
    except Exception:
        data = None
    if data and hashlib.sha256(data).hexdigest() == expected:
        write_manifest(data)
        raise SystemExit(0)

stage = pathlib.Path(tempfile.mkdtemp(prefix='sjp-'))
try:
    for filename in ('index.js', 'README.md', 'LICENSE', 'package.json'):
        shutil.copy2(port / 'files' / filename, stage / filename)
    result = subprocess.run(
        ['npm', 'pack', '--ignore-scripts', '--json', '--pack-destination', str(out)],
        cwd=stage, check=True, capture_output=True, text=True,
    )
    tarball = out / json.loads(result.stdout)[-1]['filename']
    data = tarball.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    if expected and digest != expected:
        raise SystemExit(
            'repacked tarball sha256 ' + digest + ' differs from frozen candidate ' + expected +
            '; provide ELECTRON_OH_FROZEN_TGZ or publish the frozen asset'
        )
    tarball.unlink()
    write_manifest(data)
finally:
    shutil.rmtree(stage, ignore_errors=True)
