import io
import json
import sys
import unittest
import urllib.error
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import check_pages_target as target


class PagesTargetTest(unittest.TestCase):
    def test_identity_is_exact(self):
        project = target.CURRENT
        record = {"name": project, "subdomain": target.PUBLIC_HOST, "production_branch": "master",
                  "deployment_configs": {"production": {"env_vars": {
                      name: {"type": "secret_text"} for name in target.REQUIRED_SECRETS}}}}
        self.assertEqual(target.summarise(project, {"success": True, "result": record}), "verified")
        for field, value in [("name", target.LEGACY), ("subdomain", "other.pages.dev"), ("subdomain", project + ".pages.dev"), ("production_branch", "dev")]:
            self.assertEqual(target.summarise(project, {"success": True, "result": dict(record, **{field: value})}), "identity-mismatch:" + field.replace("_", "-"))
        self.assertEqual(target.summarise(project, {"success": False}), "unconfirmed")

    def test_production_settings_must_be_encrypted(self):
        project = target.CURRENT
        record = {"name": project, "subdomain": target.PUBLIC_HOST, "production_branch": "master"}
        payload = {"success": True, "result": record}
        self.assertEqual(target.summarise(project, payload), "production-secret-metadata-unavailable")
        record["deployment_configs"] = {"production": {"env_vars": {
            "HF_OAUTH_SESSION_KEY": {"type": "secret_text"},
            "TAIYOU_OWNER_PASSPHRASE": {"type": "plain_text", "value": "never-log-this"}}}}
        self.assertEqual(target.summarise(project, payload), "missing-encrypted-settings:TAIYOU_OWNER_PASSPHRASE")
        record["deployment_configs"]["production"]["env_vars"]["TAIYOU_OWNER_PASSPHRASE"] = {"type": "secret_text"}
        self.assertEqual(target.summarise(project, payload), "verified")

    def test_http_error_is_sanitised(self):
        opener = Mock()
        opener.open.side_effect = urllib.error.HTTPError("https://example.invalid", 404, "private body", {}, io.BytesIO(b"secret"))
        self.assertEqual(target.inspect("a"*32, "secret-token", target.CURRENT, opener), "http-404")
        self.assertEqual(opener.open.call_args.args[0].get_method(), "GET")

    def test_no_redirect(self):
        self.assertIsNone(target.NoRedirect().redirect_request(None, None, 302, "", {}, "https://example.invalid"))

    def test_no_automatic_switch(self):
        with patch.dict("os.environ", {"CLOUDFLARE_ACCOUNT_ID": "a"*32, "CLOUDFLARE_API_TOKEN": "token", "CF_PAGES_PROJECT": target.CURRENT}), patch.object(target, "inspect", side_effect=["http-404", "verified"]), patch("sys.stdout", new_callable=io.StringIO) as output:
            self.assertEqual(target.main(), 1)
            self.assertIn("Configured production identity not verified", output.getvalue())
            self.assertNotIn("token", output.getvalue())

    def test_reject_legacy_variable_even_if_new_target_verified(self):
        with patch.dict("os.environ", {"CLOUDFLARE_ACCOUNT_ID": "a"*32, "CLOUDFLARE_API_TOKEN": "token", "CF_PAGES_PROJECT": target.LEGACY}), patch.object(target, "inspect", side_effect=["verified", "http-404"]), patch("sys.stdout", new_callable=io.StringIO) as output:
            self.assertEqual(target.main(), 1)
            self.assertIn("Set CF_PAGES_PROJECT", output.getvalue())

    def test_verified_current(self):
        with patch.dict("os.environ", {"CLOUDFLARE_ACCOUNT_ID": "a"*32, "CLOUDFLARE_API_TOKEN": "token", "CF_PAGES_PROJECT": target.CURRENT}), patch.object(target, "inspect", side_effect=["verified", "http-404"]), patch("sys.stdout", new_callable=io.StringIO):
            self.assertEqual(target.main(), 0)


if __name__ == "__main__":
    unittest.main()
