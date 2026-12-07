#!/usr/bin/env python3
import argparse,base64,gzip,hashlib,io,json,shutil,subprocess,tarfile,urllib.request
from pathlib import Path
port=Path(__file__).resolve().parents[2]
a=argparse.ArgumentParser();a.add_argument('--baseline',type=Path);a.add_argument('--output',type=Path,required=True);args=a.parse_args();out=args.output.resolve();out.mkdir(parents=True,exist_ok=False)
lock=json.loads((port/'electron-oh/inputs.lock.json').read_text());raw=args.baseline.read_bytes() if args.baseline else urllib.request.urlopen(lock['baseline']['tarball'],timeout=60).read()
assert hashlib.sha256(raw).hexdigest()==lock['baseline']['sha256'];assert 'sha512-'+base64.b64encode(hashlib.sha512(raw).digest()).decode()==lock['baseline']['integrity']
with tarfile.open(fileobj=io.BytesIO(raw)) as t:
 members=t.getmembers();assert len({m.name for m in members})==len(members)
 for m in members:assert (m.name=='package' or m.name.startswith('package/')) and '..' not in Path(m.name).parts and (m.isfile() or m.isdir())
 t.extractall(out)  # Every path and member type was validated above; links are rejected.
pkg=out/'package'
for name,sha in lock['patches'].items():
 p=port/name;assert hashlib.sha256(p.read_bytes()).hexdigest()==sha;subprocess.run(['git','apply',str(p)],cwd=pkg,check=True)
shutil.copy2(port/'electron-oh/package.json',pkg/'package.json');shutil.copy2(port/'electron-oh/PACKAGE_README.md',pkg/'README-HarmonyOS.md')
files={};buffer=io.BytesIO()
with tarfile.open(fileobj=buffer,mode='w',format=tarfile.PAX_FORMAT) as t:
 for f in sorted(pkg.rglob('*')):
  if not f.is_file():continue
  name=f.relative_to(pkg).as_posix();data=f.read_bytes();files[name]=hashlib.sha256(data).hexdigest();info=tarfile.TarInfo('package/'+name);info.size=len(data);info.mode=0o755 if f.stat().st_mode&0o111 else 0o644;info.mtime=0;t.addfile(info,io.BytesIO(data))
compressed=io.BytesIO()
with gzip.GzipFile(fileobj=compressed,mode='wb',filename='',mtime=0,compresslevel=9) as gz:gz.write(buffer.getvalue())
raw=compressed.getvalue();(out/'candidate.tgz').write_bytes(raw);meta=json.loads((pkg/'package.json').read_text());manifest={'name':meta['name'],'version':meta['version'],'sha256':hashlib.sha256(raw).hexdigest(),'integrity':'sha512-'+base64.b64encode(hashlib.sha512(raw).digest()).decode(),'files':files};(out/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n');print(json.dumps({k:v for k,v in manifest.items() if k!='files'}))
