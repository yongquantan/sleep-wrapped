# Sleep Wrapped 🌙

“I’m going to bed.” 37 prompts later, it was still the same night.

Sleep Wrapped finds the funny bits in your late-night AI history and makes them into shareable cards. Here’s a fictional example.

<img src="example-moment.png" width="320" alt="Synthetic example with 37 more prompts in 49 minutes after saying I’m going to bed">

Give this line to a coding agent **on the machine where you use your AI tools**.

> Make my Sleep Wrapped for 2026 using https://github.com/yongquantan/sleep-wrapped — follow SKILL.md, use my local timezone and keep the results private.

Your agent generates an interactive HTML recap. Switch between tools and providers, move the late-night cutoff, inspect individual nights, and work backwards from a wake time. Save a separate, date-free PNG if you want to share your numbers.

**Any harness or provider can participate if you have timestamps for human inputs.** A harness is the tool you interact with, such as Pi or Cursor. A provider is the service that runs the model. One tool can use many providers. You do not need T3 Code or Recall installed.

- **Local histories** — built-in readers for Claude Code, Codex, Devin, T3 Code, Amp, Cursor, Pi, Gemini CLI, GitHub Copilot CLI and OpenCode.
- **Cloud exports** — bring an extracted ChatGPT or Claude conversation JSON file, or a CSV, JSON or JSONL export from another service.
- **Your own agent** — supply two columns, `timestamp,harness`. Add `provider` when known. No source-code changes required.

**[Download the interactive demo](https://raw.githubusercontent.com/yongquantan/sleep-wrapped/main/demo.html)** · Save the file and open it locally. All demo data is invented.

<img src="preview.png" width="650" alt="Synthetic demo showing a sleeping moon, late nights, inputs, a streak, an hourly chart and a date grid">

## Run it yourself

Use Python 3.10+ with an IANA timezone database. No account, API key, package installation or server is needed on a typical Mac or Linux machine.

```sh
git clone https://github.com/yongquantan/sleep-wrapped.git
cd sleep-wrapped
python3 -m unittest
python3 wrapped.py --demo --year 2026 --tz UTC --out ../example.html
python3 wrapped.py --local --year 2026 --tz Asia/Singapore --out ../my-wrapped.html
```

Replace the timezone with yours. Open the HTML in a browser with JavaScript enabled. Pick a fresh output filename each run. The generator refuses to overwrite existing files.

## Things I did past bedtime

The first carousel shows highlights across the whole year. The filters below it change the charts only. Each card has a private timeline so you can check the joke before saving a PNG.

- **With text**, the local matcher looks for a sign-off followed by more messages, a “quick question” that took a while, repeated commands, a victory followed by a reversal, and unusually well-timed requests to launch sleep-related software. It recognizes a limited set of phrases, mainly in English, near the start of a user input. It can miss jokes or misread context.
- **With timestamps alone**, you can still catch a five-minute sprint across three or more tools, six inputs in ten minutes, or a prompt right as the clock struck midnight. If nothing matches, there is no carousel.
- **For imports**, include an explicit user role and optional `text` when you want phrase matching. You can map `text` with `--fields`. Keep all exports local. The matcher uses only short literal phrases from its vocabulary. It does not call a model.
- **For counts only**, add `--no-moments`. This omits cards, exact event times and the optional Recall aside.

A follow-up sequence can start from 9 pm, must reach the midnight–06:00 window and ends at a gap longer than one hour or at 06:00. A sign-off needs three subsequent inputs and at least two minutes. “Quick” needs eight subsequent inputs. These counts span tools and topics. A prompt on a card can include a command or a reply. Time between messages does not measure continuous work.

## What the numbers mean

- An **input** is a saved user message, reply or command. A single input can be enough to count a night. Some tools write scripted inputs as users, and some conversations disappear as history rotates.
- An **active date** runs from 06:00 until just before 06:00 the following morning. A Tuesday 02:00 message belongs to Monday night. Only completed dates with activity enter the denominator. Changing tools resets the provider filter. The selected year refers to the evening date. Travel is normalized to one timezone.
- The default **late window** is midnight through 05:59. Its start is adjustable. The busiest hour and the comparison with the 11 pm hour use the full selected app history, independent of that cutoff. The streak requires consecutive calendar dates.
- The report measures activity. It cannot determine when you slept, how long you were awake, or why. The wake-time planner is an adjustable example with an 8½-hour sleep opportunity. See [CDC sleep guidance](https://www.cdc.gov/sleep/about/index.html).

## Local sources and limits

| Source | Files read under your home directory |
| --- | --- |
| Claude Code | `.claude/history.jsonl` and top-level project transcripts under `.claude/projects`. CLI transcript rows are skipped when history exists. |
| Codex | `.codex/thread_history_1.sqlite` with source filters from `state_5.sqlite` when present. Fallback for installations without the history database uses user_message events in uncompressed session and archived JSONL or CLI history. Compressed-only rollouts are unsupported. |
| Devin | `.local/share/devin/{cli,cli-next}/sessions.db`. Requires a client message ID and user-input flag. Replayed IDs and subagent handoffs are skipped. Older and headless CLI sessions may be missing. |
| T3 Code | `.t3/userdata/statev2.sqlite` user-created messages for all instance names, excluding known subagent threads. Known instances merge with their tool. Unrecognized ones keep a T3 label. A thread’s selected instance can change and may not reflect older messages. |
| Amp | `.local/share/amp/threads/*.json` user messages with a recorded send time. |
| Cursor | Cursor’s `User/globalStorage/state.vscdb` in standard macOS, Windows and Linux locations. Timestamped type-1 message bubbles only. |
| Pi | `.pi/agent/sessions/**/*.jsonl` user messages. Provider follows the latest recorded model change, which can be approximate in branched sessions. |
| Gemini CLI | `.gemini/tmp/*/chats/session-*.json` message arrays or flat JSONL message records. |
| GitHub Copilot CLI | `.copilot/session-state/*/events.jsonl` user.message events. |
| OpenCode | `.local/share/opencode/opencode.db` message, session and part tables. Top-level user text and any recorded provider ID. |
| Recall | An existing `.recall.db` gets a separate read-only search for short messages mentioning going to sleep or bed. No index is built. Session start dates are used **only** for that optional aside. |

This extends [Recall](https://github.com/arjunkmrm/recall) with message-level timestamps. A small MIT-licensed timestamp helper from the Recall skill is included in [vendor/recall](vendor/recall). You can run the recap without installing the skill. Identical text in the same app within five seconds is collapsed across local sources. This can merge genuine rapid repeats. App schemas change, and unknown thread origins, agent-written messages or missing records can distort totals. Check the date span by app before drawing conclusions.

## Bring any other tool or provider

For a new tool, export **one row per human input**. A timestamp alone cannot separate a person from an unattended agent. Use offset-aware ISO 8601 or Unix seconds/milliseconds. Pick a non-sensitive tool name. `app` still works as an alias for `harness`.

```csv
timestamp,harness,provider
2026-10-02T01:15:00+08:00,My editor,Local
2026-10-02T01:18:00+08:00,My editor,Hosted service
2026-10-02T01:21:00+08:00,Weekend bot,
```

```sh
python3 wrapped.py --import events.csv --tz Europe/London --year 2026 --out ../export.html
python3 wrapped.py --local --import phone.jsonl --import work.csv --tz UTC --year 2026 --out ../combined.html
```

- `--import` accepts CSV, JSON arrays, JSON objects with an `events` array and JSONL/NDJSON. `--csv` and `--extra` remain aliases. For files with no labels use `--harness "My tool"` and optionally `--provider "My service"`. Those defaults apply to every input file. Unknown providers remain unknown. No provider is inferred from a model name or API hostname.
- Exported JSON with ChatGPT `mapping` or Claude `chat_messages` can be passed directly. Extract the conversation files locally first. ChatGPT alternative branches can contribute distinct user messages. Supply only files containing timestamped messages. For generic nested `messages` arrays, messages need explicit human roles and timestamps. JSON files are loaded into memory. Prefer JSONL for large exports.
- Flat tables without role information must already be restricted to human inputs. For mixed transcripts use `role` of `user` or `human`. The importer skips other roles and common automation flags. Optional `event_id` deduplicates imported records within a harness. Use a globally unique message ID for that tool. Avoid overlap between local and imported sources. Imports without IDs are counted as supplied.

### Map a custom log without writing code

Suppose your tool writes one JSON object per line like this.

```json
{"sent_at":"2026-10-02T01:15:00Z","actor":{"kind":"person"},"backend":"Local"}
```

```sh
python3 wrapped.py --year 2026 --tz UTC --import custom.jsonl --harness "My agent" \
  --fields '{"role":"actor.kind","timestamp":"sent_at","provider":"backend"}' \
  --user-value person --out ../custom.html
```

In mapping mode, specify `timestamp` and `role`, plus any of `provider`, `harness`, `event_id` and `text`. Keys are column names or dotted JSON paths. The human role match is exact. Mapping applies to each flat row of all imported files. Preselect only human events when the same role is also used for background tasks. If your only data is total usage, API calls, assistant responses or session modification times, there is no reliable way to reconstruct your prompt schedule.

## Privacy

The generator works offline. It processes messages locally and writes counts by date, hour, harness and provider, plus an optional Recall count. The HTML contains sensitive activity patterns. Keep it outside shared folders. With highlights enabled, the HTML also contains selected event times and short matched phrases. A moment PNG contains the visible card, including a time of day and possibly a short quote. It omits the private timeline, exact date and tool names. The summary PNG omits phrases and exact event times. Check the preview before sharing either one. A hosted agent may receive anything you paste into it. You can run the commands yourself to keep all results on your machine.

Contributions are welcome with synthetic fixtures only. MIT license.
