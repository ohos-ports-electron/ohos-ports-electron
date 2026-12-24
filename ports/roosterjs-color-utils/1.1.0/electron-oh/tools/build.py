#!/usr/bin/env python3
"""Build candidate bytes for @ohos-ports-electron/roosterjs-color-utils from the frozen delivery tree."""
import argparse, base64, hashlib, io, json
from pathlib import Path
import tarfile
PORT = Path(__file__).resolve().parents[2]
LOCK = PORT / 'electron-oh/inputs.lock.json'
INV = PORT / 'electron-oh/package-inventory.json'
def sha(b): return hashlib.sha256(b).hexdigest()
def main():
    p = argparse.ArgumentParser(); p.add_argument('--port', type=Path, default=PORT); p.add_argument('--output', type=Path, required=True); p.add_argument('--archive', type=Path); a = p.parse_args()
    port = a.port.resolve(); out = a.output.resolve()
    if out.exists(): raise SystemExit(f'output exists: {out}')
    out.mkdir(parents=True)
    lock = json.loads(LOCK.read_text(encoding='utf-8'))
    files = {f.relative_to(port / 'files').as_posix(): f.read_bytes() for f in sorted((port / 'files').rglob('*')) if f.is_file()}
    assert {k: sha(v) for k, v in files.items()} == json.loads(INV.read_text(encoding='utf-8')), 'inventory mismatch'
    metadata = json.loads(files['package.json'].decode('utf-8'))
    assert metadata['name'] == lock['candidate']['name'] and metadata['version'] == lock['candidate']['version'], 'wrong target identity'
    tgz = out / 'candidate.tgz'
    with tarfile.open(tgz, 'w:gz', format=tarfile.PAX_FORMAT) as t:
        for name in sorted(files):
            data = files[name]; ti = tarfile.TarInfo('package/' + name); ti.size = len(data); ti.mode = 0o644; ti.mtime = 0; ti.uid = ti.gid = 0; ti.uname = ti.gname = ''
            t.addfile(ti, io.BytesIO(data))
    data = tgz.read_bytes()
    manifest = {'name': metadata['name'], 'version': metadata['version'], 'sha256': sha(data), 'integrity': 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode(), 'baselineSha256': lock['baseline']['sha256'], 'files': {k: sha(v) for k, v in files.items()}}
    (out / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({k: v for k, v in manifest.items() if k != 'files'}, indent=2))
if __name__ == '__main__': main()
