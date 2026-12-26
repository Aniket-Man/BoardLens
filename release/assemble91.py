"""Reuse identical assets from the previous signed release without signing on CI."""
import base64
import json
from pathlib import Path
with Path('BoardLens-0.9.0.apk').open('rb') as source, Path('BoardLens-0.9.1.apk').open('wb') as target:
    for block in json.loads(Path('release/0.9.1.json').read_text()):
        if isinstance(block, str):
            target.write(base64.b64decode(block, validate=True))
        else:
            begin, end = block
            source.seek(begin)
            target.write(source.read(end - begin))
