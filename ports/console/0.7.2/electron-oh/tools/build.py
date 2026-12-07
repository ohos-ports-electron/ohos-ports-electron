#!/usr/bin/env python3
"""Rebuild console's distribution from the integrity-locked npm baseline."""
import argparse, base64, gzip, hashlib, io, json, tarfile, urllib.request
from pathlib import Path

def sha(b): return hashlib.sha256(b).hexdigest()

def build(port, out, archive=None):
    lock = json.loads((port/'electron-oh/inputs.lock.json').read_text())
    data = archive.read_bytes() if archive else urllib.request.urlopen(lock['baseline']['url'], timeout=60).read()
    assert sha(data) == lock['baseline']['sha256']
    assert 'sha512-'+base64.b64encode(hashlib.sha512(data).digest()).decode() == lock['baseline']['integrity']
    assert not out.exists(), 'Use a new output directory'
    out.mkdir(parents=True)
    with tarfile.open(fileobj=io.BytesIO(data)) as t:
        assert len(t.getnames()) == len(set(t.getnames()))
        assert all(m.isfile() and m.name.startswith('package/') and '..' not in Path(m.name).parts for m in t.getmembers())
        files = {m.name[8:]:t.extractfile(m).read() for m in t.getmembers()}
    assert not lock['patches'], 'No functional patch is required for console'
    meta = json.loads(files['package.json'])
    assert (meta['name'],meta['version']) == ('console','0.7.2')
    meta.update(name=lock['candidate']['name'],version=lock['candidate']['version'],repository=lock['repository'])
    meta['bugs'] = {'url':'https://github.com/ohos-ports-electron/ohos-ports-electron/issues'}
    files['package.json'] = (json.dumps(meta, indent=2)+'\n').encode()
    files['README.upstream.markdown'] = files.pop('README.markdown')
    files['README.md'] = (port/'electron-oh/PACKAGE_README.md').read_bytes()
    assert sha(files['README.md']) == lock['readmeSha256']
    buf=io.BytesIO()
    with tarfile.open(fileobj=buf,mode='w',format=tarfile.USTAR_FORMAT) as t:
        for name,data in sorted(files.items()):
            info=tarfile.TarInfo('package/'+name); info.size=len(data); info.mode=0o644; info.mtime=0
            t.addfile(info,io.BytesIO(data))
    # Stored DEFLATE blocks make the gzip bytes independent of zlib releases.
    packed=gzip.compress(buf.getvalue(),compresslevel=0,mtime=0)
    packed=packed[:8]+b'\x04\xff'+packed[10:]  # Canonical XFL and OS across Python/zlib builds.
    expected=lock['candidate'].get('sha256')
    assert not expected or sha(packed)==expected, 'Frozen candidate mismatch'
    (out/'candidate.tgz').write_bytes(packed)
    manifest={'name':meta['name'],'version':meta['version'],'sha256':sha(packed),'integrity':'sha512-'+base64.b64encode(hashlib.sha512(packed).digest()).decode(),'files':{n:sha(d) for n,d in files.items()},'baselineSha256':lock['baseline']['sha256']}
    (out/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
    print(json.dumps({k:v for k,v in manifest.items() if k!='files'}))

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--output',type=Path,required=True);p.add_argument('--archive',type=Path)
    a=p.parse_args();build(Path(__file__).resolve().parents[2],a.output,a.archive)
