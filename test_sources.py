"""Only synthetic fixtures. No home-directory reads."""

import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

import wrapped as w


class Sources(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)

    def file(self, name, body):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(body, encoding="utf-8")
        return path

    def database(self, name):
        db = sqlite3.connect(self.file(name, ""))
        self.addCleanup(db.close)
        return db

    def test_any_label_and_both_clocks(self):
        p = self.file(
            "fixture.csv",
            "timestamp,app,provider\n"
            '2026-01-02T01:15:00+08:00,"Some, Agent",新服务\n'
            "1767287700000,All,\n",
        )
        self.assertEqual(
            list(w.imported(p)),
            [("Some, Agent", 1767287700, "新服务"), ("All", 1767287700, "Unknown")],
        )

    def test_flat_messages_without_role_fail_closed(self):
        p = self.file("messages.json", '[{"content":"hello","timestamp":1700000000}]')
        with self.assertRaises(ValueError):
            list(w.imported(p, "Anything"))

    def test_transcript_and_duplicate_export(self):
        path = self.file(
            "fixture.jsonl",
            "\n".join(
                json.dumps(
                    {
                        "timestamp": 1767287700,
                        "role": role,
                        "event_id": index,
                        "automated": index == 2,
                        "content": "sensitive content",
                    }
                )
                for index, role in enumerate(["user", "assistant", "user", "tool"])
            ),
        )
        seen = set()
        self.assertEqual(
            list(w.imported(path, "My agent", "Local", seen)),
            [("My agent", 1767287700, "Local")],
        )
        self.assertEqual(list(w.imported(path, "My agent", "Local", seen)), [])

    def test_export_shapes(self):
        path = self.file(
            "fixture.json",
            json.dumps(
                [
                    {
                        "mapping": {
                            str(i): {
                                "message": {
                                    "author": {"role": role},
                                    "create_time": 1767287700,
                                    "metadata": {
                                        "is_visually_hidden_from_conversation": i == 2
                                    },
                                }
                            }
                            for i, role in enumerate(["user", "assistant", "user"])
                        }
                    },
                    {
                        "chat_messages": [
                            {"sender": s, "created_at": "2026-01-01T17:15:00Z"}
                            for s in ("assistant", "human")
                        ]
                    },
                    {
                        "app": "Other",
                        "messages": [
                            {"role": "user", "timestamp": 1767287700},
                            {"role": "assistant", "timestamp": 1767287701},
                        ],
                    },
                ]
            ),
        )
        self.assertEqual(
            [r[0] for r in w.imported(path)], ["ChatGPT", "Claude.ai", "Other"]
        )

    def test_generic_t3(self):
        db = self.database(".t3/userdata/statev2.sqlite")
        with db:
            db.execute(
                "CREATE TABLE orchestration_v2_projection_threads(thread_id,payload_json)"
            )
            db.execute(
                "CREATE TABLE orchestration_v2_projection_messages(thread_id,payload_json,role,created_at)"
            )
            for i in range(3):
                db.execute(
                    "INSERT INTO orchestration_v2_projection_threads VALUES (?,?)",
                    (
                        i,
                        json.dumps(
                            {
                                "modelSelection": {"instanceId": "future-tool"},
                                "lineage": {
                                    "relationshipToParent": "subagent"
                                    if i == 2
                                    else None
                                },
                            }
                        ),
                    ),
                )
                db.execute(
                    "INSERT INTO orchestration_v2_projection_messages VALUES (?,?,?,?)",
                    (
                        i,
                        json.dumps(
                            {
                                "text": "hello",
                                "createdBy": "agent" if i == 1 else "user",
                            }
                        ),
                        "user",
                        1767287700 + i * 100,
                    ),
                )
        self.assertEqual(
            list(w.cleaned(w.local(self.root))),
            [("T3 · future-tool", 1767287700, "Unknown")],
        )

    def test_local_adapters(self):
        ts = 1767287700000
        self.file(
            ".local/share/amp/threads/a.json",
            json.dumps(
                {
                    "messages": [
                        {
                            "role": "user",
                            "meta": {"sentAt": ts},
                            "content": [{"text": "ok"}],
                        },
                        {"role": "user", "content": [{"text": "no timestamp"}]},
                    ]
                }
            ),
        )
        self.file(
            ".pi/agent/sessions/a/s.jsonl",
            "\n".join(
                map(
                    json.dumps,
                    [
                        {"type": "model_change", "provider": "local"},
                        {
                            "type": "message",
                            "timestamp": ts,
                            "message": {"role": "user", "content": "hi"},
                        },
                        {
                            "type": "message",
                            "timestamp": ts,
                            "message": {"role": "toolResult", "content": "no"},
                        },
                    ],
                )
            ),
        )
        self.file(
            ".copilot/session-state/a/events.jsonl",
            json.dumps(
                {"type": "user.message", "timestamp": ts, "data": {"content": "hi"}}
            ),
        )
        self.file(
            ".gemini/tmp/a/chats/session-01.json",
            json.dumps(
                {
                    "messages": [
                        {"type": "user", "timestamp": ts, "content": "hi"},
                        {"type": "gemini", "timestamp": ts, "content": "ignored"},
                    ]
                }
            ),
        )
        db = self.database(".config/Cursor/User/globalStorage/state.vscdb")
        with db:
            db.execute("create table cursorDiskKV(key, value)")
            for kind in (1, 2):
                db.execute(
                    "insert into cursorDiskKV values (?,?)",
                    (
                        "bubbleId:" + str(kind),
                        json.dumps({"type": kind, "createdAt": ts, "text": "hello"}),
                    ),
                )
        db = self.database(".local/share/opencode/opencode.db")
        with db:
            db.execute("create table session(id, parent_id)")
            db.execute("create table message(id, session_id, time_created, data)")
            db.execute("create table part(message_id, data)")
            for i in range(3):
                db.execute(
                    "insert into session values (?,?)", (i, 0 if i == 1 else None)
                )
                db.execute(
                    "insert into message values (?,?,?,?)",
                    (
                        i,
                        i,
                        ts,
                        json.dumps(
                            {"role": "user", "model": {"providerID": "gateway"}}
                        ),
                    ),
                )
                db.execute(
                    "insert into part values (?,?)",
                    (
                        i,
                        json.dumps(
                            {
                                "text": "hi " + str(i),
                                "type": "text",
                                "synthetic": i == 2,
                            }
                        ),
                    ),
                )
        events = list(w.cleaned(w.local(self.root)))
        self.assertEqual(len(events), 6)
        self.assertEqual(
            {a for a, t, v in events},
            {"Amp", "Pi", "Copilot CLI", "Gemini CLI", "Cursor", "OpenCode"},
        )
        self.assertIn(("OpenCode", 1767287700, "gateway"), events)
        self.assertIn(("Pi", 1767287700, "local"), events)

    def test_unfamiliar_log(self):
        path = self.file(
            "new.ndjson",
            "\n".join(
                json.dumps(
                    {"at": 1767287700, "actor": {"kind": kind}, "engine": "other"}
                )
                for kind in ("person", "system", "agent")
            ),
        )
        result = list(
            w.imported(
                path,
                "New Tool",
                fields={"timestamp": "at", "role": "actor.kind", "provider": "engine"},
                user_value="person",
            )
        )
        self.assertEqual(result, [("New Tool", 1767287700, "other")])
