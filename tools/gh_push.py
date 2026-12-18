#!/usr/bin/env python3
"""Push the git index of this repo to GitHub through the REST Git Data API (sandbox has no git-over-https auth).
Usage: python3 tools/gh_push.py <branch> "<commit message>"   (token injected on api.github.com)
Creates the branch as an orphan if missing, otherwise commits on top of it. Uploads only blobs GitHub lacks."""
import base64, hashlib, json, subprocess, sys, urllib.request, urllib.error

REPO = "yaj3es-netizen/wazifati-ai"
API = f"https://api.github.com/repos/{REPO}"


def gh(method, path, body=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Accept": "application/vnd.github+json", "User-Agent": "hark", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


def main():
    branch, msg = sys.argv[1], sys.argv[2]
    files = subprocess.run(["git", "ls-files", "-s"], capture_output=True, text=True, check=True).stdout.splitlines()
    st, ref = gh("GET", f"/git/ref/heads/{branch}")
    parent = ref["object"]["sha"] if st == 200 else None
    existing = {}
    if parent:
        _, c = gh("GET", f"/git/commits/{parent}")
        _, t = gh("GET", f"/git/trees/{c['tree']['sha']}?recursive=1")
        existing = {x["path"]: x["sha"] for x in t.get("tree", []) if x["type"] == "blob"}
    tree, uploaded = [], 0
    for line in files:
        meta, path = line.split("\t", 1)
        mode, sha, _ = meta.split()
        if existing.get(path) != sha:
            data = open(path, "rb").read()
            s, b = gh("POST", "/git/blobs", {"content": base64.b64encode(data).decode(), "encoding": "base64"})
            assert s == 201 and b["sha"] == sha, (path, s, b)
            uploaded += 1
        tree.append({"path": path, "mode": mode, "type": "blob", "sha": sha})
    s, t = gh("POST", "/git/trees", {"tree": tree})
    assert s == 201, t
    s, c = gh("POST", "/git/commits", {"message": msg, "tree": t["sha"], "parents": [parent] if parent else []})
    assert s == 201, c
    if parent:
        s, r = gh("PATCH", f"/git/refs/heads/{branch}", {"sha": c["sha"]})
    else:
        s, r = gh("POST", "/git/refs", {"ref": f"refs/heads/{branch}", "sha": c["sha"]})
    assert s in (200, 201), r
    print(json.dumps({"branch": branch, "commit": c["sha"], "files": len(tree), "uploaded": uploaded}))


if __name__ == "__main__":
    main()
