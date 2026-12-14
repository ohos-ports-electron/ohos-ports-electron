#!/usr/bin/env python3
"""Rebuild jsdom from integrity-locked registry inputs, without device/signing data."""
from pathlib import Path
import time
import argparse,base64,hashlib,io,json,gzip,os,shutil,subprocess,tarfile,tempfile,urllib.request,concurrent.futures
PORT=Path(__file__).resolve().parents[2];E=PORT/'electron-oh';LOCK=json.loads((E/'inputs.lock.json').read_text())
def sha(b):return hashlib.sha256(b).hexdigest()
def fetch(url,integrity):
 for attempt in range(3):
  try:
   with urllib.request.urlopen(url,timeout=45) as r:b=r.read()
   break
  except (OSError,TimeoutError):
   if attempt==2:raise
   time.sleep(attempt+1)
 algorithm,digest=integrity.split('-',1);assert base64.b64encode(hashlib.new(algorithm,b).digest()).decode()==digest,'integrity mismatch: '+url
 return b
def unpack(b,dest):
 with tarfile.open(fileobj=io.BytesIO(b)) as t:
  seen=set()
  for m in t:
   assert m.name not in seen and m.name.startswith('package/') and '..' not in Path(m.name).parts and (m.isfile() or m.isdir()),'unsafe registry archive';seen.add(m.name)
   if m.isfile():
    f=dest/m.name.removeprefix('package/');f.parent.mkdir(parents=True,exist_ok=True);f.write_bytes(t.extractfile(m).read())
def apply(root,items):
 for item in items:
  f=PORT/item['path'];assert sha(f.read_bytes())==item['sha256'];subprocess.run(['patch','--batch','--fuzz=0','--no-backup-if-mismatch','-p1','-i',str(f)],cwd=root,check=True)
def archive(root):
 buf=io.BytesIO()
 with tarfile.open(fileobj=buf,mode='w',format=tarfile.PAX_FORMAT) as t:
  for rel,expected in sorted(LOCK['packageFiles'].items()):
   b=(root/rel).read_bytes();assert sha(b)==expected,'generated file mismatch: '+rel
   item=tarfile.TarInfo('package/'+rel);item.size=len(b);item.mode=0o644;item.mtime=0;t.addfile(item,io.BytesIO(b))
 out=io.BytesIO()
 with gzip.GzipFile(filename='',mode='wb',fileobj=out,mtime=0,compresslevel=9) as z:z.write(buf.getvalue())
 return out.getvalue()
def main():
 a=argparse.ArgumentParser();a.add_argument('--output',type=Path,required=True);args=a.parse_args()
 with tempfile.TemporaryDirectory(prefix='jsdom-port-') as temp:
  w=Path(temp);root=w/'package';b=fetch(LOCK['baseline']['url'],LOCK['baseline']['integrity']);assert sha(b)==LOCK['baseline']['sha256'];unpack(b,root)
  with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
   futures=[pool.submit(fetch,x['url'],x['integrity']) for x in LOCK['dependencies']]
   for x,f in zip(LOCK['dependencies'],futures):unpack(f.result(),root/x['path'])
  apply(root,LOCK['packagePatches']);shutil.copy2(E/'PACKAGE_README.md',root/'README.md')
  shutil.copytree(E/'build-tools',w/'tools');subprocess.run(['npm','ci','--no-audit','--no-fund'],cwd=w/'tools',check=True)
  env=dict(os.environ,ESBUILD_PATH=str(w/'tools/node_modules/esbuild'))
  subprocess.run(['node',str(E/'tools/convert-esm.cjs'),str(root/'node_modules'),str(w/'esm-conversion.json')],env=env,check=True)
  apply(root,LOCK['dependencyPatches']);b=archive(root)
  assert sha(b)==LOCK['candidate']['sha256'],'frozen candidate mismatch'
  args.output.mkdir(parents=True,exist_ok=True);(args.output/'candidate.tgz').write_bytes(b)
  manifest={**LOCK['candidate'],'sha256':sha(b),'integrity':'sha512-'+base64.b64encode(hashlib.sha512(b).digest()).decode(),'files':LOCK['packageFiles']};(args.output/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n');shutil.copy2(w/'esm-conversion.json',args.output/'esm-conversion.json');print(sha(b))
if __name__=='__main__':main()
