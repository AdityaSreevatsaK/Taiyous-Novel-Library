import datetime as dt
import sys
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from actions_housekeeping import artifact_candidates, cache_candidates, run_candidates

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
    def test_retired_cancelled_only_without_artifacts_or_references(self):
        runs = {i:run(i,"cancelled") for i in range(1,6)}
        runs[2]["conclusion"] = "success"
        runs[3]["path"] = ".github/workflows/verify.yml"
        rows = [artifact(1,"unknown",4,30)]
        self.assertEqual([r["id"] for r in run_candidates(runs,rows,NOW,lambda i:i==5)], [1])
