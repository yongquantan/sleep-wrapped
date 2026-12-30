"""Generate a self-contained, offline recap of late-night AI inputs."""

import argparse
import datetime as dt
import hashlib
import json
import os
import random
import re
import sqlite3
import sys
from collections import Counter, defaultdict
from contextlib import closing
from itertools import chain
from pathlib import Path
from zoneinfo import ZoneInfo

from adapters import additional
from imports import imported, label
from moments import Input, find_moments, phrase
from vendor.recall import parse_iso_timestamp

HERE = Path(__file__).resolve().parent
DEMO = [
    ("Claude Code", "Unknown"),
    ("Codex", "Unknown"),
    ("Devin", "Unknown"),
    ("OpenCode", "OpenAI"),
    ("Pi", "Anthropic"),
    ("Pi", "Local"),
    ("Gemini CLI", "Unknown"),
]
AUTO = re.compile(
    r"""^(?:<(?:heartbeat|recommended_plugins|codex_internal_context|task-notification|codex_delegation|lead_handoff|system-reminder|artifact-content|local-command|command-name|teammate-message|subagent|agent_notification|turn_aborted|environment_context|permissions\b)|\[Request interrupted|This session is being continued|Another Claude session|The following is the Codex agent history|Automation:|# AGENTS.md instructions|You are (?:a |an )?(?:subagent|read-only|adversarial reviewer)|Continue exact (?:session|current))""",
    re.IGNORECASE,
)


def records(path):
    if not path.is_file():
        return
    with path.open("rb") as f:
        for line in f:
            try:
                obj = json.loads(line)
                if isinstance(obj, dict):
                    yield obj
            except (ValueError, UnicodeError):
                continue  # a live session may have an unfinished tail


def sql(path, query):
    if path.is_file():
        with closing(
            sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)
        ) as db:
            db.execute("PRAGMA query_only=ON")
            yield from db.execute(query)


def plain(parts):
    if isinstance(parts, str):
        return parts
    return " ".join(p.get("text") or "" for p in parts or [] if isinstance(p, dict))


def claude(home):
    root = home / ".claude"
    history = root / "history.jsonl"
    for r in records(history):
        yield r.get("timestamp"), r.get("sessionId"), r.get("display")
    for f in (root / "projects").glob("*/*.jsonl"):
        for r in records(f):
            if r.get("type") != "user" or any(
                r.get(k)
                for k in ("isMeta", "isSidechain", "toolUseResult", "isCompactSummary")
            ):
                continue
            if (
                r.get("entrypoint") in ("sdk-cli", "sdk-ts")
                or r.get("userType") == "external_agent"
            ):
                continue
            if history.is_file() and r.get("entrypoint") == "cli":
                continue
            yield (
                r.get("timestamp"),
                r.get("sessionId"),
                plain(r.get("message", {}).get("content")),
            )


def codex(home):
    root = home / ".codex"
    history = root / "thread_history_1.sqlite"
    if history.is_file():
        blocked = {
            s
            for s, src, kind in sql(
                root / "state_5.sqlite", "select id,source,thread_source from threads"
            )
            if src not in ("cli", "vscode")
            or kind not in (None, "user", "realtime_voice")
        }
        for t, s, raw in sql(
            history,
            """SELECT created_at_ms, thread_id, item_json
                FROM thread_items WHERE item_type='userMessage'""",
        ):
            if s not in blocked:
                yield t, s, plain(json.loads(raw).get("content"))
        return
    found = False
    for directory in ("sessions", "archived_sessions"):
        for f in (root / directory).rglob("*.jsonl"):
            sid = f.stem
            for r in records(f):
                p = r.get("payload") or {}
                if r.get("type") == "session_meta":
                    if p.get("source") not in (None, "vscode", "cli"):
                        break
                    sid = p.get("id", sid)
                if r.get("type") == "event_msg" and p.get("type") == "user_message":
                    found = True
                    yield r.get("timestamp"), sid, p.get("message")
    if not found:
        for r in records(root / "history.jsonl"):
            yield r.get("ts"), r.get("session_id"), r.get("text")


def devin(home):
    for directory in ("cli", "cli-next"):
        path = home / ".local/share/devin" / directory / "sessions.db"
        # Agent handoffs can have is_user_input too. Require a client ID.
        seen = set()
        for t, s, raw in sql(
            path,
            """SELECT created_at,session_id,chat_message
                FROM message_nodes WHERE substr(chat_message,1,140) LIKE '%"user"%'""",
        ):
            r = json.loads(raw)
            meta = r.get("metadata") or {}
            ext = meta.get("extensions") or {}
            key = ext.get("chisel/client-message-id")
            if (
                r.get("role") != "user"
                or not meta.get("is_user_input")
                or not key
                or "subagent/handoff" in ext
                or str(key) in seen
            ):
                continue
            seen.add(str(key))
            yield meta.get("created_at") or t, s, plain(r.get("content"))


def t3(home):
    names = {
        "claudeAgent": "Claude Code",
        "codex": "Codex",
        "acpRegistry_devin": "Devin",
        "acpRegistry_opencode": "OpenCode",
        "acpRegistry_pi": "Pi",
        "acpRegistry_gemini": "Gemini CLI",
    }
    for t, s, app, body in sql(
        home / ".t3/userdata/statev2.sqlite",
        """
        SELECT m.created_at, m.thread_id, json_extract(t.payload_json,'$.modelSelection.instanceId'),
               json_extract(m.payload_json,'$.text')
        FROM orchestration_v2_projection_messages m JOIN orchestration_v2_projection_threads t USING(thread_id)
        WHERE m.role='user' AND json_extract(m.payload_json,'$.createdBy')='user'
        AND coalesce(json_extract(t.payload_json,'$.lineage.relationshipToParent'),'')!='subagent'""",
    ):
        # T3 identifies an agent instance, not necessarily its model vendor.
        harness = names.get(app) or ("T3 · " + app if app else "T3 Code")
        yield harness, t, s, body


def local(home):
    readers = {
        "Claude Code": lambda: claude(home),
        "Codex": lambda: codex(home),
        "Devin": lambda: devin(home),
        "T3": lambda: t3(home),
        **additional(home, records, sql, plain),
    }
    for name, reader in readers.items():
        try:
            for row in reader():
                yield row if name == "T3" else (name, *row)
        except (
            OSError,
            sqlite3.Error,
            ValueError,
            TypeError,
            AttributeError,
            KeyError,
        ) as exc:
            print(f"{name} coverage incomplete ({type(exc).__name__})", file=sys.stderr)


def cleaned(rows, stories=False):
    seen = defaultdict(set)
    for app, time, sid, body, *vendor in rows:
        if not isinstance(body, str):
            continue
        body = body.split("## My request for Codex:")[-1].strip()
        if not body or AUTO.match(body):
            continue
        stamp = parse_iso_timestamp(time)
        if not stamp:
            continue
        sec = int(stamp / 1000 if stamp > 10**11 else stamp)
        key = app, hashlib.sha256(body.encode()).digest()
        if any(abs(sec - prev) <= 5 for prev in seen[key]):
            continue
        seen[key].add(sec)
        try:
            event = label(app), sec, label(vendor[0] if vendor else None, "Unknown")
            yield (*event, phrase(body)) if stories else event
        except ValueError:
            print("Skipped invalid local display name", file=sys.stderr)


def recall_count(home, year, zone):
    """Read the existing Recall FTS index without building or updating it."""
    path = home / ".recall.db"
    if not path.is_file():
        return None
    query = """SELECT DISTINCT s.session_id, s.timestamp
               FROM messages m JOIN sessions s USING(session_id)
               WHERE messages MATCH '"go to sleep" OR "going to bed" OR "gonna sleep"'
               AND m.role='user' AND length(m.text)<900 AND ltrim(m.text) NOT LIKE '<%'"""
    try:
        return sum(
            1
            for _, t in sql(path, query)
            if t and dt.datetime.fromtimestamp(t / 1000, zone).year == year
        )
    except (sqlite3.Error, ValueError, TypeError, OSError):
        print("Recall index unavailable. Skipping phrase count.", file=sys.stderr)
        return None


def demo(year, zone):
    rng = random.Random(42)
    for i in range(350):
        day = dt.datetime(year, 1, 1, 12, tzinfo=zone) + dt.timedelta(days=i)
        for _ in range(rng.randrange(10)):
            when = day + dt.timedelta(
                minutes=rng.randrange(rng.choice([660, 720, 810, 1080]))
            )
            app, provider = rng.choice(DEMO)
            yield app, int(when.timestamp()), provider

    # Invented late-night exchanges only, after the random part of the demo.
    start = dt.datetime(year, 12, 22, 0, 7, tzinfo=zone)
    for i in range(38):
        message = "I'm going to bed" if not i else "continue" if 11 <= i < 16 else ""
        yield (
            DEMO[(i // 7) % 3][0],
            int(start.timestamp()) + i * 80,
            "Unknown",
            phrase(message),
        )
    for i in range(14):
        yield (
            "Pi",
            int(start.timestamp()) + 86400 + i * 180,
            "Local",
            phrase("Quick question" if not i else ""),
        )


def aggregate(events, year, zone, now, stories=None):
    # Name a night by the date of its evening. Finish every window at 06:00.
    counts = Counter()
    for app, sec, provider, *flags in events:
        when = dt.datetime.fromtimestamp(sec, zone)
        day = (when - dt.timedelta(hours=6)).date()
        if day.year != year or day >= (now - dt.timedelta(hours=6)).date():
            continue
        if stories is not None and (when.hour >= 21 or when.hour < 6):
            kind, words = flags[0] if flags else ("", "")
            stories[day].append(Input(sec, app, kind, words))
        counts[day.isoformat(), when.hour, app, provider] += 1
    return [[*k, v] for k, v in sorted(counts.items())]


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--year", type=int, default=dt.date.today().year)
    p.add_argument("--tz", required=True, help="IANA zone, e.g. Asia/Singapore")
    p.add_argument("--out", type=Path, default=Path("sleep-wrapped.html"))
    p.add_argument(
        "--no-moments", action="store_true", help="omit stories and phrase matching"
    )
    p.add_argument("--demo", action="store_true", help="synthetic example only")
    p.add_argument(
        "--local", action="store_true", help="read known local history paths"
    )
    p.add_argument(
        "--import",
        "--csv",
        "--extra",
        dest="files",
        type=Path,
        action="append",
        default=[],
        help="CSV, JSON or JSONL user events. Repeat for multiple files",
    )
    p.add_argument(
        "--harness", help="default tool name for imported rows without a label"
    )
    p.add_argument("--provider", help="default provider for imported rows without one")
    p.add_argument(
        "--fields",
        type=json.loads,
        help="JSON mapping of timestamp, role and optional "
        "harness/provider/event_id to export keys (supports nested keys)",
    )
    p.add_argument(
        "--user-value", default="user", help="exact human role in --fields mode"
    )
    args = p.parse_args()
    stories = None if args.no_moments else defaultdict(list)
    if args.fields is not None:
        valid = {"timestamp", "role", "harness", "provider", "event_id", "text"}
        if (
            not args.files
            or not isinstance(args.fields, dict)
            or not {"timestamp", "role"} <= args.fields.keys() <= valid
            or not all(isinstance(k, str) and k for k in args.fields.values())
        ):
            p.error("--fields needs an import and timestamp and role keys")
    elif args.user_value != "user":
        p.error("--user-value requires --fields")
    if args.demo and (args.files or args.local):
        p.error("Demo cannot be mixed with personal history")
    if not (args.demo or args.files or args.local):
        p.error("Choose --demo, --local or --import FILE")
    if args.out.suffix.lower() != ".html" or args.out.exists():
        p.error("Choose a new .html file")
    try:
        zone = ZoneInfo(args.tz)
    except (KeyError, ValueError):
        p.error("Use an installed IANA timezone, e.g. Europe/London or UTC")
    now = dt.datetime.now(zone)
    if args.demo:
        events = demo(args.year, zone)
        now = dt.datetime(args.year + 1, 1, 1, 6, tzinfo=zone)
        mode = "Demo"
    else:
        seen = set()
        sources = (
            [cleaned(local(Path.home()), stories is not None)] if args.local else []
        )
        sources.extend(
            imported(
                f,
                args.harness,
                args.provider,
                seen,
                args.fields,
                args.user_value,
                stories is not None,
            )
            for f in args.files
        )
        events = chain.from_iterable(sources)
        mode = ("Local + import" if args.local else "Import") if args.files else "Local"
    try:
        rows = aggregate(events, args.year, zone, now, stories)
    except (ValueError, OSError, OverflowError) as exc:
        p.error(str(exc))
    if not rows:
        p.error(
            "No inputs on completed dates. Check year, source and timezone. "
            "For another tool use --import with timestamp,harness,provider rows."
        )
    data = {
        "recall": recall_count(Path.home(), args.year, zone)
        if args.local and stories is not None
        else None,
        "moments": find_moments(stories, zone) if stories else [],
        "year": args.year,
        "zone": zone.key,
        "mode": mode,
        "rows": rows,
    }
    page = (HERE / "template.htm").read_text(encoding="utf-8")
    with open(
        args.out,
        "x",
        encoding="utf-8",
        opener=lambda path, flags: os.open(path, flags, 0o600),
    ) as f:
        f.write(page.replace("__DATA__", json.dumps(data).replace("<", r"\u003c")))
    print(len({r[2] for r in rows}), "harnesses,", sum(r[4] for r in rows), "inputs")
    print(
        args.out,
        len({r[0] for r in rows}),
        "active dates,",
        len({r[0] for r in rows if r[1] < 6}),
        "with midnight–06:00 activity",
    )


if __name__ == "__main__":
    main()
