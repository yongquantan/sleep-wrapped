"""Find small, verifiable stories. Never keep a free-form message in the report."""

import datetime as dt
import re
from collections import defaultdict
from dataclasses import dataclass

# Only literal spans from a closed vocabulary can leave the matcher. No adjacent
# names, parameters, paths, project names, or surrounding prompt text.
PHRASES = {
    "works": r"(?:it works(?: now)?|that works|it worked|fixed it|looks good|we(?:'|’)re done)",
    "undo": r"(?:actually no|never ?mind|it broke|it(?:'|’)s broken|it doesn(?:'|’)t work|it doesnt work|undo that|revert that|still broken|still doesn(?:'|’)t work|spoke too soon)",
    "night": r"(?:i(?:'|’)?m (?:gonna sleep|going to (?:sleep|bed)|off to bed|heading to bed)(?: now)?|i (?:need to|should|have to) (?:go to )?sleep|good ?night|night night|晚安|我要睡了)",
    "last": r"(?:one (?:last|more) (?:thing|question|change|fix|tweak|request)|last (?:one|thing|question|change|fix) (?:for )?tonight|final (?:tweak|question|change)|最後一個問題)",
    "quick": r"(?:(?:just )?(?:a )?(?:quick|tiny|small) (?:question|fix|tweak|change|thing|request)|(?:this (?:should|will) )?only take a minute)",
    "software": r"(?:install|enable|launch|download|open|run|start|uninstall|disable) (?:caffeine|caffeinate|amphetamine|insomnia|sleep|awake|night shift|keep awake|no sleep|sleep mode|do not disturb|focus mode)",
    "repeat": r"(?:continue|keep going|go ahead|try again|again|retry|next|继续|繼續)",
}
RULES = [
    (key, re.compile(r"(?<![\w/@.])(" + value + r")(?![\w/-])", re.IGNORECASE))
    for key, value in PHRASES.items()
]


def phrase(text):
    if not isinstance(text, str):
        return "", ""
    # Ignore pasted logs, quoted examples and incidental mentions in long text.
    line = text.strip().split("\n", 1)[0][:150]
    for kind, rule in RULES:
        match = rule.search(line)
        if not match:
            continue
        prefix = line[: match.start()].strip()
        if prefix and not re.fullmatch(
            r"(?i)(?:(?:hey|ok(?:ay)?|alright|so|please|pls|can (?:you|u)|just|actually|also|btw|well|now|lol)[ ,.!?]*)+",
            prefix,
        ):
            continue
        if (
            kind in ("works", "undo", "repeat")
            and text.strip().strip(" .!?") != match[1]
        ):
            continue
        if kind == "night" and re.match(
            r"(?i) (?:mode|the|my|this|your|it|a|timer|settings|command)\b",
            line[match.end() :],
        ):
            continue
        return kind, match[1]
    return "", ""


@dataclass(frozen=True)
class Input:
    sec: int
    tool: str
    kind: str
    words: str


def elapsed(seconds):
    if seconds < 60:
        return f"{seconds}s"
    minutes, seconds = divmod(seconds, 60)
    hours, minutes = divmod(minutes, 60)
    if hours:
        return (
            f"{hours}h"
            + (f" {minutes}m" if minutes else "")
            + (f" {seconds}s" if seconds else "")
        )
    return f"{minutes}m" + (f" {seconds}s" if seconds else "")


def find_moments(by_day, zone):
    picks = {}

    def offer(kind, score, headline, caption, punchline, evidence):
        if kind in picks and picks[kind][0] >= score:
            return
        trace = [
            [dt.datetime.fromtimestamp(e.sec, zone).isoformat(), e.tool]
            for e in evidence
        ]
        picks[kind] = (
            score,
            {
                "kind": kind,
                "headline": headline,
                "caption": caption,
                "punchline": punchline,
                "trace": trace,
            },
        )

    for day, entries in sorted(by_day.items()):
        seq = sorted(entries, key=lambda x: x.sec)
        recent = {}
        repeats = defaultdict(list)
        left = 0
        success = {}
        for i, e in enumerate(seq):
            hour = dt.datetime.fromtimestamp(e.sec, zone).hour
            recent[e.tool] = e
            if e.kind == "works":
                success[e.tool] = e
            if hour >= 6:
                continue
            if e.kind == "undo" and e.tool in success:
                earlier = success.pop(e.tool)
                delay = e.sec - earlier.sec
                if 0 < delay <= 600:
                    offer(
                        "undo",
                        -delay,
                        f"“{earlier.words}”",
                        f"Then, {elapsed(delay)} later in the same tool…",
                        f"“{e.words}”",
                        [earlier, e],
                    )
            while seq[left].sec < e.sec - 600:
                left += 1
            burst = i - left + 1
            if burst >= 6 and dt.datetime.fromtimestamp(seq[left].sec, zone).hour < 6:
                offer(
                    "burst",
                    burst,
                    "Typing…",
                    f"I sent {burst} prompts in {elapsed(e.sec - seq[left].sec)}.",
                    f"One every {round((e.sec - seq[left].sec) / (burst - 1), 1):g} seconds on average."
                    if e.sec > seq[left].sec
                    else "All with the same timestamp.",
                    [seq[left], e],
                )
            last = sorted(
                (x for x in recent.values() if x.sec >= e.sec - 300),
                key=lambda x: x.sec,
            )
            if len(last) >= 3 and last[0].sec < e.sec:
                length = e.sec - last[0].sec
                offer(
                    "switch",
                    (len(last), -length),
                    "A group chat of one.",
                    f"I used {len(last)} different AI tools in {elapsed(length)}.",
                    "Very efficient. Still up.",
                    last,
                )
            if e.kind == "software":
                many = len(last) > 1 and e.sec > last[0].sec
                intro = (
                    f"I used {len(last)} AI tools in {elapsed(e.sec - last[0].sec)}. And then I typed…"
                    if many
                    else "In my very own late-night prompt…"
                )
                offer(
                    "software",
                    (len(last), last[0].sec - e.sec),
                    "Perfect timing.",
                    intro,
                    f"“{e.words}”",
                    last if many else [e],
                )
            if e.kind == "repeat":
                repeats[e.words.casefold()].append(e)

        for group in repeats.values():
            if len(group) >= 3:
                offer(
                    "repeat",
                    len(group),
                    f"“{group[0].words}”",
                    f"I sent the same instruction {len(group)} times after midnight.",
                    "I should’ve given it a keyboard shortcut.",
                    [group[0], group[-1]],
                )

        for i, e in enumerate(seq):
            if e.kind not in ("night", "last", "quick"):
                continue
            # Stop at an hour of inactivity rather than linking separate sittings.
            k = i
            while k + 1 < len(seq) and seq[k + 1].sec - seq[k].sec <= 3600:
                k += 1
            more = k - i
            if (
                more < 3
                or seq[k].sec - e.sec < 120
                or dt.datetime.fromtimestamp(seq[k].sec, zone).hour >= 6
            ):
                continue
            if e.kind == "quick" and more < 8:
                continue
            span = elapsed(seq[k].sec - e.sec)
            tools = len({x.tool for x in seq[i : k + 1]})
            tail = f"Across {tools} tools." if tools > 1 else "All in the same tool."
            offer(
                e.kind,
                more,
                f"“{e.words}”",
                f"{more} more prompts followed in {span}. {tail}",
                {
                    "night": "Apparently that was my opening line.",
                    "last": "I have a loose definition of last.",
                    "quick": "I meant quick to ask.",
                }[e.kind],
                [e, seq[k]],
            )
    result = []
    used = set()
    for kind in (
        "software",
        "night",
        "undo",
        "last",
        "quick",
        "repeat",
        "switch",
        "burst",
    ):
        if kind not in picks:
            continue
        card = picks[kind][1]
        key = card["trace"][-1][0]
        if key not in used:
            result.append(card)
            used.add(key)
    if not result:
        # A timestamp-only export can have a funny coincidence too.
        midnight = [
            e
            for seq in by_day.values()
            for e in seq
            if dt.datetime.fromtimestamp(e.sec, zone).strftime("%H:%M") == "00:00"
        ]
        if midnight:
            e = min(midnight, key=lambda x: x.sec)
            offer(
                "midnight",
                1,
                "Right on time.",
                "I sent a prompt in the very first minute of the day.",
                "Got an early start.",
                [e],
            )
            result.append(picks["midnight"][1])
    return result
