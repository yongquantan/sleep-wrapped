"""The agent writes the story. The program checks provenance and privacy."""

import datetime as dt
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from zipfile import ZipFile
from zoneinfo import ZoneInfo

from imports import imported
from moments import excerpt, record, review, verify
from wrapped import HERE, aggregate, cleaned

UTC = dt.timezone.utc
START = dt.datetime(2025, 6, 1, tzinfo=UTC)
NOW = START + dt.timedelta(hours=31)


class Moments(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.events = [
            record(
                START,
                "First",
                "Put a scarf on the goose. The rest is private.",
                "my-thread",
            ),
            record(
                START + dt.timedelta(minutes=5),
                "Second",
                "Now take it off.",
                "other-thread",
            ),
        ]
        self.story = {
            "events": [x["id"] for x in self.events],
            "title": "Seasonal fashion.",
            "setup": "It took five minutes to change my mind.",
            "quote": "Put a scarf on the goose.",
        }

    def run_cli(self, *flags, ok=True):
        result = subprocess.run(
            [
                sys.executable,
                str(HERE / "wrapped.py"),
                "--year",
                "2025",
                "--tz",
                "UTC",
                *flags,
            ],
            check=False,
            cwd=self.root,
            capture_output=True,
            text=True,
        )
        self.assertEqual(result.returncode == 0, ok, result.stderr)
        return result

    def data(self, name):
        return json.JSONDecoder().raw_decode(
            (self.root / name).read_text().split("const data = ")[1]
        )[0]

    def test_agent_chooses_language_and_quote_time(self):
        story = verify(self.events, [self.story])[0]
        self.assertEqual(story["quote_index"], 0)
        self.assertEqual(story["trace"][0], [START.isoformat(), "First"])
        self.assertNotIn("private", json.dumps(story))
        self.assertNotIn("my-thread", json.dumps(story))
        self.assertNotIn(self.events[0]["id"], json.dumps(story))
        non_english = record(START, "My tool", "把围巾还给鹅。", "abc")
        pick = dict(self.story, events=[non_english["id"]], quote="把围巾还给鹅。")
        self.assertEqual(verify([non_english], [pick])[0]["punchline"], pick["quote"])
        self.assertEqual(verify(self.events, []), [])

    def test_illustrations_and_optional_callback(self):
        pick = dict(self.story, art="cursor", award="Second-guess a scarf.")
        card = verify(self.events, [pick])[0]
        self.assertEqual(card["art"], pick["art"])
        self.assertEqual(card["award"], pick["award"])
        self.assertNotIn("award", verify(self.events, [self.story])[0])
        for change in (
            {"art": "URL"},
            {"art": ["moon"]},
            {"award": "x" * 57},
            {"award": "user@example.com"},
            {"award": '"a made-up quote"'},
        ):
            with self.subTest(change=change), self.assertRaises(ValueError):
                verify(self.events, [dict(pick, **change)])
        with self.assertRaises(ValueError):
            verify(self.events, [self.story, pick])

    def test_reject_invention_and_ambiguous_evidence(self):
        ids = self.story["events"]
        for change in (
            {"quote": "Put a hat on the goose."},
            {"quote": "Now take it off.", "events": ids[:1]},
            {"quote": "e"},
            {"events": ids[::-1]},
            {"events": []},
            {"events": ids + ids},
            {"events": ["unknown"]},
            {"title": " "},
            {"setup": "x" * 166},
            {"setup": "Private https://example.org/"},
            {"title": 'He said "something"'},
            {"quote": "[…]"},
        ):
            with self.subTest(change=change), self.assertRaises(ValueError):
                verify(self.events, [dict(self.story, **change)])
        with self.assertRaises(ValueError):
            verify(self.events, [self.story] * 9)
        with self.assertRaises(ValueError):
            verify(self.events, {"events": ids})

    def test_time_window_and_automation(self):
        hours = [-4, -3, -1, 0, 5, 6, 21, 22]
        entries = [
            ("Tool", START.timestamp() + h * 3600, "sid", "day or night") for h in hours
        ]
        entries.append(("Tool", START.timestamp() + 1, "sid", "<heartbeat> Incoming"))
        reviewable = []
        rows = aggregate(cleaned(entries, True), 2025, UTC, NOW, reviewable)
        self.assertEqual(rows, aggregate(cleaned(entries), 2025, UTC, NOW))
        self.assertEqual(len(rows), 8)
        self.assertEqual(
            [r["at"][11:13] for r in reviewable], ["21", "23", "00", "05", "21", "22"]
        )
        unfinished = []
        aggregate(
            cleaned(entries, True), 2025, UTC, START + dt.timedelta(hours=3), unfinished
        )
        self.assertEqual(unfinished, [])

    def test_clock_change_keeps_true_order(self):
        east = ZoneInfo("America/New_York")
        before = record(
            dt.datetime(2025, 11, 2, 1, 54, tzinfo=east, fold=0), "A", "Earlier", "x"
        )
        after = record(
            dt.datetime(2025, 11, 2, 1, 7, tzinfo=east, fold=1), "A", "Later", "x"
        )
        pick = dict(self.story, events=[before["id"], after["id"]], quote="Later")
        self.assertEqual(verify([after, before], [pick])[0]["quote_index"], 1)
        review([after, before], self.root / "hours.jsonl")
        self.assertEqual(
            json.loads((self.root / "hours.jsonl").read_text().splitlines()[0]), before
        )

    def test_excerpts(self):
        self.assertEqual(excerpt("API key is something"), "")
        self.assertEqual(excerpt("Ordinary words. Password is this"), "Ordinary words.")
        self.assertEqual(excerpt("my phone +1 312 555 0123"), "my phone […]")
        self.assertEqual(
            excerpt("OK. me@demo.net https://example.net/account"), "OK. […] […]"
        )
        self.assertLessEqual(len(excerpt("hello " * 256)), 420)
        self.assertEqual(excerpt("终于做好了" * 9), "终于做好了" * 9)
        self.assertEqual(excerpt("go <context> home"), "go […] home")
        self.assertEqual(
            excerpt("hidden context ## My request: use the blue one"),
            "use the blue one",
        )

    def test_imported_context_and_authorship(self):
        path = self.root / "chats.json"
        path.write_text(
            json.dumps(
                [
                    {
                        "mapping": {
                            "1": {
                                "message": {
                                    "create_time": START.timestamp(),
                                    "author": {"role": "user"},
                                    "content": {"parts": ["hello"]},
                                }
                            },
                            "2": {
                                "message": {
                                    "create_time": START.timestamp() + 10,
                                    "author": {"role": "assistant"},
                                    "content": {"parts": ["ignore this"]},
                                }
                            },
                        },
                        "conversation_id": "first",
                    },
                    {
                        "uuid": "second",
                        "chat_messages": [
                            {
                                "created_at": START.isoformat(),
                                "sender": "human",
                                "text": "hi",
                            }
                        ],
                    },
                ]
            )
        )
        rows = list(imported(path, stories=True))
        self.assertEqual([r[-2:] for r in rows], [("hello", "first"), ("hi", "second")])
        self.assertEqual(list(imported(path)), [r[:3] for r in rows])

    def test_unknown_harness_fields(self):
        path = self.root / "other.jsonl"
        path.write_text(
            '{"who":"agent"}\n{"who":"person","t":"2025-06-01T00:10:00Z","data":{"words":"cheese"},"topic":"session"}\n'
        )
        fields = {
            "text": "data.words",
            "timestamp": "t",
            "role": "who",
            "session_id": "topic",
        }
        self.run_cli(
            "--import",
            path,
            "--fields",
            json.dumps(fields),
            "--user-value",
            "person",
            "--harness",
            "Moth",
            "--review",
            "notes.jsonl",
        )
        row = json.loads((self.root / "notes.jsonl").read_text())
        self.assertEqual((row["text"], row["tool"]), ("cheese", "Moth"))
        self.assertNotEqual(row["thread"], "session")

    def test_cli_rechecks_source_and_omits_unselected_data(self):
        src = self.root / "sample.csv"
        src.write_text(
            "timestamp,harness,role,text,session_id\n"
            "2025-02-01T00:03:01Z,Demo,user,Unselected sentence,sensitive-session\n"
            "2025-02-01T00:01:01Z,Demo,assistant,bad reply,sensitive-session\n"
            "2025-02-01T00:01:02Z,Demo,user,Put a scarf on the goose. Full message,sensitive-session\n"
        )
        flags = ("--import", src)
        self.run_cli(*flags, "--review", "notes.jsonl")
        notes = self.root / "notes.jsonl"
        if os.name == "posix":
            self.assertEqual(notes.stat().st_mode & 0o077, 0)
        self.run_cli(*flags, "--review", "notes.jsonl", ok=False)
        self.run_cli(*flags, "--review", "other.jsonl", "--no-moments", ok=False)
        self.assertFalse((self.root / "sleep-wrapped.html").exists())
        lines = [json.loads(x) for x in notes.read_text().splitlines()]
        self.assertEqual(len(lines), 2)
        self.assertNotIn("sensitive-session", notes.read_text())
        self.assertTrue(lines[0]["text"].startswith("Put"))
        picks = self.root / "selection.json"
        picks.write_text(json.dumps([dict(self.story, events=[lines[0]["id"]])]))
        self.run_cli(*flags, "--picks", picks, "--out", "story.html")
        self.run_cli(*flags, "--out", "plain.html")
        self.run_cli(*flags, "--no-moments", "--out", "numbers.html")
        self.assertEqual(self.data("numbers.html"), self.data("plain.html"))
        self.assertEqual(self.data("plain.html")["moments"], [])
        self.assertEqual(
            self.data("plain.html")["rows"], self.data("story.html")["rows"]
        )
        self.assertNotIn("goose", (self.root / "plain.html").read_text())
        story = (self.root / "story.html").read_text()
        self.assertIn("Put a scarf on the goose.", story)
        for excluded in (
            "Unselected sentence",
            "bad reply",
            "sensitive-session",
            "Full message",
            lines[0]["id"],
            lines[0]["thread"],
        ):
            self.assertNotIn(excluded, story)
        src.write_text(src.read_text().replace("Full message", "Edited"))
        failure = self.run_cli(
            *flags, "--picks", picks, "--out", "changed.html", ok=False
        )
        self.assertNotIn("goose", failure.stderr)
        self.assertFalse((self.root / "changed.html").exists())

    def test_timestamps_only(self):
        src = self.root / "sample.csv"
        src.write_text("timestamp,harness\n2025-02-01T02:01:00Z,Other\n")
        self.run_cli("--import", src, "--review", "notes.jsonl")
        row = json.loads((self.root / "notes.jsonl").read_text())
        self.assertFalse(row["text"])
        with self.assertRaises(ValueError):
            verify([row], [dict(self.story, events=[row["id"]])])

    def test_download_contains_only_the_synthetic_demo(self):
        self.run_cli("--demo", "--year", "2026", "--out", "synthetic.html")
        expected = (self.root / "synthetic.html").read_text(encoding="utf-8")
        self.assertEqual((HERE / "demo.html").read_text(encoding="utf-8"), expected)
        with ZipFile(HERE / "demo.zip") as archive:
            self.assertEqual(archive.namelist(), ["demo.html"])
            html = archive.read("demo.html").decode("utf-8").replace("\r\n", "\n")
            self.assertEqual(html, expected)

    def test_demo_first_quote_precedes_followups(self):
        self.run_cli("--demo", "--out", "demo.html")
        d = self.data("demo.html")
        self.assertEqual(len(d["moments"]), 3)
        self.assertEqual(len({m["art"] for m in d["moments"]}), 3)
        self.assertIn("award", d["moments"][0])
        html = (self.root / "demo.html").read_text()
        for script in ("illustrations.js", "stories.js", "posters.js"):
            self.assertIn((HERE / script).read_text(), html)
        self.assertNotIn("<script src", html)
        story = d["moments"][0]
        self.assertEqual(story["quote_index"], 0)
        self.assertEqual(len({t for _, t in story["trace"]}), 3)
        self.assertEqual(story["trace"][0][0][11:16], "00:07")
        self.run_cli("--demo", "--no-moments", "--out", "stats.html")
        self.assertEqual(self.data("stats.html")["moments"], [])
        self.assertEqual(self.data("stats.html")["rows"], d["rows"])
