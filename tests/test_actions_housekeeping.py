import datetime as dt
import sys
import unittest
from unittest.mock import patch
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from actions_housekeeping import artifact_candidates, cache_candidates, run_candidates, inventory

NOW = dt.datetime(2026, 12, 20, tzinfo=dt.timezone.utc)
def date(days):
    return (NOW - dt.timedelta(days=days)).isoformat()
def artifact(i, name, run, days):
    return {"id": i, "name": name, "workflow_run": {"id": run}, "created_at": date(days),
            "expired": False, "size_in_bytes": 10}
def run(i, conclusion="success", status="completed"):
    return {"id": i, "status": status, "conclusion": conclusion,
            "path": ".github/workflows/deploy-staging.yml", "created_at": date(30)}
class HousekeepingTests(unittest.TestCase):
    def test_preserve_active_recent_unknown_cited_and_last_two(self):
        runs = {i: run(i) for i in range(1, 10)}
        runs[9] = run(9, None, "in_progress")
        rows = [artifact(1, "catalogue-scale-benchmark", 1, 2),
                artifact(2, "catalogue-scale-benchmark", 2, 0),
                artifact(3, "unknown-recovery-data", 3, 40),
                artifact(4, "standalone-pwa-"+"a"*40, 4, 10),
                artifact(5, "standalone-pwa-"+"b"*40, 5, 9),
                artifact(6, "standalone-pwa-"+"c"*40, 6, 8),
                artifact(7, "dialogue-performance-desktop-1", 7, 10),
                artifact(8, "catalogue-scale-benchmark", 8, 5),
                artifact(9, "catalogue-scale-benchmark", 9, 5)]
        self.assertEqual({a["id"] for a in artifact_candidates(rows, runs, NOW, lambda i: i in {7,8})}, {1,4})
    def test_closed_pr_stale_caches_only(self):
        rows = [{"id": i, "ref": ref, "last_accessed_at": date(days)}
                for i, ref, days in [(1,"refs/pull/3/merge",8),(2,"refs/pull/3/merge",1),
                                     (3,"refs/pull/4/merge",20),(4,"refs/heads/master",40)]]
        self.assertEqual([c["id"] for c in cache_candidates(rows, NOW, lambda n:n==3)], [1])
    def test_absent_branch_stale_caches_only(self):
        rows = [{"id": i, "ref": ref, "last_accessed_at": date(days)}
                for i, ref, days in [(1,"refs/heads/retired",8),(2,"refs/heads/retired",1),
                                     (3,"refs/heads/active",20),(4,"refs/heads/master",40)]]
        self.assertEqual([c["id"] for c in cache_candidates(
            rows, NOW, lambda n:False, {"refs/heads/master","refs/heads/active"})], [1])
    def test_redundant_master_traps_keep_recent_distinct_keys_and_versions(self):
        def trap(i, created, accessed, ref="refs/heads/master", family="codeql-trap-1-2.27.7-javascript", version="v1", sha=None):
            return {"id":i, "ref":ref, "key":family+"-"+(sha or format(i, "040x")),
                    "version":version, "created_at":date(created), "last_accessed_at":date(accessed)}
        rows = [
            trap(1,1,1), trap(2,2,2),
            trap(3,12,12), trap(4,15,1), trap(5,3,3),
            trap(6,20,20,version="v2"),
            trap(7,20,20,family="codeql-trap-1-2.28.0-javascript"),
            trap(8,20,20,ref="refs/heads/active"),
            trap(9,20,20,family="arbitrary-cache"),
            trap(10,20,20,sha=format(1,"040x")),
            trap(11,20,20,version=""),
        ]
        self.assertEqual([c["id"] for c in cache_candidates(rows, NOW, lambda n:False,
                         {"refs/heads/master","refs/heads/active"})], [3])
        # With only a single remaining/newer distinct key, the fresh guard
        # must not allow removal of either cache.
        self.assertEqual(list(cache_candidates([rows[0],rows[2]], NOW, lambda n:False,
                         {"refs/heads/master"})), [])
    @patch("actions_housekeeping.time.sleep")
    @patch("actions_housekeeping.api")
    def test_inventory_read_retry(self, api, sleep):
        api.side_effect = [[{"total_count":2,"items":[{"id":1}]}],
                           [{"total_count":1,"items":[{"id":1}]}]]
        self.assertEqual(inventory("sample", "items"), [{"id":1}])
        self.assertEqual(api.call_count, 2)
        sleep.assert_called_once_with(1)
    @patch("actions_housekeeping.time.sleep")
    @patch("actions_housekeeping.api")
    def test_inventory_fails_closed_after_three_inconsistent_reads(self, api, sleep):
        api.return_value = [{"total_count":2,"items":[{"id":1}]}]
        with self.assertRaisesRegex(RuntimeError, "Inventory changed"):
            inventory("sample", "items")
        self.assertEqual(api.call_count, 3)
    def test_retired_cancelled_only_without_artifacts_or_references(self):
        runs = {i:run(i,"cancelled") for i in range(1,6)}
        runs[2]["conclusion"] = "success"
        runs[3]["path"] = ".github/workflows/verify.yml"
        rows = [artifact(1,"unknown",4,30)]
        self.assertEqual([r["id"] for r in run_candidates(runs,rows,NOW,lambda i:i==5)], [1])
