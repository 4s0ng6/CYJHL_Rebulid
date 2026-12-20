"""Build a flat deployment archive from this edition, without workspace paths or saves."""
from pathlib import Path
import argparse
import hashlib
import json
import os
import re
import sys
import subprocess
import zipfile

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[1]
WORKSPACE = ROOT.parents[1]
NODE = os.environ.get('BZ_NODE_BIN') or str(WORKSPACE / 'ori/toolchain/node.exe')
sys.path.insert(0, str(ROOT / 'android'))
from package_support import original_resources, runtime_file, write_entry, content_profile


def deployment_docs():
    folder = WORKSPACE / 'readme'
    names = (ROOT / 'deploy/server-docs.txt').read_text('utf-8').splitlines()
    if not names or len(set(names)) != len(names):
        raise ValueError('服务端文档清单为空或存在重名')
    files = {}
    for name in names:
        if not re.fullmatch(r'[\w.-]+\.md', name) or name.startswith('.'):
            raise ValueError(f'无效的服务端文档文件名 {name!r}')
        source = folder / name
        if not source.is_file() or source.resolve().parent != folder.resolve():
            raise FileNotFoundError(f'缺少服务端文档 {name}')
        files[name] = source
    return files


def inputs(include_updates=True):
    files = {}
    for folder in ('server', 'admin', 'deploy'):
        for source in (ROOT / folder).rglob('*'):
            relative = source.relative_to(ROOT)
            if (source.is_file() and runtime_file(relative) and source.suffix != '.py'
                    and relative.as_posix() != 'deploy/server-docs.txt' and 'generated' not in relative.parts):
                files[relative.as_posix()] = source
    original = original_resources(ROOT)
    profile = content_profile(ROOT, original)
    for key in ('battle', 'protocol'):
        entry = profile['files'][key]
        source = original / entry['base'] / entry['path']
        files[f'runtime/{key}.js'] = source
    for source in (ROOT / 'client').rglob('*'):
        if source.is_file():
            files[source.relative_to(ROOT).as_posix()] = source
    for name in ('update-public.json', 'update-policy.json'):
        files[name] = ROOT / name
    updates = ROOT / 'android/build/updates'
    if include_updates and (updates / 'current.json').is_file():
        manifest = update_manifest(updates)
        files['updates/current.json'] = updates / 'current.json'
        for entry in manifest['files']:
            name = 'objects/' + entry['blob'] + '.gz'
            files['updates/' + name] = updates / name
    files.update(deployment_docs())
    files['package-module.py'] = WORKSPACE / 'versions/tools/content/package-module.py'
    package = json.loads((ROOT / 'package.json').read_text('utf-8'))
    files['package.json'] = (json.dumps({
        'name': 'maplebz-server', 'version': package['version'], 'private': True,
        **({'versionBuild': package['versionBuild']} if 'versionBuild' in package else {}),
        'scripts': {'start': 'node server/main.cjs'}, 'engines': package['engines'],
    }, indent=2) + '\n').encode('utf-8')
    return files, package['version']


def content(value):
    return value if isinstance(value, bytes) else value.read_bytes()


def update_manifest(directory):
    script = "const p=require('node:path');const r=require(p.join(process.argv[1],'server/hot-update.cjs')).load(process.argv[1],process.argv[2]);if(!r)throw Error('Missing update catalog');console.log(JSON.stringify(r.manifest));"
    result = subprocess.run([NODE, '-e', script, str(ROOT), str(directory)],
                            capture_output=True, text=True, encoding='utf-8', check=True)
    return json.loads(result.stdout)


def build(check_only=False, sequence=None, output=None):
    updates = ROOT / 'android/build/updates'
    if not check_only and (sequence is not None or not (updates / 'current.json').is_file()):
        version = json.loads((ROOT / 'package.json').read_text('utf-8'))['version']
        if sequence is None:
            released = ROOT.parent / 'server/server-release.json'
            if released.is_file() and json.loads(released.read_text('utf-8')).get('update'):
                raise ValueError('Specify --sequence above the published sequence when rebuilding a missing update catalog')
            sequence = re.search(r'android:versionCode="(\d+)"', (ROOT / 'android/AndroidManifest.xml').read_text('utf-8'))[1]
        subprocess.run([NODE, str(WORKSPACE / 'versions/tools/build-update.cjs'),
                        '--version', version, '--sequence', str(sequence)], check=True)
    files, version = inputs()
    registry = json.loads((WORKSPACE / 'versions/manifest.json').read_text('utf-8'))
    edition = next(row for row in registry['versions'] if row['directory'] == ROOT.name)
    build_number = edition.get('sourceServerBuild', edition['serverBuild'])
    source_hash = hashlib.sha256()
    for name, value in sorted(files.items()):
        source_hash.update(name.encode('utf-8'))
        source_hash.update(content(value))
    meta = {
        'version': version, 'build': build_number, 'layoutVersion': 2,
        'originConfiguredAtDeployment': True,
        'craftingPolicy': 'original-results-required', 'craftingEnabled': False,
        'files': len(files) + 1, 'sourceSha256': source_hash.hexdigest(),
        'includesPersonalSaves': False, 'includesAndroidSigning': False,
        'entrypoint': 'server/main.cjs',
        'runtime': ['runtime/battle.js', 'runtime/protocol.js'],
    }
    if (updates / 'current.json').is_file():
        target = update_manifest(updates)
        meta['update'] = {key: target[key] for key in ('protocol', 'sequence', 'baselineID', 'contentID', 'clientReleaseID', 'minShell')}
    elif not check_only:
        raise ValueError('A release server requires the paired signed update catalog')
    if check_only:
        print(json.dumps({**meta, 'entries': sorted(files)}, ensure_ascii=False))
        return
    output = output if output is not None else ROOT.parent / 'server'
    output.mkdir(parents=True, exist_ok=True)
    metadata_file = output / 'server-release.json'
    metadata_file.write_text(json.dumps(meta, indent=2) + '\n', 'utf-8')
    files['server-release.json'] = metadata_file
    archive = output / f'MapleBZ-Server-{version}.zip'
    with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as package:
        for name, source in sorted(files.items()):
            if isinstance(source, bytes):
                info = zipfile.ZipInfo(name, (1980, 1, 1, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = 0o100644 << 16
                info.create_system = 3
                package.writestr(info, source)
            else:
                write_entry(package, source, name)
    with archive.open('rb') as stream:
        checksum = hashlib.file_digest(stream, 'sha256').hexdigest()
    archive.with_suffix('.zip.sha256').write_text(checksum + '  ' + archive.name + '\n', 'ascii')
    print(json.dumps({**meta, 'archive': str(archive), 'archiveBytes': archive.stat().st_size, 'sha256': checksum}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check-only', action='store_true')
    parser.add_argument('--sequence', type=int, help='Explicit increasing content publication sequence; rebuilds the signed catalog')
    parser.add_argument('--output', type=Path, help='Directory for the archive, checksum and release metadata')
    args = parser.parse_args()
    if args.check_only and args.sequence is not None:
        parser.error('--sequence is only valid for a release build')
    build(args.check_only, args.sequence, args.output)
