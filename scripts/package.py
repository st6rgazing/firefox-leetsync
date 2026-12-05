"""Create an unsigned, reproducible Firefox add-on archive."""
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'extension'
version = json.loads((SOURCE / 'manifest.json').read_text())['version']
output = ROOT / 'dist' / f'leetsync-firefox-{version}.zip'
output.parent.mkdir(exist_ok=True)
with ZipFile(output, 'w', ZIP_DEFLATED) as archive:
    for path in sorted(SOURCE.rglob('*')):
        if path.is_file() and not path.name.startswith('.'):
            info = ZipInfo(path.relative_to(SOURCE).as_posix(), (2026, 1, 1, 0, 0, 0))
            info.compress_type = ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            archive.writestr(info, path.read_bytes())
print(output)
