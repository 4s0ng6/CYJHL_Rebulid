"""Interactive entry point shipped at the root of the source ZIP."""
import argparse
from contextlib import contextmanager
from datetime import datetime
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from editions import registered, mode_for, apk_version

KIT = Path(__file__).resolve().parent


def arguments(editions):
    parser = argparse.ArgumentParser(description="暴走英雄坛源码打包，缺少的选项可按提示填写。")
    parser.add_argument("--mode", choices=editions, help="online 联机配套，offline 单机")
    parser.add_argument("--version", choices=editions.values(), action="append", help="也可以按源码版本选择")
    parser.add_argument("--rules", choices=("local", "base", "offline"), help="联机选 local 或 base，单机固定使用 offline")
    parser.add_argument("--game-name", help="Android 游戏显示名")
    parser.add_argument("--artifact-name", help="产物文件名，可带 .apk")
    parser.add_argument("--application-id", help="Android 应用包名")
    parser.add_argument("--server", help="联机服务器域名或 IP，可含 HTTPS 端口")
    parser.add_argument("--output-dir", type=Path, default=KIT / "output")
    parser.add_argument("--state-dir", type=Path, help="签名与发布状态的持久目录")
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--plan", action="store_true", help="只检查选项并打印构建计划")
    action.add_argument("--check", action="store_true", help="还原资源并检查所选规则和构建输入")
    action.add_argument("--restore-only", action="store_true", help="只还原并核验共享游戏资源")
    args = parser.parse_args()
    if args.version:
        if len(set(args.version)) != 1:
            parser.error("仅可选择一个源码版本，专用启动器已绑定版本。")
        args.version = args.version[0]
        if args.mode and editions[args.mode] != args.version:
            parser.error(f"{args.version} 对应 {mode_for(editions, args.version)} 源码线。")
    return args


def ask(label, default=None, interactive=True):
    if default is not None and not interactive:
        return default
    try:
        result = input(label + (f" [{default}]" if default else "") + "：").strip()
    except EOFError as exc:
        raise ValueError(f"缺少参数：{label}") from exc
    if not result and default is None:
        raise ValueError(f"必须填写{label}")
    return result or default


def select(value, prompt, choices):
    if value:
        return value
    keys = list(choices)
    print("  ".join(f"{i}. {choices[k]}" for i, k in enumerate(keys, 1)))
    while True:
        value = ask(prompt)
        if value in keys:
            return value
        if value.isascii() and value.isdigit() and 1 <= int(value) <= len(keys):
            return keys[int(value) - 1]
        print("请输入列表中的编号。")


def options(args, editions):
    from build_target import normalize_origin, validate_options
    by_version = mode_for(editions, args.version) if args.version else None
    labels = {"online": "联机配套 APK 和服务端 ZIP", "offline": "单机 APK"}
    mode = select(args.mode or by_version, "选择构建目标", {m: f"{labels[m]}（{v}）" for m, v in editions.items()})
    version = editions[mode]
    if mode == "offline":
        if args.rules not in (None, "offline"):
            raise ValueError("单机使用固定规则，请省略 --rules 或指定 offline。")
        rules = "offline"
    else:
        if args.rules == "offline":
            raise ValueError("联机规则请选择 local 或 base。")
        rules = select(args.rules, "选择游戏规则", {"local": "本服魔改", "base": "基础规则"})
    interactive = not (args.mode or args.version) or (not args.rules and (mode == "online" or not args.plan))
    game_name = args.game_name if args.game_name is not None else ask("游戏显示名", "暴走英雄坛" if mode == "online" else "暴走英雄坛·离线江湖", interactive)
    filename = f"CYJHL-{mode}-{rules}-{version}" if mode == "online" else f"CYJHL-offline-{version}"
    artifact = args.artifact_name if args.artifact_name is not None else ask("产物文件名", filename, interactive)
    default_id = f"com.maple.sourcekit.{mode}" + (".base" if rules == "base" else "")
    application_id = args.application_id if args.application_id is not None else ask("Android 应用包名", default_id, interactive)
    if mode == "offline" and args.server is not None:
        raise ValueError("单机版使用内置服务，请省略 --server。")
    origin = normalize_origin(args.server if args.server is not None else ask("服务器域名或 IP（可带端口）")) if mode == "online" else None
    validate_options(mode, game_name, artifact, application_id, origin)
    return version, rules, game_name, artifact, application_id, origin


@contextmanager
def exclusive(directory):
    """OS releases the lock if the build process is interrupted."""
    directory.mkdir(parents=True, exist_ok=True)
    with (directory / "build.lock").open("a+b") as lock:
        lock.seek(0)
        try:
            if os.name == "nt":
                import msvcrt
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as exc:
            raise RuntimeError(f"另一个打包进程正在使用 {directory}") from exc
        yield


@contextmanager
def staged(cache, version):
    """Stage the small editable trees beside the large immutable resource cache under the build lock."""
    work = cache.resolve(strict=True)
    transient = [work / name for name in ("versions", "readme", "custom-output")]
    leftovers = [path for path in transient if path.exists()]
    if leftovers:
        previous = Path(tempfile.mkdtemp(prefix="interrupted-", dir=work.parent))
        for path in leftovers:
            if path.resolve().parent != work:
                raise ValueError(f"构建缓存中的目录已重定向：{path}")
            path.rename(previous / path.name)
        print(f"上次中断的工作副本已保留在 {previous}", flush=True)
    with tempfile.TemporaryDirectory(prefix=".finished-", dir=work.parent) as tmp:
        try:
            shutil.copytree(KIT / "versions" / version, work / "versions" / version)
            shutil.copytree(KIT / "versions/tools", work / "versions/tools")
            shutil.copyfile(KIT / "versions/manifest.json", work / "versions/manifest.json")
            shutil.copytree(KIT / "readme", work / "readme")
            metadata = KIT / "ori/toolchain/android"
            destination = work / "ori/toolchain/android"
            destination.mkdir(parents=True, exist_ok=True)
            for path in metadata.glob("*.json"):
                shutil.copyfile(path, destination / path.name)
            yield work
        finally:
            for path in transient:
                if path.exists():
                    if path.resolve().parent != work:
                        raise ValueError(f"构建工作目录已重定向：{path}")
                    path.rename(Path(tmp) / path.name)


def check_content(work, version):
    node = os.environ.get("BZ_NODE_BIN") or shutil.which("node")
    if not node:
        raise RuntimeError("请安装 Node.js 22 或更高版本，或设置 BZ_NODE_BIN。")
    subprocess.run([node, str(work / "versions/tools/content/build.cjs"), "check", "--version", version], cwd=work, check=True)


def check_android_inputs(work, version):
    android = work / "versions" / version / "android"
    mode = mode_for(registered(work), version)
    command = [android / "online_inputs.py"] if mode == "online" else [android / "package-assets.py", "--check-only"]
    node = os.environ.get("BZ_NODE_BIN") or shutil.which("node")
    subprocess.run([sys.executable, "-B", *command], cwd=work, check=True, env={**os.environ, "BZ_NODE_BIN": node})


def publish(paths, output, version, rules):
    output.mkdir(parents=True, exist_ok=True)
    target = output / f"{version}-{rules}-{datetime.now():%Y%m%d-%H%M%S-%f}"
    with tempfile.TemporaryDirectory(prefix=".publish-", dir=output) as tmp:
        contents = Path(tmp) / "contents"
        contents.mkdir()
        for path in paths:
            if (contents / path.name).exists():
                raise ValueError(f"重复的产物文件名 {path.name}")
            shutil.copyfile(path, contents / path.name)
        contents.rename(target)
    print(f"产物目录  {target}")


def main():
    if sys.version_info < (3, 11):
        raise ValueError("请使用 Python 3.11 或更高版本。")
    source_root = KIT
    if not (KIT / "versions/manifest.json").is_file() and KIT.parts[-3:] == ("versions", "tools", "source-kit"):
        source_root = KIT.parents[2]
    editions = registered(source_root)
    args = arguments(editions)
    marker_file = KIT / "source-kit.json"
    marker = None
    if marker_file.is_file():
        marker = json.loads(marker_file.read_text("utf-8"))
        if marker.get("format") != 1 or set(marker.get("versions", [])) != set(editions.values()):
            raise ValueError("此入口与源码包版本不匹配。")
    elif not args.plan:
        raise ValueError("请先解压完整源码 ZIP，再运行包内根目录的 build.py。")
    if not args.restore_only:
        version, rules, game, artifact, app, origin = options(args, editions)
        rows = json.loads((KIT / "versions/manifest.json").read_bytes())["versions"]
        row = next(r for r in rows if r["version"] == version)
        print(json.dumps(dict(version=version, apkVersion=apk_version(row), rules=rules, gameName=game, artifactName=artifact,
                              applicationID=app, server=origin), ensure_ascii=False, indent=2), flush=True)
        if args.plan:
            return
    from resources import restore_resources
    cache = KIT / ".source-kit/cache"
    with exclusive(cache):
        counts = marker["resources"]
        print(f"共享资源 {counts['logicalFiles']:,} 个路径。首次还原最多下载 "
              f"{counts['cdnShards']:,} 个官方分片（{counts['downloadBytes'] / 1024**2:.1f} MiB）。", flush=True)
        restore_resources(KIT, cache)
        if args.restore_only:
            print(f"共享游戏资源已核验  {cache / 'ori'}")
            return
        from variants import apply
        with staged(cache, version) as work:
            apply(work, version, rules == "local")
            check_content(work, version)
            if args.check:
                check_android_inputs(work, version)
                print(f"{version} {rules} 内容检查通过。")
                return
            from build_target import build
            default_state = Path(os.environ.get("LOCALAPPDATA") or Path.home()) / "MapleBZ-source-kit"
            state = (args.state_dir or default_state).resolve() / app
            with exclusive(state):
                results = build(work, version, game, artifact, app, origin, state)
                publish(results, args.output_dir.resolve(), version, rules)
                print(f"本应用的签名及构建记录  {state}")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, RuntimeError, OSError, subprocess.CalledProcessError, EOFError) as exc:
        print(f"打包未完成：{exc}", file=sys.stderr)
        sys.exit(1)
    except KeyboardInterrupt:
        sys.exit(130)
