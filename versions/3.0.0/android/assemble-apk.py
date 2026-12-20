from pathlib import Path
import shutil,zipfile,struct
from package_support import write_entry
root=Path(__file__).parent;build=root/'build'
# Index the local ZIP headers, not the compressed payloads. Android's
# ZipInputStream still owns parsing, inflation and CRC checks for each entry.
with zipfile.ZipFile(build/'game.zip') as game, (build/'game.idx').open('wb') as index:
    index.write(struct.pack('>4sQI',b'BZ01',(build/'game.zip').stat().st_size,len(game.infolist())))
    for entry in game.infolist():
        name=entry.filename.encode('utf-8')
        index.write(struct.pack('>QH',entry.header_offset,len(name)))
        index.write(name)
shutil.copyfile(build/'resources.apk',build/'unsigned.apk')
with zipfile.ZipFile(build/'unsigned.apk','a',compression=zipfile.ZIP_DEFLATED,compresslevel=4) as z:
    for p in sorted((build/'dex').glob('*.dex')):write_entry(z,p,p.name)

    write_entry(z,build/'game.zip','assets/game.zip',compression=zipfile.ZIP_STORED)
    write_entry(z,build/'game.idx','assets/game.idx')
    write_entry(z,build/'online-package.json','assets/online-package.json')
    write_entry(z,build/'update-bootstrap.json','assets/update-bootstrap.json')
    write_entry(z,build/'server-endpoint.json','assets/server-endpoint.json')
print('unsigned APK',round((build/'unsigned.apk').stat().st_size/1048576),'MB',flush=True)
