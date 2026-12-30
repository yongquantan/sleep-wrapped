"""Best-effort readers for local user messages. Only known paths are used."""

import json


def additional(home, records, sql, plain):
    def amp():
        for f in (home / ".local/share/amp/threads").glob("*.json"):
            data = json.loads(f.read_bytes())
            for m in data.get("messages", []):
                stamp = (m.get("meta") or {}).get("sentAt")
                if m.get("role") == "user" and stamp:
                    yield stamp, f.stem, plain(m.get("content"))

    def cursor():
        for base in ("Library/Application Support", ".config", "AppData/Roaming"):
            db = home / base / "Cursor/User/globalStorage/state.vscdb"
            for key, text in sql(
                db, "SELECT key,value FROM cursorDiskKV WHERE key LIKE 'bubbleId:%'"
            ):
                m = json.loads(text)
                if (
                    m.get("type") == 1
                    and m.get("createdAt")
                    and not m.get("isSynthetic")
                ):
                    yield m["createdAt"], key, m.get("text")

    def pi():
        for f in (home / ".pi/agent/sessions").rglob("*.jsonl"):
            provider = None
            for row in records(f):
                m = row.get("message") or {}
                if row.get("type") == "model_change":
                    provider = row.get("provider")
                if row.get("type") == "message" and m.get("role") == "user":
                    yield (
                        row.get("timestamp") or m.get("timestamp"),
                        f.stem,
                        plain(m.get("content")),
                        provider,
                    )

    def copilot():
        for f in (home / ".copilot/session-state").glob("*/events.jsonl"):
            for row in records(f):
                m = row.get("data") or {}
                if row.get("type") == "user.message" and not m.get("isSynthetic"):
                    yield row.get("timestamp"), f.parent.name, plain(m.get("content"))

    def gemini():
        for f in (home / ".gemini/tmp").glob("*/chats/session-*.json*"):
            if f.suffix not in (".json", ".jsonl"):
                continue
            messages = (
                records(f)
                if f.suffix == ".jsonl"
                else json.loads(f.read_bytes()).get("messages", [])
            )
            for m in messages:
                if m.get("type") == "user":
                    yield m.get("timestamp"), f.stem, plain(m.get("content"))

    def opencode():
        db = home / ".local/share/opencode/opencode.db"
        for t, sid, raw, text in sql(
            db,
            """SELECT m.time_created,m.session_id,m.data,
              group_concat(json_extract(p.data,'$.text'),' ') FROM message m
              JOIN session s ON s.id=m.session_id JOIN part p ON p.message_id=m.id
              WHERE s.parent_id IS NULL AND json_extract(m.data,'$.role')='user'
              AND json_extract(p.data,'$.type')='text'
              AND NOT coalesce(json_extract(p.data,'$.synthetic'),0)
              AND NOT coalesce(json_extract(p.data,'$.ignored'),0)
              GROUP BY m.id""",
        ):
            m = json.loads(raw)
            if not m.get("summary") and not m.get("synthetic"):
                yield t, sid, text, (m.get("model") or {}).get("providerID")

    return {
        "Amp": amp,
        "Cursor": cursor,
        "Pi": pi,
        "Copilot CLI": copilot,
        "Gemini CLI": gemini,
        "OpenCode": opencode,
    }
