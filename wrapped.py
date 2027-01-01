"""Generate a self-contained, offline recap of late-night AI inputs."""

import argparse
import base64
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

import logos
import video
from adapters import additional
from imports import imported, label
from moments import demo_picks, record, review, verify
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
            yield (*event, body, sid) if stories else event
        except ValueError:
            print("Skipped invalid local display name", file=sys.stderr)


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

    start = dt.datetime(year, 12, 22, 0, 7, tzinfo=zone)
    for i in range(38):
        yield (
            DEMO[(i // 7) % 3][0],
            int(start.timestamp()) + i * 80,
            "Unknown",
            ("I'm going to bed" if not i else "One more thing"),
            "demo1",
        )
    for i in range(14):
        yield (
            "Pi",
            int(start.timestamp()) + 86400 + i * 500,
            "Local",
            (
                "Make this button smaller"
                if not i
                else "What if we just remove the button?"
                if i == 13
                else "Try again"
            ),
            "demo2",
        )
    for i, body in enumerate(
        ["Which is best?", "Do you agree?", "Can you break the tie?"]
    ):
        yield (
            DEMO[i][0],
            int(start.timestamp()) + 172800 + i * 45,
            "Unknown",
            body,
            "demo3",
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
            body, sid = flags if flags else ("", None)
            stories.append(record(when, app, body, sid))
        counts[day.isoformat(), when.hour, app, provider] += 1
    return [[*k, v] for k, v in sorted(counts.items())]


def build_html(data):
    """Everything needed to read, preview and export is in the one file."""
    page = (HERE / "template.htm").read_text(encoding="utf-8")
    # Inline the player before inserting JSON. User text must never be templated.
    for asset in (
        "studio.css",
        "illustrations.js",
        "logos.js",
        "charts.js",
        "stories.js",
        "posters.js",
        "film.js",
        "mp4.js",
        "studio.js",
    ):
        page = page.replace(
            f"/* {asset} */", (HERE / asset).read_text(encoding="utf-8")
        )
    track = HERE / video.soundtrack(data["rows"])
    try:
        score = base64.b64encode(track.read_bytes()).decode("ascii")
    except FileNotFoundError:
        # Some agents can retrieve source files but skip binary assets.
        print("No bundled soundtrack found. The recap and video will be silent.", file=sys.stderr)
        score = ""
    page = page.replace("__SCORE__", score)
    assets = logos.bundle(data)
    page = page.replace("__LOGOS__", json.dumps(assets, separators=(",", ":")))
    licenses = []
    if assets.keys() - {"amp", "devin", "t3", "insomnia"}:
        licenses.append("LICENSE-LobeHub")
    if "t3" in assets:
        licenses.append("LICENSE-T3")
    if "insomnia" in assets:
        licenses.append("LICENSE-Insomnia")
    notices = "\n".join(
        (logos.DIRECTORY / name).read_text(encoding="utf-8") for name in licenses
    )
    page = page.replace("__ICON_NOTICES__", notices)
    return page.replace(
        "__DATA__", json.dumps(data, allow_nan=False).replace("<", r"\u003c")
    )


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--year", type=int, default=2026, help="Recap year (default 2026)")
    p.add_argument("--tz", required=True, help="IANA zone, e.g. Asia/Singapore")
    p.add_argument("--out", type=Path, default=Path("sleep-wrapped.html"))
    p.add_argument(
        "--no-moments", action="store_true", help="generate aggregate statistics only"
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
        "harness/provider/event_id/session_id/text to export keys (supports nested keys)",
    )
    p.add_argument(
        "--user-value", default="user", help="exact human role in --fields mode"
    )
    editor = p.add_mutually_exclusive_group()
    editor.add_argument(
        "--review",
        type=Path,
        help="write a private JSONL of late input excerpts for the running agent",
    )
    editor.add_argument(
        "--picks",
        type=Path,
        help="verify the agent's stories against the original input records",
    )
    p.add_argument(
        "--video", type=Path, help="also render a new MP4 from the same recap"
    )
    video.add_options(p)
    args = p.parse_args()
    if args.video:
        if args.review:
            p.error("Use --video when rendering the recap, after --review")
        try:
            video.check_target(args.video)
        except ValueError as exc:
            p.error(str(exc))
    elif video.has_options(args):
        p.error("Add --video FILE.mp4 to use video options")
    if (args.review or args.picks) and (args.no_moments or args.demo):
        p.error("Use --review or --picks with personal sources only")
    need_text = args.review or args.picks or (args.demo and not args.no_moments)
    stories = [] if need_text else None
    if not 1 <= args.year <= 9998:
        p.error("Year must be between 1 and 9998")
    if args.fields is not None:
        valid = {
            "timestamp",
            "role",
            "harness",
            "provider",
            "event_id",
            "session_id",
            "text",
        }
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
    if not args.review and (args.out.suffix.lower() != ".html" or args.out.exists()):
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
    try:
        if args.review:
            review(stories, args.review)
            print(len(stories), "private records for editorial review")
            return
        picks = []
        if args.picks:
            picks = json.loads(args.picks.read_text(encoding="utf-8"))
        elif args.demo and stories:
            picks = demo_picks(stories)
        cards = verify(stories or [], picks)
    except (ValueError, OSError) as exc:
        p.error(str(exc))
    data = {
        "moments": cards,
        "year": args.year,
        "zone": zone.key,
        "mode": mode,
        "rows": rows,
    }
    try:
        options = video.settings(args, data) if args.video else None
    except ValueError as exc:
        p.error(str(exc))
    if options and video.has_options(args):
        data["video"] = options
    page = build_html(data)
    with open(
        args.out,
        "x",
        encoding="utf-8",
        opener=lambda path, flags: os.open(path, flags, 0o600),
    ) as f:
        f.write(page)
    apps = len({r[2] for r in rows})
    dates = len({r[0] for r in rows})
    total = sum(r[4] for r in rows)
    print(
        apps,
        "harness," if apps == 1 else "harnesses,",
        total,
        "input" if total == 1 else "inputs",
    )
    print(
        args.out,
        dates,
        "active date," if dates == 1 else "active dates,",
        video.late_nights(rows),
        "with midnight–06:00 activity",
    )

    if args.video:
        try:
            video.export(page, args.video, options, args.browser)
        except (ValueError, OSError) as exc:
            p.error(f"HTML saved at {args.out}. {exc}")


if __name__ == "__main__":
    main()
