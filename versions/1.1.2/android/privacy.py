"""Reproducible delivery-only privacy transforms; original inputs remain intact."""
from pathlib import Path
import argparse
import hashlib
import json
import re
import struct
import zipfile

POLICY = 1
OMITTED = {'server/README.md', 'resources/provenance.json'}
ABSOLUTE = re.compile(r'^(?:[A-Za-z]:[\\/]|/(?:Users|home|build|builds|workspace)/)')
IP_URL = re.compile(rb'(?<=://)(?:\d{1,3}\.){3}\d{1,3}(?=[:/\"\s]|$)')
PRIVATE_PATH = re.compile(rb'(?:[A-Z]:[\\/](?:Users|Agent|projects|workspace)[\\/]|(?<![A-Za-z0-9_])/(?:Users|home|build|builds|workspace)/[A-Za-z0-9_.-]+/)')
EXPORTER_METADATA = re.compile(
    rb'(?P<field>\b_where:")/Users/[^/"\\\r\n]{1,128}/fireball-x/fireball_2\.4\.8/'
    rb'dist/CocosCreator\.app/Contents/Resources/app/node_modules/'
)
NODE_BUILD_ROOT = re.compile(rb'/home/[A-Za-z0-9_.-]+/work/nodejs-mobile/nodejs-mobile/')
DOTTED_IP = re.compile(rb'(?:[0-9]{1,3}\.){3}[0-9]{1,3}')
WIDE_DOTTED_IP = re.compile(rb'(?:(?:[0-9]\x00){1,3}\.\x00){3}(?:[0-9]\x00){1,3}')


def load_retired_hosts(path):
    try:
        text = path.read_text('utf-8')
    except FileNotFoundError:
        return frozenset()
    entries = json.loads(text)
    if not isinstance(entries, dict) or set(entries) != {'retiredHostSha256'}:
        raise ValueError('Invalid local privacy denylist')
    values = entries['retiredHostSha256']
    if not isinstance(values, list) or any(not isinstance(value, str) or not re.fullmatch(r'[0-9a-f]{64}', value) for value in values):
        raise ValueError('Invalid local privacy denylist digest')
    return frozenset(values)


RETIRED_HOST_DIGESTS = load_retired_hosts(Path(__file__).with_name('privacy-denylist.local.json'))


def sha(data):
    return hashlib.sha256(data).hexdigest()


def keep(name):
    return name.startswith('licenses/') or name not in OMITTED and not name.endswith(('.md', '.map'))


def _clean_json(value):
    """Only Spine export-directory metadata, including embedded JSON strings."""
    changes = 0
    if isinstance(value, dict):
        skeleton = value.get('skeleton')
        if isinstance(skeleton, dict):
            for key, replacement in [('audio', ''), ('images', './images/')]:
                original = skeleton.get(key)
                if isinstance(original, str) and ABSOLUTE.match(original):
                    skeleton[key] = replacement
                    changes += 1
        for key in value:
            value[key], count = _clean_json(value[key])
            changes += count
    elif isinstance(value, list):
        for i, item in enumerate(value):
            value[i], count = _clean_json(item)
            changes += count
    elif isinstance(value, str) and '"skeleton"' in value and '"' in value:
        try:
            embedded = json.loads(value)
        except ValueError:
            return value, 0
        embedded, count = _clean_json(embedded)
        if count:
            value = json.dumps(embedded, ensure_ascii=False, separators=(',', ':'))
            changes += count
    return value, changes


def resource(name, data):
    """Return delivered bytes and a non-sensitive transformation summary."""
    original = data
    kinds = []
    if name == 'package.json':
        p = json.loads(data)
        p['version'] = p.get('apkVersion', p['version'])
        data = (json.dumps({k: p[k] for k in ('name', 'version', 'private')}, separators=(',', ':'))+'\n').encode()
        kinds.append('runtime-package-metadata')
    elif name.startswith('ori/') and name.endswith('.json') and '/import/' in name:
        # Most entries are unchanged, preserving their original serialized bytes.
        if re.search(rb'[A-Za-z]:[\\/]|/(?:Users|home|build|workspace)/', data):
            value = json.loads(data)
            value, count = _clean_json(value)
            if count:
                data = json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode()
                kinds.append('spine-export-directories:'+str(count))
        if '/donttouchme/import/' in name:
            # These are the original unused login/update endpoint settings.
            # Resource identities, channel IDs and all non-URL values stay intact.
            def localize(value):
                if isinstance(value, dict):
                    return {k: localize(v) for k, v in value.items()}
                if isinstance(value, list):
                    return [localize(v) for v in value]
                if isinstance(value, str) and re.match(r'^https?://', value):
                    return 'http://127.0.0.1:18766/'
                return value
            value = json.loads(data)
            delivered = localize(value)
            if delivered != value:
                data = json.dumps(delivered, ensure_ascii=False, separators=(',', ':')).encode()
                kinds.append('unused-original-network-settings')
    elif name.startswith('ori/') and name.endswith('.js') and b'_where:' in data:
        # Only touch npm's _where metadata, even if another string contains a similar path.
        data, count = EXPORTER_METADATA.subn(rb'\g<field>./vendor/', data)
        if count:
            kinds.append('dependency-export-directory')
    if data == original:
        return data, None
    return data, {'sourceSha256': sha(original), 'deliveredSha256': sha(data), 'kinds': kinds}


def _sections(data):
    assert data[:6] == b'\x7fELF\x02\x01', 'Expected little-endian ELF64'
    offset = struct.unpack_from('<Q', data, 40)[0]
    width, count, names_index = struct.unpack_from('<HHH', data, 58)
    assert width == 64 and count and names_index < count
    headers = [struct.unpack_from('<IIQQQQIIQQ', data, offset+i*width) for i in range(count)]
    names = headers[names_index]
    strings = data[names[4]:names[4]+names[5]]
    return [(strings[h[0]:].split(b'\x00', 1)[0].decode(), h[2], h[4], h[5]) for h in headers]


def native(data):
    """Redact only the upstream compiler's non-executable source-root strings."""
    sections = _sections(data)
    patches = [match.span() for match in NODE_BUILD_ROOT.finditer(data)]
    if not patches:
        return data, 0
    result = bytearray(data)
    for start, end in patches:
        container = next((s for s in sections if s[2] <= start and end <= s[2]+s[3]), None)
        assert container and not container[1] & 4, 'Privacy edit would alter executable code'
        result[start:end] = b'./' + b'_'*(end-start-3) + b'/'
    assert len(result) == len(data)
    for _, flags, offset, size in sections:
        if flags & 4:
            assert data[offset:offset+size] == result[offset:offset+size]
    return bytes(result), len(patches)


def stage(files, folder):
    derived = {}
    folder.mkdir(parents=True, exist_ok=True)
    for name in list(files):
        if not keep(name):
            del files[name]
            continue
        if not (name == 'package.json' or name.startswith('ori/') and name.endswith(('.json', '.js'))):
            continue
        delivered, change = resource(name, files[name].read_bytes())
        if change:
            target = folder/name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(delivered)
            files[name] = target
            derived[name] = change
    manifest = folder/'privacy-manifest.json'
    manifest.write_text(json.dumps({'policyVersion': POLICY, 'derived': derived, 'originalInputsModified': False}, separators=(',', ':')), 'utf-8')
    files['privacy-manifest.json'] = manifest
    return len(derived)


def contains_retired_host(data):
    # Preserve binary and UTF-16 checks without distributing an old deployment address.
    if not RETIRED_HOST_DIGESTS or b'.' not in data:
        return False
    for match in DOTTED_IP.finditer(data):
        if sha(match.group()) in RETIRED_HOST_DIGESTS:
            return True
    if b'.\x00' in data:
        for match in WIDE_DOTTED_IP.finditer(data):
            if sha(match.group()[::2]) in RETIRED_HOST_DIGESTS:
                return True
    return False


def audit_bytes(name, data, secrets=()):
    failures = []
    if any(secret and secret in data for secret in secrets):
        failures.append('private-signing-material')
    # Inspect binary/media metadata as well as readable source files.
    if PRIVATE_PATH.search(data):
        failures.append('personal-or-build-directory')
    if contains_retired_host(data):
        failures.append('former-server-address')
    if name.endswith(('.json', '.js', '.cjs', '.html', '.css', '.txt')):
        for match in IP_URL.finditer(data):
            if match.group() not in (b'127.0.0.1', b'0.0.0.0'):
                failures.append('nonlocal-ip-endpoint')
        if name.endswith('.json'):
            def has_directory(value):
                if isinstance(value, dict):
                    return any(has_directory(v) for v in value.values())
                if isinstance(value, list):
                    return any(has_directory(v) for v in value)
                if isinstance(value, str):
                    if ABSOLUTE.match(value):
                        return True
                    if value.startswith(('{', '[')):
                        try:
                            return has_directory(json.loads(value))
                        except ValueError:
                            pass
                return False
            if has_directory(json.loads(data)):
                failures.append('absolute-export-directory')
    return failures


def audit_apk(apk, secrets=()):
    import importlib.util
    spec = importlib.util.spec_from_file_location('asset_pack', Path(__file__).with_name('asset_pack.py'))
    pack = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(pack)
    entries = 0
    failures = []
    def check(name, data):
        nonlocal entries
        entries += 1
        for reason in audit_bytes(name, data, secrets):
            failures.append({'entry': name, 'reason': reason})
    with zipfile.ZipFile(apk) as outer:
        for entry in outer.infolist():
            if entry.filename == 'assets/game.zip':
                with outer.open(entry) as stream, zipfile.ZipFile(stream) as game:
                    for original in game.infolist():
                        assert keep(original.filename), original.filename
                        if original.filename != pack.BLOB:
                            check(original.filename, game.read(original))
                    if pack.BLOB in game.namelist():
                        for names, payload in pack.logical_entries(game):
                            # Apply each relevant policy even when suffixes differ.
                            for name in {Path(n).suffix: n for n in names}.values():
                                check(name, payload)
            else:
                check(entry.filename, outer.read(entry))
    return {'passed': not failures, 'policyVersion': POLICY, 'scannedEntries': entries, 'failures': failures}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['native', 'audit'])
    parser.add_argument('target', type=Path)
    args = parser.parse_args()
    if args.action == 'native':
        count = 0
        for file in args.target.rglob('*.so'):
            before = file.read_bytes()
            after, changes = native(before)
            if changes:
                file.write_bytes(after)
                count += changes
            assert not audit_bytes(file.name, after), 'Native privacy check failed: '+file.name
        print(json.dumps({'nativeRootsRedacted': count, 'executableSectionsUnchanged': True}))
    else:
        report = audit_apk(args.target)
        print(json.dumps(report))
        if not report['passed']:
            raise SystemExit(1)
