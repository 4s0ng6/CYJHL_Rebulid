from pathlib import Path
import json, zipfile
from package_support import original_resources
workspace=Path(__file__).resolve().parent.parent
root=workspace.parent.parent/'ori/toolchain/android'
for name,dest in [('jdk.zip','jdk'),('zig.zip','zig'),('node-mobile.zip','node'),*[(a['file'],a['id'].split(';')[0]) for a in json.loads((root/'sdk.json').read_text())]]:
    folder=root/dest
    if not (folder/'.ready').exists():
        folder.mkdir(parents=True,exist_ok=True)
        with zipfile.ZipFile(root/name) as z:
            for entry in z.infolist():
                if not (folder/entry.filename).resolve().is_relative_to(folder.resolve()):raise ValueError(entry.filename)
            z.extractall(folder)
        (folder/'.ready').write_text('ok')
    print(dest,flush=True)
with zipfile.ZipFile(original_resources(workspace)/'base.apk') as z:
    icons=[n for n in z.namelist() if 'launcher' in n and n.endswith('.png')]
    print('original icons',icons[:8])
print('node libraries',list((root/'node').rglob('*.so')))
