#!/usr/bin/env python3
"""Push the whole repo folder to GitHub as ONE commit using the Git Data API.

Usage: python3 tools/push.py "commit message"
Optional env: PUSH_BRANCH=branch (default main; created from main if missing), PUSH_REPO=owner/name (default yaj3es-netizen/wazifati-ai), PUSH_EXCLUDE=dir1,file2 (top-level paths left out
of this commit, for milestone commits), PUSH_ONLY=dir1,dir2 (update only these top-level paths, keep the rest of the branch).
Auth is injected by the sandbox gateway for api.github.com (no token in env).
Files excluded: node_modules, .git, tmp/, test-output/, *.log
"""
import base64, hashlib, json, os, sys, time, urllib.request, urllib.error

REPO = os.environ.get("PUSH_REPO", "yaj3es-netizen/wazifati-ai")
BRANCH = os.environ.get("PUSH_BRANCH", "main")
API = f"https://api.github.com/repos/{REPO}"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXCLUDE_DIRS = {"node_modules", ".git", "tmp", "test-output", "__pycache__"}
EXCLUDE_EXT = {".log"}
HDR = {"Accept": "application/vnd.github+json", "User-Agent": "hark", "X-GitHub-Api-Version": "2022-11-28"}


def req(method, url, body=None, tries=4):
    data = json.dumps(body).encode() if body is not None else None
    for i in range(tries):
        r = urllib.request.Request(url, data=data, method=method, headers={**HDR, **({"Content-Type": "application/json"} if data else {})})
        try:
            with urllib.request.urlopen(r, timeout=60) as resp:
                return json.loads(resp.read() or b"{}")
        except urllib.error.HTTPError as e:
            msg = e.read().decode()[:300]
            if e.code in (502, 503, 504, 429) or (e.code == 403 and "rate" in msg.lower()):
                time.sleep(2 * (i + 1)); continue
            raise SystemExit(f"HTTP {e.code} {method} {url}: {msg}")
        except Exception as e:  # network hiccup
            time.sleep(2 * (i + 1))
            if i == tries - 1:
                raise
    raise SystemExit("giving up")


ONLY_TOP = {x.strip() for x in os.environ.get("PUSH_ONLY", "").split(",") if x.strip()}
SKIP_TOP = {x.strip() for x in os.environ.get("PUSH_EXCLUDE", "").split(",") if x.strip()}


def files():
    for d, dirs, fs in os.walk(ROOT):
        dirs[:] = sorted(x for x in dirs if x not in EXCLUDE_DIRS)
        for f in sorted(fs):
            if os.path.splitext(f)[1] in EXCLUDE_EXT:
                continue
            p = os.path.join(d, f)
            rel = os.path.relpath(p, ROOT).replace(os.sep, "/")
            if rel.split("/")[0] in SKIP_TOP or (ONLY_TOP and rel.split("/")[0] not in ONLY_TOP):
                continue
            yield rel, p


def main():
    msg = sys.argv[1] if len(sys.argv) > 1 else "update"
    main_head = req("GET", f"{API}/git/ref/heads/main")["object"]["sha"]
    try:
        head = req("GET", f"{API}/git/ref/heads/{BRANCH}", tries=1)["object"]["sha"] if BRANCH != "main" else main_head
    except SystemExit:
        head = main_head
        req("POST", f"{API}/git/refs", {"ref": f"refs/heads/{BRANCH}", "sha": main_head})
    commit = req("GET", f"{API}/git/commits/{head}")
    rtree = [x for x in req("GET", f"{API}/git/trees/{commit['tree']['sha']}?recursive=1").get("tree", []) if x["type"] == "blob"]
    remote = {x["sha"] for x in rtree}
    tree = []
    n = up = 0
    for rel, p in files():
        with open(p, "rb") as fh:
            content = fh.read()
        sha = hashlib.sha1(b"blob %d\0" % len(content) + content).hexdigest()
        if sha not in remote:
            sha = req("POST", f"{API}/git/blobs", {"content": base64.b64encode(content).decode(), "encoding": "base64"})["sha"]
            up += 1
        blob = {"sha": sha}
        mode = "100755" if os.access(p, os.X_OK) and rel.endswith((".sh", ".py")) else "100644"
        tree.append({"path": rel, "mode": mode, "type": "blob", "sha": blob["sha"]})
        n += 1
    if ONLY_TOP:  # milestone: update only these top-level paths on top of the current tree (deleting files gone locally)
        local = {e["path"] for e in tree}
        tree += [{"path": x["path"], "mode": "100644", "type": "blob", "sha": None} for x in rtree if x["path"].split("/")[0] in ONLY_TOP and x["path"] not in local]
        t = req("POST", f"{API}/git/trees", {"base_tree": commit["tree"]["sha"], "tree": tree})
    else:
        t = req("POST", f"{API}/git/trees", {"tree": tree})  # full tree (no base) => mirrors local folder
    c = req("POST", f"{API}/git/commits", {"message": msg, "tree": t["sha"], "parents": [head]})
    req("PATCH", f"{API}/git/refs/heads/{BRANCH}", {"sha": c["sha"], "force": False})
    print(f"pushed {n} files ({up} new blobs) -> commit {c['sha'][:10]} ({msg})")


if __name__ == "__main__":
    main()
