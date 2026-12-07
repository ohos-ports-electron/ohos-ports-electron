"""Exercise publication boundaries; this is not a device test."""
import sys,unittest,json,io,urllib.error
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
import release
import release_channel as channel
class Contract(unittest.TestCase):
 def context(self):return {'ENABLE_ELECTRON_OH_PUBLISH':'1','GITHUB_REPOSITORY':release.REPO,'GITHUB_EVENT_NAME':'push','GITHUB_REF':'refs/heads/main','GITHUB_ENVIRONMENT':'npm-publish','GITHUB_WORKFLOW_REF':release.REPO+'/'+release.WORKFLOW+'@refs/heads/main'}
 def policy(self):return channel.resolve_policy(release.NAME,release.VERSION,release.read(release.PORT/'electron-oh/channel-override.json'))
 def test_disabled_untrusted_contexts(self):
  release.guard(self.context())
  for key,val in [('ENABLE_ELECTRON_OH_PUBLISH','0'),('GITHUB_EVENT_NAME','pull_request'),('GITHUB_REF','refs/heads/other'),('GITHUB_REPOSITORY','fork/repo'),('GITHUB_ENVIRONMENT','other'),('GITHUB_WORKFLOW_REF','wrong')]:
   with self.assertRaises(ValueError):release.guard({**self.context(),key:val})
 def test_mismatched_channel(self):
  config=release.read(release.PORT/'electron-oh/inputs.lock.json');config['distTag']='beta'
  with self.assertRaises(ValueError):channel.check_config(config,self.policy())
 def test_actual_upload_parameters_rejected(self):
  with self.assertRaises(ValueError):channel.check_publish_command(['npm','publish','candidate.tgz','--tag','beta'],self.policy())
 def test_bad_tag_rejected_before_authentication(self):
  with patch.object(release,'guard'),patch.object(release.urllib.request,'urlopen') as opened:
   with self.assertRaises(ValueError):release.oidc_tag('beta')
   opened.assert_not_called()
 def test_existing_bytes_missing_required_tag(self):
  root=json.dumps({'dist-tags':{'latest':release.VERSION,'beta':release.VERSION}}).encode()
  with patch.object(release,'get',return_value=root):
   with self.assertRaises(ValueError):release.wait_for_tags(attempts=1)
 def test_preserve_unmanaged_tag(self):
  root={'latest':release.VERSION,'electron-oh':release.VERSION,'beta':'13.0.4-beta.0-electron-oh.0'}
  with patch.object(release,'get',return_value=json.dumps({'dist-tags':root}).encode()):self.assertEqual(release.wait_for_tags(attempts=1),root)
 def test_oidc_never_falls_back(self):
  env={**self.context(),'ACTIONS_ID_TOKEN_REQUEST_URL':'https://example.test/identity','ACTIONS_ID_TOKEN_REQUEST_TOKEN':'synthetic'}
  class Response(io.BytesIO):status=200
  with patch.dict(release.os.environ,env,clear=True),patch.object(release.urllib.request,'urlopen',side_effect=[Response(b'{"value":"synthetic"}'),urllib.error.HTTPError('https://example.test',403,'denied',{},None)]) as opened:
   with self.assertRaises(urllib.error.HTTPError):release.oidc_tags(['latest'])
   self.assertEqual(opened.call_count,2)
if __name__=='__main__':unittest.main()
