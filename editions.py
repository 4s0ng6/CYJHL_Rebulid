"""Read the version registry shared by the workspace and distributed source kits."""
import json
from pathlib import Path
import re


def registered(workspace):
    rows = json.loads((Path(workspace) / "versions/manifest.json").read_text("utf-8"))["versions"]
    return registered_rows(rows)


def registered_rows(rows):
    editions = {}
    for row in rows:
        mode, version = row["mode"], row["version"]
        if (mode not in ("online", "offline") or mode in editions or version in editions.values()
                or not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version) or row["directory"] != version):
            raise ValueError("版本登记无效：源码线、版本及其同名目录必须唯一。")
        editions[mode] = version
    if set(editions) != {"online", "offline"}:
        raise ValueError("版本登记须同时包含联机和单机两条源码线。")
    return editions


def mode_for(editions, version):
    for mode, registered_version in editions.items():
        if registered_version == version:
            return mode
    raise ValueError(f"未登记的源码版本 {version}")
