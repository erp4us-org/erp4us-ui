import importlib.util
from pathlib import Path
import unittest


spec = importlib.util.spec_from_file_location(
    "verify_compatibility_attempt", Path(__file__).with_name("verify-compatibility-attempt.py")
)
verifier = importlib.util.module_from_spec(spec)
spec.loader.exec_module(verifier)


class VerifyCompatibilityAttempt(unittest.TestCase):
    def setUp(self):
        self.jobs = [
            {"name": name, "run_id": 87, "run_attempt": 2, "status": "completed", "conclusion": "success"}
            for name in verifier.REQUIRED_JOBS
        ]

    def verify(self):
        verifier.verify_attempt([{"jobs": self.jobs[:8]}, {"jobs": self.jobs[8:]}], 87, 2)

    def test_complete_second_attempt_is_eligible(self):
        self.verify()

    def test_inherited_backend_runtime_scan_or_browser_job_is_rejected(self):
        for job in self.jobs:
            with self.subTest(job=job["name"]):
                job["run_attempt"] = 1
                with self.assertRaisesRegex(ValueError, "Missing or invalid job evidence"):
                    self.verify()
                job["run_attempt"] = 2

    def test_wrong_run_or_failed_job_is_rejected(self):
        for key, value in (("run_id", 86), ("conclusion", "failure"), ("status", "in_progress")):
            with self.subTest(key=key):
                original = self.jobs[0][key]
                self.jobs[0][key] = value
                with self.assertRaisesRegex(ValueError, "runtime-image"):
                    self.verify()
                self.jobs[0][key] = original

    def test_missing_or_duplicate_job_is_rejected(self):
        job = self.jobs.pop()
        with self.assertRaisesRegex(ValueError, "real-oidc"):
            self.verify()
        self.jobs.extend([job, job])
        with self.assertRaisesRegex(ValueError, "real-oidc"):
            self.verify()


if __name__ == "__main__":
    unittest.main()
