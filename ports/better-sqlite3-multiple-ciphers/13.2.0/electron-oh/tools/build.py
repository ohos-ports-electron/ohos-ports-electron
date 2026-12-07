from pathlib import Path
import argparse,tarfile,hashlib,json,subprocess,shutil,io,gzip,base64
p=argparse.ArgumentParser();p.add_argument('--port',required=True,type=Path);p.add_argument('--baseline',required=True,type=Path);p.add_argument('--native',required=True,type=Path);p.add_argument('--output',required=True,type=Path);a=p.parse_args()
P=a.port.resolve();E=P/'electron-oh';O=a.output.resolve();O.mkdir(parents=True,exist_ok=True);lock=json.loads((E/'inputs.lock.json').read_text())
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
assert sha(a.baseline)==lock['baseline']['sha256']
assert sha(a.native/'manifest.json')==lock['nativeManifestSha256']
assert not (O/'package').exists(),'use a new output directory'
with tarfile.open(a.baseline) as t:
 assert len(t.getnames())==len(set(t.getnames()))
 assert all(m.name.startswith('package/') and '..' not in Path(m.name).parts and (m.isfile() or m.isdir()) for m in t.getmembers())
 t.extractall(O,filter='data')
tree=O/'package'
for patch in lock['packagePatches']:
 assert sha(P/patch['file'])==patch['sha256']
 subprocess.run(['patch','--batch','--fuzz=0','-p1','-i',str(P/patch['file'])],cwd=tree,check=True)
for src,dest in [('node/better_sqlite3.node','openharmony-arm64.node'),('electron/better_sqlite3.node','electron-oh-arm64.node'),('electron/test_extension.so','test_extension.so')]:
 assert sha(a.native/src)==lock['nativeOutputs'][src];shutil.copyfile(a.native/src,tree/'prebuilds'/dest)
shutil.copyfile(a.native/'manifest.json',tree/'native-manifest.json')
for f in (E/'licenses').iterdir():
 assert sha(f)==lock['supportFiles'][f.relative_to(E).as_posix()]
 (tree/'third_party').mkdir(exist_ok=True);shutil.copyfile(f,tree/'third_party'/f.name)
shutil.copyfile(tree/'README.md',tree/'README.upstream.md');shutil.copyfile(E/'PACKAGE_README.md',tree/'README.md')
meta=json.loads((tree/'package.json').read_text());assert all(meta[k]==lock['candidate'][k] for k in ['name','version'])
raw=io.BytesIO();files={}
with tarfile.open(fileobj=raw,mode='w',format=tarfile.USTAR_FORMAT) as tar:
 for f in sorted(tree.rglob('*')):
  if not f.is_file():continue
  rel=f.relative_to(tree).as_posix();files[rel]=sha(f);info=tarfile.TarInfo('package/'+rel);info.size=f.stat().st_size;info.mode=0o644;info.mtime=0;tar.addfile(info,io.BytesIO(f.read_bytes()))
tgz=gzip.compress(raw.getvalue(),compresslevel=9,mtime=0);tgz=tgz[:9]+b'\xff'+tgz[10:];(O/'candidate.tgz').write_bytes(tgz)
receipt={'path':'candidate.tgz','sha256':hashlib.sha256(tgz).hexdigest(),'integrity':'sha512-'+base64.b64encode(hashlib.sha512(tgz).digest()).decode(),'packageFiles':files}
assert receipt['sha256']==lock['candidate']['sha256'] and receipt['integrity']==lock['candidate']['integrity'], 'frozen candidate mismatch'
assert receipt['packageFiles']==json.loads((E/'package-inventory.json').read_text()), 'frozen file inventory mismatch'
(O/'manifest.json').write_text(json.dumps(receipt,indent=2)+'\n');print(json.dumps({k:v for k,v in receipt.items() if k!='packageFiles'},indent=2))
