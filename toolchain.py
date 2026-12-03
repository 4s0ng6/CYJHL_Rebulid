"""Provision the Windows build inputs in a reusable cache from the recorded releases."""
from contextlib import contextmanager
from pathlib import Path, PurePosixPath
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
import zipfile


@contextmanager
def locked(folder):
    """The OS releases the lock even if the build process is killed."""
    import msvcrt
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / '.lock').open('a+b') as stream:
        stream.seek(0)
        try:
            msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError as error:
            raise ValueError(f'另一构建正在使用 {folder}，请待其结束后重试。') from error
        try:
            yield
        finally:
            stream.seek(0)
            msvcrt.locking(stream.fileno(), msvcrt.LK_UNLCK, 1)


def digest(file, algorithm='sha256'):
    with file.open('rb') as stream:
        return hashlib.file_digest(stream, algorithm).hexdigest()


def unpack(url, folder, checksum=None, algorithm='sha256', members=None):
    """Commit a tool directory only after its pinned archive or selected binaries verify."""
    if folder.is_dir():
        return
    print(f'下载 {folder.name}  {url}', flush=True)
    with tempfile.TemporaryDirectory(dir=folder.parent) as scratch:
        archive = Path(scratch) / 'download.zip'
        subprocess.run(['curl.exe', '--fail', '--location', '--proto', '=https', '--proto-redir', '=https',
                        '--retry', '3', '--show-error', '--silent', '--output', archive, url], check=True)
        if checksum and digest(archive, algorithm) != checksum:
            raise ValueError(f'{folder.name} 下载摘要不符')
        target = Path(scratch) / 'ready'
        target.mkdir()
        with zipfile.ZipFile(archive) as package:
            if members:
                for name, sha in members.items():
                    entries = [e for e in package.infolist() if e.filename.endswith('/' + name) or e.filename == name]
                    if len(entries) != 1:
                        raise ValueError(f'原生库条目不唯一 {name}')
                    file = target / name
                    file.parent.mkdir(parents=True, exist_ok=True)
                    with package.open(entries[0]) as incoming, file.open('xb') as outgoing:
                        shutil.copyfileobj(incoming, outgoing)
                    if digest(file) != sha:
                        raise ValueError(f'原生库摘要不符 {name}')
            else:
                for entry in package.infolist():
                    path = PurePosixPath(entry.filename)
                    if path.is_absolute() or '..' in path.parts or ':' in entry.filename or '\\' in entry.filename:
                        raise ValueError('工具链压缩包路径无效')
                package.extractall(target)
        target.rename(folder)


def locate(root, offline):
    paths = {'jdk': '*/bin/keytool.exe', 'platforms': '*/android.jar', 'build-tools': '*/aapt2.exe'}
    if offline:
        paths['zig'] = '*/zig.exe'
    found = {}
    for name, pattern in paths.items():
        matches = list((root / name).glob(pattern))
        if len(matches) != 1:
            raise ValueError(f'工具链要求一个匹配项 {root / name / pattern}')
        found[name] = matches[0]
    return found['jdk']


def ensure_tools(work, version, state, node, mode):
    offline = mode == 'offline'
    source = work / 'ori/toolchain/android'
    preinstalled = os.environ.get('BZ_ANDROID_TOOLCHAIN')
    cache = Path(preinstalled).resolve() if preinstalled else state.parent / 'android-tools'
    libraries = {}
    if offline:
        inventory = json.loads((source / 'native-provenance.json').read_text('utf-8'))
        libraries = {k: v['sha256'] for k, v in inventory.items()}
    if not preinstalled:
        metadata = json.loads((source / 'metadata.json').read_text('utf-8'))
        with locked(cache):
            jdk = metadata['java']
            unpack(jdk['link'], cache / 'jdk', jdk['checksum'])
            for sdk in json.loads((source / 'sdk.json').read_text('utf-8')):
                name = sdk['id'].split(';')[0]
                if name in ('platforms', 'build-tools'):
                    unpack(sdk['url'], cache / name, sdk['sha1'], 'sha1')
            if offline:
                zig = metadata['zig']
                unpack(zig['tarball'], cache / 'zig', zig['shasum'])
                mobile = next(a for a in metadata['node']['assets'] if a['name'].endswith('-android.zip'))
                unpack(mobile['browser_download_url'], cache / 'node',
                       members={k: sha for k, sha in libraries.items() if k.endswith('/libnode.so')})
                if not (cache / 'cpp').exists():
                    with tempfile.TemporaryDirectory(dir=cache) as scratch:
                        subprocess.run([node, work / 'versions' / version / 'android/fetch-cpp-runtime.cjs'],
                                       env={**os.environ, 'BZ_ANDROID_TOOLCHAIN': scratch}, check=True)
                        for name, sha in libraries.items():
                            if name.endswith('/libc++_shared.so') and digest(Path(scratch) / 'cpp' / name) != sha:
                                raise ValueError(f'C++ 运行库摘要不符 {name}')
                        (Path(scratch) / 'cpp').rename(cache / 'cpp')
    keytool = locate(cache, offline)
    for name, sha in libraries.items():
        if name.endswith('/libnode.so'):
            matches = list((cache / 'node').rglob(name))
            if len(matches) != 1:
                raise ValueError(f'找不到唯一的单机运行库 {name}')
            file = matches[0]
        else:
            file = cache / 'cpp' / name
        if digest(file) != sha:
            raise ValueError(f'原生库摘要不符 {file}')
    return cache, keytool
