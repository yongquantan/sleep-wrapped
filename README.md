# Sleep Wrapped 🌙

How often did “one more prompt” turn into 2 am?

Give this line to a coding agent **on the machine where you use your AI tools**.

> Make my Sleep Wrapped for 2026 using https://github.com/yongquantan/sleep-wrapped — follow SKILL.md, use my local timezone and keep the results private.

Your agent generates an interactive HTML recap. Switch between Claude Code, Codex and Devin, move the late-night cutoff, inspect individual nights, and work backwards from a wake time. Save a separate, date-free PNG if you want to share your numbers.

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

## What the numbers mean

- An **input** is a saved user message, reply or command. A single input can be enough to count a night. Some tools write scripted inputs as users, and some conversations disappear as history rotates.
- An **active date** runs from 06:00 until just before 06:00 the following morning. A Tuesday 02:00 message belongs to Monday night. Only completed dates with activity enter the denominator. The selected year refers to the evening date. Travel is normalized to one timezone.
- The default **late window** is midnight through 05:59. Its start is adjustable. The busiest hour and the comparison with the 11 pm hour use the full selected app history, independent of that cutoff. The streak requires consecutive calendar dates.
- The report measures activity. It cannot determine when you slept, how long you were awake, or why. The wake-time planner is an adjustable example with an 8½-hour sleep opportunity. See [CDC sleep guidance](https://www.cdc.gov/sleep/about/index.html).

## Local sources and limits

| Source | Files read under your home directory |
| --- | --- |
| Claude Code | `.claude/history.jsonl` and top-level project transcripts under `.claude/projects`. CLI transcript rows are skipped when history exists. |
| Codex | `.codex/thread_history_1.sqlite` with source filters from `state_5.sqlite` when present. Fallback for installations without the history database uses user_message events in uncompressed session and archived JSONL or CLI history. Compressed-only rollouts are unsupported. |
| Devin | `.local/share/devin/{cli,cli-next}/sessions.db`. Requires a client message ID and user-input flag. Replayed IDs and subagent handoffs are skipped. Older and headless CLI sessions may be missing. |
| T3 Code | `.t3/userdata/statev2.sqlite` user-created messages for supported providers, excluding known subagent threads. |
| Recall | An existing `.recall.db` gets a separate read-only search for short messages mentioning going to sleep or bed. No index is built. Session start dates are used **only** for that optional aside. |

This extends [Recall](https://github.com/arjunkmrm/recall) with message-level timestamps. A small MIT-licensed timestamp helper from the Recall skill is included in [vendor/recall](vendor/recall). You can run the recap without installing the skill. Identical text in the same app within five seconds is collapsed across local sources. This can merge genuine rapid repeats. App schemas change, and unknown thread origins, agent-written messages or missing records can distort totals. Check the date span by app before drawing conclusions.

### Cloud and other devices

Use a CSV of user inputs you exported. Include one row per input with a timezone offset. The importer accepts only the three app names shown here.

```csv
timestamp,app
2026-10-02T01:15:00+08:00,Claude
2026-10-02T01:18:00+08:00,Codex
2026-10-02T01:21:00+08:00,Devin
```

```sh
python3 wrapped.py --csv events.csv --tz Europe/London --year 2026 --out ../export.html
```

Use `--local --extra events.csv` to append **non-overlapping** rows. CSV data is taken as supplied. The tool does not sign into cloud services, read browser history or count background runtime.

## Privacy

The generator works offline. It processes messages locally and writes counts by date, hour and app, plus an optional Recall count. The HTML contains sensitive activity patterns. Keep it outside shared folders. The PNG omits dates, paths, session IDs and text. Check it before sharing. A hosted agent may receive anything you paste into it. You can run the commands yourself to keep all results on your machine.

Contributions are welcome with synthetic fixtures only. MIT license.
