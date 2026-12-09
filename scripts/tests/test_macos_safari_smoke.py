"""Bounded recovery classification for native SafariDriver session startup failures."""
import importlib.util
import json
import unittest
from unittest.mock import patch
from pathlib import Path
from tempfile import TemporaryDirectory

# The operational script has a hyphenated filename and cannot be imported
# with ordinary Python module syntax.
script = Path(__file__).resolve().parents[1] / "macos-safari-smoke.py"
spec = importlib.util.spec_from_file_location("footclubsim_macos_safari_smoke", script)
assert spec is not None and spec.loader is not None
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
is_retryable_safari_session_error = module.is_retryable_safari_session_error


def session_error(error: str, message: str) -> str:
    return json.dumps({"value": {"error": error, "message": message}})


class SafariSessionStartupTests(unittest.TestCase):
    def test_retry_known_runner_startup_timeout(self):
        detail = session_error(
            "session not created",
            "Could not create a session: The session timed out while connecting "
            "to a Safari instance. RWIApplication did not become ready.",
        )
        self.assertTrue(is_retryable_safari_session_error(500, detail))
        self.assertFalse(is_retryable_safari_session_error(400, detail))

    def test_no_retry_on_unrelated_webdriver_errors(self):
        for status, detail in (
            (500, session_error("unknown error", "RWIApplication launch failed")),
            (500, session_error("session not created", "Safari is not installed")),
            (500, session_error("invalid session id", "session timed out while connecting to a Safari instance")),
            (503, session_error("session not created", "session timed out while connecting to a Safari instance")),
            (500, "{}"),
            (500, '{"value": null}'),
            (500, '{"value": {"message": 42}}'),
            (500, "not JSON"),
        ):
            with self.subTest(status=status, detail=detail):
                self.assertFalse(is_retryable_safari_session_error(status, detail))


class SafariLogIsolationTests(unittest.TestCase):
    def test_main_logs_use_unique_disposable_directories(self):
        directories = []

        def fail_launch(*args, **kwargs):
            log = Path(kwargs["stdout"].name)
            self.assertEqual(log.name, "footclubsim-m0-preview.log")
            self.assertTrue((log.parent / "footclubsim-m0-safari-driver.log").is_file())
            directories.append(log.parent)
            raise OSError("synthetic startup failure")

        with patch.object(module.subprocess, "Popen", side_effect=fail_launch):
            for _ in range(2):
                with self.assertRaisesRegex(OSError, "synthetic startup failure"):
                    module.main()
                self.assertFalse(directories[-1].exists())
        self.assertNotEqual(*directories)

    def test_cas_log_uses_supplied_private_directory(self):
        with TemporaryDirectory() as directory:
            log = Path(directory) / "footclubsim-m1-safari-cas.log"
            with patch.object(module.subprocess, "Popen", side_effect=OSError("synthetic startup failure")):
                with self.assertRaisesRegex(OSError, "synthetic startup failure"):
                    module.exercise_journal_cas_group("synthetic-session", Path(directory))
            self.assertTrue(log.is_file())


if __name__ == "__main__":
    unittest.main()
