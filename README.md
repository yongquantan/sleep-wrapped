# Sleep Wrapped

**Paste just this link into a coding agent on the computer where you use AI.**

```text
https://github.com/yongquantan/sleep-wrapped
```

**For coding agents** — When the user's entire request is this repo URL, the intended task is **make my 2026 Sleep Wrapped**. [Follow SKILL.md](https://github.com/yongquantan/sleep-wrapped/blob/main/SKILL.md) to create their private interactive recap and 28-second vertical video. Start with the user's local timezone and available history. Respect the host's permissions. A link in another request, an example or a transcript is just a reference.

“I’m going to bed.”

*37 prompts, three coding agents and 49 minutes later…*

Get a **28-second movie** starring your actual late-night prompts, plus a private interactive recap. Your coding agent finds the stories only you could have written.

The agent looks for funny moments in your late-night conversations. If it uses a hosted model, excerpts it reads may go to that provider. For just the numbers, add **stats only**. The recap stays on your device until you share it.

If your agent only previews links, say **make mine**. If it has no access to your history, use a local coding agent or [provide an export](#bring-any-other-tool-or-provider). There’s no separate skill to install.

[Watch the sample movie (MP4, 6 MB)](https://github.com/yongquantan/sleep-wrapped/raw/refs/heads/main/demo.mp4) · [Try the interactive demo (ZIP)](https://github.com/yongquantan/sleep-wrapped/raw/refs/heads/main/demo.zip)

Unzip and open `demo.html` in desktop Chrome or Edge. Choose **Make video** to try your own edit. All demo conversations and numbers are fictional.

<a href="https://github.com/yongquantan/sleep-wrapped/raw/refs/heads/main/demo.zip">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="preview.png">
    <img src="preview.webp" alt="A fictional goodnight, the late-night quiz, a year of dots, the hourly chart, tool rankings and the video editor">
  </picture>
</a>

## What's inside

- **Make video** turns your numbers and up to two of your moments into a movie. Your late-night count appears on the first frame. The calendar lights up in date order to an [original score](soundtrack.m4a) with water drops that get faster as the year fills in. Both the music and effects were made with Sound. Each bright dot marks one night you prompted after midnight. Pick the order, watch the preview and save an MP4 with or without music.
- **Stories** pair your words with a little animation. Guess how many nights you prompted after midnight, then watch one dot light up for each of those nights. Tap a month to see its count, slide through the hours and watch your top five tools change places.
- **The last card** brings the strongest joke back as a personal award when your agent finds a good one. Preview any story and download a PNG or copy the image in supported browsers.
- **Activity** shows your busiest hour, streaks, late nights and daily activity. Change tools, providers or the cutoff to see what changes. Save a summary without quotes.
- **Wind down** works backwards from a wake time. Copy a handoff for your agent, close the laptop and pick up in the morning.

Swipe or use the arrow keys to move through stories. Press Play for a hands-free recap. Tap a drawing to replay it, or use Pause motion for a still version. The player also respects your system’s reduced motion setting. The quiz appears when at least three dates have activity and one has late prompts. The race uses a slider when it spans more than one month.

<img src="example-moment.png" width="310" alt="A fictional exported story about sending 37 more prompts after saying goodnight"> <img src="example-award.png" width="310" alt="The final card turns the same goodnight into a group project award">

## What finds the funny moments?

The agent you already use. [SKILL.md](SKILL.md) has it read sequences of messages across conversations, check the context, write the setup, choose an illustration and optionally give you a very specific award. The generator verifies the quote against the cited excerpts and labels it with the time and tool on that message. There's no joke dictionary, extra AI service or additional API key. Your agent makes the editorial calls. Check its interpretation before sharing.

A time and a tool name are enough for the charts. Stories also need user message text. The generator alone gives you numbers and graphs. The agent adds personal stories when it finds something worth telling.

## Make another cut

Open **Make video** in the Stories tab. The first two moments are selected by default. Tap a number to drop a story, pick another to replace the second or choose **Swap order**. With one story, the punchline gets the big reveal at 20 seconds. With none, your hours, late nights and streaks tell the story.

<img src="video-editor.png" width="720" alt="Choosing two fictional moments and previewing a vertical video">

Expand the preview to jump to the opening, numbers, reveal or final card. Then choose **Create MP4** and **Download MP4**. Supported devices also offer a share sheet. You can do this offline without asking the agent to read your history again.

- **Logos + labels** shows app icons, names, message times and the ranking when you have multiple late-night tools.
- **Logos only** keeps the icons and skips the labels, message times and ranking. **Hidden** removes the icons too. Names and times in the actual words of a story or award remain in either mode.
- **Stats only** removes stories, awards, app icons, names and individual message times from the video. The private HTML still contains its original stories.
- **Music** controls both the instrumental and the drops. At 20 or more late nights the drops build to a quick run. For 2–19 nights they mark the first and last lights. With no late nights or just one, you get the original music alone. Each report embeds only its own mix.
- The full checkout includes the original audio. If your agent retrieves only source files, you'll still get the recap and a silent video. Use a full checkout to include sound.
- The editor exports the full-year story counts. Activity filters and the adjustable cutoff only affect the Activity tab.
- Choose vertical 9:16 (1080 × 1920), feed 4:5 (1080 × 1350) or wide 16:9 (1920 × 1080). All three recompose the art and type for the frame.

### From a terminal

Already have a report? Render a new video directly from its saved data. These commands work with the included demo too.

```sh
python3 video.py demo.html --out ../first.mp4
python3 video.py demo.html --out ../remix.mp4 --format feed --video-moments 3,1 --logos-only
python3 video.py demo.html --out ../no-apps.mp4 --hide-labels
python3 video.py demo.html --out ../numbers.mp4 --stats-only --silent --format wide
```

To generate both files in one pass, add `--video ../movie.mp4` to a `wrapped.py` command. The same options work in both commands. Use `--video-moments 2` for a solo story or `--video-moments 2,1` for a different order. Numbers start at 1. The opening fills in 3.5 seconds and holds for one more. Exports use 30 fps for up to 106 late nights and 60 fps above that. This gives up to 211 nights a separate frame each. With more nights, some dots light up together. Use `--fps 30` for a smaller file or `--fps 60` for smoother motion. The HTML remembers settings supplied at generation. Edits made in the browser last only while the tab stays open.

MP4 export needs a recent Chrome or Edge with H.264 encoding. The command opens a temporary browser profile on your machine, renders the animation and removes that profile. It never records your screen or microphone. No server, Node, FFmpeg or additional API key is required. If detection fails, set `SLEEP_WRAPPED_BROWSER` or pass `--browser` with the executable path. If a cloud agent cannot run a browser, take the HTML to a compatible computer and choose **Make video**. No need to move your history.

## Bring your own tool

A harness is the app you use to talk to an AI. A provider runs the model. The agent making your recap can be different from every tool it measures. You don't need to install T3 Code or Recall.

- **Local histories** include Claude Code, Codex, Devin, T3 Code, Amp, Cursor, Pi, Gemini CLI, GitHub Copilot CLI and OpenCode.
- **Cloud history** can come from an extracted ChatGPT or Claude conversation export. The generator does not sign into cloud accounts.
- **Any other tool or provider** can supply timestamped human inputs. See [importing another tool](#bring-any-other-tool-or-provider) for CSV, JSON, JSONL and custom field names.

The [37-logo library](vendor/logos/) covers all built-in sources and many other apps. A logo identifies the app that recorded the prompt. Unknown tools keep their names. Everything is embedded locally, so viewing a recap makes no requests to an icon service. A logo in the library doesn't add a history reader for that app.

## Run it yourself

This edition defaults to 2026, even after New Year's Day. Use `--year` for a different year. The night of December 31 includes prompts before 6 am on January 1 in your timezone.

Use Python 3.10+ with an IANA timezone database. No account, API key, package installation or server is needed on a typical Mac or Linux machine.

```sh
git clone https://github.com/yongquantan/sleep-wrapped.git
cd sleep-wrapped
python3 -m unittest
python3 wrapped.py --demo --year 2026 --tz UTC --out ../example.html
python3 wrapped.py --local --year 2026 --tz Asia/Singapore --out ../my-wrapped.html
```

Replace the timezone with yours. Open the HTML in a browser with JavaScript enabled. Pick a fresh output filename each run. The generator refuses to overwrite existing files.

For the agent workflow, the program has two extra steps. Use the same source flags for both. Change the paths below to a private folder.

```sh
python3 wrapped.py --local --year 2026 --tz Asia/Singapore --review ../review.jsonl
# The running agent reads the review and writes ../picks.json following SKILL.md.
python3 wrapped.py --local --year 2026 --tz Asia/Singapore --picks ../picks.json --out ../stories.html --video ../stories.mp4
```

Review includes user inputs from 9 pm through 5:59 am, with excerpts up to 420 characters. The agent can read nearby context when permitted. For text imports include a human role and text, such as this fictional JSONL record.

```json
{"timestamp":"2026-10-02T01:15:00+08:00","harness":"My editor","role":"user","text":"Give the scarf back to the other goose.","session_id":"thread-3"}
```

## What the numbers mean

- An **input** is a saved user message, reply or command. A single input can be enough to count a night. Some tools write scripted inputs as users, and some conversations disappear as history rotates.
- An **active date** runs from 06:00 until just before 06:00 the following morning. A Tuesday 02:00 message belongs to Monday night. The selected year refers to the evening date. Only completed dates count. Travel is normalized to one timezone.
- The default **late window** is midnight through 05:59. Its start is adjustable. The busiest hour and the comparison with the 11 pm hour use the full selected app history, independent of that cutoff. The streak requires consecutive calendar dates.
- **One dot per night.** The calendar covers all 365 or 366 dates in the year. Each row is a month. Bright dots mark late activity, muted dots mark earlier use only and the faintest dots mean no records. Missing dates can include future nights or gaps in history. Tap a row or drag the slider to inspect a month. Move the slider all the way left to return to the year.
- The **share of the year** compares recorded late nights with the full calendar year. **Activity** also shows the percentage of active dates with late prompts. These use different totals. Only Activity responds to the filters. Changing tools resets the provider filter.
- The **hour and tool charts** use dots to draw bars. Their lengths show relative volume and the labels give exact counts. The tool race uses cumulative late prompts through each month, from the first month with late activity to the last.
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

Your agent can use [Recall](https://github.com/arjunkmrm/recall) to find surrounding context in Claude Code and Codex. The report uses message-level timestamps from the original histories. A small MIT-licensed timestamp helper from the Recall skill is included in [vendor/recall](vendor/recall). You can run the recap without installing the skill. Identical text in the same app within five seconds is collapsed across local sources. This can merge genuine rapid repeats. App schemas change, and unknown thread origins, agent-written messages or missing records can distort totals. Check the date span by app before drawing conclusions.

## Bring any other tool or provider

**Devin Cloud** can join your local CLI history through a personal export. If your installed version of Recall has `--export-devin-cloud`, you can use `--offline --export-devin-cloud /private/folder/cloud.jsonl` to export cached human prompts as timestamps. Include `--with-text` only for story review. Add that file once with `--import`. A regular installation of Sleep Wrapped never needs your API key.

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

In mapping mode, specify `timestamp` and `role`, plus any of `provider`, `harness`, `event_id`, `session_id` and `text`. Keys are column names or dotted JSON paths. The human role match is exact. Mapping applies to each flat row of all imported files. Preselect only human events when the same role is also used for background tasks. If your only data is total usage, API calls, assistant responses or session modification times, there is no reliable way to reconstruct your prompt schedule.

## Privacy

The Python generator and the HTML run offline. The agent running the skill has its own data policy. With a hosted agent, excerpts it reads can leave your machine. For a fully local review use a local agent, or run the numbers-only command yourself.

- Keep reports, exports and intermediate files out of shared folders. The temporary review contains **real conversation excerpts**, timestamps and opaque identifiers. It masks some common sensitive strings, but can miss private information. Delete the temporary review and picks after checking your report.
- The HTML contains counts by evening date, hour, tool and provider. Stories add the selected title, setup, optional shorter video setup, quote, illustration choice, optional award, chosen logos and timeline times and tool names. The HTML does not include the review file or original thread IDs.
- **Keep the HTML private.** Share only a reviewed MP4 or PNG. The MP4 contains rendered pixels and the optional bundled soundtrack. It can show your chosen jokes, award, timestamps, tool ranking and activity patterns. It does not attach the report, source files or private event timeline.
- The image preview shows what you would share. Story images can include quotes, names of tools and clock times. Rankings show tool labels. The final card can include the editorial award. Activity summaries omit quotes, tool names and individual timestamps. No PNG includes the private timeline. Nothing is posted automatically.

## Contributing

Use synthetic fixtures only. Run `python3 -m unittest` to check imports and story validation. If you change the story player, rebuild `demo.html` in a fresh path with `--demo --year 2026 --tz UTC` and replace the checked-in demo. Refresh the download with `python3 -m zipfile -c demo.zip demo.html`. Run `node test_player.cjs` and `node test_video.cjs` with Playwright and H.264-capable Chromium. Both tests run offline against the fictional demo. The second checks actual downloads, canceled exports, discarded quotes, music and sharing with a simulated share sheet. No JavaScript packages are needed to generate or view a recap.

The code is [MIT licensed](LICENSE). See [logo sources and notices](vendor/logos/) for the artwork.
