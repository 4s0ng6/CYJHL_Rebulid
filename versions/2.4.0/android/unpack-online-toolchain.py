from pathlib import Path
import json,zipfile
root=Path(__file__).resolve().parents[3]/'ori/toolchain/android'
entries=[('jdk.zip','jdk'),*[(s['file'],s['id'].split(';')[0]) for s in json.loads((root/'sdk.json').read_text())]]
for name,dest in entries:
    folder=root/dest
    if not (folder/'.ready').exists():
        folder.mkdir(parents=True,exist_ok=True)
        with zipfile.ZipFile(root/name) as archive:
            for entry in archive.infolist():
                if not (folder/entry.filename).resolve().is_relative_to(folder.resolve()):raise ValueError(entry.filename)
            archive.extractall(folder)
        (folder/'.ready').write_text('ok')
    print('ready',dest,flush=True)
