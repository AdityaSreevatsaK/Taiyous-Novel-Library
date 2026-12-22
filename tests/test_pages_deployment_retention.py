import copy
import importlib.util
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock

spec = importlib.util.spec_from_file_location("retention", Path(__file__).parents[1] / "scripts/pages_deployment_retention.py")
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


def deployment(n, env="production", branch="master", status="success", aliases=None):
    return {"id": f"00000000-0000-0000-0000-{n:012x}", "environment": env,
            "deployment_trigger": {"metadata": {"branch": branch}},
            "created_on": f"2026-11-{n:02d}T00:00:00Z", "latest_stage": {"status": status},
            "aliases": aliases or [], "env_vars": {"secret": "DO-NOT-REPORT"}}


class RetentionTests(unittest.TestCase):
    def setUp(self):
        self.rows = [deployment(n) for n in range(1, 10)]
        self.rows += [deployment(10, "preview", "dev"), deployment(11, "preview", "dev"),
                      deployment(12, "preview", "design-preview", aliases=["design-preview.example"]),
                      deployment(13, "preview", "smart-reader-preview"),
                      deployment(14, "preview", "smart-reader-preview")]
        # Rollback means active production can be older than the newest build.
        self.project = {"name": m.PROJECT, "subdomain": m.HOST, "production_branch": "master",
                        "canonical_deployment": self.rows[1], "latest_deployment": self.rows[-1]}
        self.account = "a" * 32

    def report(self):
        return m.plan(self.project, self.rows, self.account)

    def test_retention_rollback_and_aliases(self):
        report = self.report()
        kept = {d["id"]: d["keep"] for d in report["deployments"]}
        self.assertIn("active-production", kept[self.rows[1]["id"]])
        self.assertEqual(sum("rollback" in k for k in kept.values()), 5)
        self.assertIn("branch-latest", kept[self.rows[10]["id"]])
        self.assertIn("aliased", kept[self.rows[11]["id"]])
        self.assertIn("smart-reader-preview", kept[self.rows[-1]["id"]])
        self.assertFalse(kept[self.rows[0]["id"]])
        self.assertNotIn("DO-NOT-REPORT", m.json.dumps(report))
        self.assertEqual(report["fingerprint"], m.plan(self.project, list(reversed(self.rows)), self.account)["fingerprint"])

    def test_missing_production_or_inflight_or_duplicate_aborts(self):
        for rows in [self.rows[2:], self.rows + [self.rows[0]], self.rows + [deployment(15, status="active")]]:
            with self.assertRaises(m.Unsafe):
                m.plan(self.project, rows, self.account)
        changed = copy.deepcopy(self.rows)
        del changed[0]["aliases"]
        with self.assertRaises(m.Unsafe):
            m.plan(self.project, changed, self.account)

    def test_unsettled_state_diagnostic(self):
        def error(status, name="deploy", created=None):
            raw = deployment(15, "preview", "dev", status)
            raw["latest_stage"]["name"] = name
            raw["created_on"] = created or (m.dt.datetime.now(m.dt.timezone.utc)
                                            - m.dt.timedelta(hours=50, minutes=5)).isoformat()
            with self.assertRaises(m.Unsafe) as caught:
                m.record(raw, "inventory")
            return str(caught.exception)
        prefix = "Deployment is in flight or has unknown state (source=inventory, environment=preview, "
        self.assertEqual(error("active"), prefix + "stage=deploy, status=active, skipped=missing, age=50h)")
        # Provider text that is not a short plain word must not reach public logs.
        for bad in ["a" * 25, "a" * 31 + "1", "https://x.example", "ok\n::warning::x", "active\n", {"k": "SECRET"}, ["SECRET"]]:
            self.assertEqual(error(bad, bad, "SECRET"), prefix + "stage=invalid, status=invalid, skipped=missing, age=unknown)")
        self.assertEqual(error(None, None), prefix + "stage=missing, status=missing, skipped=missing, age=50h)")

    def test_unsettled_state_names_project_pointer(self):
        for pointer, source in [("canonical_deployment", "canonical"), ("latest_deployment", "latest")]:
            project = dict(self.project, **{pointer: deployment(15, status="idle")})
            with self.assertRaisesRegex(m.Unsafe, f"source={source}, .*status=idle"):
                m.project_identity(project)

    def test_provider_skipped_placeholder_kept_without_displacing_real_deployment(self):
        # Rows 10 and 11 are the only real "dev" previews; 15 and 16 are newer placeholders.
        placeholders = [dict(deployment(15, "preview", "dev", "idle"), is_skipped=True),
                        dict(deployment(16, status="idle"), is_skipped=True)]
        before = {d["id"]: d["keep"] for d in self.report()["deployments"]}
        project = dict(self.project, latest_deployment=placeholders[1])
        report = m.plan(project, self.rows + placeholders, self.account)
        kept = {d["id"]: d["keep"] for d in report["deployments"]}
        self.assertEqual(kept[placeholders[0]["id"]], ["provider-skipped"])
        self.assertEqual(kept[placeholders[1]["id"]], ["project-latest", "provider-skipped"])
        # Real deployments keep the same protection, apart from the moved pointer.
        before[self.rows[-1]["id"]].remove("project-latest")
        self.assertEqual({d["id"]: kept[d["id"]] for d in self.rows}, before)

    def test_unsettled_state_needs_exact_provider_skip(self):
        for value, word in [(False, "no"), (None, "missing"), ("true", "invalid"), (1, "invalid"), ({"k": "SECRET"}, "invalid")]:
            with self.assertRaisesRegex(m.Unsafe, f"status=idle, skipped={word}, age="):
                m.record(dict(deployment(15, status="idle"), is_skipped=value), "inventory")
        with self.assertRaisesRegex(m.Unsafe, "status=active, skipped=yes, age="):
            m.record(dict(deployment(15, status="active"), is_skipped=True), "inventory")

    def test_changed_skip_state_is_detected(self):
        report = self.report()
        target = m.candidates(report)[-1]
        rows = [dict(d, is_skipped=True) if d["id"] == target["id"] else d for d in self.rows]
        self.assertNotEqual(m.plan(self.project, rows, self.account)["fingerprint"], report["fingerprint"])
        api = Mock()
        api.project.return_value = self.project
        api.get.return_value = next(d for d in rows if d["id"] == target["id"])
        with tempfile.TemporaryDirectory() as temp, self.assertRaisesRegex(m.Unsafe, "Candidate changed"):
            m.apply(api, report, report["fingerprint"], Path(temp) / "audit.json")
        api.delete.assert_not_called()

    def test_pagination(self):
        api = object.__new__(m.Api)
        api.request = Mock(side_effect=[
            {"result": self.rows[:5], "result_info": {"page": 1, "count": 5, "total_count": len(self.rows)}},
            {"result": self.rows[5:], "result_info": {"page": 2, "count": 9, "total_count": len(self.rows)}}])
        self.assertEqual(api.deployments(), self.rows)
        api.request = Mock(side_effect=[
            {"result": self.rows[:5], "result_info": {"page": 1, "count": 5, "total_count": len(self.rows)}},
            {"result": [], "result_info": {"page": 2, "count": 0, "total_count": len(self.rows)}}])
        with self.assertRaises(m.Unsafe):
            api.deployments()

    def test_apply_stale_fingerprint_and_changed_alias(self):
        api = Mock()
        api.project.return_value = self.project
        report = self.report()
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "audit.json"
            with self.assertRaises(m.Unsafe):
                m.apply(api, report, "0"*64, path)
            target = m.candidates(report)[-1]
            raw = copy.deepcopy(next(d for d in self.rows if d["id"] == target["id"]))
            raw["aliases"] = ["new-alias"]
            api.get.return_value = raw
            with self.assertRaises(m.Unsafe):
                m.apply(api, report, report["fingerprint"], path)
        api.delete.assert_not_called()

    def test_apply_only_reviewed_ids(self):
        api = Mock()
        api.account = self.account
        rows = copy.deepcopy(self.rows)
        api.project.return_value = self.project
        api.get.side_effect = lambda key: next(d for d in rows if d["id"] == key)
        api.delete.side_effect = lambda key: rows.remove(next(d for d in rows if d["id"] == key))
        api.deployments.side_effect = lambda: rows
        report = self.report()
        with tempfile.TemporaryDirectory() as temp:
            audit = m.apply(api, report, report["fingerprint"], Path(temp)/"audit.json")
        self.assertTrue(audit["complete"])
        self.assertEqual(set(audit["deleted"]), {d["id"] for d in m.candidates(report)})
        self.assertEqual({d["id"] for d in rows}, {d["id"] for d in report["deployments"] if d["keep"]})

    def test_delete_no_force(self):
        api = object.__new__(m.Api)
        api.request = Mock()
        api.delete(self.rows[0]["id"])
        api.request.assert_called_once_with("/deployments/"+self.rows[0]["id"], "DELETE")


if __name__ == "__main__":
    unittest.main()
