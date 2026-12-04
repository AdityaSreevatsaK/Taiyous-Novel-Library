#!/usr/bin/env python3
"""Opt-in HF Hub CAS probe. Creates and deletes ONLY a newly created private dataset.

Requires HF_DISPOSABLE_TEST_TOKEN, never touches Taiyous-Novels. No credentials
are committed or printed. This tests Hugging Face's real commit preconditions,
not the separate OAuth browser/session gateway.
"""
from __future__ import annotations

import json
import hashlib
import os
import secrets
import subprocess
import sys
from typing import Any

from huggingface_hub import CommitOperationAdd, HfApi, hf_hub_download


BOOK_ID = "a" * 24
PATHS = {
    "progress": f"data/personal/progress/{BOOK_ID}.json",
    "review": f"data/personal/reviews/{BOOK_ID}.json",
    "collections": "data/personal/collections.json",
}


def sample_document(kind: str, change: int) -> dict[str, Any]:
    if kind == "progress":
        return {
            "version": 1, "bookId": BOOK_ID, "progress": 25 + change,
            "currentChapter": f"Chapter {25 + change}",
            "currentChapterIndex": 24 + change,
            "currentChapterNumber": 25 + change, "lastCfi": None,
            "lastOpenedAt": 1000 + change, "updatedAt": 1000 + change,
        }
    if kind == "review":
        return {
            "version": 1, "bookId": BOOK_ID, "rating": 6 + change,
            "comments": f"Disposable sample note {change}",
            "shelfStatus": "trying", "updatedAt": 1000 + change,
        }
    return {
        "version": 1,
        "collections": [{
            "id": "disposable_series_001", "name": f"Test Series {change}",
            "bookIds": [BOOK_ID], "updatedAt": 1000 + change,
        }],
    }


def encoded(value: dict[str, Any]) -> bytes:
    return (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def main() -> int:
    token = os.environ.get("HF_DISPOSABLE_TEST_TOKEN", "").strip()
    if not token.startswith("hf_"):
        print("BLOCKED: set HF_DISPOSABLE_TEST_TOKEN via a private environment, never in source.")
        return 2

    api = HfApi(token=token)
    user_info = api.whoami()
    name = user_info["name"]
    dataset_name = f"taiyou-disposable-sync-{secrets.token_hex(5)}"
    repo_id = f"{name}/{dataset_name}"
    created = False
    try:
        api.create_repo(repo_id=repo_id, repo_type="dataset", private=True, exist_ok=False)
        created = True
        info = api.repo_info(repo_id=repo_id, repo_type="dataset")
        if info.private is not True:
            raise RuntimeError("Created dataset privacy could not be verified: refuse all writes.")

        for kind, path in PATHS.items():
            initial = sample_document(kind, 0)
            first_parent = api.repo_info(repo_id=repo_id, repo_type="dataset").sha
            if not first_parent:
                raise RuntimeError("Cannot obtain dataset revision before write.")

            api.upload_file(
                repo_id=repo_id, repo_type="dataset", path_in_repo=path,
                path_or_fileobj=encoded(initial),
                parent_commit=first_parent, commit_message=f"Seed disposable {kind}",
            )
            old_parent = api.repo_info(repo_id=repo_id, repo_type="dataset").sha
            if not old_parent:
                raise RuntimeError("Cannot obtain current revision.")

            newer = sample_document(kind, 1)
            stale = sample_document(kind, 2)
            api.upload_file(
                repo_id=repo_id, repo_type="dataset", path_in_repo=path,
                path_or_fileobj=encoded(newer),
                parent_commit=old_parent, commit_message=f"Simulate device A {kind}",
            )

            rejected = False
            try:
                api.upload_file(
                    repo_id=repo_id, repo_type="dataset", path_in_repo=path,
                    path_or_fileobj=encoded(stale), parent_commit=old_parent,
                    commit_message=f"Simulate stale device B {kind}",
                )
            except Exception as exc:
                status = getattr(getattr(exc, "response", None), "status_code", None)
                message = str(exc).lower()
                # A general timeout or network outage is NOT proof that the
                # Hub enforced optimistic concurrency. Require a clear stale-
                # parent error instead of accidentally claiming a pass.
                if status in (409, 412) or (status == 400 and "parent" in message):
                    rejected = True
                else:
                    raise
            if not rejected:
                raise AssertionError(f"Stale {kind} write unexpectedly succeeded.")

            latest = api.repo_info(repo_id=repo_id, repo_type="dataset").sha
            resolved_path = hf_hub_download(
                repo_id=repo_id, repo_type="dataset", filename=path,
                revision=latest, token=token,
            )
            with open(resolved_path, "r", encoding="utf-8") as handle:
                result = json.load(handle)
            if result != newer:
                raise AssertionError(f"Stale {kind} write modified the remote record.")

            print(f"PASS {kind}: private, version-1 compatible and stale write rejected")

        # Run the shipping TypeScript Cloudflare handler itself, not a hand-
        # written Python approximation. The exact new dataset identifier is
        # supplied in a child environment, never as a command argument.
        live_env = dict(os.environ)
        live_env["HF_REAL_TEST_REPO"] = repo_id
        subprocess.run(
            ["npx", "vitest", "run", "tests/personal-bulk-live-hf.test.ts"],
            check=True, env=live_env,
        )
        print("PASS real private-HF bulk migration and selective PATCH CAS.")

        # The same ephemeral dataset now serves the REAL compiled Pages
        # Functions in isolated desktop/mobile Chromium contexts.
        # The single catalogue record is fabricated; no production text/data.
        current_revision = api.repo_info(repo_id=repo_id, repo_type="dataset").sha
        if not current_revision:
            raise RuntimeError("Cannot pin disposable catalogue creation.")
        catalogue = {
            "version": 1,
            "books": [{
                "id": BOOK_ID,
                "metadata": {
                    "id": BOOK_ID,
                    "title": "Disposable Browser Sync Novel",
                    "author": "Synthetic CI Author",
                    "originalFileName": "synthetic.epub",
                    "importedAt": 1,
                    "progress": 0,
                    "size": 123,
                    "metadataScanned": True,
                },
                "epubPath": f"data/novels/{BOOK_ID}/source.epub",
            }],
        }
        api.upload_file(
            repo_id=repo_id, repo_type="dataset",
            path_in_repo="data/library.json",
            path_or_fileobj=encoded(catalogue),
            parent_commit=current_revision,
            commit_message="Seed disposable browser catalogue",
        )
        browser_result = subprocess.run(
            ["node", "scripts/isolated_two_browser_acceptance.mjs"],
            check=False, env=live_env,
        )
        if browser_result.returncode == 0:
            print("PASS two authenticated isolated Cloudflare Pages browser sessions.")
        else:
            print("FAIL two-browser acceptance; continuing to independently measure v2 staging.")
        v2_result = subprocess.run(
            ["npx", "vitest", "run", "tests/personal-v2-live-hf.test.ts"],
            check=False, env=live_env,
        )
        if v2_result.returncode == 0:
            print("PASS v2 additive staging and revision-pinned shard verification.")
        # Independently test the actual worker with a multi-MiB index, after
        # the v2 acceptance which expects exactly three legacy records.
        large_parent = api.repo_info(repo_id=repo_id, repo_type="dataset").sha
        if not large_parent:
            raise RuntimeError("Cannot pin synthetic large-index fixture.")
        with open(hf_hub_download(repo_id, "data/personal/state.json",
                                  repo_type="dataset", revision=large_parent, token=token),
                  encoding="utf-8") as handle:
            state = json.load(handle)
        operations = []
        for n in range(160):
            synthetic_id = f"{n + 1:024x}"
            path = f"data/personal/reviews/{synthetic_id}.json"
            doc = {"version": 1, "bookId": synthetic_id, "rating": 7,
                   "comments": "synthetic " * 900,
                   "userDescription": "fabricated " * 2000,
                   "personalTags": [], "shelfStatus": None, "updatedAt": 1}
            raw = encoded(doc)
            state["records"][path] = {"value": doc, "revision": hashlib.sha256(raw).hexdigest()}
            operations.append(CommitOperationAdd(path_in_repo=path, path_or_fileobj=raw))
        index = encoded(state)
        if not 4 * 1024 * 1024 < len(index) < 8 * 1024 * 1024:
            raise RuntimeError("Synthetic index does not exercise the intended byte range.")
        operations.append(CommitOperationAdd(path_in_repo="data/personal/state.json",
                                             path_or_fileobj=index))
        api.create_commit(repo_id=repo_id, repo_type="dataset", operations=operations,
                          parent_commit=large_parent, commit_message="Seed synthetic multi-MiB personal index")
        large_result = subprocess.run(
            ["node", "scripts/isolated_large_personal_write.mjs"],
            check=False, env=live_env,
        )
        if large_result.returncode == 0:
            print("PASS real Pages large-index review write and independent browser read-back.")
        if browser_result.returncode or v2_result.returncode or large_result.returncode:
            raise RuntimeError("One or more disposable acceptance stages failed; no production activation.")
        print("PASS all disposable HF parent-commit, privacy and browser checks.")
        print("NOTE: Interactive Hugging Face consent/PKCE redirect not exercised.")
        return 0
    finally:
        if created:
            # Guard against ever deleting a pre-existing or real novel dataset.
            if (repo_id.startswith(name + "/taiyou-disposable-sync-") and
                    repo_id.endswith(dataset_name) and
                    repo_id != "AdityaSreevatsaK/Taiyous-Novels"):
                api.delete_repo(repo_id=repo_id, repo_type="dataset")
                print("Disposable test dataset removed.")
            else:
                raise RuntimeError("Refused to delete dataset with an unsafe identifier.")


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        print(f"Disposable HF integration FAILED: {type(exc).__name__}: {exc}")
        sys.exit(1)
