"""L0: how much an Isaac Lab extra would download on Windows, read from Isaac Lab's own uv.lock (nothing is fetched).

    python extra_size.py <IsaacLab/uv.lock> <extra> [<already-installed site-packages dir>]

Walks the extra's dependencies through the lock and adds up the size of the win_amd64 / any wheel of each package
not already installed (by distribution name in the given site-packages).
"""

import re
import sys
import tomllib
from pathlib import Path

lock = tomllib.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
extra = sys.argv[2]
have = set()
if len(sys.argv) > 3:
    for d in Path(sys.argv[3]).glob("*.dist-info"):
        have.add(re.sub(r"[-_.]+", "-", d.name.rsplit("-", 1)[0].lower()))
pkgs = {p["name"]: p for p in lock["package"]}
norm = lambda n: re.sub(r"[-_.]+", "-", n.lower())


def wheel_size(p):
    best = None
    for w in p.get("wheels", []):
        url = w.get("url", "")
        if ("win_amd64" in url or "none-any" in url) and ("cp312" in url or "py3" in url or "abi3" in url):
            best = max(best or 0, w.get("size", 0))
    return best


root = pkgs["isaaclab-dev"]
todo = [d["name"] for d in root.get("optional-dependencies", {}).get(extra, [])]
seen, total, rows = set(), 0, []
while todo:
    name = todo.pop()
    if name in seen or name not in pkgs:
        continue
    seen.add(name)
    p = pkgs[name]
    for d in p.get("dependencies", []):
        m = d.get("marker", "")
        if "sys_platform == 'linux'" in m and "win32" not in m:
            continue
        todo.append(d["name"])
        for e in d.get("extra", []):
            for dd in p.get("optional-dependencies", {}).get(e, []):
                todo.append(dd["name"])
    if norm(name) in have:
        continue
    s = wheel_size(p)
    if s:
        total += s
        rows.append((s, name, p.get("version")))
rows.sort(reverse=True)
for s, n, v in rows[:25]:
    print(f"{s / 2**20:9.1f} MiB  {n} {v}")
print(f"{len(rows)} packages to download, {total / 2**30:.2f} GiB")
