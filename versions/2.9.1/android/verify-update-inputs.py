"""Compare the actual packed resource bytes with the signed update baseline."""
from pathlib import Path
import base64
import hashlib
import json
import re
import zipfile
from online_inputs import immutable_profile


def require(valid, message):
    # Release validation must also run under PYTHONOPTIMIZE.
    if not valid:
        raise AssertionError(message)


def verify(archive, manifest):
    records = {}
    with zipfile.ZipFile(archive) as package:
        require(len(package.namelist()) == len(set(package.namelist())), 'Duplicate packaged paths')
        aliases = json.loads(package.read('resource-aliases.json'))
        profile = json.loads(package.read('client/content-profile.json'))
        for entry in package.infolist():
            if entry.is_dir():
                continue
            require(entry.filename == 'resource-aliases.json' or entry.filename.startswith(('ori/', 'client/')),
                    'Unexpected packaged path')
            with package.open(entry) as stream:
                records[entry.filename] = (entry.file_size, hashlib.file_digest(stream, 'sha256').hexdigest())
        physical = set(records)
        for name, target in aliases.items():
            require(name not in records and name.startswith('ori/') and target.startswith('ori/') and target in physical, 'Invalid resource alias')
            records[name] = records[target]
    original = hashlib.sha256()
    original.update((json.dumps(immutable_profile(profile), sort_keys=True, separators=(',', ':')) + '\n').encode())
    for name, (size, sha) in sorted(records.items()):
        if name.startswith('ori/'):
            original.update((json.dumps([name, size, sha], separators=(',', ':')) + '\n').encode())
    require(original.hexdigest() == manifest['baselineID'], 'Packed original resources differ from the signed baseline')
    expected = {entry['path']: (entry['bytes'], entry['sha256']) for entry in manifest['files']}
    require(len(expected) == len(manifest['files']), 'Duplicate manifest paths')
    actual = {name: value for name, value in records.items() if name.startswith('client/')}
    require(actual == expected, 'Packed client differs from the signed release; rebuild assets')
    return {'baselineID': original.hexdigest(), 'clientReleaseID': manifest['clientReleaseID'],
            'updateSequence': manifest['sequence'], 'updateProtocol': manifest['protocol']}


if __name__ == '__main__':
    build = Path(__file__).resolve().parent / 'build'
    bootstrap = json.loads((build / 'update-bootstrap.json').read_text('utf-8'))
    manifest = json.loads(base64.b64decode(bootstrap['manifest']['payload'], validate=True))
    result = verify(build / 'game.zip', manifest)
    file = build / 'online-package.json'
    metadata = json.loads(file.read_text('utf-8'))
    android_manifest = (build.parent / 'AndroidManifest.xml').read_text('utf-8')
    shell = int(re.search(r'android:versionCode="(\d+)"', android_manifest)[1])
    version = re.search(r'android:versionName="([^"]+)"', android_manifest)[1]
    require(manifest['minShell'] <= shell and manifest['version'] == version, 'Update bootstrap requires a different APK shell')
    with (build / 'game.zip').open('rb') as stream:
        require(hashlib.file_digest(stream, 'sha256').hexdigest() == metadata['sha256'], 'Packed archive checksum mismatch')
    metadata.update(result)
    metadata.update(version=version, build=shell)
    file.write_text(json.dumps(metadata, indent=2) + '\n', 'utf-8')
    print(json.dumps({'passed': True, **result}))
