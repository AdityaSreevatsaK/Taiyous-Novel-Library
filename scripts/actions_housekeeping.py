#!/usr/bin/env python3
"""Repository-scoped Actions metadata maintenance. No application or provider data."""
import argparse
import datetime as dt
import json
import os
import re
import subprocess
import time
from collections import Counter

REPO = "AdityaSreevatsaK/Taiyous-Novel-Library"
RETIRED = {
    ".github/workflows/deploy-staging.yml",
    ".github/workflows/one-shot-hybrid-preview-20261114.yml",
}
DEPLOY = re.compile(r"standalone-pwa-[0-9a-f]{40}\Z")
PREVIEW = re.compile(r"taiyou-design-preview-[0-9a-f]{40}\Z")
DIAGNOSTIC = re.compile(r"dialogue-performance(?:-(?:desktop|mobile-simulated)-[12])?\Z")
# Only the reconstructible JavaScript TRAP family observed in CodeQL logs.
CODEQL_TRAP = re.compile(r"(codeql-trap-1-\d+\.\d+\.\d+-javascript)-[0-9a-f]{40}\Z")
DAY = dt.timedelta(days=1)

def age(value, now):
    return now - dt.datetime.fromisoformat(value.replace("Z", "+00:00"))

def api(path, *, pages=False, delete=False):
    cmd = ["gh", "api"]
    if pages:
        cmd += ["--paginate", "--slurp"]
    if delete:
        cmd += ["--method", "DELETE"]
    cmd += [f"repos/{REPO}/{path}"]
    result = subprocess.run(cmd, check=True, capture_output=True, text=True)
    return None if delete else json.loads(result.stdout)

def inventory(path, key):
    # Concurrent CI can add runs while pagination is in progress. Retry only
    # this read, never a DELETE or an ambiguous write.
    for attempt in range(3):
        pages = api(path + ("&" if "?" in path else "?") + "per_page=100", pages=True)
        if not pages or not all(isinstance(p.get(key), list) for p in pages):
            raise RuntimeError("Incomplete inventory: " + key)
        rows = [row for p in pages for row in p[key]]
        unique = {row["id"]: row for row in rows}
        if (len(unique) == pages[0]["total_count"] == pages[-1]["total_count"]
                and len(rows) == len(unique)):
            return list(unique.values())
        if attempt < 2:
            print("Read-only inventory retry:", key)
            time.sleep(attempt + 1)
    raise RuntimeError("Inventory changed during pagination: " + key)

def branch_refs():
    result = subprocess.run(["git", "ls-remote", "--heads", "origin"],
                            check=True, capture_output=True, text=True)
    refs = {line.split()[1] for line in result.stdout.splitlines()}
    if "refs/heads/master" not in refs or any(not r.startswith("refs/heads/") for r in refs):
        raise RuntimeError("Incomplete live branch inventory")
    return refs

def referenced(identifier):
    # Never remove a directly cited ID in the current tracked source/docs.
    result = subprocess.run(["git", "grep", "-q", "-F", "--", str(identifier)],
                            check=False)
    if result.returncode not in (0, 1):
        raise RuntimeError("Unable to check tracked evidence references")
    return result.returncode == 0

def artifact_kind(name):
    if name == "catalogue-scale-benchmark":
        return "routine"
    if DEPLOY.fullmatch(name):
        return "deployment"
    if PREVIEW.fullmatch(name):
        return "preview"
    if DIAGNOSTIC.fullmatch(name) or name == "editorial-design-desktop-mobile":
        return "diagnostic"
    return None

def artifact_candidates(artifacts, runs, now, is_referenced):
    # Preserve the two newest successful packages of each kind, even when old.
    protected = set()
    for kind in ("deployment", "preview"):
        completed = [a for a in artifacts if artifact_kind(a["name"]) == kind
                     and not a["expired"]
                     and runs.get(a.get("workflow_run", {}).get("id"), {}).get("conclusion") == "success"
                     and runs.get(a["workflow_run"]["id"], {}).get("status") == "completed"]
        protected.update(a["id"] for a in sorted(completed, key=lambda a: a["created_at"], reverse=True)[:2])
    for a in artifacts:
        kind = artifact_kind(a["name"])
        run = runs.get((a.get("workflow_run") or {}).get("id"))
        if not kind or not run or run["status"] != "completed" or a["id"] in protected:
            continue
        if is_referenced(a["id"]):
            continue
        # Preserve specialised raw acceptance evidence linked from tracked docs.
        if kind == "diagnostic" and is_referenced(run["id"]):
            continue
        if not a["expired"] and age(a["created_at"], now) < (DAY if kind == "routine" else 7 * DAY):
            continue
        yield a

def redundant_trap_ids(caches, now, live_branches):
    # Cache versions and CLI versions are compatibility boundaries. Retain
    # the two newest distinct commit keys in each observed master family.
    # Unknown, PR, non-master and incomplete metadata cannot qualify.
    if live_branches is None or "refs/heads/master" not in live_branches:
        return set()
    families = {}
    for c in caches:
        match = CODEQL_TRAP.fullmatch(c.get("key", ""))
        version = c.get("version")
        if (c.get("ref") != "refs/heads/master" or not match
                or not isinstance(version, str) or not version
                or not c.get("created_at") or not c.get("last_accessed_at")):
            continue
        families.setdefault((match[1], version), []).append(c)
    result = set()
    for family in families.values():
        ordered = sorted(family, key=lambda c: (age(c["created_at"], now), -c["id"]))
        protected_keys = set()
        for c in ordered:
            if len(protected_keys) < 2:
                protected_keys.add(c["key"])
            elif (c["key"] not in protected_keys
                  and age(c["created_at"], now) >= 7 * DAY
                  and age(c["last_accessed_at"], now) >= 7 * DAY):
                result.add(c["id"])
    return result

def cache_candidates(caches, now, closed_pr, live_branches=None):
    redundant_traps = redundant_trap_ids(caches, now, live_branches)
    for c in caches:
        ref = c.get("ref", "")
        match = re.fullmatch(r"refs/pull/([0-9]+)/merge", ref)
        if age(c["last_accessed_at"], now) < 7 * DAY:
            continue
        if match and closed_pr(int(match[1])):
            yield c
        elif (live_branches is not None and ref.startswith("refs/heads/")
              and ref != "refs/heads/master" and ref not in live_branches):
            # An independently verified, absent branch has no live consumer.
            yield c
        elif c["id"] in redundant_traps:
            yield c

def run_candidates(runs, artifacts, now, is_referenced):
    # Only abandoned, cancelled executions of explicitly retired workflows.
    # Successes and failures are historical release/incident evidence.
    has_artifacts = {(a.get("workflow_run") or {}).get("id") for a in artifacts}
    for r in runs.values():
        if (r["path"] in RETIRED and r["status"] == "completed"
                and r["conclusion"] == "cancelled" and age(r["created_at"], now) >= 14 * DAY
                and r["id"] not in has_artifacts and not is_referenced(r["id"])):
            yield r

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    if os.environ.get("GITHUB_REPOSITORY") != REPO or os.environ.get("GITHUB_REF") != "refs/heads/master":
        raise SystemExit("Refusing non-canonical repository or ref")
    now = dt.datetime.now(dt.timezone.utc)
    artifacts = inventory("actions/artifacts", "artifacts")
    runs = {r["id"]: r for r in inventory("actions/runs", "workflow_runs")}
    caches = inventory("actions/caches", "actions_caches")
    print("Inventory:", len(runs), "runs;", len(artifacts), "artefacts;",
          sum(a["size_in_bytes"] for a in artifacts if not a["expired"]), "unexpired artefact bytes;",
          len(caches), "caches;", sum(c["size_in_bytes"] for c in caches), "cache bytes")
    def closed_pr(n):
        return api(f"pulls/{n}")["state"] == "closed"
    planned = []
    for a in artifact_candidates(artifacts, runs, now, referenced):
        planned.append(("artifacts", a["id"], a["size_in_bytes"] if not a["expired"] else 0,
                        (a.get("workflow_run") or {})["id"]))
    live_branches = branch_refs()
    for c in caches:
        # Do not expose cache keys or content; ref type, ID, age and size are enough.
        ref = c.get("ref", "")
        state = ("live-branch" if ref in live_branches else
                 "absent-branch" if ref.startswith("refs/heads/") else
                 "pull-request" if re.fullmatch(r"refs/pull/[0-9]+/merge", ref) else "unknown")
        print("cache inventory", c["id"], state, c["last_accessed_at"], c["size_in_bytes"])
    for c in cache_candidates(caches, now, closed_pr, live_branches):
        if not referenced(c["id"]):
            planned.append(("caches", c["id"], c["size_in_bytes"], c["ref"]))
    for r in run_candidates(runs, artifacts, now, referenced):
        # Refuse deletion if any job exists: even a cancelled deployment
        # may have executed a side effect or retained useful logs.
        jobs = api(f"actions/runs/{r['id']}/jobs?per_page=1")
        if jobs["total_count"] == 0:
            planned.append(("runs", r["id"], 0, None))
    counts = Counter(kind for kind, *_ in planned)
    print("Plan:", dict(counts), "known candidate bytes", sum(row[2] for row in planned))
    # Log the reviewed policy's exact candidates before any write. No contents.
    for kind, identifier, size, _ in planned:
        print("candidate", kind, identifier, size)
    removed = Counter()
    removed_ids = {kind: set() for kind in ('artifacts', 'caches', 'runs')}
    reclaimed = 0
    try:
        if args.apply:
            for kind, identifier, size, guard in planned:
                if kind == "artifacts":
                    fresh = api(f"actions/artifacts/{identifier}")
                    if fresh["id"] != identifier or (fresh.get("workflow_run") or {}).get("id") != guard:
                        raise RuntimeError("Artefact changed")
                    if api(f"actions/runs/{guard}")["status"] != "completed":
                        continue
                elif kind == "caches":
                    # Re-read current cache and branch metadata before deletion.
                    fresh_caches = inventory("actions/caches", "actions_caches")
                    current = next((c for c in fresh_caches if c["id"] == identifier), None)
                    if (not current or current.get("ref") != guard or referenced(identifier)
                            or identifier not in {c["id"] for c in cache_candidates(
                                fresh_caches, dt.datetime.now(dt.timezone.utc), closed_pr, branch_refs())}):
                        continue
                else:
                    fresh = api(f"actions/runs/{identifier}")
                    if (fresh["path"] not in RETIRED or fresh["status"] != "completed"
                            or fresh["conclusion"] != "cancelled"
                            or api(f"actions/runs/{identifier}/jobs?per_page=1")["total_count"] != 0
                            or api(f"actions/runs/{identifier}/artifacts?per_page=1")["total_count"] != 0):
                        continue
                api(f"actions/{kind}/{identifier}", delete=True)
                removed[kind] += 1
                removed_ids[kind].add(identifier)
                reclaimed += size
                print("deleted", kind, identifier, size)
    finally:
        summary = f"Actions housekeeping ({'apply' if args.apply else 'plan'}): {dict(counts)} candidates; {dict(removed)} deleted; {reclaimed} known bytes removed (not a billing-meter reading)."
        print(summary)
        if os.environ.get("GITHUB_STEP_SUMMARY"):
            with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as stream:
                stream.write(summary + "\n")
    # Fresh inventory is required for a completed apply, not a cost estimate.
    if args.apply:
        remaining_a = inventory("actions/artifacts", "artifacts")
        remaining_c = inventory("actions/caches", "actions_caches")
        remaining_r = inventory("actions/runs", "workflow_runs")
        for kind, rows in (("artifacts", remaining_a), ("caches", remaining_c), ("runs", remaining_r)):
            if removed_ids[kind].intersection(row["id"] for row in rows):
                raise RuntimeError("Deletion still visible in fresh inventory: " + kind)
        print("After:", len(remaining_r), "runs;", len(remaining_a), "artefacts;",
              sum(a["size_in_bytes"] for a in remaining_a if not a["expired"]), "unexpired artefact bytes;",
              len(remaining_c), "caches;", sum(c["size_in_bytes"] for c in remaining_c), "cache bytes")

if __name__ == "__main__":
    main()
