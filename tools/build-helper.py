"""Create the reproducible, unpacked MV3 download from the site's own data."""
from io import BytesIO
import json
from pathlib import Path
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
source = root / 'tools' / 'game-helper'
target = root / 'game-helper.zip'
manifest = json.loads((source / 'manifest.json').read_text(encoding='utf-8'))
files = ['manifest.json'] + [p for item in manifest['content_scripts'] for p in item['js']]
buffer = BytesIO()
with ZipFile(buffer, 'w') as archive:
    for name in files:
        path = source / name if (source / name).exists() else root / name
        if not path.resolve().is_relative_to(root) or not path.is_file():
            raise ValueError(name)
        entry = ZipInfo(name)
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        archive.writestr(entry, path.read_bytes(), compress_type=ZIP_DEFLATED)
if '--check' in sys.argv:
    if not target.exists() or target.read_bytes() != buffer.getvalue():
        sys.exit('配装助手需要更新，请运行 python3 tools/build-helper.py')
else:
    target.write_bytes(buffer.getvalue())
print('浏览器配装助手', target.stat().st_size, 'bytes')
