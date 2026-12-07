#!/usr/bin/env python3
"""Verify current recipe, frozen bytes, archived four-target evidence and npm state."""
import argparse,base64,hashlib,io,json,os,subprocess,tarfile,tempfile,time,urllib.error,urllib.parse,urllib.request
from pathlib import Path
import release_channel as channel
PORT=Path(__file__).resolve().parents[2]
NAME='@ohos-ports-electron/vue-cli-plugin-electron-builder';VERSION='2.1.1-electron-oh.0'
REPO='ohos-ports-electron/ohos-ports-electron';WORKFLOW='vue-cli-plugin-electron-builder-electron-oh.yml'
ROLES=['node','electron34','electron37','electron40']
REGISTRY='https://registry.npmjs.org/'
def read(p):return json.loads(Path(p).read_text())
def sha(b):return hashlib.sha256(b).hexdigest()
def fh(p):return sha(Path(p).read_bytes())
def get(url):
 try:
  with urllib.request.urlopen(url,timeout=60) as r:return r.read()
 except urllib.error.HTTPError as e:
  if e.code==404:return None
  raise
def policy():return channel.resolve_policy(NAME,VERSION,read(PORT/'electron-oh/channel-override.json'))
def recipe():return {f.relative_to(PORT).as_posix():fh(f) for f in sorted(PORT.rglob('*')) if f.is_file() and '__pycache__' not in f.parts}
def verify(bundle,evidence_path=None):
 lock=read(PORT/'electron-oh/inputs.lock.json');m=read(bundle/'manifest.json');p=policy();channel.check_config(lock,p)
 raw=(bundle/'candidate.tgz').read_bytes()
 assert sha(raw)==lock['candidate']['sha256']==m['sha256'],'candidate mismatch'
 assert 'sha512-'+base64.b64encode(hashlib.sha512(raw).digest()).decode()==lock['candidate']['integrity']==m['integrity'],'integrity mismatch'
 with tarfile.open(fileobj=io.BytesIO(raw)) as t:
  assert len(t.getnames())==len(set(t.getnames()))
  assert all(x.isfile() and x.name.startswith('package/') and '..' not in Path(x.name).parts for x in t.getmembers())
  files={x.name[8:]:sha(t.extractfile(x).read()) for x in t.getmembers()}
  assert files==read(PORT/'electron-oh/package-inventory.json')==m['files']
  meta=json.load(t.extractfile('package/package.json'))
  assert (meta['name'],meta['version'])==(NAME,VERSION) and meta['repository']==lock['repository']
 if (bundle/'recipe-hashes.json').exists():assert read(bundle/'recipe-hashes.json')==recipe(),'recipe mismatch'
 if os.environ.get('GITHUB_SHA') and (bundle/'build-identity.json').exists():assert read(bundle/'build-identity.json')['commit']==os.environ['GITHUB_SHA']
 e=read(PORT/'electron-oh/release-evidence.json');assert e['status']=='ready' and e['candidateSha256']==m['sha256'];assert set(e['targets'])==set(ROLES)
 data=Path(evidence_path).read_bytes() if evidence_path else get(e['archive']['url'])
 assert data and sha(data)==e['archive']['sha256'],'evidence archive mismatch'
 with tarfile.open(fileobj=io.BytesIO(data)) as t:
  assert len(t.getnames())==len(set(t.getnames()))
  assert all(x.isfile() and '..' not in Path(x.name).parts and not x.name.startswith('/') for x in t.getmembers())
  assert set(t.getnames())==set(e['archive']['files'])
  for n,h in e['archive']['files'].items():assert sha(t.extractfile(n).read())==h
  plan=json.load(t.extractfile('demos/test-plan.json'));names={c['name'] for c in plan['cases'] if c.get('required',True)}
  assert plan['sourceFiles']['demos/shared/suite.cjs']==fh(PORT/'electron-oh/tests/suite.cjs')
  assert sha(t.extractfile('demos/shared/suite.cjs').read())==plan['sourceFiles']['demos/shared/suite.cjs']
  bridge=json.load(t.extractfile('reports/launcher-device.json'))
  assert bridge['status']=='passed' and bridge['candidateSha256']==m['sha256'] and len(bridge['runs'])==2
  assert len({r['pid'] for r in bridge['runs']})==2 and all(r['stopConfirmed'] and r['launcherStayedAliveAfterAaExit'] for r in bridge['runs'])
  for role in ROLES:
   for phase in ['baseline','candidate']:
    r=json.load(t.extractfile(f'reports/{phase}/{role}.json'))
    expected=m['sha256'] if phase=='candidate' else lock['baseline']['sha256']
    assert r['status'] in (['passed'] if phase=='candidate' else ['passed','failed']) and r['execution']=='device' and r['packageSha256']==expected and r['signatureVerified'] is True
    assert r['engineSha256']==e['targets'][role]['engineSha256'] and r['hapSha256']==e['targets'][role]['hapSha256']
    assert len(r['runs'])==2 and len({v['pid'] for v in r['runs']})==2 and len({v['runId'] for v in r['runs']})==2
    for i,v in enumerate(r['runs'],1):
     original=json.load(t.extractfile(f'reports/device/{role}/run{i}.json'))[phase];assert original==v
     assert v['packageSha256']==expected and v['platform'] in ['ohos','openharmony'] and v['arch']=='arm64'
     assert v['total']==v['expectedTotal']==len(names) and {c['name'] for c in v['results']}==names
     assert v['pass']==sum(c['status']=='passed' for c in v['results']) and v['fail']==sum(c['status']=='failed' for c in v['results'])
     if phase=='candidate':assert v['pass']==len(names) and v['fail']==0 and all(c['status']=='passed' for c in v['results'])
     assert bool(v['versions'].get('electron'))==(role!='node')
   assert e['targets'][role]['runs']==json.load(t.extractfile(f'reports/candidate/{role}.json'))['runs']
 return m
def host(bundle,evidence_path=None):
 m=verify(bundle,evidence_path)
 with tempfile.TemporaryDirectory(prefix='vcpeb-regression-') as tmp:
  d=Path(tmp)
  for name in ['package.json','package-lock.json']:(d/name).write_bytes((PORT/'electron-oh/tests'/name).read_bytes())
  (d/'candidate.tgz').write_bytes((bundle/'candidate.tgz').read_bytes())
  baseline=get(read(PORT/'electron-oh/inputs.lock.json')['baseline']['tarball'])
  assert sha(baseline)==read(PORT/'electron-oh/inputs.lock.json')['baseline']['sha256']
  (d/'baseline.tgz').write_bytes(baseline)
  subprocess.run(['npm','ci','--no-audit','--no-fund'],cwd=d,check=True)
  root=d/'node_modules/candidate-under-test'
  code="require(process.argv[1]).run(process.argv[2],{packageSha256:process.argv[3]}).then(r=>{console.log(JSON.stringify(r));process.exitCode=r.fail?1:0}).catch(e=>{console.error(e);process.exitCode=1})"
  subprocess.run(['node','-e',code,str(PORT/'electron-oh/tests/suite.cjs'),str(root),m['sha256']],check=True)
  subprocess.run(['node',str(PORT/'electron-oh/tests/launcher.cjs'),str(root)],check=True)

def guard():
 assert os.environ.get('ENABLE_ELECTRON_OH_PUBLISH')=='1','publication disabled'
 assert os.environ.get('GITHUB_REPOSITORY')==REPO and os.environ.get('GITHUB_EVENT_NAME')=='push' and os.environ.get('GITHUB_REF')=='refs/heads/main','untrusted publication event'
 assert os.environ.get('GITHUB_WORKFLOW_REF')==f'{REPO}/.github/workflows/{WORKFLOW}@refs/heads/main','wrong workflow'
 assert os.environ.get('GITHUB_ENVIRONMENT')=='npm-publish'
 assert subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()==os.environ['GITHUB_SHA']
def publish(bundle,evidence_path=None):
 guard();m=verify(bundle,evidence_path);p=policy()
 url=REGISTRY+urllib.parse.quote(NAME,safe='')
 existing=get(url+'/'+VERSION);uploaded=False
 if existing:
  meta=json.loads(existing);assert meta['dist']['integrity']==m['integrity'],'published version differs'
 else:
  subprocess.run(['python3',str(PORT/'electron-oh/tools/release_channel.py'),'run-publish','--package',NAME,'--version',VERSION,'--config',str(PORT/'electron-oh/inputs.lock.json'),'--override',str(PORT/'electron-oh/channel-override.json'),'--','npm','publish',str(bundle/'candidate.tgz'),'--tag',p.tag,'--access','public','--ignore-scripts','--provenance'],check=True);uploaded=True
 for attempt in range(12):
  value=get(url+'/'+VERSION)
  if value:
   meta=json.loads(value);tar=get(meta['dist']['tarball'])
   if tar:break
  if attempt==11:raise RuntimeError('npm visibility timeout')
  time.sleep(5)
 assert sha(tar)==m['sha256'] and meta['dist']['integrity']==m['integrity']
 doc=json.loads(get(url));tags=doc.get('dist-tags',{})
 for tag in p.required_tags:
  channel.check_tag_write(tag,VERSION,p)
  if tags.get(tag)!=VERSION:
   assert tag not in tags, 'Concurrent tag update detected; review before moving existing tag'
   subprocess.run(['npm','dist-tag','add',NAME+'@'+VERSION,tag,'--registry='+REGISTRY],check=True)
 doc=json.loads(get(url));assert all(doc['dist-tags'].get(t)==VERSION for t in p.required_tags)
 (bundle/'publication.json').write_text(json.dumps({'uploaded':uploaded,'registry':doc['dist-tags'],'sha256':sha(tar),'authentication':'OIDC upload' if uploaded else 'already-published; OIDC upload not exercised'},indent=2))
 print('Frozen npm bytes and required tags verified')
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('action',choices=['verify','bind','host','publish']);p.add_argument('--bundle',required=True,type=Path);p.add_argument('--evidence',type=Path);a=p.parse_args();a.bundle=a.bundle.resolve()
 if a.action=='bind':
  verify(a.bundle,a.evidence)
  (a.bundle/'recipe-hashes.json').write_text(json.dumps(recipe(),indent=2))
  (a.bundle/'build-identity.json').write_text(json.dumps({'commit':os.environ.get('GITHUB_SHA',subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip())}))
 elif a.action=='host':host(a.bundle,a.evidence)
 elif a.action=='publish':publish(a.bundle,a.evidence)
 else:verify(a.bundle,a.evidence);print('Verified frozen bytes, recipe and four-target archived device evidence')
