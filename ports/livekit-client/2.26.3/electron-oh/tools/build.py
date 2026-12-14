#!/usr/bin/env python3
"""Rebuild livekit-client from integrity-locked registry inputs, without device/signing data.
Pure-JS release-identity repack: baseline tgz + metadata patch + package README.
Deterministic archive must reproduce the frozen candidate byte-for-byte."""
from pathlib import Path
import argparse, base64, hashlib, io, json, gzip, shutil, subprocess, tarfile, tempfile, time, urllib.request
PORT = Path(__file__).resolve().parents[2]; E = PORT / 'electron-oh'; LOCK = json.loads((E / 'inputs.lock.json').read_text())
def sha(b): return hashlib.sha256(b).hexdigest()
def fetch(url, integrity):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=45) as r: b = r.read()
            break
        except (OSError, TimeoutError):
            if attempt == 2: raise
            time.sleep(attempt + 1)
    algorithm, digest = integrity.split('-', 1); assert base64.b64encode(hashlib.new(algorithm, b).digest()).decode() == digest, 'integrity mismatch: ' + url
    return b
def unpack(b, dest):
    with tarfile.open(fileobj=io.BytesIO(b)) as t:
        seen = set()
        for m in t:
            assert m.name not in seen and m.name.startswith('package/') and '..' not in Path(m.name).parts and (m.isfile() or m.isdir()), 'unsafe registry archive'; seen.add(m.name)
            if m.isfile():
                f = dest / m.name.removeprefix('package/'); f.parent.mkdir(parents=True, exist_ok=True); f.write_bytes(t.extractfile(m).read())
def apply(root, items):
    for item in items:
        f = PORT / item['path']; assert sha(f.read_bytes()) == item['sha256']; subprocess.run(['patch', '--batch', '--fuzz=0', '--no-backup-if-mismatch', '-p1', '-i', str(f)], cwd=root, check=True)
def archive(root):
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode='w', format=tarfile.PAX_FORMAT) as t:
        for rel, expected in sorted(LOCK['packageFiles'].items()):
            b = (root / rel).read_bytes(); assert sha(b) == expected, 'generated file mismatch: ' + rel
            item = tarfile.TarInfo('package/' + rel); item.size = len(b); item.mode = 0o644; item.mtime = 0; t.addfile(item, io.BytesIO(b))
    out = io.BytesIO()
    with gzip.GzipFile(filename='', mode='wb', fileobj=out, mtime=0, compresslevel=9) as z: z.write(buf.getvalue())
    return out.getvalue()
def main():
    a = argparse.ArgumentParser(); a.add_argument('--output', type=Path, required=True); args = a.parse_args()
    with tempfile.TemporaryDirectory(prefix='livekit-client-port-') as temp:
        w = Path(temp); root = w / 'package'
        b = fetch(LOCK['baseline']['url'], LOCK['baseline']['integrity']); assert sha(b) == LOCK['baseline']['sha256']; unpack(b, root)
        apply(root, LOCK['packagePatches']); shutil.copy2(E / 'PACKAGE_README.md', root / 'README.md')
        b = archive(root)
        assert sha(b) == LOCK['candidate']['sha256'], 'frozen candidate mismatch'
        args.output.mkdir(parents=True, exist_ok=True); (args.output / 'candidate.tgz').write_bytes(b)
        manifest = {**LOCK['candidate'], 'sha256': sha(b), 'integrity': 'sha512-' + base64.b64encode(hashlib.sha512(b).digest()).decode(), 'files': LOCK['packageFiles']}
        (args.output / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n'); print(sha(b))
if __name__ == '__main__': main()