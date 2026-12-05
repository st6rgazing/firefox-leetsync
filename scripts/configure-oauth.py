"""Set public publisher configuration; never accepts or stores an OAuth client secret."""
import argparse
import json
import re
from pathlib import Path
from urllib.parse import urlsplit
ROOT=Path(__file__).resolve().parents[1]
def configure(root,client_id,service_url):
    if re.search(r'YOUR[_-]|PLACEHOLDER|REPLACE[_-]',client_id+' '+service_url,re.I):
        raise ValueError('Replace the example Client ID and service URL with the real values from GitHub and Cloudflare.')
    if not re.fullmatch(r'[A-Za-z0-9_]{8,100}',client_id):
        raise ValueError('Enter the public GitHub OAuth Client ID, not a client secret or access token.')
    url=urlsplit(service_url)
    if url.scheme!='https' or not url.hostname or url.username or url.password or url.path not in ('','/') or url.query or url.fragment:
        raise ValueError('Use the HTTPS origin of the deployed sign-in service, without a path or credentials.')
    origin=f'https://{url.netloc}'
    config=root/'extension/oauth-config.js'
    old=re.search(r'Object\.freeze\((\{.*?\})\)',config.read_text(),re.S)
    previous=json.loads(old.group(1)) if old else {}
    config.write_text('"use strict";\n// Public publisher configuration. Never include a client secret.\nglobalThis.LEETSYNC_OAUTH = Object.freeze('+json.dumps({'clientId':client_id,'serviceUrl':origin+'/'},indent=2)+');\n')
    manifest_path=root/'extension/manifest.json'
    manifest=json.loads(manifest_path.read_text())
    old_origin=previous.get('serviceUrl','').rstrip('/')
    hosts=manifest['host_permissions']
    if old_origin and old_origin!=origin:
        hosts=[host for host in hosts if host!=old_origin+'/*']
    if origin+'/*' not in hosts:hosts.append(origin+'/*')
    manifest['host_permissions']=hosts
    manifest_path.write_text(json.dumps(manifest,indent=2)+'\n')
    return origin
if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--client-id',required=True,help='Public Client ID from the registered GitHub OAuth app')
    parser.add_argument('--service-url',required=True,help='HTTPS origin of the deployed sign-in service')
    args=parser.parse_args()
    try:origin=configure(ROOT,args.client_id,args.service_url)
    except ValueError as error:parser.error(str(error))
    print(f'GitHub browser sign-in configured for {origin}. No secrets were written to the extension.')
