"""Portable, reproducible ZIP entries without source filesystem metadata."""
from pathlib import Path, PurePosixPath
import shutil
import zipfile
import base64
import json
import hashlib
import re
import io

EPOCH = (1980, 1, 1, 0, 0, 0)
EXCLUDED_PARTS = {'.git', '.codex', '.agents', '.idea', '.vscode', '__pycache__', 'node_modules'}
EXCLUDED_SUFFIXES = {'.map', '.log', '.tmp', '.bak', '.pyc', '.swp', '.swo', '.meta'}


def source_bytes(source):
    return source if isinstance(source, bytes) else source.read_bytes()


def source_size(source):
    return len(source) if isinstance(source, bytes) else source.stat().st_size


def content_profile(root, original):
    profile = json.loads((root / 'client/content-profile.json').read_text('utf-8'))
    if profile['schemaVersion'] != 1 or profile['engine'] != 'cocos2d-js':
        raise ValueError('Unsupported original content profile')
    bases = dict(battle='runtime', browserScripts='assets', uiScripts='assets', protocol='assets', engine='runtime', settings='bootstrap',
                 main='bootstrap', style='bootstrap', install='assets', installMain='assets')
    if set(profile['files']) != set(bases):
        raise ValueError('Invalid content entries')
    for key, entry in profile['files'].items():
        name = entry['path']
        if (entry['base'] != bases[key] or not name or '\\' in name or ':' in name
                or name.startswith('/') or any(p in ('', '.', '..') for p in name.split('/'))):
            raise ValueError('Invalid content path: ' + key)
        source = original / entry['base'] / name
        if hashlib.sha256(source.read_bytes()).hexdigest() != entry['sha256']:
            raise ValueError('Original content checksum mismatch: ' + key)
    config_dir = root / 'server/config'
    if set(profile['configs']) != {p.name for p in config_dir.glob('*.json')}:
        raise ValueError('Config file list mismatch')
    for name, digest in profile['configs'].items():
        if hashlib.sha256((config_dir / name).read_bytes()).hexdigest() != digest:
            raise ValueError('Config checksum mismatch: ' + name)
    for name, digest in profile.get('localRules', {}).items():
        if not re.fullmatch(r'rules/[a-z0-9-]+\.js', name):
            raise ValueError('Invalid local rule path: ' + name)
        if hashlib.sha256((root / 'client' / name).read_bytes()).hexdigest() != digest:
            raise ValueError('Local rule checksum mismatch: ' + name)
    groups = json.loads((root / 'server/rule-set.json').read_text('utf-8'))
    if 'ruleFlavor' in profile and profile['ruleFlavor'] != 'base':
        raise ValueError('Unknown rule flavor')
    if profile.get('ruleFlavor') == 'base':
        del groups['graspModification'], groups['localExtras']
    required_rules = sorted('rules/' + name + '.js' for names in groups.values() for name in names)
    if required_rules != sorted(profile.get('localRules', {})):
        raise ValueError('Installed rules do not match the selected rule set')
    installed_rules = {'rules/' + source.name for source in (root / 'client/rules').glob('*.js')}
    if set(profile['localRules']) != installed_rules:
        raise ValueError('Local rule file list mismatch')
    return profile


def client_resource_filter(ori):
    comic_uuids = set()
    for folder in ('assets', 'patch', 'apk'):
        for config in (ori / folder / 'delegateBundle').glob('config*.json'):
            data = json.loads(config.read_text('utf-8'))
            for index, row in data.get('paths', {}).items():
                if '/blackRes/' in row[0]:
                    uuid = data['uuids'][int(index)]
                    if len(uuid) == 22:
                        h = uuid[:2] + base64.b64decode(uuid[2:]).hex()
                        uuid = '-'.join((h[:8], h[8:12], h[12:16], h[16:20], h[20:]))
                    comic_uuids.add(uuid)
    def accept(relative):
        parts = relative.parts
        if len(parts) < 2 or parts[0] != 'assets':
            return True
        if parts[1] in {'blackRes', 'blackavatars', 'active_black'}:
            return False
        return not (parts[1] == 'delegateBundle' and 'native' in parts
                    and relative.name[:36] in comic_uuids)
    return accept


def original_resources(root):
    for base in (root, *root.parents):
        folder = base / 'ori'
        if (folder / 'runtime').is_dir() and (folder / 'assets').is_dir():
            return folder
    raise FileNotFoundError('Original resources not found (ori/)')


def runtime_file(relative):
    return (not any(part.startswith('.') or part in EXCLUDED_PARTS for part in relative.parts)
            and relative.suffix.lower() not in EXCLUDED_SUFFIXES
            and not relative.name.endswith('~'))


def write_entry(archive, source, name, compression=zipfile.ZIP_DEFLATED):
    relative = PurePosixPath(name)
    if relative.is_absolute() or '..' in relative.parts or '\\' in name or ':' in name:
        raise ValueError('Invalid package entry: ' + name)
    info = zipfile.ZipInfo(relative.as_posix(), EPOCH)
    info.compress_type = compression
    info.create_system = 3
    mode = 0o100755 if relative.suffix.lower() == '.sh' else 0o100644
    info.external_attr = mode << 16
    info._compresslevel = 9
    # Known lengths let zipfile reserve ZIP64 fields only when necessary.
    # Android can read the ordinary local headers directly before zipalign.
    info.file_size = source_size(source)
    with (io.BytesIO(source) if isinstance(source, bytes) else source.open('rb')) as incoming, archive.open(info, 'w') as outgoing:
        shutil.copyfileobj(incoming, outgoing, 1024 * 1024)
