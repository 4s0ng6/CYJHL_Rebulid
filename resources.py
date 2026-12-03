"""Build a byte-verified recovery inventory from the publisher's release CDN."""
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import tempfile
import time
from urllib.error import HTTPError, URLError
from urllib.request import urlopen
import zipfile


# The official Android source's hotfixurls and upgrade.json select android2/release.
CDN = "https://cdn.maple-game.com/bz/appupdates/android2/release/"
ORIGINAL_DIRS = ("assets", "bootstrap", "runtime", "patch", "apk")
PNG = bytes.fromhex("89504e470d0a1a0a")
PNG_END = bytes.fromhex("0000000049454e44ae426082")
JPEG = bytes.fromhex("ffd8ff")
END_JPEG = bytes.fromhex("ffd9")


def sha(data):
    return hashlib.sha256(data).hexdigest()


def file_hash(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def download_cache(default):
    path = Path(os.environ.get("BZ_SOURCE_CDN_CACHE") or default)
    path.mkdir(parents=True, exist_ok=True)
    return path


def safe_relative(name):
    return (isinstance(name, str) and re.fullmatch(r"[A-Za-z0-9_./-]+", name)
            and all(part not in ("", ".", "..") for part in name.split("/")))


def shard_rows(tree, prefix="assets/"):
    for name, item in sorted(tree.items()):
        path = prefix + name
        if "md5" not in item:
            yield from shard_rows(item, path + "/")
            continue
        token = item["md5"]
        if not (safe_relative(path) and path.endswith(".zip") and re.fullmatch("[0-9a-f]{16}", token)):
            raise ValueError(f"官方清单中的 ZIP 分片无效 {path}")
        # Original loader replaces .zip with _<first eight digest characters>.zip.
        yield token, {"path": path[:-4] + "_" + token[:8] + ".zip", "bytes": item["size"]}


def fetch_shard(cache, token, row):
    name = row["path"]
    if not (re.fullmatch("[0-9a-f]{16}", token) and safe_relative(name) and name.startswith("assets/")
            and name.endswith("_" + token[:8] + ".zip") and 0 < row["bytes"] <= 256 * 1024**2):
        raise ValueError(f"资源分片路径或大小无效 {name}")
    path = cache / (token + ".zip")

    def matches(data):
        if len(data) != row["bytes"]:
            return False
        if "sha256" in row:
            return sha(data) == row["sha256"]
        return hashlib.md5(data).hexdigest().startswith(token[:8])

    if path.is_file() and path.stat().st_size == row["bytes"] and matches(path.read_bytes()):
        return path
    for attempt in range(3):
        try:
            with urlopen(CDN + name, timeout=50) as response:
                data = response.read(row["bytes"] + 1)
            if not matches(data):
                raise ValueError(f"官方分片摘要或大小变化 {name}")
            with tempfile.NamedTemporaryFile(dir=cache, prefix="shard-", suffix=".part", delete=False) as stream:
                temporary = Path(stream.name)
            try:
                temporary.write_bytes(data)
                os.replace(temporary, path)
            finally:
                temporary.unlink(missing_ok=True)
            return path
        except HTTPError as exc:
            if exc.code in (403, 404, 410) or attempt == 2:
                raise
        except (URLError, TimeoutError, ConnectionError):
            if attempt == 2:
                raise
        time.sleep(attempt + 1)


def resource_groups(ori):
    groups = defaultdict(list)
    for name in ORIGINAL_DIRS:
        source = ori / name
        if not source.is_dir():
            raise ValueError(f"缺少原资源目录 {source}")
        for directory, dirs, files in os.walk(source):
            dirs.sort()
            for filename in sorted(files):
                path = Path(directory, filename)
                digest = file_hash(path)
                groups[digest].append(path.relative_to(ori).as_posix())
        print(f"已索引 ori/{name}，累计 {len(groups)} 个不同内容", flush=True)
    privacy = ori / "privacy-manifest.json"
    groups[file_hash(privacy)].append(privacy.name)
    return groups


def variants(name, data):
    yield "raw", data
    if data[:8] == b"\0" * 8 and data[12:16] == b"IHDR":
        png = PNG + data[8:]
        yield "png", png
        if data.endswith(b"\0" * 12):
            yield "png-full", png[:-12] + PNG_END
    if name.lower().endswith((".jpeg", ".jpg")) and data[:3] == b"\0" * 3:
        restored = JPEG + data[3:]
        yield "jpeg", restored[:-2] + END_JPEG if restored.endswith(b"\0\0") else restored


def match_shards(cache, manifest, groups):
    def inspect(entry):
        token, row = entry
        try:
            path = fetch_shard(cache, token, row)
        except HTTPError as exc:
            if exc.code in (403, 404, 410):
                return token, None, {}
            raise
        hits = {}
        with zipfile.ZipFile(path) as archive:
            for member in archive.infolist():
                if member.is_dir():
                    continue
                for mode, data in variants(member.filename, archive.read(member)):
                    digest = sha(data)
                    if digest in groups:
                        hits.setdefault(digest, (token, member.filename, mode))
        return token, {**row, "sha256": file_hash(path)}, hits

    # Prefer larger whole-bundle archives in ties, then a stable official name.
    rows = sorted(shard_rows(manifest["assets"]["assets"]), key=lambda pair: (-pair[1]["bytes"], pair[1]["path"]))
    sources = {}
    found = {}
    unavailable = 0
    with ThreadPoolExecutor(8) as pool:
        for count, (token, row, hits) in enumerate(pool.map(inspect, rows), 1):
            if row is None:
                unavailable += 1
            for digest, locator in hits.items():
                if digest not in found:
                    found[digest] = locator
                    sources[token] = row
            if count % 250 == 0:
                print(f"已检查官方分片 {count}/{len(rows)}，命中 {len(found)} 个内容", flush=True)
    return sources, found, unavailable


def write_inventory(ori, store, groups, version, sources, found, unavailable):
    rows = []
    summary = dict(logicalFiles=0, logicalBytes=0, cdnFiles=0, cdnBytes=0, cdnObjects=len(found),
                   retainedFiles=0, retainedBytes=0, retainedObjects=len(groups) - len(found),
                   cdnShards=len(sources), downloadBytes=sum(r["bytes"] for r in sources.values()),
                   unavailableShards=unavailable)
    with zipfile.ZipFile(store / "retained.zip", "x", zipfile.ZIP_DEFLATED, compresslevel=6) as retained:
        for digest, paths in sorted(groups.items()):
            paths.sort()
            physical = ori / paths[0]
            size = physical.stat().st_size
            locator = found.get(digest)
            if not locator:
                data = physical.read_bytes()
                if sha(data) != digest:
                    raise ValueError(f"导出过程中原资源发生变化 {paths[0]}")
                info = zipfile.ZipInfo(paths[0])
                retained.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)
            rows.append([digest, size, locator, paths])
            kind = "cdn" if locator else "retained"
            summary[kind + "Files"] += len(paths)
            summary[kind + "Bytes"] += size * len(paths)
    summary["logicalFiles"] = summary["cdnFiles"] + summary["retainedFiles"]
    summary["logicalBytes"] = summary["cdnBytes"] + summary["retainedBytes"]
    if summary["cdnBytes"] * 2 <= summary["logicalBytes"]:
        raise ValueError("官方可验证分片未覆盖多数原始资源字节，暂停导出")
    manifest = {"format": 2, "release": version, "origin": CDN, "shards": sources, "counts": summary, "objects": rows}
    (store / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, separators=(",", ":")), "utf-8")
    return summary


def export_resources(workspace, kit):
    ori = workspace / "ori"
    store = kit / "resource-store"
    store.mkdir(parents=True, exist_ok=False)
    manifest = json.loads((ori / "patch/project.manifest").read_text("utf-8"))
    groups = resource_groups(ori)
    with tempfile.TemporaryDirectory(dir=kit, prefix=".cdn-") as directory:
        sources, found, missing = match_shards(download_cache(directory), manifest, groups)
    return write_inventory(ori, store, groups, manifest["version"], sources, found, missing)


def resource_path(name):
    if not safe_relative(name) or not (name == "privacy-manifest.json" or name.split("/")[0] in ORIGINAL_DIRS):
        raise ValueError(f"清单包含无效资源路径 {name}")
    return name


def redirected(path):
    attributes = getattr(path.lstat(), "st_file_attributes", 0)
    return path.is_symlink() or bool(attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT)


def check_cache_tree(ori, rows):
    expected = set()
    folders = set(ORIGINAL_DIRS)
    for digest, size, locator, names in rows:
        if not names or not re.fullmatch("[0-9a-f]{64}", digest) or size < 0:
            raise ValueError("资源清单条目损坏")
        for name in names:
            key = resource_path(name).casefold()
            if key in expected:
                raise ValueError(f"清单包含重复资源路径 {name}")
            expected.add(key)
            directory = key.rpartition("/")[0]
            while directory and directory not in folders:
                folders.add(directory)
                directory = directory.rpartition("/")[0]
    if redirected(ori):
        raise ValueError(f"资源缓存目录已重定向 {ori}")
    for directory, dirs, files in os.walk(ori):
        parent = Path(directory)
        for name in dirs.copy() + files:
            path = parent / name
            rel = path.relative_to(ori).as_posix().casefold()
            if redirected(path):
                raise ValueError(f"资源缓存路径已重定向 {path}")
            if rel == "toolchain" and name in dirs:
                dirs.remove(name)
                continue
            if rel not in (folders if name in dirs else expected):
                raise ValueError(f"资源缓存存在清单外路径，请使用干净的缓存：{path}")


def pending_resources(ori, rows):
    pending = []
    for digest, size, locator, names in rows:
        missing = []
        existing = None
        for name in names:
            path = ori / name
            if path.is_file() and path.stat().st_size == size and file_hash(path) == digest:
                existing = path
            else:
                missing.append(path)
        if missing:
            pending.append((digest, size, locator, names[0], existing, missing))
    return pending


def restore_resources(kit, work):
    store = kit / "resource-store"
    manifest = json.loads((store / "manifest.json").read_text("utf-8"))
    if manifest.get("format") != 2 or manifest.get("origin") != CDN:
        raise ValueError("资源清单格式或来源无效")
    ori = work / "ori"
    ori.mkdir(parents=True, exist_ok=True)
    rows = manifest["objects"]
    check_cache_tree(ori, rows)
    pending = pending_resources(ori, rows)
    shards = manifest["shards"]
    needed = sorted({locator[0] for _, _, locator, _, existing, _ in pending if locator and existing is None})
    cache = download_cache(work / "cdn")
    with ThreadPoolExecutor(8) as pool:
        for i, _ in enumerate(pool.map(lambda token: fetch_shard(cache, token, shards[token]), needed), 1):
            if i % 100 == 0 or i == len(needed):
                print(f"已校验官方分片 {i}/{len(needed)}", flush=True)
    count = 0
    # Group by archive so only one CDN ZIP is open at a time.
    pending.sort(key=lambda row: row[2][0] if row[2] else "")
    with ExitStack() as outer:
        retained = outer.enter_context(zipfile.ZipFile(store / "retained.zip"))
        current = outer.enter_context(ExitStack())
        token = None
        with tempfile.TemporaryDirectory(dir=work, prefix=".restore-") as temporary:
            partial = Path(temporary) / "resource.tmp"
            for digest, size, locator, primary, existing, paths in pending:
                if existing is not None:
                    data = existing.read_bytes()
                elif locator:
                    key, member, mode = locator
                    if key != token:
                        current.close()
                        archive = current.enter_context(zipfile.ZipFile(cache / (key + ".zip")))
                        token = key
                    raw = archive.read(member)
                    data = next((d for variant, d in variants(member, raw) if variant == mode), None)
                else:
                    data = retained.read(primary)
                if data is None or len(data) != size or sha(data) != digest:
                    raise ValueError(f"资源校验失败 {primary}")
                for path in paths:
                    path.parent.mkdir(parents=True, exist_ok=True)
                    partial.write_bytes(data)
                    os.replace(partial, path)
                count += len(paths)
                if count // 10000 != (count - len(paths)) // 10000:
                    print(f"已还原 {count} 个资源路径", flush=True)
    return manifest["counts"]
