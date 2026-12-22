from pathlib import Path
import json, hashlib, zipfile, sys
from package_support import runtime_file, write_entry, original_resources, client_resource_filter, content_profile
import privacy
root=Path(__file__).resolve().parent.parent
if (root / 'framework.json').is_file():
    sys.path.insert(0, str(root.parent / 'tools'))
    from offline_framework import prepare
    prepare()
ori=original_resources(root)
build=root/'android/build';build.mkdir(parents=True,exist_ok=True)
files={}
files['package.json']=root/'package.json'
client_resource=client_resource_filter(ori)
profile=content_profile(root,ori)
release=json.loads((root/'server/offline-release.json').read_text('utf-8'))
def add(folder,prefix,filter_fn=lambda p:True):
    source=ori/Path(folder).relative_to('ori') if folder.startswith('ori/') else root/folder
    for p in source.rglob('*'):
        if p.is_file() and runtime_file(p.relative_to(source)) and filter_fn(p.relative_to(source)):
            name=(Path(prefix)/p.relative_to(source)).as_posix()
            files.setdefault(name,p)
assert not any((root/name).exists() for name in ['server/hot-update.cjs','server/update-format.cjs','updates','update-policy.json','update-public.json'])
add('server','server')
add('admin','admin')
add('client','client')
add('resources','resources')
add('android/licenses','licenses')
add('ori/bootstrap','ori/web',client_resource)
add('ori/assets','ori/web/assets',lambda p:client_resource(Path('assets')/p))
for folder in ['ori/patch','ori/apk']:
    add(folder,'ori/fallback-assets/assets',lambda p:client_resource(Path('assets')/p) and ('native' in p.parts or 'import' in p.parts))
for entry in profile['files'].values():
    if entry['base']=='runtime':files['ori/runtime/'+entry['path']]=ori/entry['base']/entry['path']
derived_count=privacy.stage(files,build/'privacy')
print('privacy-derived resources',derived_count,flush=True)
if '--check-only' in sys.argv:
    for name, source in files.items():
        if not source.is_file() or name.startswith(('data/', '_inspect/', 'readme/', 'ori/device-data/')):
            raise RuntimeError('Invalid build input: '+name)
    print(json.dumps({'mappedFiles':len(files),'uncompressedBytes':sum(p.stat().st_size for p in files.values()),'originalResourcesFound':True,'versionRoot':root.name,'passed':True}))
    sys.exit(0)
entry=build/'android-entry.cjs';entry.write_text("process.env.BZ_PUBLIC='0';process.env.BZ_FETCH_ASSETS='0';process.env.BZ_OFFLINE_PACKAGE='1';try{require('./server/main.cjs');}catch(e){require('fs').writeFileSync(process.env.BZ_DATA_DIR+'/startup-error.log',e.stack);console.error(e);setInterval(()=>{},60000);}\n",encoding='utf-8');files['android-entry.cjs']=entry
logical_manifest={name:p.stat().st_size for name,p in files.items()}
logical_bytes=sum(logical_manifest.values())
# Store byte-identical resources once. The Android installer restores every
# logical path before starting Node; the server never depends on alias lookup.
sizes={}
for name,p in sorted(files.items()):
    if name.startswith(('ori/','resources/')):sizes.setdefault(p.stat().st_size,[]).append((name,p))
aliases={}
for group in sizes.values():
    if len(group)<2:continue
    hashes={}
    for name,p in group:
        digest=hashlib.sha256(p.read_bytes()).digest()
        if digest in hashes:aliases[name]=hashes[digest]
        else:hashes[digest]=name
for name in aliases:del files[name]
alias_file=build/'resource-aliases.json';alias_file.write_text(json.dumps(aliases,separators=(',',':')),encoding='utf-8')
files['resource-aliases.json']=alias_file
total=sum(p.stat().st_size for p in files.values());archive=build/'game.zip'
print('deduplicated',len(aliases),'files; packaging',len(files),'unique entries',round(total/1048576),'MB',flush=True)
with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=4,allowZip64=True) as z:
    for i,(name,p) in enumerate(sorted(files.items()),1):
        write_entry(z,p,name)
        if i%5000==0:print('packed',i,'/',len(files),flush=True)
digest=hashlib.sha256()
with archive.open('rb') as f:
    while b:=f.read(1048576):digest.update(b)
version=json.loads((root/'package.json').read_text(encoding='utf-8'))['version']
import re
revision=re.search(r'android:versionCode="(\d+)"',(root/'android/AndroidManifest.xml').read_text(encoding='utf-8'))[1]
meta={'version':version,'build':version+'-'+revision,'versionCode':int(revision),'sourceVersion':release['sourceVersion'],'sourceBuild':release['sourceBuild'],'managementSource':release['managementSource'],'switchingSource':release['switchingSource'],'files':len(files),'logicalFiles':len(logical_manifest)+1,'deduplicatedFiles':len(aliases),'uncompressedBytes':logical_bytes+alias_file.stat().st_size,'archiveUncompressedBytes':total,'savedResourceBytes':logical_bytes+alias_file.stat().st_size-total,'archiveBytes':archive.stat().st_size,'sha256':digest.hexdigest(),'offline':True,'serverEmbedded':True,'saveStorage':'local','saveDirectory':release['saveDirectory'],'backupSchema':release['backupSchema'],'remoteUpdates':False,'fullExtractionBeforeServer':True,'contentProfileSha256':hashlib.sha256((root/'client/content-profile.json').read_bytes()).hexdigest(),'reproducibleAssets':True,'sourceMetadata':False,'privacyPolicyVersion':privacy.POLICY,'privacyDerivedResources':derived_count}
(build/'offline-package.json').write_text(json.dumps(meta,indent=2),encoding='utf-8')
(build/'file-manifest.json').write_text(json.dumps({**logical_manifest,'resource-aliases.json':alias_file.stat().st_size},ensure_ascii=False),encoding='utf-8')
print(json.dumps(meta),flush=True)
