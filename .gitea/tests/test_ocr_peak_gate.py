import os
import re
import stat
import subprocess
import tempfile
import textwrap
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
WORKFLOW = REPO_ROOT / ".gitea" / "workflows" / "open-codereview.yml"


def extract_peak_gate_script() -> str:
    text = WORKFLOW.read_text(encoding="utf-8")
    match = re.search(
        r"# BEGIN_PEAK_GATE\n(.*?)\n\s*# END_PEAK_GATE",
        text,
        re.DOTALL,
    )
    if not match:
        raise AssertionError("Peak-hour gate markers not found in workflow")
    return textwrap.dedent(match.group(1))


class PeakHourGateTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.script = extract_peak_gate_script()
        cls.tmp = tempfile.TemporaryDirectory()
        fake_bin = Path(cls.tmp.name) / "bin"
        fake_bin.mkdir()
        fake_date = fake_bin / "date"
        fake_date.write_text(
            "#!/bin/sh\n"
            "case \"$*\" in\n"
            "  *+%u*) echo \"${FAKE_DOW}\" ;;\n"
            "  *+%H%M*) echo \"${FAKE_HHMM}\" ;;\n"
            "  *) exec /bin/date \"$@\" ;;\n"
            "esac\n",
            encoding="utf-8",
        )
        fake_date.chmod(fake_date.stat().st_mode | stat.S_IEXEC)
        cls.env_path = f"{fake_bin}:{os.environ.get('PATH', '')}"

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def run_gate(self, dow: int, hhmm: str) -> str:
        output = Path(self.tmp.name) / "github_output"
        if output.exists():
            output.unlink()
        env = os.environ.copy()
        env.update(
            {
                "PATH": self.env_path,
                "FAKE_DOW": str(dow),
                "FAKE_HHMM": hhmm,
                "GITHUB_OUTPUT": str(output),
            }
        )
        result = subprocess.run(
            ["bash", "-euo", "pipefail", "-c", self.script],
            env=env,
            capture_output=True,
            text=True,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        values = {}
        for line in output.read_text(encoding="utf-8").splitlines():
            key, _, value = line.partition("=")
            values[key] = value
        self.assertIn(values.get("skip"), {"true", "false"}, result.stdout)
        return values["skip"]

    def test_peak_hour_cases(self):
        cases = [
            (1, "0000", "false"),
            (1, "0729", "false"),
            (1, "0730", "true"),
            (1, "1059", "true"),
            (1, "1100", "false"),
            (1, "1229", "false"),
            (1, "1230", "true"),
            (1, "1659", "true"),
            (1, "1700", "false"),
            (5, "0730", "true"),
            (5, "1700", "false"),
            (6, "0900", "false"),
            (7, "1400", "false"),
        ]
        for dow, hhmm, expected in cases:
            with self.subTest(dow=dow, hhmm=hhmm):
                self.assertEqual(self.run_gate(dow, hhmm), expected)

    def test_workflow_declares_schedule_and_deferred_label(self):
        text = WORKFLOW.read_text(encoding="utf-8")
        self.assertIn('cron: "5 4 * * 1-5"', text)
        self.assertIn('cron: "5 10 * * 1-5"', text)
        self.assertIn("ocr-deferred", text)
        self.assertIn("OCR skipped (peak hour)", text)


if __name__ == "__main__":
    unittest.main()
