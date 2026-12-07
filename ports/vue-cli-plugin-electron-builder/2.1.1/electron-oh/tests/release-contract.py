#!/usr/bin/env python3
import copy,json,sys,unittest
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'tools'))
import release_channel as c
import release
class Contract(unittest.TestCase):
 def setUp(self):
  self.config=json.loads((ROOT/'inputs.lock.json').read_text());self.policy=release.policy()
 def test_matching_policy_is_unchanged(self):
  before=copy.deepcopy(self.config);c.check_config(self.config,self.policy);self.assertEqual(before,self.config)
 def test_wrong_config_rejected(self):
  self.config['distTag']='beta'
  with self.assertRaises(ValueError):c.check_config(self.config,self.policy)
 def test_upload_argv_rejected_before_execution(self):
  for tail in [[],['--tag','beta'],['--tag','electron-oh','--tag','latest']]:
   with self.subTest(tail=tail),patch.object(c.subprocess,'run') as run:
    with self.assertRaises(ValueError):c.checked_publish(['npm','publish','candidate.tgz']+tail,[self.config],self.policy)
    run.assert_not_called()
 def test_valid_upload_executes_exact_argv(self):
  argv=['npm','publish','candidate.tgz','--tag','electron-oh','--access','public']
  with patch.object(c.subprocess,'run') as run:
   c.checked_publish(argv,[self.config],self.policy);run.assert_called_once_with(argv,check=True)
 def test_forbidden_tag_write(self):
  with self.assertRaises(ValueError):c.check_tag_write('beta',release.VERSION,self.policy)
 def test_already_published_missing_tag_rejected(self):
  with self.assertRaises(ValueError):c.check_registry({'name':release.NAME,'dist-tags':{'latest':release.VERSION}},self.policy)
 def test_catalog_missing_channel_rejected(self):
  with self.assertRaises(ValueError):c.check_catalog({'name':release.NAME,'dist_tags':dict.fromkeys(self.policy.required_tags,release.VERSION)},self.policy)
 def test_publish_disabled_by_default(self):
  with patch.dict('os.environ',{},clear=True):
   with self.assertRaises(AssertionError):release.guard()
if __name__=='__main__':unittest.main()
