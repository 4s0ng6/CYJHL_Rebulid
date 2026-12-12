"""Package module.json and content.json with a verified content digest."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import zipfile


def encode(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + '\n').encode('utf-8')


def build(manifest, content):
    metadata = dict(manifest, contentSha256=hashlib.sha256(content).hexdigest())
    archive = io.BytesIO()
    with zipfile.ZipFile(archive, 'w') as package:
        for name, data in [('module.json', encode(metadata)), ('content.json', content)]:
            entry = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            entry.compress_type = zipfile.ZIP_DEFLATED
            package.writestr(entry, data)
    return archive.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, required=True, metavar='目录', help='读取目录中的 module.json、content.json')
    parser.add_argument('output', type=Path, help='新 ZIP 的输出路径')
    args = parser.parse_args()
    if args.output.suffix.lower() != '.zip':
        parser.error('输出文件必须以 .zip 结尾')
    manifest = json.loads((args.source / 'module.json').read_text('utf-8'))
    content = (args.source / 'content.json').read_bytes()
    json.loads(content.decode('utf-8'))
    data = build(manifest, content)
    with args.output.open('xb') as output:
        output.write(data)
    print(f'{hashlib.sha256(data).hexdigest()}  {args.output.name}')


if __name__ == '__main__':
    main()
