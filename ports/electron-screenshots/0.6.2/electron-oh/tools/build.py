#!/usr/bin/env python3
"""Reconstruct from registry baseline + patches + locked source-built payload; preserve frozen tar bytes."""
import argparse,base64,hashlib,json,shutil,subprocess,tarfile,urllib.request
from pathlib import Path,PurePosixPath
A=Path(__file__).resolve().parents[1];PORT=A.parent

def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):return json.loads(p.read_text())
def fetch(spec,dest,local=None):
 if local:shutil.copyfile(local,dest)
 else:
  with urllib.request.urlopen(spec['url'],timeout=180) as r,dest.open('wb') as f:shutil.copyfileobj(r,f)
 assert sha(dest)==spec['sha256'],f'Input hash mismatch: {dest.name}'
 if spec.get('integrity'):assert 'sha512-'+base64.b64encode(hashlib.sha512(dest.read_bytes()).digest()).decode()==spec['integrity'],'Input integrity mismatch'
def unpack(archive,dest,prefix=''):
 with tarfile.open(archive) as t:
  seen=set()
  for m in t:
   n=PurePosixPath(m.name);assert not n.is_absolute() and '..' not in n.parts and (m.isfile() or m.isdir())
   assert m.name not in seen;seen.add(m.name)
   if not m.isfile():continue
   assert m.name.startswith(prefix);rel=m.name[len(prefix):];assert rel
   f=dest/rel;f.parent.mkdir(exist_ok=True,parents=True);f.write_bytes(t.extractfile(m).read());f.chmod(0o644)
def inventory(d):return {f.relative_to(d).as_posix():sha(f) for f in sorted(d.rglob('*')) if f.is_file()}
def main():
 p=argparse.ArgumentParser();p.add_argument('--output',type=Path,required=True);p.add_argument('--inputs',type=Path);p.add_argument('--baseline',type=Path);a=p.parse_args();out=a.output.resolve();out.mkdir(parents=True,exist_ok=False);lock=read(A/'inputs.lock.json')
 fetch(lock['baseline'],out/'baseline.tgz',a.baseline);unpack(out/'baseline.tgz',out/'package','package/')
 for n,h in lock['packagePatches'].items():
  patch=PORT/'patchs'/n;assert sha(patch)==h;subprocess.run(['patch','--batch','--fuzz=0','-p1','-i',str(patch)],cwd=out/'package',check=True)
 fetch(lock['builtPayload'],out/'built-payload.tar.gz',a.inputs/'built-payload.tar.gz' if a.inputs else None);unpack(out/'built-payload.tar.gz',out/'package')
 shutil.copyfile(A/'UPSTREAM_LICENSE',out/'package/LICENSE')
 shutil.copyfile(A/'package-template.json',out/'package/package.json');shutil.copyfile(A/'PACKAGE_README.md',out/'package/README.md')
 for n,h in lock['licenseFiles'].items():
  assert sha(A/'licenses'/n)==h;(out/'package/licenses').mkdir(exist_ok=True);shutil.copyfile(A/'licenses'/n,out/'package/licenses'/n)
 files=inventory(out/'package');assert files==read(A/'package-inventory.json'),'Reconstructed package differs'
 fetch(lock['frozenArchive'],out/'candidate.tgz',a.inputs/'candidate.tgz' if a.inputs else None)
 unpack(out/'candidate.tgz',out/'archive-check','package/');assert inventory(out/'archive-check')==files
 # Frozen gzip stream avoids platform/zlib repacking variance after complete reconstruction has been checked.
 m=dict(lock['candidate'],files=files);(out/'manifest.json').write_text(json.dumps(m,indent=2)+'\n');print(m['sha256'])
if __name__=='__main__':main()
