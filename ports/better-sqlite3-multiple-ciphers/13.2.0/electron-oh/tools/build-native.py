"""Compile exact npm sources; generate only required N-API forwarders from headers."""
from pathlib import Path
import argparse,ast,subprocess,json,hashlib,re,shutil,datetime
R=Path(__file__).resolve().parents[1]
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
p=argparse.ArgumentParser();p.add_argument('--source',type=Path,required=True);p.add_argument('--output',type=Path,required=True);p.add_argument('--ndk',type=Path,required=True);p.add_argument('--headers',type=Path,required=True);p.add_argument('--java',type=Path,required=True);p.add_argument('--signer',type=Path,required=True);a=p.parse_args()
out=a.output.resolve();out.mkdir(parents=True,exist_ok=True);src=a.source.resolve();ndk=a.ndk.resolve();headers=a.headers.resolve();bin=ndk/'llvm/bin'
log=[]
def run(args):
 log.append(' '.join(map(str,args)));r=subprocess.run(list(map(str,args)),text=True,capture_output=True);log.append(r.stdout+r.stderr);(out/'build.log').write_text('\n'.join(log))
 if r.returncode:raise RuntimeError(r.stderr[-5000:])
 return r.stdout
locked=json.loads((R/'native-inputs.lock.json').read_text())
assert {name:sha(headers/name) for name in locked['headers']}==locked['headers'], 'Node API header mismatch'
assert json.loads((src/'node_modules/node-addon-api/package.json').read_text())['version']==locked['nodeAddonApi'], 'node-addon-api version mismatch'
assert {f.relative_to(src).as_posix():sha(f) for folder in ['src','deps'] for f in (src/folder).rglob('*') if f.is_file()}==locked['sourceFiles'], 'patched native source mismatch'
assert run([bin/'clang','--version']).splitlines()[0]==locked['compiler'], 'compiler version mismatch'
common=['--target=aarch64-linux-ohos','--sysroot='+str(ndk/'sysroot'),'-O3','-fPIC','-march=armv8-a+crypto','-ffile-prefix-map='+str(src)+'=/usr/src/bs3mc','-ffile-prefix-map='+str(out)+'=/usr/src/build']
defines=ast.literal_eval((src/'deps/defines.gypi').read_text())['defines'];sql=src/'deps/sqlite3'
run([bin/'clang',*common,'-std=c99','-w','-DNDEBUG','-DHAVE_MREMAP=0',*['-D'+d for d in defines],'-I'+str(sql),'-c',sql/'sqlite3.c','-o',out/'sqlite3.o'])
run([bin/'clang++',*common,'-std=c++20','-fvisibility=hidden','-fvisibility-inlines-hidden','-DNAPI_VERSION=8','-DNAPI_DISABLE_CPP_EXCEPTIONS','-DNODE_API_SWALLOW_UNTHROWABLE_EXCEPTIONS','-I'+str(src/'node_modules/node-addon-api'),'-I'+str(headers),'-I'+str(sql),'-c',src/'src/better_sqlite3.cpp','-o',out/'addon.o'])
undefined=run([bin/'llvm-nm','--undefined-only',out/'addon.o']);symbols=sorted(set(re.findall(r'\b((?:napi_|node_api_)\w+)\s*$',undefined,re.M)))
prototypes={}
for name in ['node_api.h','js_native_api.h']:
 text=(headers/name).read_text();text=re.sub(r'/\*.*?\*/|//[^\n]*','',text,flags=re.S)
 for ret,name,params in re.findall(r'NAPI_EXTERN\s+(?:NAPI_NO_RETURN\s+)?(\w+)\s+NAPI_CDECL\s+((?:napi_|node_api_)\w+)\s*\(([^;]+?)\)\s*;',text,re.S):prototypes[name]=(ret,params)
code=['// MIT; generated from Node C API declarations. No vendor shim binary.','#include <node_api.h>','#include <dlfcn.h>','#include <cstdio>','#include <cstdlib>',
 'static void* resolve(const char* name) { static void* handle=dlopen("libelectron.so", RTLD_NOW|RTLD_LOCAL); void* fn=handle?dlsym(handle,name):nullptr; if(!fn){fprintf(stderr,"bs3mc missing Electron symbol: %s\\n",name);abort();} return fn; }']
for name in symbols:
 ret,params=prototypes[name];names=[]
 for param in params.split(','):
  if param.strip()=='void':continue
  match=re.search(r'(\w+)\s*(?:\[[^\]]*\])?\s*$',param);assert match,(name,param);names.append(match.group(1))
 code.append('extern "C" '+ret+' '+name+'('+params+') { static auto fn=reinterpret_cast<decltype(&'+name+')>(resolve("'+name+'")); '+('return ' if ret!='void' else '')+'fn('+','.join(names)+');'+(' __builtin_unreachable();' if name=='napi_fatal_error' else '')+' }')
(out/'napi-forwarders.cpp').write_text('\n'.join(code)+'\n')
run([bin/'clang++',*common,'-std=c++20','-DNAPI_VERSION=8','-I'+str(headers),'-c',out/'napi-forwarders.cpp','-o',out/'forwarders.o'])
for target in ['node','electron']:
 dest=out/target;dest.mkdir(exist_ok=True)
 args=[bin/'clang++',*common[:2],'-shared',out/'addon.o',out/'sqlite3.o']
 if target=='electron':args += [out/'forwarders.o','-Wl,--no-undefined','-static-libstdc++']
 args += ['-Wl,-z,max-page-size=0x1000','-Wl,-Bsymbolic','-Wl,--exclude-libs,ALL','-lc','-o',dest/'better_sqlite3.node'];run(args)
 run([bin/'llvm-strip','--strip-unneeded',dest/'better_sqlite3.node'])
 run([bin/'clang',*common,'-std=c99','-shared','-I'+str(sql),src/'deps/test_extension.c','-o',dest/'test_extension.so'])
 run([bin/'llvm-strip','--strip-unneeded',dest/'test_extension.so'])
 (dest/'elf.txt').write_text(run([bin/'llvm-readelf','-h','-d',dest/'better_sqlite3.node'])+run([bin/'llvm-nm','-D','--undefined-only',dest/'better_sqlite3.node']))
unsignedOutputs={str(f.relative_to(out)):sha(f) for f in out.rglob('*') if f.suffix in ['.node','.so']}
java=a.java.resolve();signer=a.signer.resolve()
for f in [p for p in out.rglob('*') if p.suffix in ['.node','.so']]:
 signed=f.with_name(f.name+'.signed');run([java,'-jar',signer,'sign','-inFile',f,'-outFile',signed,'-selfSign','1']);signed.replace(f)
manifest={'builtAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'sourceVersion':json.loads((src/'package.json').read_text())['version'],'napiVersion':8,'compiler':run([bin/'clang','--version']).splitlines()[0],'sourceFiles':{f.relative_to(src).as_posix():sha(f) for folder in ['src','deps'] for f in (src/folder).rglob('*') if f.is_file()},'headers':{n:sha(headers/n) for n in ['node_api.h','node_api_types.h','js_native_api.h','js_native_api_types.h']},'nodeAddonApiVersion':json.loads((src/'node_modules/node-addon-api/package.json').read_text())['version'],'forwardedSymbols':symbols,'forwarderSourceSha256':sha(out/'napi-forwarders.cpp'),'outputs':{str(f.relative_to(out)):sha(f) for f in out.rglob('*') if f.suffix in ['.node','.so']},'secondFullNativeRebuild':'not-run','binarySigning':{'toolSha256':sha(signer),'mode':'selfSign 1','unsignedOutputs':unsignedOutputs}}
(out/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n');print(json.dumps({'outputs':manifest['outputs'],'forwardedSymbols':len(symbols)},indent=2))
