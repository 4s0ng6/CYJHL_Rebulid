"""One logical resource inventory for APK packaging and immutable update baselines."""
from pathlib import Path
import hashlib
import json
import os
import re
import subprocess
from package_support import original_resources, runtime_file, client_resource_filter, content_profile, source_bytes, source_size


def verify_hotfix(root, profile):
    resources = root / 'resources'
    raw = (resources / 'hotfix.json').read_bytes()
    inventory = json.loads(raw)
    hotfix = profile['hotfix']
    if (hashlib.sha256(raw).hexdigest() != hotfix['resourcesSha256'] or
            inventory.get('schemaVersion') != 1 or not inventory.get('files') or
            any(hotfix[key] != inventory.get(key) for key in ('channel', 'version', 'date', 'projectSha256'))):
        raise ValueError('Original hotfix manifest mismatch')
    for name, entry in inventory['files'].items():
        if not re.fullmatch(r'assets/[\w-]+/(?:config\.[a-f0-9]{5}\.json|(?:import|native)/[0-9a-z]{2}/[\w-]+\.[a-f0-9]{5}\.(?:json|png|atlas|mbin))', name):
            raise ValueError('Invalid hotfix resource path: ' + name)
        data = (resources / name).read_bytes()
        if len(data) != entry['bytes'] or hashlib.sha256(data).hexdigest() != entry['sha256']:
            raise ValueError('Original hotfix resource mismatch: ' + name)


def inputs(root):
    original = original_resources(root)
    accept_client = client_resource_filter(original)
    files = {}

    def add(source, prefix, accept=lambda p: True):
        for item in source.rglob('*'):
            relative = item.relative_to(source)
            if item.is_file() and runtime_file(relative) and accept(relative):
                files.setdefault(prefix + '/' + relative.as_posix(), item)

    add(root / 'client', 'client')
    add(root / 'resources', 'ori/web', lambda p: p.parts[0] == 'assets' and accept_client(p))
    add(original / 'bootstrap', 'ori/web', accept_client)
    add(original / 'assets', 'ori/web/assets', lambda p: accept_client(Path('assets') / p))
    for folder in ('patch', 'apk'):
        add(original / folder, 'ori/fallback-assets/assets',
            lambda p: accept_client(Path('assets') / p) and ('native' in p.parts or 'import' in p.parts))
    profile = content_profile(root, original)
    verify_hotfix(root, profile)
    engine = profile['files']['engine']
    files['ori/runtime/' + engine['path']] = original / engine['base'] / engine['path']
    manifest_file = original / 'privacy-manifest.json'
    manifest = json.loads(manifest_file.read_text('utf-8'))
    if (manifest['policyVersion'] != 2 or manifest['mode'] != 'source' or
            manifest['status'] != 'complete' or not manifest['originalInputsModified']):
        raise ValueError('Source privacy maintenance is incomplete')
    for name, record in manifest['files'].items():
        source = original / name
        if not source.resolve().is_relative_to(original.resolve()):
            raise ValueError('Invalid source privacy record')
        if hashlib.sha256(source.read_bytes()).hexdigest() != record['sha256']:
            raise ValueError('Sanitized source checksum mismatch: ' + name)
    candidates = [{'name': name, 'source': str(file)} for name, file in sorted(files.items())
                  if name.startswith('ori/') and name.endswith(('.json', '.js'))]
    node = os.environ.get('BZ_NODE_BIN') or str(original / 'toolchain/node.exe')
    subprocess.run([node, str(original.parent / 'versions/tools/content/resource-privacy.cjs'), '--check-inventory'],
                   input=json.dumps(candidates), capture_output=True, text=True, encoding='utf-8', check=True)
    # Every resource is the actual maintained file; packaging performs no redaction.
    files['ori/privacy-manifest.json'] = manifest_file
    return files, profile


def immutable_profile(profile):
    fixed = {key: profile[key] for key in ('schemaVersion', 'engine', 'files', 'configs')}
    if 'hotfix' in profile:
        fixed['hotfix'] = profile['hotfix']
    if 'ruleFlavor' in profile:
        fixed['ruleFlavor'] = profile['ruleFlavor']
    return fixed


def baseline(files, profile):
    digest = hashlib.sha256()
    digest.update((json.dumps(immutable_profile(profile), sort_keys=True, separators=(',', ':')) + '\n').encode())
    count = 0
    for name, source in sorted(files.items()):
        if not name.startswith('ori/'):
            continue
        sha = hashlib.sha256(source_bytes(source)).hexdigest()
        digest.update((json.dumps([name, source_size(source), sha], separators=(',', ':')) + '\n').encode())
        count += 1
    return {'baselineID': digest.hexdigest(), 'originalFiles': count}


if __name__ == '__main__':
    print(json.dumps(baseline(*inputs(Path(__file__).resolve().parents[1]))))
