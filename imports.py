"""Import explicit user-event exports. No plugins or user code are executed."""

import csv
import datetime as dt
import json
import math
import re
import unicodedata
from pathlib import Path


def label(value, default=None):
    if value is None or value == "":
        value = default
    if not isinstance(value, str) or not value.strip() or len(value.strip()) > 80:
        raise ValueError("Expected a display name of 1–80 characters")
    if any(unicodedata.category(x) in ("Cc", "Cf") for x in value):
        raise ValueError("Remove control characters from display names")
    return value.strip()


def timestamp(value):
    if isinstance(value, str) and not re.fullmatch(r"\d+(?:\.\d+)?", value.strip()):
        when = dt.datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
        if when.tzinfo is None:
            raise ValueError("Missing timezone")
        return int(when.timestamp())
    seconds = float(value)
    if not math.isfinite(seconds) or not 0 < seconds < 10**14:
        raise ValueError("Expected Unix seconds or milliseconds")
    return int(seconds / 1000 if seconds >= 10**11 else seconds)


def rows(path):
    """Yield normalized records or a generic timestamp-only table."""
    with path.open(encoding="utf-8-sig", newline="") as f:
        if path.suffix.lower() == ".csv":
            yield from csv.DictReader(f)
            return
        if path.suffix.lower() in (".jsonl", ".ndjson"):
            for line in f:
                if line.strip():
                    yield json.loads(line)
            return
        root = json.load(f)
        if isinstance(root, dict) and "events" in root:
            root = root["events"]
        for item in root if isinstance(root, list) else [root]:
            if not isinstance(item, dict):
                raise TypeError("Expected JSON objects")
            if isinstance(item.get("mapping"), dict):
                # ChatGPT export, including alternative branches.
                for node in item["mapping"].values():
                    msg = node.get("message") or {}
                    if (msg.get("author") or {}).get("role") == "user" and not (
                        msg.get("metadata") or {}
                    ).get("is_visually_hidden_from_conversation"):
                        yield {
                            "harness": "ChatGPT",
                            "text": next(
                                (
                                    v
                                    for v in (msg.get("content") or {}).get("parts", [])
                                    if isinstance(v, str)
                                ),
                                "",
                            ),
                            "timestamp": msg.get("create_time"),
                            "event_id": msg.get("id"),
                            "session_id": item.get("conversation_id") or item.get("id"),
                            "role": "user",
                        }
            elif "chat_messages" in item:
                for m in item["chat_messages"]:
                    if m.get("sender") == "human":
                        yield {
                            "harness": "Claude.ai",
                            "text": m.get("text"),
                            "timestamp": m.get("created_at"),
                            "event_id": m.get("uuid"),
                            "session_id": item.get("uuid") or item.get("id"),
                            "role": "user",
                        }
            elif "messages" in item:
                for m in item["messages"]:
                    if not any(k in m for k in ("role", "sender", "author", "type")):
                        raise ValueError("Nested messages require explicit authorship")
                    yield {
                        "harness": item.get("harness") or item.get("app"),
                        "provider": item.get("provider"),
                        "session_id": item.get("session_id") or item.get("id"),
                        **m,
                    }
            else:
                yield item


def mapped(row, fields, user_value):
    """Map dot-separated JSON keys or CSV headers. No expression evaluation."""
    result = {}
    for name in ("role", *[k for k in fields if k != "role"]):
        key = fields[name]
        value = row
        if key in row:
            value = row[key]
        else:
            for part in key.split("."):
                value = value[part]
        result[name] = value
        if name == "role" and str(value) != user_value:
            return result
    for field in ("automated", "is_automated", "isMeta", "isSidechain", "is_subagent"):
        if field in row:
            result[field] = row[field]
    return result


def imported(
    path,
    harness=None,
    provider=None,
    seen=None,
    fields=None,
    user_value="user",
    stories=False,
):
    """Accept prefiltered flat rows. If an author is present, require a human."""
    seen = set() if seen is None else seen
    index = 0
    try:
        for index, row in enumerate(rows(Path(path)), 1):
            if not isinstance(row, dict):
                raise TypeError
            if fields:
                row = mapped(row, fields, user_value)
                if str(row["role"]) != user_value:
                    continue
                row["role"] = "user"
            if any(
                str(row.get(k, "")).lower() in ("true", "1", "yes")
                for k in (
                    "automated",
                    "is_automated",
                    "isMeta",
                    "isSidechain",
                    "is_subagent",
                )
            ):
                continue
            if any(
                k in row for k in ("content", "text", "message", "prompt", "body")
            ) and not any(k in row for k in ("role", "sender", "author", "type")):
                raise ValueError("Raw messages require explicit authorship")
            for field in (
                ("role", "sender", "author")
                if any(k in row for k in ("role", "sender", "author"))
                else ("type",)
            ):
                if field in row:
                    role = row[field]
                    if isinstance(role, dict):
                        role = role.get("role")
                    if str(role).lower().strip() not in (
                        "user",
                        "human",
                        "user.message",
                        "user_message",
                    ):
                        break
            else:
                app = label(row.get("harness") or row.get("app"), harness)
                vendor = label(row.get("provider") or provider, "Unknown")
                t = timestamp(
                    row.get("timestamp")
                    or row.get("created_at")
                    or row.get("create_time")
                )
                dt.datetime.fromtimestamp(t, dt.timezone.utc)
                uid = row.get("event_id")
                if uid is not None and uid != "":
                    key = app, str(uid)
                    if key in seen:
                        continue
                    seen.add(key)
                if stories:
                    body = next(
                        (
                            row[k]
                            for k in ("text", "prompt", "content", "message", "body")
                            if isinstance(row.get(k), str)
                        ),
                        "",
                    )
                    yield app, t, vendor, body, row.get("session_id")
                else:
                    yield app, t, vendor
    except (TypeError, AttributeError, ValueError, KeyError, OverflowError, csv.Error):
        raise ValueError(
            f"Invalid export near record {max(1, index)}. "
            "Check harness, timestamp with timezone, and author fields."
        ) from None
