from pathlib import Path
import sys,json,importlib.util
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
import release as r

def rejected(fn):
 try:fn()
 except ValueError:return
 raise AssertionError('unsafe input accepted')
valid={'ENABLE_ELECTRON_OH_PUBLISH':'1','GITHUB_REPOSITORY':r.REPO,'GITHUB_EVENT_NAME':'push','GITHUB_REF':'refs/heads/main','GITHUB_ENVIRONMENT':'npm-publish','GITHUB_WORKFLOW_REF':r.REPO+'/'+r.WORKFLOW+'@refs/heads/main'}
r.guard(valid)
for key in valid:rejected(lambda:r.guard({**valid,key:'untrusted'}))
lock=r.read(r.PORT/'electron-oh/inputs.lock.json');r.channel.check_config(lock,r.POLICY)
rejected(lambda:r.channel.check_config({**lock,'distTag':'beta'},r.POLICY))
rejected(lambda:r.channel.check_publish_command(['npm','publish','candidate.tgz','--tag','beta'],r.POLICY))
rejected(lambda:r.channel.check_tag_write('beta',r.VERSION,r.POLICY))
rejected(lambda:r.channel.check_registry({'name':r.NAME,'dist-tags':{'latest':r.VERSION}},r.POLICY))
rejected(lambda:r.check_existing_tag('9.9.9',lock))
print('Trusted main guards and explicit electron-oh channel contract passed')
