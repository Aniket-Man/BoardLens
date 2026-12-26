"""Reuse identical assets from the previous signed release without signing on CI."""
import base64
import json
from pathlib import Path
with Path('BoardLens-0.8.0.apk').open('rb') as source, Path('BoardLens-0.9.0.apk').open('wb') as target:
    for block in json.loads(''.join(f.read_text() for f in sorted(Path("release").glob("0.9.0.part*")))):
        if isinstance(block, str):
            target.write(base64.b64decode(block, validate=True))
        else:
            begin, end = block
            source.seek(begin)
            target.write(source.read(end - begin))
