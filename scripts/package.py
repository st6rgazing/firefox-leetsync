"""Create an unsigned, reproducible Firefox add-on archive."""
import argparse
import json
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'extension'
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--release',action='store_true',help='Require configured GitHub browser sign-in')
args=parser.parse_args()
manifest=json.loads((SOURCE / 'manifest.json').read_text())
version=manifest['version']
match=re.search(r'Object\.freeze\((\{.*?\})\)',(SOURCE/'oauth-config.js').read_text(),re.S)
oauth=json.loads(match.group(1)) if match else {}
placeholders=bool(re.search(r'YOUR[_-]|PLACEHOLDER|REPLACE[_-]',str(oauth.get('clientId',''))+' '+str(oauth.get('serviceUrl','')),re.I))
configured=bool(not placeholders and oauth.get('clientId') and oauth.get('serviceUrl','').startswith('https://') and oauth['serviceUrl'].rstrip('/')+'/*' in manifest['host_permissions'])
if args.release and not configured:
    raise SystemExit('GitHub sign-in is not configured. Complete docs/publisher-setup.md before creating a release.')
suffix='' if configured else '-development'
if not configured:print('Development build: GitHub sign-in needs the one-time publisher setup. Existing advanced token connections still work.')
output = ROOT / 'dist' / f'leetsync-firefox-{version}{suffix}.zip'
output.parent.mkdir(exist_ok=True)
with ZipFile(output, 'w', ZIP_DEFLATED) as archive:
    for path in sorted(SOURCE.rglob('*')):
        if path.is_file() and not path.name.startswith('.'):
            info = ZipInfo(path.relative_to(SOURCE).as_posix(), (2026, 1, 1, 0, 0, 0))
            info.compress_type = ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            archive.writestr(info, path.read_bytes())
print(output)
