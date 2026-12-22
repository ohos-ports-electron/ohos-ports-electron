#!/usr/bin/env python3
import argparse, base64, hashlib, io, json, struct, zlib
from pathlib import Path
import tarfile

PORT = Path(__file__).resolve().parents[2]
LOCK = PORT / 'electron-oh/inputs.lock.json'
INV = PORT / 'electron-oh/package-inventory.json'


def sha(b):
    return hashlib.sha256(b).hexdigest()


def gzip_stored(data: bytes) -> bytes:
    """Deterministic gzip container with stored (uncompressed) DEFLATE blocks.

    zlib/zlib-ng produce different deflate bytes and even different stored-block
    chunking, so neither compression level nor 'level 0' is byte-stable across
    hosts. Writing the container ourselves keeps the frozen tarball identical on
    Windows and on the Linux CI runner.
    """
    out = bytearray(b'\x1f\x8b\x08\x00' + b'\x00\x00\x00\x00' + b'\x00\xff')
    chunk = 65535
    offset = 0
    while offset < len(data):
        block = data[offset:offset + chunk]
        offset += len(block)
        final = 1 if offset >= len(data) else 0
        out.append(final)
        out += struct.pack('<HH', len(block), 0xFFFF ^ len(block))
        out += block
    if not data:
        out += b'\x01\x00\x00\xff\xff'
    out += struct.pack('<II', zlib.crc32(data) & 0xFFFFFFFF, len(data) & 0xFFFFFFFF)
    return bytes(out)


def tar_bytes(files) -> bytes:
    raw = io.BytesIO()
    with tarfile.open(fileobj=raw, mode='w', format=tarfile.PAX_FORMAT) as t:
        for name in sorted(files):
            data = files[name]
            ti = tarfile.TarInfo('package/' + name)
            ti.size = len(data)
            ti.mode = 0o644
            ti.mtime = 0
            ti.uid = ti.gid = 0
            ti.uname = ti.gname = ''
            t.addfile(ti, io.BytesIO(data))
    return raw.getvalue()


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--port', type=Path, default=PORT)
    p.add_argument('--output', type=Path, required=True)
    p.add_argument('--archive', type=Path)
    a = p.parse_args()
    port = a.port.resolve()
    out = a.output.resolve()
    if out.exists():
        raise SystemExit(f'output exists: {out}')
    out.mkdir(parents=True)
    lock = json.loads(LOCK.read_text(encoding='utf-8'))
    files = {f.relative_to(port / 'files').as_posix(): f.read_bytes()
             for f in sorted((port / 'files').rglob('*')) if f.is_file()}
    assert {k: sha(v) for k, v in files.items()} == json.loads(
        INV.read_text(encoding='utf-8')), 'inventory mismatch'
    data = gzip_stored(tar_bytes(files))
    (out / 'candidate.tgz').write_bytes(data)
    manifest = {
        'name': lock['candidate']['name'],
        'version': lock['candidate']['version'],
        'sha256': sha(data),
        'integrity': 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode(),
        'files': {k: sha(v) for k, v in files.items()},
    }
    (out / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({k: v for k, v in manifest.items() if k != 'files'}, indent=2))


if __name__ == '__main__':
    main()
