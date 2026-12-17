#!/usr/bin/env python3
"""Verify a frozen tar build, run host regressions, and publish behind CI guards."""
import argparse
import shutil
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
WORKFLOW='.github/workflows/livekit-client-electron-oh.yml'
NAME='@ohos-ports-electron/livekit-client'
VERSION='2.26.3-electron-oh.0'
import release_channel as channel
POLICY=channel.resolve_policy(NAME,VERSION,json.loads((PORT/'electron-oh/channel-override.json').read_text()))
ROLES=['node','electron34','electron37','electron40']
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
 lock=read(PORT/'electron-oh/inputs.lock.json');channel.check_config(lock,POLICY)
 require(lock.get('distTag')=='electron-oh' and lock.get('requiredDistTags')==['latest','electron-oh'],'active channel must be electron-oh with latest and electron-oh tags')
 manifest=read(bundle/'manifest.json')
 require(manifest['name']==NAME and manifest['version']==VERSION,'wrong candidate identity')
 require(sha(bundle/'candidate.tgz')==lock['candidate']['sha256']==manifest['sha256'],'candidate SHA256 mismatch')
 data=(bundle/'candidate.tgz').read_bytes()
 require('sha512-'+base64.b64encode(hashlib.sha512(data).digest()).decode()==lock['candidate']['integrity']==manifest['integrity'],'integrity mismatch')
 with tarfile.open(fileobj=io.BytesIO(data)) as t:
  names=t.getnames();require(len(names)==len(set(names)),'duplicate archive members')
  require(all(m.isfile() and m.name.startswith('package/') and '..' not in Path(m.name).parts for m in t.getmembers()),'unsafe archive')
  files={m.name[8:]:hashlib.sha256(t.extractfile(m).read()).hexdigest() for m in t.getmembers()}
  require(files==manifest['files']==read(PORT/'electron-oh/package-inventory.json'),'package inventory mismatch')
  meta=json.load(t.extractfile('package/package.json'))
  require(meta['repository']==lock['repository'],'wrong repository identity')
  require(not any(k in meta.get('scripts',{}) for k in ['preinstall','install','postinstall']),'unexpected lifecycle script')
 if os.environ.get('GITHUB_ACTIONS')=='true':require((bundle/'recipe-hashes.json').is_file() and (bundle/'build-identity.json').is_file(),'CI artifact missing recipe/commit identity')
 if (bundle/'recipe-hashes.json').exists():require(read(bundle/'recipe-hashes.json')==recipe_hashes(),'artifact recipe differs from current checkout')
 if (bundle/'build-identity.json').exists():
  identity=read(bundle/'build-identity.json')
  if os.environ.get('GITHUB_SHA'):require(identity['commit']==os.environ['GITHUB_SHA'],'artifact from another commit')
 if evidence:
  release=read(PORT/'electron-oh/release-evidence.json');require(release['status']=='ready','device evidence blocked')
  require(release['candidateSha256']==manifest['sha256'],'evidence candidate mismatch')
  require(set(release['targets'])==set(ROLES),'incomplete device matrix')
  archive=release['archive'];raw=get(archive['url']);require(raw is not None,'evidence archive missing')
  require(hashlib.sha256(raw).hexdigest()==archive['sha256'],'evidence archive SHA256 mismatch')
  with tarfile.open(fileobj=io.BytesIO(raw)) as t:
   names=t.getnames();require(len(names)==len(set(names)),'duplicate evidence member')
   for role in ROLES:
    for phase in ['baseline','candidate']:
     member='reports/'+phase+'/'+role+'/report.json';report=json.load(t.extractfile(member))
     require(report['execution']=='device' and (report['status']=='passed' if phase=='candidate' else report['status'] in ['passed','failed']),'device phase invalid')
     expected=manifest['sha256'] if phase=='candidate' else lock['baseline']['sha256']
     require(report['packageSha256']==expected,'device report bound to other bytes')
     runs=report['runs'];require(len(runs)>=2 and len({r['pid'] for r in runs})>=2 and len({r['runId'] for r in runs})>=2,'missing cold starts')
     for r in runs:
      require(r['packageSha256']==expected and len(r['results'])==r['expectedTotal'] and r['total']==r['pass']+r['fail']+r.get('notRun',0) and r['expectedTotal']==r['total'],'incomplete assertions')
      if phase=='candidate':require(r['pass']==r['total'] and r['fail']==0 and all(c['status']=='passed' for c in r['results']),'candidate assertions not passed')
      else:require(r['status'] in ['passed','failed'],'baseline status invalid')
      if phase=='candidate':
       plan_cases=read(PORT/'electron-oh/tests/test-plan.json')['cases'];expected_names={x['name'] for x in plan_cases if role!='node' or x.get('scope')!='electron'};require({x['name'] for x in r['results']}==expected_names,'test-plan coverage mismatch')
       require(all(a['status']=='passed' for x in r['results'] for a in x.get('assertions',[])),'nested assertion failed')
     summary=release['targets'][role][phase]
     require(summary['reportSha256']==hashlib.sha256(t.extractfile(member).read()).hexdigest(),'report differs from checked release evidence')
 print('Verified frozen bytes, current recipe'+(' and four-target device evidence' if evidence else '; local artifact-only check'))
 return manifest
def host(bundle):
 manifest=verify(bundle)
 with tempfile.TemporaryDirectory(prefix='livekit-client-host-') as d:
  root=Path(d)
  lock=read(PORT/'electron-oh/tests/package-lock.json');require(lock['packages']['node_modules/'+NAME]['integrity']==manifest['integrity'],'host test lock references a different candidate integrity');lock['packages']['']['dependencies'][NAME]=str((bundle/'candidate.tgz').resolve());lock['packages']['node_modules/'+NAME]['resolved']='file:'+str((bundle/'candidate.tgz').resolve());(root/'package-lock.json').write_text(json.dumps(lock))
  package={'name':'livekit-client-candidate-validation','version':'1.0.0','private':True,'dependencies':lock['packages']['']['dependencies']}
  (root/'package.json').write_text(json.dumps(package))
  shutil.copyfile(PORT/'electron-oh/tests/host.cjs',root/'host.cjs')
  shutil.copytree(PORT/'electron-oh/tests/shared',root/'shared')
  (root/'config.json').write_text(json.dumps({'packageName':NAME,'packageVersion':VERSION,'files':manifest['files'],'sha256':manifest['sha256']}))
  subprocess.run(['npm','ci','--no-audit','--no-fund','--registry='+REGISTRY],cwd=root,check=True)
  subprocess.run(['node','host.cjs'],cwd=root,check=True)
def guard(env=None):
 env=env or os.environ
 require(env.get('ENABLE_ELECTRON_OH_PUBLISH')=='1','publication disabled')
 for k,v in {'GITHUB_REPOSITORY':REPO,'GITHUB_EVENT_NAME':'push','GITHUB_REF':'refs/heads/main','GITHUB_ENVIRONMENT':'npm-publish','GITHUB_WORKFLOW_REF':REPO+'/'+WORKFLOW+'@refs/heads/main'}.items():require(env.get(k)==v,'untrusted publication context: '+k)
def check_existing_tag(value,lock):
 allowed=[None,VERSION]
 if lock.get('bootstrap',{}).get('placeholderVersion')=='0.0.0-stage':allowed.append('0.0.0-stage')
 require(value in allowed,'tag points to another release; refusing automatic rollback')
def oidc_tags(tags):
 for tag in tags:
  guard();channel.check_tag_write(tag,VERSION,POLICY)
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
  channel.check_tag_write(tag,VERSION,POLICY)
  endpoint=REGISTRY+'-/package/'+urllib.parse.quote(NAME,safe='')+'/dist-tags/'+tag
  request=urllib.request.Request(endpoint,data=json.dumps(VERSION).encode(),method='PUT',headers={'Authorization':'Bearer '+exchanged['token'],'Content-Type':'application/json'})
  with urllib.request.urlopen(request,timeout=45) as response:
   require(200<=response.status<300,'npm rejected OIDC dist-tag write')
   print('OIDC dist-tag PUT '+tag+': HTTP '+str(response.status),flush=True)
def wait_for_tags(attempts=12):
 for attempt in range(attempts):
  observed=json.loads(get(REGISTRY+urllib.parse.quote(NAME,safe='')))['dist-tags']
  if all(observed.get(tag)==VERSION for tag in ['latest','electron-oh']):return observed
  if attempt+1<attempts:
   print('Waiting for required tag visibility',attempt+1,flush=True);time.sleep(10)
 raise ValueError('dist-tags not converged to latest and electron-oh ')
def publish(bundle):
 guard();require(os.environ.get('GITHUB_SHA')==subprocess.check_output(['git','rev-parse','HEAD'],cwd=PORT,text=True).strip(),'publish checkout SHA mismatch');manifest=verify(bundle);current=metadata();uploaded=False
 if current:
  require(current['dist']['integrity']==manifest['integrity'],'version exists with other bytes')
  print('already-published; continue byte and tag verification')
 else:
  subprocess.run(['python3',str(PORT/'electron-oh/tools/release_channel.py'),'run-publish','--package',NAME,'--version',VERSION,'--config',str(PORT/'electron-oh/inputs.lock.json'),'--override',str(PORT/'electron-oh/channel-override.json'),'--','npm','publish',str(bundle/'candidate.tgz'),'--access','public','--tag','electron-oh','--provenance','--ignore-scripts'],check=True);uploaded=True
  for attempt in range(40):
   current=metadata()
   if current:break
   print('Waiting for registry processing',attempt+1,flush=True);time.sleep(15)
  require(current is not None,'published package not visible after ten minutes')
 require(current['dist']['integrity']==manifest['integrity'],'registry integrity mismatch')
 raw=published_bytes(current['dist']['tarball']);require(hashlib.sha256(raw).hexdigest()==manifest['sha256'],'registry tarball changed frozen bytes')
 package=json.loads(get(REGISTRY+urllib.parse.quote(NAME,safe='')))
 for tag in ['latest','electron-oh']:
  value=package['dist-tags'].get(tag)
  check_existing_tag(value,read(PORT/'electron-oh/inputs.lock.json'))
 missing=[tag for tag in POLICY.required_tags if package['dist-tags'].get(tag)!=VERSION]
 if missing:oidc_tags(missing)
 observed=wait_for_tags()
 channel.check_registry(json.loads(get(REGISTRY+urllib.parse.quote(NAME,safe=''))),POLICY)
 print(json.dumps({'uploaded':uploaded,'registrySha256':hashlib.sha256(raw).hexdigest(),'distTags':observed},indent=2))
def main():
 p=argparse.ArgumentParser();p.add_argument('action',choices=['verify','host','bind','publish']);p.add_argument('--bundle',type=Path,required=True);a=p.parse_args();bundle=a.bundle.resolve()
 if a.action=='bind':
  (bundle/'recipe-hashes.json').write_text(json.dumps(recipe_hashes(),indent=2)+'\n')
  try:commit=subprocess.check_output(['git','rev-parse','HEAD'],cwd=PORT,text=True).strip()
  except subprocess.CalledProcessError:commit=None
  (bundle/'build-identity.json').write_text(json.dumps({'commit':commit,'recipeSha256':sha(bundle/'recipe-hashes.json')},indent=2)+'\n')
 elif a.action=='verify':verify(bundle)
 elif a.action=='host':host(bundle)
 else:publish(bundle)
if __name__=='__main__':main()
