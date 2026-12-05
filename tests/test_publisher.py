import importlib.util
import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('configure_oauth',ROOT/'scripts/configure-oauth.py')
module=importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
class PublisherTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.root=Path(self.temp.name)
        (self.root/'extension').mkdir()
        (self.root/'scripts').mkdir()
        (self.root/'extension/oauth-config.js').write_text('globalThis.LEETSYNC_OAUTH=Object.freeze({"clientId":"","serviceUrl":""});')
        (self.root/'extension/manifest.json').write_text(json.dumps({'version':'0.2.0','host_permissions':['https://api.github.com/*','https://leetcode.com/*']}))
        shutil.copyfile(ROOT/'scripts/package.py',self.root/'scripts/package.py')
    def tearDown(self):self.temp.cleanup()
    def test_public_configuration_adds_only_the_exact_service_origin(self):
        module.configure(self.root,'publicclient123','https://auth.example/')
        config=(self.root/'extension/oauth-config.js').read_text()
        self.assertIn('publicclient123',config)
        manifest=json.loads((self.root/'extension/manifest.json').read_text())
        self.assertEqual(manifest['host_permissions'],['https://api.github.com/*','https://leetcode.com/*','https://auth.example/*'])
    def test_invalid_service_locations_are_rejected_before_writing(self):
        for url in ['http://auth.example','https://user:password@auth.example','https://auth.example/path','https://auth.example/?secret=x']:
            with self.assertRaises(ValueError):module.configure(self.root,'publicclient123',url)
        self.assertNotIn('password',(self.root/'extension/oauth-config.js').read_text())
    def test_copied_example_values_cannot_enable_sign_in(self):
        with self.assertRaises(ValueError):module.configure(self.root,'YOUR_PUBLIC_CLIENT_ID','https://YOUR-SERVICE.workers.dev')
        (self.root/'extension/oauth-config.js').write_text('globalThis.LEETSYNC_OAUTH=Object.freeze({"clientId":"publicclient123","serviceUrl":"https://YOUR-SERVICE.workers.dev/"});')
        manifest=json.loads((self.root/'extension/manifest.json').read_text())
        manifest['host_permissions'].append('https://YOUR-SERVICE.workers.dev/*')
        (self.root/'extension/manifest.json').write_text(json.dumps(manifest))
        result=subprocess.run(['python3',str(self.root/'scripts/package.py'),'--release'],capture_output=True,text=True)
        self.assertNotEqual(result.returncode,0)
    def test_reconfiguration_replaces_the_old_service_permission(self):
        module.configure(self.root,'publicclient123','https://old.example')
        module.configure(self.root,'publicclient123','https://new.example')
        module.configure(self.root,'publicclient123','https://new.example')
        hosts=json.loads((self.root/'extension/manifest.json').read_text())['host_permissions']
        self.assertNotIn('https://old.example/*',hosts)
        self.assertEqual(hosts.count('https://new.example/*'),1)
    def test_release_is_blocked_until_sign_in_is_configured(self):
        result=subprocess.run(['python3',str(self.root/'scripts/package.py'),'--release'],capture_output=True,text=True)
        self.assertNotEqual(result.returncode,0)
        self.assertIn('not configured',result.stderr)
    def test_unconfigured_packages_are_labelled_as_development(self):
        subprocess.run(['python3',str(self.root/'scripts/package.py')],check=True,capture_output=True)
        self.assertTrue((self.root/'dist/leetsync-firefox-0.2.0-development.zip').exists())
    def test_a_configured_release_packages_successfully(self):
        module.configure(self.root,'publicclient123','https://auth.example')
        subprocess.run(['python3',str(self.root/'scripts/package.py'),'--release'],check=True,capture_output=True)
        self.assertTrue((self.root/'dist/leetsync-firefox-0.2.0.zip').exists())
if __name__=='__main__':unittest.main()
