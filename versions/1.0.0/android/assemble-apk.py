from pathlib import Path
import shutil,zipfile
from package_support import write_entry
root=Path(__file__).parent;build=root/'build'
shutil.copyfile(build/'resources.apk',build/'unsigned.apk')
with zipfile.ZipFile(build/'unsigned.apk','a',compression=zipfile.ZIP_DEFLATED,compresslevel=4) as z:
    for p in sorted((build/'dex').glob('*.dex')):write_entry(z,p,p.name)
    for p in sorted((build/'jni').rglob('*.so')):write_entry(z,p,'lib/'+p.relative_to(build/'jni').as_posix())
    write_entry(z,build/'game.zip','assets/game.zip',compression=zipfile.ZIP_STORED)
    write_entry(z,build/'offline-package.json','assets/offline-package.json')
print('unsigned APK',round((build/'unsigned.apk').stat().st_size/1048576),'MB',flush=True)
