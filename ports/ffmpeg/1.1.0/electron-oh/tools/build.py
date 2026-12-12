#!/usr/bin/env python3
from pathlib import Path
import argparse,json,hashlib,urllib.request,tarfile,tempfile,subprocess,shutil,io,gzip
port=Path(__file__).resolve().parents[2];e=port/'electron-oh';lock=json.loads((e/'inputs.lock.json').read_text());sha=lambda b:hashlib.sha256(b).hexdigest()
a=argparse.ArgumentParser();a.add_argument('--binary',type=Path);a.add_argument('--baseline',type=Path);a.add_argument('--output',type=Path,required=True);args=a.parse_args();native=json.loads((e/'native-artifact.lock.json').read_text());raw=None
if args.binary:binary=args.binary.read_bytes()
else:
 raw=urllib.request.urlopen(native['url'],timeout=120).read();assert sha(raw)==native['sha256'],'native archive mismatch'
 with tarfile.open(fileobj=io.BytesIO(raw)) as t:binary=t.extractfile('bin/ffmpeg').read()
assert sha(binary)==lock['binary']['sha256'],'binary mismatch'
b=args.baseline.read_bytes() if args.baseline else urllib.request.urlopen(lock['baseline']['url'],timeout=60).read();assert sha(b)==lock['baseline']['sha256'],'baseline mismatch'
with tempfile.TemporaryDirectory(prefix='ffmpeg-port-') as w:
 w=Path(w)
 with tarfile.open(fileobj=io.BytesIO(b)) as t:
  names=t.getnames();assert len(names)==len(set(names))
  for m in t.getmembers():
   assert not m.issym() and not m.islnk() and not m.name.startswith('/') and '..' not in Path(m.name).parts
   if m.isfile():
    f=w/m.name;f.parent.mkdir(parents=True,exist_ok=True);f.write_bytes(t.extractfile(m).read())
 root=w/'package'
 for item in lock['packagePatches']:
  patch=port/item['path'];assert sha(patch.read_bytes())==item['sha256'];subprocess.run(['patch','--batch','--fuzz=0','-p1','-i',str(patch)],cwd=root,check=True)
 for src,dest in [(e/'PACKAGE_README.md',root/'README.md'),(e/'licenses/FFmpeg-LGPL-2.1.txt',root/'LICENSE'),(e/'build-ohos-ffmpeg.sh',root/'build-ohos-ffmpeg.sh')]:shutil.copy2(src,dest)
 f=root/'openharmony/arm64/ffmpeg';f.parent.mkdir(parents=True,exist_ok=True);f.write_bytes(binary)
 buf=io.BytesIO()
 with tarfile.open(fileobj=buf,mode='w',format=tarfile.PAX_FORMAT) as t:
  for rel,expected in sorted(lock['packageFiles'].items()):
   b=(root/rel).read_bytes();assert sha(b)==expected,rel;i=tarfile.TarInfo('package/'+rel);i.size=len(b);i.mode=0o755 if rel.endswith('/ffmpeg') or rel.endswith('.sh') else 0o644;i.mtime=0;t.addfile(i,io.BytesIO(b))
 compressed=io.BytesIO()
 with gzip.GzipFile(filename='',mode='wb',fileobj=compressed,mtime=0,compresslevel=9) as gz:gz.write(buf.getvalue())
 b=compressed.getvalue();assert sha(b)==lock['candidate']['sha256'],'candidate mismatch';args.output.mkdir(parents=True,exist_ok=True);(args.output/'candidate.tgz').write_bytes(b);(args.output/'manifest.json').write_text(json.dumps({**lock['candidate'],'files':lock['packageFiles']},indent=2));print(sha(b))
