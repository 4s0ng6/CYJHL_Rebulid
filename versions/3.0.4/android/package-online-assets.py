from pathlib import Path
import json, hashlib, zipfile, sys, re, zlib
from package_support import write_entry, source_bytes, source_size
from online_inputs import inputs
root=Path(__file__).resolve().parent.parent
build=root/'android/build';build.mkdir(parents=True,exist_ok=True)
files,profile=inputs(root)
if '--check-only' in sys.argv:
    assert all(isinstance(source, bytes) or source.is_file() for source in files.values())
    print(json.dumps({'mappedFiles':len(files),'originalPathsPreserved':True,'passed':True}))
    sys.exit(0)
# Deduplicate byte-identical original resources without changing any public path.
sizes={}
for name,p in sorted(files.items()):
    if name.startswith('ori/'):
        sizes.setdefault(source_size(p),[]).append((name,p))
aliases={}
for group in sizes.values():
    if len(group)<2:continue
    hashes={}
    for name,p in group:
        digest=hashlib.sha256(source_bytes(p)).digest()
        if digest in hashes:aliases[name]=hashes[digest]
        else:hashes[digest]=name
logical_files=len(files)
logical_bytes=sum(source_size(p) for p in files.values())
for name in aliases:del files[name]
alias_file=build/'resource-aliases.json'
# Keep repeated canonical paths adjacent to improve Deflate locality.
aliases=dict(sorted(aliases.items(),key=lambda pair:(pair[1],pair[0])))
alias_file.write_bytes(json.dumps(aliases,separators=(',',':')).encode('utf-8'))
files['resource-aliases.json']=alias_file
# Keep the historical entry order for identical game.zip bytes on shell-only builds.
bootstrap=set()
for name in [*files,*aliases]:
    if (name.startswith('client/') or name=='resource-aliases.json'
        or name.startswith('ori/runtime/') or name.startswith('ori/web/src/')
        or name.startswith(('ori/web/assets/main/','ori/web/assets/internal/',
                            'ori/fallback-assets/assets/main/','ori/fallback-assets/assets/internal/'))
        or name in {'ori/web/'+profile['files'][key]['path'] for key in ('main','style')}):
        bootstrap.add(aliases.get(name,name))
ordered=sorted(bootstrap)+sorted(set(files)-bootstrap)
print('Resource aliases',len(aliases),'logical files',logical_files,flush=True)
archive=build/'game.zip'
with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9,allowZip64=True) as z:
    for i,name in enumerate(ordered,1):
        p=files[name]
        compression=zipfile.ZIP_DEFLATED
        if name.endswith(('.png','.jpg','.jpeg','.gif')) and source_size(p)<=16*1024*1024:
            # Some Cocos images are already compressed. Preserve the original
            # bytes and skip a second decoder when Deflate cannot save space.
            p=source_bytes(p)
            if len(zlib.compress(p,9,-15))>=len(p):compression=zipfile.ZIP_STORED
        write_entry(z,p,name,compression)
        if i%20000==0:print('APK game resources',i,'/',len(files),flush=True)
digest=hashlib.sha256()
with archive.open('rb') as f:
    while b:=f.read(1048576):digest.update(b)
manifest=(root/'android/AndroidManifest.xml').read_text(encoding='utf-8')
version=re.search(r'android:versionName="([^"]+)"',manifest)[1]
build_number=int(re.search(r'android:versionCode="(\d+)"',manifest)[1])
meta={'version':version,'build':build_number,'files':len(files),'bootstrapFiles':len(bootstrap),'uncompressedBytes':sum(source_size(p) for p in files.values()),'archiveBytes':archive.stat().st_size,'sha256':digest.hexdigest(),'logicalFiles':logical_files,'deduplicatedFiles':len(aliases),'logicalBytes':logical_bytes,'savedResourceBytes':logical_bytes-sum(source_size(p) for p in files.values()),'assetsLocal':True,'serverEmbedded':False,'saveStorage':'cloud','privacyPolicyVersion':2}
(build/'online-package.json').write_text(json.dumps(meta,indent=2),encoding='utf-8')
print(json.dumps(meta),flush=True)
