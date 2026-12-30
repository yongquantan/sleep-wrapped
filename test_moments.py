"""Behavior and data-minimization tests for moment cards."""

import datetime as dt
import json
import tempfile
import unittest
from collections import defaultdict
from pathlib import Path

from imports import imported
from moments import find_moments, phrase
from wrapped import aggregate, cleaned

UTC = dt.timezone.utc
START = int(dt.datetime(2026, 6, 1, tzinfo=UTC).timestamp())
NOW = dt.datetime(2026, 6, 2, 7, tzinfo=UTC)


def collect(inputs, now=NOW):
    logs = defaultdict(list)
    rows = aggregate(inputs, 2026, UTC, now, logs)
    return rows, find_moments(logs, UTC)


def local(entries):
    return cleaned(
        ((tool, START + seconds, "session", msg) for seconds, tool, msg in entries),
        True,
    )


class Moments(unittest.TestCase):
    def test_rollover_and_text_boundary(self):
        sample = [
            (-60, "X", "I'm going to bed now. secret@example.net"),
            (10, "Y", "hello"),
            (150, "Y", "go"),
            (200, "X", "do this"),
            (7200, "X", "back"),
        ]
        rows, cards = collect(local(reversed(sample)))
        self.assertEqual(rows, collect(local(sample))[0])
        self.assertEqual(cards, collect(local(sample))[1])
        self.assertEqual(cards[0]["headline"], "“I'm going to bed now”")
        self.assertIn("3 more", cards[0]["caption"])
        self.assertIn("4m 20s", cards[0]["caption"])
        self.assertNotIn("secret", json.dumps(cards))
        self.assertNotIn("session", json.dumps(cards))

    def test_related_tools_and_private_text(self):
        entries = [
            (120, "A", "hi"),
            (227, "B", "a private project"),
            (240, "C", "Install Caffeine from https://private.invalid/a"),
        ]
        _, cards = collect(local(entries))
        self.assertEqual(len(cards), 1)
        self.assertIn("3 AI tools in 2m", cards[0]["caption"])
        self.assertEqual(cards[0]["punchline"], "“Install Caffeine”")
        self.assertNotIn("private", json.dumps(cards))

    def test_timing_only(self):
        _, cards = collect(
            [
                ("A", START + 20, "Unknown"),
                ("B", START + 40, "Unknown"),
                ("C", START + 50, "Unknown"),
            ]
        )
        self.assertIn("30s", cards[0]["caption"])
        self.assertEqual(collect([("A", START + 400, "Unknown")])[1], [])

    def test_noise_and_boundaries(self):
        for message in [
            'I said "good night"',
            "install tools",
            "please do not install Caffeine",
            "run sleep_timer",
            "good night mode",
            "https://example.com/continue",
            "continue with private project",
        ]:
            self.assertEqual(phrase(message), ("", ""))
        self.assertFalse(
            collect(
                local([(1, "A", "Good night")]), dt.datetime(2026, 6, 1, 4, tzinfo=UTC)
            )[1]
        )
        _, cards = collect(
            local(
                [
                    (120, "A", "good night"),
                    (5000, "A", "a"),
                    (5100, "A", "b"),
                    (5300, "A", "c"),
                ]
            )
        )
        self.assertEqual(cards, [])

    def test_reversal(self):
        _, cards = collect(
            local(
                [
                    (300, "A", "It works!"),
                    (303, "B", "never mind"),
                    (420, "A", "Still broken"),
                ]
            )
        )
        self.assertEqual(cards[0]["kind"], "undo")
        self.assertIn("2m", cards[0]["caption"])

    def test_imported_messages(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "events.json"
            path.write_text(
                json.dumps(
                    [
                        {
                            "harness": "Agent",
                            "timestamp": START + 900 + i * 190,
                            "role": role,
                            "text": msg,
                        }
                        for i, (role, msg) in enumerate(
                            [
                                ("assistant", "good night"),
                                ("user", "One last thing, PRIVATE"),
                                ("user", "yes"),
                                ("user", "no"),
                                ("user", "yes"),
                            ]
                        )
                    ]
                )
            )
            rows, cards = collect(imported(path, stories=True))
            self.assertEqual(rows, collect(imported(path))[0])
            self.assertEqual([x["kind"] for x in cards], ["last"])
            self.assertNotIn("PRIVATE", json.dumps(cards))

    def test_cli_aggregate_only_and_export_privacy(self):
        import subprocess
        import sys

        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "events.csv"
            path.write_text(
                "timestamp,harness,role,text\n2026-02-01T00:01:01Z,DemoTool,user,Install Caffeine from secret.invalid/path\n"
            )
            reports = []
            for flags in ([], ["--no-moments"]):
                target = Path(tmp) / f"sample{len(flags)}.html"
                subprocess.run(
                    [
                        sys.executable,
                        str(Path(__file__).with_name("wrapped.py")),
                        "--import",
                        str(path),
                        "--tz",
                        "UTC",
                        "--year",
                        "2026",
                        "--out",
                        str(target),
                        *flags,
                    ],
                    check=True,
                    capture_output=True,
                )
                page = target.read_text()
                self.assertNotIn("secret.invalid", page)
                reports.append(
                    json.JSONDecoder().raw_decode(page.split("const data = ")[1])[0]
                )
            self.assertIn("Install Caffeine", reports[0]["moments"][0]["punchline"])
            self.assertEqual(reports[0]["rows"], reports[1]["rows"])
            self.assertEqual(reports[1]["moments"], [])
