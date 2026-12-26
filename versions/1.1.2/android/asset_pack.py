"""Pack only Cocos import/native payloads. Executable and hotfix paths stay loose."""
from collections import defaultdict
import hashlib
import json
import re
import zlib

PREFIX = "ori/packed/"
BLOB = PREFIX + "assets.bin"
ROOTS = {'web': 'ori/web/assets/', 'fallback': 'ori/fallback-assets/assets/'}
MAX_BLOCK = 64 * 1024 * 1024
GROUP = 128 * 1024


def delivered(name, data):
    # Exactly the two signature repairs made by server/assets.cjs on desktop.
    if name.endswith(('.png', '.jpg', '.jpeg')):
        if len(data) > 16 and data[:8] == bytes(8) and data[12:16] == b'IHDR':
            data = bytes.fromhex('89504e470d0a1a0a') + data[8:]
            if data[-12:] == bytes(12):
                data = data[:-12] + bytes.fromhex('0000000049454e44ae426082')
        if name.endswith(('.jpg', '.jpeg')) and len(data) > 4 and data[:3] == bytes(3):
            data = b'\xff\xd8\xff' + data[3:]
            if data[-2:] == bytes(2):
                data = data[:-2] + b'\xff\xd9'
    return data


def pack(files, build):
    folder = build / PREFIX
    folder.mkdir(parents=True, exist_ok=True)
    indexes = defaultdict(dict)
    native = {}
    unique = {}
    logical_bytes = count = repaired = 0
    entries = []
    # Web takes precedence in the native UUID fallback, including across bundles.
    for source, root in ROOTS.items():
        for name in sorted(key for key in files if key.startswith(root)):
            parts = name[len(root):].split('/')
            if len(parts) < 3 or parts[1] not in ('import', 'native'):
                continue
            if not re.fullmatch(r'[\w-]+', parts[0], re.ASCII) or any(p in ('', '.', '..') for p in parts):
                raise ValueError('Invalid asset path ' + name)
            entries.append((source, parts[0], '/'.join(parts[1:]), name))

    with (build / BLOB).open('wb') as stream:
        group = bytearray()
        members = []

        def flush():
            if not members:
                return
            # Pooled JSON exploits redundancy across neighboring import records.
            packed = zlib.compress(group, 9)
            data = packed if len(packed) + 8 < len(group) else group
            for span in members:
                span[:0] = [stream.tell(), len(data), len(group)]
            stream.write(data)
            members.clear()
            group.clear()

        for source, bundle, key, name in entries:
            original = files.pop(name).read_bytes()
            data = delivered(name, original)
            if len(data) > MAX_BLOCK:
                raise ValueError('Oversized asset ' + name)
            logical_bytes += len(data)
            count += 1
            repaired += data != original
            digest = hashlib.sha256(data).digest()
            span = unique.get(digest)
            if span is None:
                if len(group) + len(data) > GROUP or not data:
                    flush()
                span = unique[digest] = [len(group), len(data)]
                members.append(span)
                group.extend(data)
                if len(group) >= GROUP or not data:
                    flush()
            indexes[source + '-' + bundle][key] = span
            if key.startswith('native/'):
                filename = key.rsplit('/', 1)[-1]
                native.setdefault(filename, span)
                native.setdefault(re.sub(r'\.[a-f0-9]{5}(?=\.[^.]+$)', '', filename), span)
        flush()
    files[BLOB] = build / BLOB
    indexes['native'] = native
    for key, rows in indexes.items():
        name = PREFIX + key + '.json'
        (build / name).write_bytes(json.dumps(rows, separators=(',', ':')).encode())
        files[name] = build / name
    return dict(indexedPaths=count, uniqueAssets=len(unique), indexedBytes=logical_bytes,
                normalizedImages=repaired, storedBytes=(build / BLOB).stat().st_size)


def logical_entries(game):
    """Check all byte ranges, including aliases. Stream the blob only once."""
    blocks = defaultdict(lambda: defaultdict(list))
    for name in game.namelist():
        if not name.startswith(PREFIX) or name in (BLOB, PREFIX + 'native.json'):
            continue
        match = re.fullmatch(r'ori/packed/(web|fallback)-([\w-]+)\.json', name, re.ASCII)
        if not match:
            raise ValueError(name)
        source, bundle = match.groups()
        for key, (start, size, raw, offset, length) in json.loads(game.read(name)).items():
            if (not key.startswith(('native/', 'import/')) or '\\' in key or ':' in key
                    or any(p in ('', '.', '..') for p in key.split('/'))):
                raise ValueError(key)
            blocks[start, size, raw][offset, length].append(ROOTS[source]+bundle+'/'+key)
    with game.open(BLOB) as stream:
        for (start, size, raw), spans in sorted(blocks.items()):
            if stream.tell() != start or not 0 <= size <= raw <= MAX_BLOCK:
                raise ValueError('Invalid asset block')
            data = stream.read(size)
            if len(data) != size:
                raise ValueError('Truncated asset block')
            if size < raw:
                inflate = zlib.decompressobj()
                data = inflate.decompress(data, raw+1)
                if not inflate.eof or inflate.unused_data or len(data) != raw:
                    raise ValueError('Invalid compressed asset block')
            end = 0
            for (offset, length), paths in sorted(spans.items()):
                if offset != end or length < 0 or offset+length > raw:
                    raise ValueError('Invalid asset range')
                end += length
                yield paths, data[offset:end]
            if end != raw:
                raise ValueError('Unmapped asset data')
        if stream.read(1):
            raise ValueError('Unexpected asset trailer')
