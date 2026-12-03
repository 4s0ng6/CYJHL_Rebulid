"""Compile missing original native resources as signed, hot-updateable client data."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parents[3]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--version', required=True)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    registry = json.loads((ROOT / 'versions/manifest.json').read_text('utf-8'))
    edition, = [row for row in registry['versions'] if row['version'] == args.version and row['mode'] == 'online']
    target = ROOT / 'versions' / edition['directory'] / 'client/app/assets'
    inventory = json.loads(Path(__file__).with_suffix('.json').read_text('utf-8'))
    files, entries = {}, {}
    with zipfile.ZipFile(ROOT / inventory['source']) as original:
        for row in inventory['entries']:
            data = original.read(row['apkEntry'])
            sha = hashlib.sha256(data).hexdigest()
            md5 = hashlib.md5(data).hexdigest()
            assert sha == row['sha256'] and md5 == row['md5'] and len(data) == row['bytes'], row['uuid']
            assert md5.startswith(row['configNativeVersion']), row['url']
            assert row['url'].endswith(('.gif', '.wav')) and row['url'].startswith('assets/'), row['url']
            file = sha + '.json'
            files[file] = json.dumps({'sha256': sha, 'bytes': len(data), 'data': base64.b64encode(data).decode()}, separators=(',', ':')) + '\n'
            entries['/' + row['url']] = {'file': file, 'sha256': sha, 'bytes': len(data), 'type': 'audio/wav' if row['url'].endswith('.wav') else 'image/gif'}
    files['resource-repairs.js'] = '// Generated from pinned original APK entries; use versions/tools/content/resource-repairs.py.\nexport const repairedResources = ' + json.dumps(entries, ensure_ascii=False, indent=2, sort_keys=True) + ';\n'
    for name, data in files.items():
        file = target / name
        if args.write:
            target.mkdir(parents=True, exist_ok=True)
            file.write_text(data, encoding='utf-8', newline='\n')
        else:
            assert file.read_text('utf-8') == data, 'Stale resource repair: ' + name
    print(json.dumps({'passed': True, 'entries': len(entries), 'uniqueResources': len(files) - 1, 'written': args.write}))


if __name__ == '__main__':
    main()
