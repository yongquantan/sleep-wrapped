"""Generate a self-contained, offline recap of late-night AI inputs."""
import argparse
import csv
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
from pathlib import Path
from zoneinfo import ZoneInfo

from vendor.recall import parse_iso_timestamp

HERE = Path(__file__).resolve().parent
APPS = ('Claude', 'Codex', 'Devin')
AUTO = re.compile(r"""^(?:<(?:heartbeat|recommended_plugins|codex_internal_context|task-notification|codex_delegation|lead_handoff|system-reminder|artifact-content|local-command|command-name|teammate-message|subagent|agent_notification|turn_aborted|environment_context|permissions\b)|\[Request interrupted|This session is being continued|Another Claude session|The following is the Codex agent history|Automation:|# AGENTS.md instructions|You are (?:a |an )?(?:subagent|read-only|adversarial reviewer)|Continue exact (?:session|current))""", re.I)


def records(path):
    if not path.is_file():
        return
    with path.open('rb') as f:
        for line in f:
            try:
                obj = json.loads(line)
                if isinstance(obj, dict):
                    yield obj
            except (ValueError, UnicodeError):
                continue  # a live session may have an unfinished tail


def sql(path, query):
    if path.is_file():
        with closing(sqlite3.connect(path.resolve().as_uri() + '?mode=ro', uri=True)) as db:
            db.execute('PRAGMA query_only=ON')
            yield from db.execute(query)


def plain(parts):
    if isinstance(parts, str):
        return parts
    return ' '.join(p.get('text') or '' for p in parts or [] if isinstance(p, dict))


def claude(home):
    root = home / '.claude'
    history = root / 'history.jsonl'
    for r in records(history):
        yield r.get('timestamp'), r.get('sessionId'), r.get('display')
    for f in (root / 'projects').glob('*/*.jsonl'):
        for r in records(f):
            if r.get('type') != 'user' or any(r.get(k) for k in
                    ('isMeta', 'isSidechain', 'toolUseResult', 'isCompactSummary')):
                continue
            if r.get('entrypoint') in ('sdk-cli', 'sdk-ts') or r.get('userType') == 'external_agent':
                continue
            if history.is_file() and r.get('entrypoint') == 'cli':
                continue
            yield r.get('timestamp'), r.get('sessionId'), plain(r.get('message', {}).get('content'))


def codex(home):
    root = home / '.codex'
    history = root / 'thread_history_1.sqlite'
    if history.is_file():
        blocked = {s for s, src, kind in sql(root / 'state_5.sqlite',
                   'select id,source,thread_source from threads')
                   if src not in ('cli', 'vscode') or kind not in (None, 'user', 'realtime_voice')}
        for t, s, raw in sql(history, """SELECT created_at_ms, thread_id, item_json
                FROM thread_items WHERE item_type='userMessage'"""):
            if s not in blocked:
                yield t, s, plain(json.loads(raw).get('content'))
        return
    found = False
    for directory in ('sessions', 'archived_sessions'):
        for f in (root / directory).rglob('*.jsonl'):
            sid = f.stem
            for r in records(f):
                p = r.get('payload') or {}
                if r.get('type') == 'session_meta':
                    if p.get('source') not in (None, 'vscode', 'cli'):
                        break
                    sid = p.get('id', sid)
                if r.get('type') == 'event_msg' and p.get('type') == 'user_message':
                    found = True
                    yield r.get('timestamp'), sid, p.get('message')
    if not found:
        for r in records(root / 'history.jsonl'):
            yield r.get('ts'), r.get('session_id'), r.get('text')


def devin(home):
    for directory in ('cli', 'cli-next'):
        path = home / '.local/share/devin' / directory / 'sessions.db'
        # Agent handoffs can have is_user_input too. Require a client ID.
        seen = set()
        for t, s, raw in sql(path, """SELECT created_at,session_id,chat_message
                FROM message_nodes WHERE substr(chat_message,1,140) LIKE '%"user"%'"""):
            r = json.loads(raw)
            meta = r.get('metadata') or {}
            ext = meta.get('extensions') or {}
            key = ext.get('chisel/client-message-id')
            if (r.get('role') != 'user' or not meta.get('is_user_input') or not key
                    or 'subagent/handoff' in ext or str(key) in seen):
                continue
            seen.add(str(key))
            yield meta.get('created_at') or t, s, plain(r.get('content'))


def t3(home):
    names = {'claudeAgent':'Claude', 'codex':'Codex', 'acpRegistry_devin':'Devin'}
    for t, s, app, body in sql(home / '.t3/userdata/statev2.sqlite', """
        SELECT m.created_at, m.thread_id, json_extract(t.payload_json,'$.modelSelection.instanceId'),
               json_extract(m.payload_json,'$.text')
        FROM orchestration_v2_projection_messages m JOIN orchestration_v2_projection_threads t USING(thread_id)
        WHERE m.role='user' AND json_extract(m.payload_json,'$.createdBy')='user'
        AND coalesce(json_extract(t.payload_json,'$.lineage.relationshipToParent'),'')!='subagent'"""):
        if app in names:
            yield names[app], t, s, body


def local(home):
    for name, reader in zip((*APPS, 'T3'), (claude, codex, devin, t3)):
        try:
            for row in reader(home):
                yield row if name == 'T3' else (name, *row)
        except (OSError, sqlite3.Error, ValueError, TypeError, AttributeError) as exc:
            print(f'{name} coverage incomplete ({type(exc).__name__})', file=sys.stderr)


def cleaned(rows):
    seen = defaultdict(set)
    for app, time, sid, body in rows:
        body = (body or '').split('## My request for Codex:')[-1].strip()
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
        yield app, sec, sid, body


def recall_count(home, year, zone):
    """Read the existing Recall FTS index without building or updating it."""
    path = home / '.recall.db'
    if not path.is_file():
        return None
    query = """SELECT DISTINCT s.session_id, s.timestamp
               FROM messages m JOIN sessions s USING(session_id)
               WHERE messages MATCH '"go to sleep" OR "going to bed" OR "gonna sleep"'
               AND m.role='user' AND length(m.text)<900 AND ltrim(m.text) NOT LIKE '<%'"""
    try:
        return sum(1 for _, t in sql(path, query)
                   if t and dt.datetime.fromtimestamp(t / 1000, zone).year == year)
    except (sqlite3.Error, ValueError, TypeError, OSError):
        print('Recall index unavailable. Skipping phrase count.', file=sys.stderr)
        return None


def imported(path):
    with path.open(encoding='utf-8-sig', newline='') as f:
        for r in csv.DictReader(f):
            time = dt.datetime.fromisoformat(r['timestamp'].replace('Z', '+00:00'))
            if time.tzinfo is None or r['app'] not in APPS:
                raise ValueError('Expected offset-aware timestamp and Claude, Codex or Devin')
            yield r['app'], int(time.timestamp()), None, ''


def demo(year, zone):
    rng = random.Random(42)
    for i in range(350):
        day = dt.datetime(year, 1, 1, 12, tzinfo=zone) + dt.timedelta(days=i)
        for _ in range(rng.randrange(10)):
            when = day + dt.timedelta(minutes=rng.randrange(rng.choice([660, 720, 810, 1080])))
            yield rng.choice(APPS), int(when.timestamp()), None, ''


def aggregate(events, year, zone, now):
    # Name a night by the date of its evening. Finish every window at 06:00.
    counts = Counter()
    for app, sec, *_ in events:
        when = dt.datetime.fromtimestamp(sec, zone)
        day = (when - dt.timedelta(hours=6)).date()
        if day.year != year or day >= (now - dt.timedelta(hours=6)).date():
            continue
        counts[day.isoformat(), when.hour, app] += 1
    return [[*k, v] for k, v in sorted(counts.items())]


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--year', type=int, default=dt.date.today().year)
    p.add_argument('--tz', required=True, help='IANA zone, e.g. Asia/Singapore')
    p.add_argument('--out', type=Path, default=Path('sleep-wrapped.html'))
    modes = p.add_mutually_exclusive_group()
    modes.add_argument('--demo', action='store_true')
    modes.add_argument('--csv', type=Path, help='use only this export')
    modes.add_argument('--local', action='store_true')
    p.add_argument('--extra', type=Path, help='non-overlapping additional CSV for --local')
    args = p.parse_args()
    if args.extra and not args.local:
        p.error('--extra requires --local')
    if not any((args.demo, args.csv, args.local)):
        p.error('Choose --demo, --local or --csv FILE')
    zone = ZoneInfo(args.tz)
    now = dt.datetime.now(zone)
    if args.demo:
        events = demo(args.year, zone)
        now = dt.datetime(args.year+1, 1, 1, 6, tzinfo=zone)
    elif args.csv:
        events = imported(args.csv)
    else:
        events = cleaned(local(Path.home()))
        if args.extra:
            from itertools import chain
            events = chain(events, imported(args.extra))
    rows = aggregate(events, args.year, zone, now)
    if not rows:
        p.error('No inputs on completed dates. Check year, source and timezone.')
    data = dict(recall=recall_count(Path.home(), args.year, zone) if args.local else None, year=args.year, zone=zone.key, mode='Demo' if args.demo else
                ('CSV' if args.csv else 'Local + CSV' if args.extra else 'Local'), rows=rows)
    page = (HERE / 'template.htm').read_text(encoding='utf-8')
    if args.out.suffix.lower() != '.html':
        p.error('Choose a new .html file')
    with open(args.out, 'x', encoding='utf-8', opener=lambda path, flags: os.open(path, flags, 0o600)) as f:
        f.write(page.replace('__DATA__', json.dumps(data).replace('<', r'\u003c')))
    print(args.out, len({r[0] for r in rows}), 'active dates,',
          len({r[0] for r in rows if r[1]<6}), 'with midnight–06:00 activity')


if __name__ == '__main__':
    main()
