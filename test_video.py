"""CLI and privacy checks, using fictional inputs only. No installed browser required."""

import argparse
import base64
import json
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stderr
from datetime import datetime, timezone
from io import StringIO
from pathlib import Path
from unittest.mock import patch

import video
from moments import record, verify
from wrapped import HERE, build_html


class Video(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.parser = argparse.ArgumentParser()
        video.add_options(self.parser)
        self.data = video.read_report(HERE / "demo.html")

    def options(self, *flags):
        return video.settings(self.parser.parse_args(flags), self.data)

    def run_cli(self, *flags):
        return subprocess.run(
            [sys.executable, str(HERE / "wrapped.py"), "--demo", "--tz", "UTC", *flags],
            capture_output=True,
            text=True,
            check=False,
            cwd=self.root,
        )

    def test_short_setup_can_never_replace_the_quote(self):
        event = record(
            datetime(2026, 2, 2, tzinfo=timezone.utc),
            "Editor",
            "Bring back the scarf.",
            "thread",
        )
        pick = {
            "events": [event["id"]],
            "quote": "Bring back the scarf.",
            "title": "Cold feet.",
            "setup": "A goose needed a scarf.",
        }
        self.assertNotIn("video_setup", verify([event], [pick])[0])
        pick["video_setup"] = "The goose got cold."
        card = verify([event], [pick])[0]
        self.assertEqual(card["punchline"], event["text"])
        self.assertEqual(card["video_setup"], pick["video_setup"])
        with self.assertRaises(ValueError):
            verify([event], [{**pick, "quote": "The goose got cold."}])
        for invalid in [
            "",
            "x" * 97,
            "https://example.com",
            "hello@example.com",
            "“made up”",
            None,
        ]:
            with self.subTest(value=invalid), self.assertRaises(ValueError):
                verify([event], [{**pick, "video_setup": invalid}])

    def test_video_choices_are_one_based_and_ordered(self):
        self.assertEqual(
            self.options(),
            {
                "picks": [0, 1],
                "format": "vertical",
                "music": True,
                "labels": True,
                "fps": 60,
            },
        )
        self.assertEqual(
            self.options(
                "--video-moments",
                "3,2",
                "--silent",
                "--hide-labels",
                "--format",
                "wide",
                "--fps",
                "60",
            ),
            {
                "picks": [2, 1],
                "format": "wide",
                "music": False,
                "labels": False,
                "fps": 60,
            },
        )
        self.assertEqual(self.options("--stats-only")["picks"], [])
        icons = self.options("--logos-only")
        self.assertTrue(icons["logosOnly"])
        self.assertFalse(icons["labels"])
        self.data["video"] = icons
        self.assertNotIn("logosOnly", self.options("--hide-labels"))
        del self.data["video"]
        for invalid in ["", "1,2,3", "1,1", "0", "-1", "1,4", "1,", "a"]:
            with self.subTest(value=invalid), self.assertRaises(ValueError):
                self.options("--video-moments", invalid)
        self.data["moments"] = self.data["moments"][:1]
        self.assertEqual(self.options()["picks"], [0])
        self.data["moments"] = []
        self.assertEqual(self.options()["picks"], [])
        with self.assertRaises(ValueError):
            self.options("--video-moments", "1")

    def test_dot_timing_uses_distinct_nights_and_honours_explicit_rate(self):
        rows = self.data["rows"]
        dates = sorted({day for day, hour, *_ in rows if hour < 6})
        self.data["rows"] = [r for r in rows if r[0] in dates[:106] or r[1] >= 6]
        self.assertEqual(self.options()["fps"], 30)
        self.data["rows"].append([dates[106], 2, "Example", "Unknown", 1])
        self.assertEqual(self.options()["fps"], 60)
        self.assertEqual(self.options("--fps", "30")["fps"], 30)
        self.data["video"] = {"fps": 30}
        self.assertEqual(self.options()["fps"], 30)
        self.assertEqual(self.options("--fps", "60")["fps"], 60)

    def test_same_soundtrack_for_every_calendar(self):
        score = base64.b64encode((HERE / "soundtrack.m4a").read_bytes()).decode()
        for count in (0, 1, 2, 19, 20, 120):
            with self.subTest(count=count):
                rows = [["2026-01-31", 6, "Example", "Unknown", 80]]
                for i in range(count):
                    day = f"2026-{1 + i // 28:02}-{1 + i % 28:02}"
                    rows.append([day, 1, "Example", "Unknown", 25])
                page = build_html({**self.data, "rows": rows, "moments": []})
                self.assertIn(f'const filmScore = "{score}";', page)

    def test_source_only_copy_still_makes_a_report(self):
        missing = self.root / "missing.m4a"
        warning = StringIO()
        with patch("wrapped.SOUNDTRACK", missing), redirect_stderr(warning):
            html = build_html(self.data)
        self.assertIn("silent", warning.getvalue())
        self.assertIn('const filmScore = "";', html)
        self.assertNotIn("__SCORE__", html)
        report = self.root / "without-music.html"
        report.write_text(html, encoding="utf-8")
        self.assertEqual(video.read_report(report), self.data)

    def test_previous_report_is_data_only(self):
        marker = "</script><script>unexpectedCommand()</script>"
        self.data["moments"][0]["caption"] = marker
        report = self.root / "report.html"
        report.write_text(
            "const data = " + json.dumps(self.data) + ";" + marker, encoding="utf-8"
        )
        parsed = video.read_report(report)
        html = build_html(parsed)
        self.assertEqual(parsed, self.data)
        self.assertNotIn(marker, html)
        self.assertEqual(html.count("unexpectedCommand()"), 1)
        self.assertNotIn("saveRender(", html)
        self.assertNotIn("render.mp4", html)
        self.assertIn(
            base64.b64encode((HERE / "soundtrack.m4a").read_bytes()).decode(), html
        )
        self.assertNotIn("__SCORE__", html)
        report.write_text("unrelated HTML", encoding="utf-8")
        with self.assertRaises(ValueError):
            video.read_report(report)

    def test_failed_browser_keeps_reeditable_html_and_privacy_choices(self):
        missing = str(self.root / "missing-browser")
        result = self.run_cli(
            "--video",
            "movie.mp4",
            "--format",
            "feed",
            "--silent",
            "--stats-only",
            "--hide-labels",
            "--browser",
            missing,
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("HTML saved", result.stderr)
        self.assertFalse((self.root / "movie.mp4").exists())
        report = self.root / "sleep-wrapped.html"
        self.assertNotIn(missing, report.read_text(encoding="utf-8"))
        self.data = video.read_report(report)
        self.assertEqual(
            self.options(),
            {"picks": [], "format": "feed", "music": False, "labels": False, "fps": 60},
        )
        self.assertEqual(len(self.data["moments"]), 3)
        self.assertEqual(self.options("--video-moments", "3")["picks"], [2])

    def test_reject_overwrite_and_invalid_combinations(self):
        out = self.root / "keep.mp4"
        out.write_bytes(b"existing")
        for flags in [
            ("--video", "keep.mp4"),
            ("--video", "bad.mov"),
            ("--fps", "30"),
            ("--review", "review.jsonl", "--video", "bad.mp4"),
            ("--video", "bad.mp4", "--video-moments", "4"),
        ]:
            with self.subTest(flags=flags):
                result = self.run_cli(*flags)
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(list(self.root.iterdir()), [out])
                self.assertEqual(out.read_bytes(), b"existing")


if __name__ == "__main__":
    unittest.main()
