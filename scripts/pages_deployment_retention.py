"""Conservative, project-scoped Cloudflare Pages deployment retention.

No dependencies, provider response dumps, force deletion or project deletion.
A reviewed inventory fingerprint is required for a destructive invocation.
"""
import argparse
import datetime as dt
import hashlib
import json
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

PROJECT = "taiyous-novel-library"
HOST = PROJECT + ".pages.dev"
REPOSITORY = "AdityaSreevatsaK/Taiyous-Novel-Library"
ROLLBACKS = 5
PAGE_SIZE = 25
MAX_PAGES = 200
MAX_DELETE = 200
UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")
TERMINAL = {"success", "failure", "canceled", "skipped"}
# Stage words only. Digits and punctuation are refused so that an ID, URL,
# token or workflow command in a provider field cannot reach public logs.
STAGE_WORD = re.compile(r"[A-Za-z_]{1,24}")


class Unsafe(RuntimeError):
    pass


def require(condition, message):
    if not condition:
        raise Unsafe(message)


def identifier(value):
    require(isinstance(value, str) and UUID.fullmatch(value), "Invalid deployment identifier")
    return value


def timestamp(value):
    require(isinstance(value, str), "Missing creation timestamp")
    try:
        parsed = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        raise Unsafe("Invalid creation timestamp") from None
    require(parsed.tzinfo is not None, "Creation timestamp lacks timezone")
    return parsed.astimezone(dt.timezone.utc).isoformat()


def stage_word(value):
    if value is None:
        return "missing"
    return value if isinstance(value, str) and STAGE_WORD.fullmatch(value) else "invalid"


def skipped_word(value):
    """Describe is_skipped in our own words; never echo the provider value."""
    if value is None:
        return "missing"
    if isinstance(value, bool):
        return "yes" if value else "no"
    return "invalid"


def age(created_on):
    try:
        created = dt.datetime.fromisoformat(timestamp(created_on))
    except (Unsafe, OverflowError):
        return "unknown"
    return f"{int((dt.datetime.now(dt.timezone.utc) - created).total_seconds() // 3600)}h"


def record(raw, source):
    """Validate one deployment. source is our own label, never provider text."""
    require(isinstance(raw, dict), "Invalid deployment record")
    trigger = raw.get("deployment_trigger")
    meta = trigger.get("metadata") if isinstance(trigger, dict) else None
    branch = meta.get("branch") if isinstance(meta, dict) else None
    require(isinstance(branch, str) and 0 < len(branch) <= 512
            and all(ord(c) >= 32 and ord(c) != 127 for c in branch), "Missing or invalid branch")
    env = raw.get("environment")
    require(env in ("production", "preview"), "Unknown environment")
    stage = raw.get("latest_stage")
    stage = stage if isinstance(stage, dict) else {}
    status = stage.get("status")
    provider_skipped = raw.get("is_skipped") is True
    # Idle alone can mean a build that has not started, so it is not TERMINAL.
    require(isinstance(status, str) and (status in TERMINAL or (status == "idle" and provider_skipped)),
            "Deployment is in flight or has unknown state "
            f"(source={source}, environment={env}, stage={stage_word(stage.get('name'))}, "
            f"status={stage_word(status)}, skipped={skipped_word(raw.get('is_skipped'))}, age={age(raw.get('created_on'))})")
    aliases = raw.get("aliases")
    # Null is a documented/observed no-alias representation. Missing is not.
    require("aliases" in raw and (aliases is None or isinstance(aliases, list)), "Missing alias information")
    aliases = aliases or []
    require(all(isinstance(a, str) and a and len(a) <= 512
                and all(ord(c) >= 32 and ord(c) != 127 for c in a) for a in aliases), "Invalid alias")
    return {"id": identifier(raw.get("id")), "environment": env, "branch": branch,
            "created_on": timestamp(raw.get("created_on")), "status": status,
            "provider_skipped": provider_skipped, "aliases": sorted(set(aliases))}


def project_identity(raw):
    require(isinstance(raw, dict) and raw.get("name") == PROJECT
            and raw.get("subdomain") == HOST and raw.get("production_branch") == "master",
            "Unexpected Pages project, hostname or production branch")
    canonical = raw.get("canonical_deployment")
    latest = raw.get("latest_deployment")
    require(isinstance(canonical, dict) and isinstance(latest, dict),
            "Cannot identify canonical production or latest deployment")
    active = record(canonical, "canonical")
    newest = record(latest, "latest")
    require(active["environment"] == "production" and active["status"] == "success",
            "Canonical deployment is not successful production")
    return active, newest


def plan(project, deployments, account):
    active, latest = project_identity(project)
    rows = sorted((record(d, "inventory") for d in deployments), key=lambda d: (d["created_on"], d["id"]), reverse=True)
    by_id = {d["id"]: d for d in rows}
    require(len(by_id) == len(rows), "Duplicate deployment IDs")
    require(by_id.get(active["id"]) == active and by_id.get(latest["id"]) == latest,
            "Project pointers do not match complete deployment inventory")
    protected = {d["id"]: [] for d in rows}
    def keep(item, reason):
        protected[item["id"]].append(reason)
    keep(active, "active-production")
    keep(latest, "project-latest")
    rollbacks = [d for d in rows if d["environment"] == "production"
                 and d["status"] == "success" and d["id"] != active["id"]]
    for d in rollbacks[:ROLLBACKS]:
        keep(d, "rollback")
    # Cloudflare may refuse deletion of the latest version of any branch.
    # Keep it even for retired branches, and never force-remove an alias.
    seen = set()
    for d in rows:
        key = (d["environment"], d["branch"])
        if d["status"] not in TERMINAL:
            # A provider-skipped placeholder must not take the branch-latest
            # slot, or the branch's newest real deployment could be deleted.
            keep(d, "provider-skipped")
        elif key not in seen:
            keep(d, "branch-latest")
            seen.add(key)
        if d["aliases"]:
            keep(d, "aliased")
    previews = [d for d in rows if d["environment"] == "preview"
                and d["branch"] == "smart-reader-preview" and d["status"] == "success"]
    if previews:
        keep(previews[0], "smart-reader-preview")
    output = {"policy": 1, "project": PROJECT, "active_production": active["id"],
              "project_latest": latest["id"], "deployments": [
                  dict(d, keep=sorted(protected[d["id"]])) for d in rows]}
    payload = json.dumps([account, output], sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    output["fingerprint"] = hashlib.sha256(payload.encode()).hexdigest()
    return output


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class Api:
    def __init__(self, account, token):
        require(re.fullmatch(r"[0-9a-fA-F]{32}", account or "") and token, "Missing or invalid Cloudflare credentials")
        self.account = account
        self.token = token
        self.base = f"https://api.cloudflare.com/client/v4/accounts/{account}/pages/projects/{PROJECT}"
        self.opener = urllib.request.build_opener(NoRedirect())

    def request(self, suffix="", method="GET"):
        req = urllib.request.Request(self.base + suffix, method=method,
                                     headers={"Authorization": "Bearer " + self.token, "Accept": "application/json"})
        try:
            with self.opener.open(req, timeout=30) as response:
                body = response.read(16 * 1024 * 1024 + 1)
                require(len(body) <= 16 * 1024 * 1024, "Provider response exceeds size limit")
                data = json.loads(body)
        except urllib.error.HTTPError as exc:
            raise Unsafe(f"Cloudflare {method} returned HTTP {exc.code}; stopped") from None
        except (OSError, ValueError):
            raise Unsafe(f"Cloudflare {method} request or JSON decoding failed; stopped") from None
        require(isinstance(data, dict) and data.get("success") is True and "result" in data,
                f"Cloudflare {method} was not confirmed successful")
        return data

    def project(self):
        return self.request()["result"]

    def deployments(self):
        rows = []
        ids = set()
        expected_total = None
        for page in range(1, MAX_PAGES + 1):
            data = self.request(f"/deployments?page={page}&per_page={PAGE_SIZE}")
            batch = data["result"]
            info = data.get("result_info")
            require(isinstance(batch, list) and isinstance(info, dict), "Missing deployment pagination")
            require(info.get("page", page) == page and info.get("count", len(batch)) == len(batch),
                    "Unexpected deployment page or count")
            total = info.get("total_count")
            require(isinstance(total, int) and not isinstance(total, bool) and total >= 0,
                    "Missing total deployment count")
            if expected_total is None:
                expected_total = total
            require(total == expected_total, "Deployment count changed during inventory")
            for item in batch:
                row = record(item, "inventory")
                require(row["id"] not in ids, "Repeated deployment in pagination")
                ids.add(row["id"])
                rows.append(item)
            require(len(rows) <= total, "Deployment count exceeds provider total")
            if len(rows) == total:
                return rows
            require(batch, "Incomplete deployment inventory")
        raise Unsafe("Deployment inventory exceeded page limit")

    def get(self, deployment_id):
        return self.request("/deployments/" + identifier(deployment_id))["result"]

    def delete(self, deployment_id):
        # No force parameter, no project-level DELETE, no retries of ambiguous writes.
        self.request("/deployments/" + identifier(deployment_id), "DELETE")


def snapshot(api):
    before = api.project()
    deployments = api.deployments()
    after = api.project()
    require(project_identity(before) == project_identity(after), "Project changed during inventory")
    return plan(after, deployments, api.account)


def candidates(report):
    return [d for d in report["deployments"] if not d["keep"]]


def save(path, report):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(report, indent=2, ensure_ascii=True) + "\n", encoding="utf-8")


def apply(api, reviewed, fingerprint, path):
    require(re.fullmatch(r"[0-9a-f]{64}", fingerprint or "") and fingerprint == reviewed["fingerprint"],
            "Reviewed inventory fingerprint differs; run a fresh dry-run")
    pending = candidates(reviewed)
    require(len(pending) <= MAX_DELETE, "Too many candidates; stop for separate review")
    expected = {d["id"] for d in reviewed["deployments"]}
    audit = {"project": PROJECT, "fingerprint": fingerprint, "deleted": [], "complete": False}
    save(path, audit)
    for d in reversed(pending):
        # Recheck live pointers and target immediately before each deletion.
        # Operators must not deploy or roll back during apply. The provider
        # additionally refuses current/aliased deployments without force.
        active, latest = project_identity(api.project())
        require(active["id"] == reviewed["active_production"] and latest["id"] == reviewed["project_latest"],
                "Active/latest deployment changed; stop and replan")
        current = record(api.get(d["id"]), "candidate")
        require(current == {k: v for k, v in d.items() if k != "keep"}
                and not current["aliases"] and current["id"] not in (active["id"], latest["id"]),
                "Candidate changed or is protected; stop and replan")
        api.delete(d["id"])
        audit["deleted"].append(d["id"])
        expected.remove(d["id"])
        save(path, audit)
    remaining = snapshot(api)
    require(remaining["active_production"] == reviewed["active_production"]
            and {d["id"] for d in remaining["deployments"]} == expected,
            "Post-cleanup inventory changed; inspect partial audit")
    audit.update(complete=True, remaining=len(expected))
    save(path, audit)
    return audit


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=["plan", "apply"], default="plan")
    parser.add_argument("--fingerprint", default="")
    parser.add_argument("--paused", action="store_true")
    parser.add_argument("--output", type=Path, default=Path("artifacts/pages-retention-plan.json"))
    args = parser.parse_args()
    try:
        require(os.environ.get("GITHUB_REPOSITORY") == REPOSITORY
                and os.environ.get("GITHUB_REF") == "refs/heads/master"
                and os.environ.get("CF_PAGES_PROJECT") == PROJECT, "Wrong repository, ref or project")
        if args.mode == "apply":
            require(args.paused and os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch",
                    "Apply requires manual dispatch and confirmation that deployments/rollbacks are paused")
        api = Api(os.environ.get("CLOUDFLARE_ACCOUNT_ID"), os.environ.get("CLOUDFLARE_API_TOKEN"))
        report = snapshot(api)
        require(snapshot(api)["fingerprint"] == report["fingerprint"], "Inventory changed; rerun dry-run")
        save(args.output, report)
        count = len(candidates(report))
        summary = (f"Project: {PROJECT}\nInventory: {len(report['deployments'])}\n"
                   f"Protected: {len(report['deployments']) - count}\nCandidates: {count}\n"
                   f"Fingerprint: {report['fingerprint']}\n")
        print(summary)
        if os.environ.get("GITHUB_STEP_SUMMARY"):
            with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as out:
                out.write("## Cloudflare Pages retention plan\n\n" + summary.replace("\n", "  \n"))
        if args.mode == "apply":
            audit = apply(api, report, args.fingerprint, args.output.with_name("pages-retention-audit.json"))
            print(f"Deleted {len(audit['deleted'])}; remaining {audit['remaining']}")
        else:
            print("Dry-run only. No deployments deleted.")
    except Unsafe as exc:
        print(str(exc), file=sys.stderr)
        return 1
    except Exception:
        print("Unexpected maintenance failure; no raw provider details logged. Inspect any saved audit.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
