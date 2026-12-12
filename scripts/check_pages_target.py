"""Read-only, allowlisted Pages identity check. Never print provider bodies or secrets."""
import json
import os
import re
import sys
import urllib.error
import urllib.request

CURRENT = "taiyous-personal-library"
PROPOSED = "taiyous-novel-library"
PROJECTS = (CURRENT, PROPOSED)
MAX_BYTES = 4 * 1024 * 1024


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def summarise(project, payload):
    if not isinstance(payload, dict) or payload.get("success") is not True:
        return "unconfirmed"
    result = payload.get("result")
    if not isinstance(result, dict):
        return "unconfirmed"
    if (result.get("name") != project
            or result.get("subdomain") != project + ".pages.dev"
            or result.get("production_branch") != "master"):
        return "identity-mismatch"
    return "verified"


def inspect(account, token, project, opener):
    if project not in PROJECTS:
        raise ValueError("Unknown project")
    url = f"https://api.cloudflare.com/client/v4/accounts/{account}/pages/projects/{project}"
    request = urllib.request.Request(url, headers={
        "Authorization": "Bearer " + token, "Accept": "application/json"
    }, method="GET")
    try:
        with opener.open(request, timeout=25) as response:
            body = response.read(MAX_BYTES + 1)
            if len(body) > MAX_BYTES:
                return "oversized-response"
            return summarise(project, json.loads(body))
    except urllib.error.HTTPError as exc:
        return f"http-{exc.code}"
    except (OSError, ValueError):
        return "request-failed"


def main():
    account = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "")
    token = os.environ.get("CLOUDFLARE_API_TOKEN", "")
    target = os.environ.get("CF_PAGES_PROJECT", "")
    if not re.fullmatch(r"[0-9a-fA-F]{32}", account) or not token:
        print("Pages preflight: missing or invalid credential configuration")
        return 1
    opener = urllib.request.build_opener(NoRedirect())
    states = {project: inspect(account, token, project, opener) for project in PROJECTS}
    for project, state in states.items():
        print(f"Pages identity: {project}: {state}")
    # Do not silently select another project: host-specific OAuth, API and
    # browser storage have not been migrated. Never create a project here.
    if target != CURRENT or states[CURRENT] != "verified":
        print("Configured production identity not verified; deployment stopped.")
        if states[PROPOSED] == "verified":
            print("Proposed project exists; reconcile hostname, OAuth and encrypted project settings before migration.")
        return 1
    print("Configured production project identity verified.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
