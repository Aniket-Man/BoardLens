"""Restore the exact CC0 dataset used in 0.9.0 from the verified signed APK."""
from pathlib import Path
from zipfile import ZipFile
import hashlib,sys
with open(sys.argv[1],'rb') as apk:
    assert hashlib.file_digest(apk,'sha256').hexdigest()=='9ce2e39ce151fb524dbb61650df77c728eb56dc5eecc088507e402b8a99cf5f3'
    with ZipFile(apk) as z:
        dest=Path('app/assets/packs')
        dest.mkdir(exist_ok=True,parents=True)
        for i in ['index',*range(200)]:
            (dest/f'{i}.json').write_bytes(z.read(f'assets/packs/{i}.json'))
