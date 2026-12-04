"""Download only declared inputs, verify exact hashes, and safely unpack natives."""
from pathlib import Path
import argparse,json,hashlib,subprocess,tarfile
P=Path(__file__).resolve().parents[2]
p=argparse.ArgumentParser();p.add_argument('--output',type=Path,required=True);a=p.parse_args();O=a.output.resolve();O.mkdir(parents=True,exist_ok=True)
lock=json.loads((P/'electron-oh/inputs.lock.json').read_text());native=json.loads((P/'electron-oh/native-inputs.lock.json').read_text())['nativeArchive'];evidence=json.loads((P/'electron-oh/release-evidence.json').read_text())['archive']
for name,item in [('baseline.tgz',lock['baseline']),('native.tar.gz',native),('evidence.tar.gz',evidence)]:
 f=O/name;subprocess.run(['curl','--fail','--location','--retry','3','--proto','=https',item['url'],'--output',str(f)],check=True)
 assert hashlib.sha256(f.read_bytes()).hexdigest()==item['sha256'],'download hash mismatch: '+name
with tarfile.open(O/'native.tar.gz') as t:
 names=t.getnames();assert len(names)==len(set(names));assert set(names)==set(native['members'])
 for m in t.getmembers():
  assert m.isfile() and not Path(m.name).is_absolute() and '..' not in Path(m.name).parts
  assert hashlib.sha256(t.extractfile(m).read()).hexdigest()==native['members'][m.name]
 t.extractall(O/'native',filter='data')
