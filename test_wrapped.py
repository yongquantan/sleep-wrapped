import datetime as dt
import json
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from zoneinfo import ZoneInfo

import wrapped as w


class WrappedTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name)
        self.zone = ZoneInfo("Asia/Singapore")

    def test_boundaries(self):
        now = dt.datetime(2027, 1, 2, 5, tzinfo=self.zone)
        events = [
            ("Claude", int(dt.datetime.fromisoformat(t).timestamp()), "Unknown")
            for t in (
                "2026-12-31T16:00:00Z",
                "2026-12-31T21:59:59Z",
                "2026-12-31T22:00:00Z",
                "2027-01-01T20:00:00Z",
            )
        ]
        self.assertEqual(
            w.aggregate(events, 2026, self.zone, now),
            [
                ["2026-12-31", 0, "Claude", "Unknown", 1],
                ["2026-12-31", 5, "Claude", "Unknown", 1],
            ],
        )
        self.assertEqual(w.aggregate(events, 2027, self.zone, now), [])

    def test_filters(self):
        rows = [
            ("Claude", 1800000000 + i, "s", text)
            for i, text in enumerate(
                [
                    "please check",
                    "please check",
                    "<heartbeat> wake",
                    "<task-notification>",
                    "The following is the Codex agent history added since",
                    "<lead_handoff>",
                    "please check",
                ]
            )
        ]
        self.assertEqual(len(list(w.cleaned(rows))), 2)

    def test_devin_copies(self):
        path = self.home / ".local/share/devin/cli/sessions.db"
        path.parent.mkdir(parents=True)
        with sqlite3.connect(path) as db:
            db.execute("create table message_nodes(created_at,session_id,chat_message)")
            for ext in [{"chisel/client-message-id": 1}] * 2 + [
                {"subagent/handoff": 1}
            ]:
                msg = {
                    "role": "user",
                    "content": "hi",
                    "metadata": {"is_user_input": True, "extensions": ext},
                }
                db.execute(
                    "insert into message_nodes values (1,2,?)", (json.dumps(msg),)
                )
        db.close()
        self.assertEqual(len(list(w.devin(self.home))), 1)

    def test_codex_sources(self):
        root = self.home / ".codex"
        root.mkdir()
        with sqlite3.connect(root / "state_5.sqlite") as state:
            state.execute("create table threads(id,source,thread_source)")
            state.executemany(
                "insert into threads values(?,?,?)",
                [(1, "vscode", "user"), (2, "vscode", "subagent"), (3, "exec", None)],
            )
        state.close()
        with sqlite3.connect(root / "thread_history_1.sqlite") as db:
            db.execute(
                "create table thread_items(created_at_ms,thread_id,item_json,item_type)"
            )
            for i in range(1, 4):
                db.execute(
                    "insert into thread_items values (1,?,?,'userMessage')",
                    (i, json.dumps({"content": [{"text": "hello"}]})),
                )
        db.close()
        self.assertEqual(list(w.codex(self.home)), [(1, 1, "hello")])

    def test_prompt_privacy_and_no_overwrite(self):
        path = self.home / ".claude/history.jsonl"
        path.parent.mkdir()
        path.write_text(
            json.dumps(
                {
                    "timestamp": 1735732800000,
                    "sessionId": "secret-session",
                    "display": "private-prompt</script>",
                }
            )
            + "\n{"
        )
        target = self.home / "report.html"
        cmd = [
            sys.executable,
            str(w.HERE / "wrapped.py"),
            "--local",
            "--year",
            "2025",
            "--tz",
            "UTC",
            "--out",
            str(target),
        ]
        import os

        env = dict(os.environ, HOME=str(self.home), USERPROFILE=str(self.home))
        subprocess.run(cmd, check=True, env=env, capture_output=True)
        page = target.read_text()
        self.assertNotIn("private-prompt", page)
        self.assertNotIn("secret-session", page)
        self.assertIn("2025-01-01", page)
        self.assertNotEqual(
            subprocess.run(cmd, check=False, env=env, capture_output=True).returncode, 0
        )

    def test_recall(self):
        with sqlite3.connect(self.home / ".recall.db") as db:
            db.execute("create table sessions(session_id,timestamp)")
            db.execute("create virtual table messages using fts5(session_id,role,text)")
            db.execute("insert into sessions values ('a',1735732800000)")
            for role in ("assistant", "user", "user"):
                db.execute("insert into messages values ('a',?,'go to sleep')", (role,))
        db.close()
        self.assertEqual(w.recall_count(self.home, 2025, self.zone), 1)

    def test_csv_tz(self):
        p = self.home / "events.csv"
        p.write_text("timestamp,app\n2026-01-02T00:01:00,Claude\n")
        with self.assertRaises(ValueError):
            list(w.imported(p))


if __name__ == "__main__":
    unittest.main()
