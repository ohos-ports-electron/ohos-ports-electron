#!/usr/bin/env python3
"""Compile native C, TypeScript and React from exact upstream commit; SDK/shim are explicit inputs."""
import argparse,hashlib,json,os,subprocess,tarfile,urllib.request
from pathlib import Path
A=Path(__file__).resolve().parents[1];P=A.parent
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
p=argparse.ArgumentParser();p.add_argument('--sdk',type=Path,required=True);p.add_argument('--napi-library',type=Path,required=True);p.add_argument('--source',type=Path);p.add_argument('--output',type=Path,required=True);a=p.parse_args();out=a.output.resolve();out.mkdir(parents=True,exist_ok=False)
lock=json.loads((A/'inputs.lock.json').read_text());native=json.loads((A/'native-inputs.lock.json').read_text());shim=a.napi_library.resolve();assert sha(shim/'lib/libshim.a')==native['shim']['sha256']
assert sha(a.sdk/'default/openharmony/native/oh-uni-package.json')==native['sdkMetadataSha256'],'SDK metadata mismatch'
for n,h in native['shim']['headers'].items():assert sha(shim/n)==h
source=a.source
if not source:source=out/'source.tar';source.write_bytes(urllib.request.urlopen(lock['source']['url'],timeout=180).read())
assert sha(source)==lock['source']['sha256'];src=out/'source';src.mkdir()
with tarfile.open(source) as t:
 for m in t:assert not Path(m.name).is_absolute() and '..' not in Path(m.name).parts and (m.isdir() or m.isfile())
 t.extractall(src)
for n,h in lock['sourcePatches'].items():
 f=P/'patchs'/n;assert sha(f)==h;subprocess.run(['patch','--batch','--fuzz=0','-p1','-i',str(f)],cwd=src,check=True)
assert sha(src/'pnpm-lock.yaml')==sha(A/'tests/source-pnpm-lock.yaml')
caps={'capabilities':{'sdk':{'path':str(a.sdk.resolve())},'electron_toolchain':{'napi_include_dir':str(shim/'include/electron_node/src'),'napi_shim':str(shim/'lib/libshim.a')}}};(out/'.ohos-adaptation-pc').mkdir();(out/'.ohos-adaptation-pc/00-env.json').write_text(json.dumps(caps))
env=dict(os.environ,ELECTRON_SKIP_BINARY_DOWNLOAD='1',DEVECO_SDK_HOME=str(a.sdk.resolve()))
# Dev dependency bootstrap only. Package-consumer normal npm install is separately exercised without ignore-scripts.
subprocess.run(['npx','--yes','pnpm@10.27.0','install','--frozen-lockfile','--ignore-scripts'],cwd=src,env=env,check=True)
subprocess.run(['node','scripts/build-harmony.cjs','build'],cwd=src,env=env,check=True)
stage=src/'.adapt-staging/functional-electron';expected=json.loads((A/'source-output-inventory.json').read_text())
for n,h in expected.items():assert sha(stage/n)==h,'Source output mismatch: '+n
print('Native, library and editor source outputs verified')
