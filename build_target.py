"""Build a customized release inside the disposable source-kit workspace."""
from pathlib import Path
from urllib.parse import urlsplit
import html
import ipaddress
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
import zipfile

from toolchain import digest, ensure_tools, locked
from editions import registered, mode_for, apk_version

ANDROID = 'http://schemas.android.com/apk/res/android'
ET.register_namespace('android', ANDROID)


def normalize_origin(value):
    value = (value or '').strip()
    if not value or re.search(r'[\s\\?#@%]', value):
        raise ValueError('请输入服务器的 HTTPS 域名或 IP，可带端口。')
    try:
        ip = ipaddress.IPv6Address(value)
        return f'https://[{ip.compressed}]'
    except ValueError:
        pass
    url = urlsplit(value if '://' in value else 'https://' + value)
    if url.scheme != 'https' or not url.hostname or url.path not in ('', '/') or url.netloc.endswith(':'):
        raise ValueError('服务器地址必须为 HTTPS 域名或 IP，可带端口。')
    if url.netloc.startswith('[') and not re.fullmatch(r'\[[0-9A-Fa-f:.]+\](?::[0-9]+)?', url.netloc):
        raise ValueError('IPv6 带端口时请写成 [IPv6]:端口。')
    host = url.hostname
    try:
        ip = ipaddress.ip_address(host)
        host = f'[{ip.compressed}]' if ip.version == 6 else str(ip)
    except ValueError:
        try:
            host = host.encode('idna').decode('ascii').lower()
        except UnicodeError as error:
            raise ValueError('域名格式无效') from error
        labels = host.split('.')
        if (len(host) > 253 or re.fullmatch(r'(?:[0-9]+|0x[0-9a-f]+)', labels[-1])
                or any(not re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?', part) for part in labels)):
            raise ValueError('域名或 IP 格式无效')
    port = url.port
    if port == 0:
        raise ValueError('端口必须在 1 至 65535 之间')
    return 'https://' + host + (f':{port}' if port and port != 443 else '')


def artifact_stem(name):
    return name[:-4] if name.lower().endswith('.apk') else name


def validate_options(mode, game_name, artifact_name, application_id, origin):
    if mode not in ('online', 'offline'):
        raise ValueError('请选择联机或单机源码线。')
    if (not game_name.strip() or len(game_name) > 80 or not game_name.isprintable()
            or any(c in game_name for c in '\ufffe\uffff')):
        raise ValueError('游戏名称须为 1 至 80 个可显示字符')
    stem = artifact_stem(artifact_name)
    if (not stem or len(stem) > 96 or stem != stem.strip() or stem.endswith('.')
            or not stem.isprintable() or re.search(r'[<>:"/\\|?*]', stem)
            or re.fullmatch(r'(?:CON|PRN|AUX|NUL|CONIN\$|CONOUT\$|(?:COM|LPT)[0-9¹²³])', stem.split('.')[0].rstrip(), re.I)):
        raise ValueError('包体文件名必须是可用的 Windows 文件名，最多 96 个字符。')
    if not re.fullmatch(r'[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+', application_id) or len(application_id) > 200:
        raise ValueError('Android 应用 ID 需要由点分隔至少两段，各段以字母开头，只能包含 ASCII 字母、数字和下划线。')
    if mode == 'online':
        normalize_origin(origin)
    elif origin:
        raise ValueError('单机版使用内置服务，无需服务器地址。')


def write_json(file, data):
    file.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n', 'utf-8')


def configure(work, version, game_name, application_id, origin, build_number):
    root = work / 'versions' / version
    registry = work / 'versions/manifest.json'
    data = json.loads(registry.read_text('utf-8'))
    row = next(r for r in data['versions'] if r['version'] == version)
    manifest = root / 'android/AndroidManifest.xml'
    tree = ET.parse(manifest)
    document = tree.getroot()
    original_package = document.attrib['package']
    document.set('package', application_id)
    # A distributor may rebuild this version with a higher local build number.
    document.set(f'{{{ANDROID}}}versionName', apk_version(row))
    document.set(f'{{{ANDROID}}}versionCode', str(build_number))
    app = document.find('application')
    app.set(f'{{{ANDROID}}}label', '@string/source_kit_game_name')
    for activity in app.findall('activity'):
        name = activity.attrib[f'{{{ANDROID}}}name']
        if name.startswith('.'):
            activity.set(f'{{{ANDROID}}}name', original_package + name)
    tree.write(manifest, encoding='utf-8', xml_declaration=True)
    values = root / 'android/res/values'
    values.mkdir(exist_ok=True)
    strings = ET.Element('resources')
    label = ET.SubElement(strings, 'string', name='source_kit_game_name', formatted='false')
    label.text = '"' + game_name.replace('\\', '\\\\').replace('"', '\\"') + '"'
    ET.ElementTree(strings).write(values / 'source_kit_name.xml', encoding='utf-8', xml_declaration=True)
    page = root / 'client/index.html'
    body, matches = re.subn(r'<title>[^<]*</title>', lambda _: '<title>' + html.escape(game_name) + '</title>', page.read_text('utf-8'))
    if matches != 1:
        raise ValueError('客户端标题入口已改变')
    page.write_text(body, 'utf-8')
    row.update(sourceBuild=build_number, serverBuild=build_number)
    if row['mode'] == 'online':
        row['sourceServerBuild'] = build_number
        config = root / 'deploy/maplebz.env.example'
        body, matches = re.subn(r'^BZ_PUBLIC_ORIGIN=$', 'BZ_PUBLIC_ORIGIN=' + origin, config.read_text('utf-8'), flags=re.M)
        if matches != 1:
            raise ValueError('部署环境模板的公开地址入口已改变')
        config.write_bytes(body.encode('utf-8'))
    else:
        release = root / 'server/offline-release.json'
        offline = json.loads(release.read_text('utf-8'))
        if offline.get('apkVersion', offline['version']) != apk_version(row):
            raise ValueError('单机框架与内置服务的 APK 版本不符')
        offline['build'] = build_number
        write_json(release, offline)
    write_json(registry, data)


def stage_keys(root, state, keytool, node, record, online):
    signing = root / 'android/signing'
    if signing.exists() and any(signing.iterdir()):
        raise ValueError('隔离工作目录混入已有签名，请重新解压源码包。')
    signing.mkdir(exist_ok=True)
    apk_keys = state / 'apk-signing'
    if not apk_keys.is_dir():
        if record:
            raise ValueError('缺少历史 APK 签名，请还原备份。')
        with tempfile.TemporaryDirectory(dir=state) as scratch:
            new = Path(scratch) / 'keys'
            new.mkdir()
            password = new / 'password.txt'
            password.write_text(secrets.token_hex(32), 'ascii')
            subprocess.run([keytool, '-genkeypair', '-keystore', new / 'local-release.jks',
                            '-storepass:file', password, '-keypass:file', password, '-alias', 'bzoffline',
                            '-dname', 'CN=Source Kit Android', '-keyalg', 'RSA', '-keysize', '3072',
                            '-validity', '10000'], check=True)
            new.rename(apk_keys)
    for name in ('password.txt', 'local-release.jks'):
        shutil.copyfile(apk_keys / name, signing / name)
    if online:
        update = state / 'update-signing'
        public = root / 'update-public.json'
        private = signing / 'update-release.pem'
        if not update.is_dir():
            if record.get('hasUpdateKey'):
                raise ValueError('缺少历史热更新签名，请还原备份。')
            # This is the disposable source copy. Create a new key pair for this distributor.
            public.unlink(missing_ok=True)
            subprocess.run([node, root.parent / 'tools/build-update.cjs', '--version', root.name, '--init-key'], check=True)
            with tempfile.TemporaryDirectory(dir=state) as scratch:
                new = Path(scratch) / 'keys'
                new.mkdir()
                for file in (public, private):
                    shutil.copyfile(file, new / file.name)
                new.rename(update)
        else:
            for file in (public, private):
                shutil.copyfile(update / file.name, file)


def verify_online(apk, server, origin):
    with zipfile.ZipFile(apk) as client, zipfile.ZipFile(server) as backend:
        endpoint = json.loads(client.read('assets/server-endpoint.json'))
        bootstrap = json.loads(client.read('assets/update-bootstrap.json'))
        env = backend.read('deploy/maplebz.env.example').decode('utf-8').splitlines()
        if endpoint['origin'] != origin or 'BZ_PUBLIC_ORIGIN=' + origin not in env:
            raise ValueError('客户端与服务端部署地址未配套')
        if (bootstrap['manifest'] != json.loads(backend.read('updates/current.json'))
                or bootstrap['trust'] != json.loads(backend.read('update-public.json'))):
            raise ValueError('客户端与服务端签名清单未配套')


def build(work, version, game_name, artifact_name, application_id, origin, state):
    mode = mode_for(registered(work), version)
    validate_options(mode, game_name, artifact_name, application_id, origin)
    if os.name != 'nt':
        raise ValueError('APK 工具链需要 Windows x64')
    work, state = Path(work).resolve(), Path(state).resolve()
    root = work / 'versions' / version
    if work in Path(__file__).resolve().parents or state.is_relative_to(work):
        raise ValueError('请使用独立的临时构建目录与持久签名目录。')
    node = os.environ.get('BZ_NODE_BIN') or shutil.which('node')
    if not node or int(subprocess.check_output([node, '-p', 'process.versions.node.split(".")[0]'], text=True)) < 22:
        raise ValueError('请安装 Node.js 22 或更高版本，或设置 BZ_NODE_BIN。')
    online = mode == 'online'
    origin = normalize_origin(origin) if online else None
    with locked(state):
        tools, keytool = ensure_tools(work, version, state, node, mode)
        record_file = state / 'build-number.json'
        record = json.loads(record_file.read_text('utf-8')) if record_file.exists() else {}
        row = next(r for r in json.loads((work / 'versions/manifest.json').read_text('utf-8'))['versions'] if r['version'] == version)
        number = max(row['sourceBuild'], row['serverBuild'], record.get('build', 0) + 1)
        configure(work, version, game_name, application_id, origin, number)
        stage_keys(root, state, keytool, node, record, online)
        env = {**os.environ, 'BZ_NODE_BIN': str(node), 'BZ_PYTHON': sys.executable,
               'BZ_ANDROID_TOOLCHAIN': str(tools), 'PYTHONDONTWRITEBYTECODE': '1'}
        # Let Windows PowerShell 5.1 discover its own modules when invoked from PowerShell 7.
        env.pop('PSMODULEPATH', None)
        cmd = ['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
               root / 'android/Build-APK.ps1', '-PackageVersion', apk_version(row)]
        if online:
            cmd.extend(['-PublicOrigin', origin, '-ContentSequence', str(number)])
        subprocess.run(cmd, cwd=work, env=env, check=True)
        suffix = f'-{number}' if not online and 'apkVersion' in row else ''
        apk = work / 'versions/apk' / (('暴走英雄坛-' if online else 'MapleBZ-Offline-') + apk_version(row) + suffix + '.apk')
        stem = artifact_stem(artifact_name)
        artifacts = [(apk, stem + '.apk')]
        if online:
            subprocess.run([sys.executable, '-B', root / 'deploy/package-server.py'], cwd=work, env=env, check=True)
            server = work / 'versions/server' / f'MapleBZ-Server-{version}.zip'
            verify_online(apk, server, origin)
            artifacts.append((server, stem + '-server.zip'))
        output = work / 'custom-output'
        output.mkdir()
        files = []
        for source, name in artifacts:
            expected = Path(str(source) + '.sha256').read_text('utf-8-sig').split()[0]
            if digest(source) != expected:
                raise ValueError(f'构建产物摘要不符 {source.name}')
            target = output / name
            source.rename(target)
            checksum = output / (name + '.sha256')
            checksum.write_text(f'{expected}  {name}\n', 'utf-8')
            files.extend((target, checksum))
        if online:
            metadata = output / (stem + '-server-release.json')
            shutil.copyfile(server.parent / 'server-release.json', metadata)
            files.append(metadata)
        temp = record_file.with_suffix('.tmp')
        write_json(temp, {'build': number, 'hasUpdateKey': online or record.get('hasUpdateKey', False)})
        temp.replace(record_file)
        return files
