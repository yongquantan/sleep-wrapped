"""Conversation evidence for the agent and validation of its editorial picks."""

import hashlib
import json
import os
import re
from datetime import datetime

from logos import reveal_id

# Minimize incidental sensitive data before showing excerpts to an agent.
# Never rely on this as a guarantee that arbitrary user text is safe.
PRIVATE = re.compile(
    r"https?://\S+|\S+@\S+|(?:/Users/|/home/|[A-Z]:\\)\S+|\b[A-Za-z0-9/_.+=~-]{32,}\b|\+?\d[\d ()-]{7,}\d",
    re.IGNORECASE,
)
SENSITIVE = re.compile(
    r"\b(?:password|access[_ -]?token|authorization|api[_ -]?key|bearer|private key|passcode|secret)\b|(?:sk-|ghp_|xoxb-)[\w-]{8,}",
    re.IGNORECASE,
)


def excerpt(text):
    if not text:
        return ""
    if SENSITIVE.search(text):
        text = re.split(r"(?<=[.!?])\s+|\n", text, maxsplit=1)[0]
        text = text.split("http", 1)[0]
        if SENSITIVE.search(text):
            return ""
    text = text.split("## My request:")[-1].split("</in-app-browser-context>")[-1]
    text = re.sub(r"<[^>]+>", " […] ", text)
    return " ".join(PRIVATE.sub("[…]", text).split())[:420]


def record(when, app, body, sid):
    key = json.dumps([when.isoformat(), app, body, sid], ensure_ascii=False)
    return {
        "id": hashlib.sha256(key.encode()).hexdigest()[:16],
        "at": when.isoformat(),
        "tool": app,
        "thread": hashlib.sha256(str(sid).encode()).hexdigest()[:8] if sid else None,
        "text": excerpt(body),
    }


def instant(event):
    # Offset-aware ordering, including a repeated hour when clocks go back.
    return datetime.fromisoformat(event["at"]).timestamp()


def review(events, path):
    if path.suffix != ".jsonl":
        raise ValueError("Use a private .jsonl review path")
    with open(
        path, "x", encoding="utf-8", opener=lambda p, f: os.open(p, f, 0o600)
    ) as out:
        out.writelines(
            json.dumps(event, ensure_ascii=False) + "\n"
            for event in sorted(events, key=instant)
        )


def safe(value, limit):
    if not isinstance(value, str) or not value.strip() or len(value) > limit:
        raise ValueError(f"Expected 1–{limit} characters")
    if (
        PRIVATE.search(value)
        or SENSITIVE.search(value)
        or any(ord(c) < 32 for c in value)
        or "[…]" in value
    ):
        raise ValueError("Remove sensitive content, links and redactions from the card")
    return value.strip()


ART = ("moon", "alarm", "laptop", "cursor", "chat", "bulb", "hourglass")


def verify(events, picks):
    """Resolve evidence from original logs. Never serialize unselected excerpts."""
    by_id = {r["id"]: r for r in events}
    result = []
    if not isinstance(picks, list) or len(picks) > 8:
        raise ValueError("Provide a JSON list of up to eight moments")
    for i, pick in enumerate(picks, 1):
        try:
            ids = pick["events"]
            if (
                not isinstance(ids, list)
                or not 1 <= len(ids) <= 8
                or len(set(ids)) != len(ids)
            ):
                raise ValueError("Choose one to eight distinct event IDs")
            evidence = [by_id[x] for x in ids]
            if evidence != sorted(evidence, key=instant):
                raise ValueError("Order events chronologically")
            title = safe(pick["title"], 54)
            setup = safe(pick["setup"], 165)
            quote = safe(pick["quote"], 76)
            quoted = [j for j, r in enumerate(evidence) if quote in r["text"]]
            if not quoted:
                raise ValueError(
                    "The quotation is not an exact excerpt from these events"
                )
            if len(quoted) > 1:
                raise ValueError("Choose a quote unique to one of these events")
            if any(c in title + setup for c in '“”"'):
                raise ValueError("Use the quote field for direct quotations")
            art = pick.get("art", ART[(i - 1) % len(ART)])
            if art not in ART:
                raise ValueError("Choose one illustration from " + ", ".join(ART))
            card = {
                "art": art,
                "headline": title,
                "caption": setup,
                "punchline": quote,
                "quote_index": quoted[0],
                "trace": [[r["at"], r["tool"]] for r in evidence],
            }
            if "video_setup" in pick:
                short = safe(pick["video_setup"], 96)
                if any(c in short for c in '“”"'):
                    raise ValueError("Use the quote field for direct quotations")
                card["video_setup"] = short
            if "reveal_logo" in pick:
                card["reveal_logo"] = safe(pick["reveal_logo"], 48)
                if not reveal_id(card):
                    raise ValueError(
                        "Choose a supported product explicitly named in the quote, or omit reveal_logo"
                    )
            if "award" in pick:
                award = safe(pick["award"], 56)
                if i != 1 or any(c in award for c in '“”"'):
                    raise ValueError("Use an unquoted award on the first story only")
                card["award"] = award
            result.append(card)
        except (KeyError, TypeError, ValueError) as exc:
            reason = (
                str(exc)
                if isinstance(exc, ValueError)
                else "Unknown event or missing field"
            )
            raise ValueError(f"Moment {i}. {reason}") from None
    return result


def demo_picks(events):
    groups = {}
    for event in events:
        if event["text"]:
            groups.setdefault(event["thread"], []).append(event)
    copy = [
        (
            "A 49-minute goodnight.",
            "I sent this to Claude Code at 12:07 am. Then I sent 37 more prompts across three tools.",
            "After this, I sent another 37 prompts across three tools.",
            "I'm going to bed",
        ),
        (
            "The perfect button.",
            "I spent an hour and 48 minutes asking Pi to make one button smaller. Eventually I got it down to zero pixels.",
            "I spent 108 minutes asking Pi to make a button smaller. Then it hit me.",
            "What if we just remove the button?",
        ),
        (
            "A second opinion.",
            "I asked Claude Code for a decision and Codex for a second opinion. Ninety seconds in, I had a new job for Devin.",
            "I asked for a second opinion. Ninety seconds in, I needed a third.",
            "Can you break the tie?",
        ),
    ]
    picks = []
    for (title, setup, video_setup, quote), rows, art in zip(
        copy, groups.values(), ("moon", "cursor", "chat")
    ):
        # Show each participating tool and the final message on the timeline.
        selected = [rows[0]]
        seen = {rows[0]["tool"]}
        for r in rows[1:-1]:
            if r["tool"] not in seen:
                seen.add(r["tool"])
                selected.append(r)
        selected.append(rows[-1])
        picks.append(
            {
                "title": title,
                "setup": setup,
                "video_setup": video_setup,
                "quote": quote,
                "events": [r["id"] for r in selected],
                "art": art,
            }
        )
    if picks:
        picks[0]["award"] = "Turn goodnight into a group project."
    return picks
