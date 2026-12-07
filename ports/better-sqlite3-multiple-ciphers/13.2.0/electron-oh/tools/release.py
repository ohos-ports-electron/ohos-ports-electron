#!/usr/bin/env python3
"""Verify a frozen tar build, run host regressions, and publish behind CI guards."""
import argparse
import sys
sys.path.insert(0,str(__import__("pathlib").Path(__file__).resolve().parent))
import release_channel as channel
import base64
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import tarfile
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

PORT=Path(__file__).resolve().parents[2]
REGISTRY='https://registry.npmjs.org/'
REPO='ohos-ports-electron/ohos-ports-electron'
WORKFLOW='.github/workflows/better-sqlite3-multiple-ciphers-electron-oh.yml'
NAME='@ohos-ports-electron/better-sqlite3-multiple-ciphers'
VERSION='13.2.0-electron-oh.0'
ROLES=['node','electron25','electron34','electron37','electron40']
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def read(p):return json.loads(Path(p).read_text())
def require(value,message):
 if not value:raise ValueError(message)
def get(url):
 try:
  with urllib.request.urlopen(url,timeout=45) as r:return r.read()
 except urllib.error.HTTPError as e:
  if e.code==404:return None
  raise
def metadata():
 data=get(REGISTRY+urllib.parse.quote(NAME,safe='')+'/'+VERSION)
 return json.loads(data) if data else None
def published_bytes(url,attempts=40):
 for attempt in range(attempts):
  raw=get(url)
  if raw is not None:return raw
  if attempt+1<attempts:
   print('Waiting for published tarball visibility',attempt+1,flush=True);time.sleep(15)
 raise ValueError('version metadata is visible but npm tarball is still processing after bounded observation')
def recipe_hashes():return {f.relative_to(PORT).as_posix():sha(f) for f in sorted(PORT.rglob('*')) if f.is_file() and not any(s in f.relative_to(PORT).parts for s in ['__pycache__','node_modules','.local'])}
def verify(bundle,evidence=True):
 lock=read(PORT/'electron-oh/inputs.lock.json')
 channel.check_config(lock,channel.resolve_policy(NAME,VERSION,read(PORT/'electron-oh/channel-override.json')))
 manifest=read(bundle/'manifest.json')
 require(lock['candidate']['name']==NAME and lock['candidate']['version']==VERSION,'wrong candidate identity')
 require(sha(bundle/'candidate.tgz')==lock['candidate']['sha256']==manifest['sha256'],'candidate SHA256 mismatch')
 data=(bundle/'candidate.tgz').read_bytes()
 require('sha512-'+base64.b64encode(hashlib.sha512(data).digest()).decode()==lock['candidate']['integrity']==manifest['integrity'],'integrity mismatch')
 with tarfile.open(fileobj=io.BytesIO(data)) as t:
  names=t.getnames();require(len(names)==len(set(names)),'duplicate archive members')
  require(all(m.isfile() and m.name.startswith('package/') and '..' not in Path(m.name).parts for m in t.getmembers()),'unsafe archive')
  files={m.name[8:]:hashlib.sha256(t.extractfile(m).read()).hexdigest() for m in t.getmembers()}
  require(files==manifest['packageFiles']==read(PORT/'electron-oh/package-inventory.json'),'package inventory mismatch')
  meta=json.load(t.extractfile('package/package.json'))
  require(meta['repository']==lock['repository'],'wrong repository identity')
  require(meta['name']==NAME and meta['version']==VERSION,'tgz identity mismatch')
  require(meta.get('scripts',{}).get('install')=='node install.cjs' and not any(k in meta.get('scripts',{}) for k in ['preinstall','postinstall']),'unexpected lifecycle script')
 require((bundle/'recipe-hashes.json').is_file(),'missing recipe binding')
 if (bundle/'recipe-hashes.json').exists():require(read(bundle/'recipe-hashes.json')==recipe_hashes(),'artifact recipe differs from current checkout')
 require((bundle/'build-identity.json').is_file(),'missing build identity')
 if (bundle/'build-identity.json').exists():
  identity=read(bundle/'build-identity.json')
  if os.environ.get('GITHUB_SHA'):require(identity['commit']==os.environ['GITHUB_SHA'],'artifact from another commit')
  for field,var in [('runId','GITHUB_RUN_ID'),('runAttempt','GITHUB_RUN_ATTEMPT')]:
   if os.environ.get(var):require(identity.get(field)==os.environ[var],'artifact from another CI run')
 if evidence:
  release=read(PORT/'electron-oh/release-evidence.json');require(release['status']=='ready','device evidence blocked')
  require(release['candidateSha256']==manifest['sha256'],'evidence candidate mismatch')
  require(set(release['targets'])==set(ROLES),'incomplete device matrix')
  archive=release['archive'];cached=os.environ.get('BS3MC_EVIDENCE_ARCHIVE');raw=Path(cached).read_bytes() if cached else get(archive['url']);require(raw is not None,'evidence archive missing')
  require(hashlib.sha256(raw).hexdigest()==archive['sha256'],'evidence archive SHA256 mismatch')
  with tarfile.open(fileobj=io.BytesIO(raw)) as t:
   names=t.getnames();require(len(names)==len(set(names)),'duplicate evidence member')
   require(all(m.isfile() and not Path(m.name).is_absolute() and '..' not in Path(m.name).parts for m in t.getmembers()),'unsafe evidence archive')
   plan=json.load(t.extractfile('electron-oh/13.2.0/demos/test-plan.json'));case_names=[c['name'] for c in plan['cases']]
   for filename in ['suite.cjs','worker.cjs']:
    member='electron-oh/13.2.0/demos/shared/'+filename
    require(hashlib.sha256(t.extractfile(member).read()).hexdigest()==sha(PORT/'electron-oh/tests'/filename)==plan['sourceFiles'][member],'host/device assertion source mismatch')
   for role in ROLES:
    for phase in ['baseline','candidate']:
     member='reports/'+phase+'/'+role+'/report.json';report=json.load(t.extractfile(member))
     require(report['kind']=='device' and report['signatureVerified'] is True,'unverified device report')
     require(report['status']==('passed' if phase=='candidate' else 'failed'),'unexpected phase outcome')
     expected=manifest['sha256'] if phase=='candidate' else lock['baseline']['sha256']
     require(report['packageSha256']==expected,'device report bound to other bytes')
     runs=report['runs'];require(len(runs)>=2 and len({r['pid'] for r in runs})>=2 and len({r['runId'] for r in runs})>=2,'missing cold starts')
     for r in runs:
      require(r['packageSha256']==expected and r['total']==r['expectedTotal']==len(case_names),'incomplete assertions')
      require(r['platform'] in ['ohos','openharmony'] and r['arch']=='arm64','host result disguised as device')
      if phase=='candidate':
       require(r['pass']==r['total'] and r['fail']==r['notRun']==0,'candidate assertions failed')
       require(r.get('targetInstallScriptResult',{}).get('mode')=='bundled-ohos','target installation branch not exercised')
       require(len(r['results'])==r['total'] and all(c['status']=='passed' for c in r['results']),'candidate not passed')
      else:
       require(r['pass']==1 and r['fail']==1 and r['notRun']==len(case_names)-2,'baseline must reproduce missing native addon')
       require(r['results'][0]['status']=='passed' and r['results'][1]['status']=='failed','baseline identity/load mismatch')
      result=r['resultSource'];raw=t.extractfile(result['path']).read()
      require(hashlib.sha256(raw).hexdigest()==result['sha256'],'atomic device JSON hash mismatch')
      actual=json.loads(raw);require({k:v for k,v in r.items() if k!='resultSource'}==actual,'report differs from raw device JSON')
      require([c['name'] for c in r['results']]==case_names,'test-plan coverage mismatch')
     summary=release['targets'][role][phase]
     require(summary['reportSha256']==hashlib.sha256(t.extractfile(member).read()).hexdigest(),'report differs from checked release evidence')
 print('Verified frozen bytes, current recipe and five-target device evidence')
 return manifest
def host(bundle):
 manifest=verify(bundle)
 with tempfile.TemporaryDirectory(prefix='bs3mc-host-') as d:
  root=Path(d);tgz=(bundle/'candidate.tgz').resolve()
  (root/'package.json').write_text(json.dumps({'private':True,'name':'bs3mc-host-regression','version':'1.0.0','dependencies':{NAME:str(tgz)}}))
  shutil_source=PORT/'electron-oh/tests/host.cjs'
  (root/'host.cjs').write_bytes(shutil_source.read_bytes())
  lock=read(PORT/'electron-oh/tests/package-lock.json');lock['packages']['']['dependencies'][NAME]=str(tgz);lock['packages']['node_modules/'+NAME]['resolved']='file:'+str(tgz);(root/'package-lock.json').write_text(json.dumps(lock))
  subprocess.run(['npm','ci','--no-audit','--no-fund','--registry='+REGISTRY],cwd=root,check=True)
  subprocess.run(['node','host.cjs'],cwd=root,check=True)
def guard(env=None):
 env=env or os.environ
 require(env.get('ENABLE_ELECTRON_OH_PUBLISH')=='1','publication disabled')
 for k,v in {'GITHUB_REPOSITORY':REPO,'GITHUB_EVENT_NAME':'push','GITHUB_REF':'refs/heads/main','GITHUB_ENVIRONMENT':'npm-publish','GITHUB_WORKFLOW_REF':REPO+'/'+WORKFLOW+'@refs/heads/main'}.items():require(env.get(k)==v,'untrusted publication context: '+k)
def oidc_tag(tag, method='PUT'):
 # npm dist-tag add returns early when the value already matches. Authenticate
 # without a fallback credential, then perform the guarded tag mutation.
 guard()
 require(method=='PUT','only required release tag writes are supported');channel.check_tag_write(tag,VERSION,channel.resolve_policy(NAME,VERSION,read(PORT/'electron-oh/channel-override.json')))
 url=os.environ.get('ACTIONS_ID_TOKEN_REQUEST_URL');credential=os.environ.get('ACTIONS_ID_TOKEN_REQUEST_TOKEN')
 require(url and credential and urllib.parse.urlsplit(url).scheme=='https','GitHub OIDC request identity missing')
 parts=urllib.parse.urlsplit(url);query=urllib.parse.parse_qsl(parts.query,keep_blank_values=True)
 query=[(k,v) for k,v in query if k!='audience']+[('audience','npm:registry.npmjs.org')]
 url=urllib.parse.urlunsplit(parts._replace(query=urllib.parse.urlencode(query)))
 request=urllib.request.Request(url,headers={'Authorization':'Bearer '+credential,'Accept':'application/json'})
 with urllib.request.urlopen(request,timeout=45) as response:identity=json.load(response)
 require(isinstance(identity.get('value'),str) and identity['value'],'GitHub OIDC token response missing')
 exchange=REGISTRY+'-/npm/v1/oidc/token/exchange/package/'+urllib.parse.quote(NAME,safe='')
 request=urllib.request.Request(exchange,method='POST',headers={'Authorization':'Bearer '+identity['value'],'Accept':'application/json'})
 with urllib.request.urlopen(request,timeout=45) as response:exchanged=json.load(response)
 require(isinstance(exchanged.get('token'),str) and exchanged['token'],'npm OIDC token response missing')
 print('GitHub OIDC token exchange succeeded; no fallback credential used',flush=True)
 endpoint=REGISTRY+'-/package/'+urllib.parse.quote(NAME,safe='')+'/dist-tags/'+tag
 request=urllib.request.Request(endpoint,data=json.dumps(VERSION).encode() if method=='PUT' else None,method=method,headers={'Authorization':'Bearer '+exchanged['token'],'Content-Type':'application/json'})
 with urllib.request.urlopen(request,timeout=45) as response:
  require(200<=response.status<300,'npm rejected OIDC dist-tag write');print('OIDC dist-tag '+method+' '+tag+': HTTP '+str(response.status),flush=True)
def oidc_tags(tags):
 # A successful registry mutation can consume the exchanged identity. Use a
 # fresh exchange per operation, as separate npm dist-tag invocations do.
 for tag in tags:oidc_tag(tag)
def wait_for_tags(attempts=12):
 for attempt in range(attempts):
  observed=json.loads(get(REGISTRY+urllib.parse.quote(NAME,safe='')))['dist-tags']
  if all(observed.get(tag)==VERSION for tag in ['latest','electron-oh']):
   channel.check_registry({'name':NAME,'dist-tags':observed},channel.resolve_policy(NAME,VERSION,read(PORT/'electron-oh/channel-override.json')));return observed
  if attempt+1<attempts:
   print('Waiting for electron-oh tag visibility',attempt+1,flush=True);time.sleep(10)
 raise ValueError('dist-tags not converged to latest and electron-oh')
def publish(bundle):
 guard();manifest=verify(bundle);current=metadata();uploaded=False
 if current:
  require(current['dist']['integrity']==manifest['integrity'],'version exists with other bytes')
  print('already-published; continue byte and tag verification')
 else:
  subprocess.run([sys.executable,str(PORT/'electron-oh/tools/release_channel.py'),'run-publish','--package',NAME,'--version',VERSION,'--config',str(PORT/'electron-oh/inputs.lock.json'),'--override',str(PORT/'electron-oh/channel-override.json'),'--','npm','publish',str(bundle/'candidate.tgz'),'--access','public','--tag','electron-oh','--ignore-scripts'],check=True);uploaded=True
  for attempt in range(40):
   current=metadata()
   if current:break
   print('Waiting for registry processing',attempt+1,flush=True);time.sleep(15)
  require(current is not None,'published package not visible after ten minutes')
 require(current['dist']['integrity']==manifest['integrity'],'registry integrity mismatch')
 raw=published_bytes(current['dist']['tarball']);require(hashlib.sha256(raw).hexdigest()==manifest['sha256'],'registry tarball changed frozen bytes')
 package=json.loads(get(REGISTRY+urllib.parse.quote(NAME,safe='')))
 # Historical electron-oh tags are preserved; only latest and electron-oh are managed.
 for tag in ['latest','electron-oh']:
  value=package['dist-tags'].get(tag)
  stub=package.get('versions',{}).get(value,{}) if value=='0.0.0-stage' else {}
  official_stub=(stub.get('stub') is True and stub.get('name')==NAME and stub.get('version')=='0.0.0-stage')
  require(value in [None,VERSION,'13.0.4-beta.0-electron-oh.0'] or official_stub,'tag differs from the explicitly upgraded release; refusing rollback')
 oidc_tags(['latest','electron-oh'])
 # Do not delete or update historical legacy tags.
 observed=wait_for_tags()
 print(json.dumps({'uploaded':uploaded,'registrySha256':hashlib.sha256(raw).hexdigest(),'distTags':observed},indent=2))
def main():
 p=argparse.ArgumentParser();p.add_argument('action',choices=['verify','host','bind','publish']);p.add_argument('--bundle',type=Path,required=True);a=p.parse_args();bundle=a.bundle.resolve()
 if a.action=='bind':
  (bundle/'recipe-hashes.json').write_text(json.dumps(recipe_hashes(),indent=2)+'\n')
  try:commit=subprocess.check_output(['git','rev-parse','HEAD'],cwd=PORT,text=True).strip()
  except subprocess.CalledProcessError:commit=None
  (bundle/'build-identity.json').write_text(json.dumps({'commit':commit,'recipeSha256':sha(bundle/'recipe-hashes.json'),'runId':os.environ.get('GITHUB_RUN_ID'),'runAttempt':os.environ.get('GITHUB_RUN_ATTEMPT')},indent=2)+'\n')
 elif a.action=='verify':verify(bundle)
 elif a.action=='host':host(bundle)
 else:publish(bundle)
if __name__=='__main__':main()
