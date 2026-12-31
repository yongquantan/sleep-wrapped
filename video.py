"""Render a Sleep Wrapped MP4 without rereading the original conversations."""

import argparse
import json
import os
import shutil
import subprocess
import tempfile
import time
from pathlib import Path


def add_options(parser):
    video = parser.add_argument_group("video options")
    video.add_argument(
        "--format",
        choices=("vertical", "feed", "wide"),
        help="9:16 (default), 4:5 or 16:9",
    )
    choose = video.add_mutually_exclusive_group()
    choose.add_argument(
        "--video-moments",
        metavar="N[,N]",
        help="one or two story numbers in order, starting at 1",
    )
    choose.add_argument(
        "--stats-only",
        action="store_true",
        help="cut all stories, tool labels and the story award from the movie",
    )
    visibility = video.add_mutually_exclusive_group()
    visibility.add_argument(
        "--logos-only",
        action="store_true",
        help="show app icons without tool labels, timestamps or the named ranking",
    )
    visibility.add_argument(
        "--hide-labels",
        action="store_true",
        help="hide logos, tool ranking and timestamp labels. Story text stays visible",
    )
    video.add_argument("--silent", action="store_true", help="omit the music track")
    video.add_argument(
        "--fps",
        choices=(30, 60),
        type=int,
        help="frames per second (default 60 for more than 106 late nights, else 30)",
    )
    video.add_argument(
        "--browser", type=Path, help="path to a local Chrome or Edge executable"
    )


def has_options(args):
    return any(
        [
            args.format,
            args.video_moments is not None,
            args.stats_only,
            args.hide_labels,
            args.logos_only,
            args.silent,
            args.fps,
            args.browser,
        ]
    )


def late_nights(rows):
    return len({day for day, hour, _, _, count in rows if hour < 6 and count})


def soundtrack(rows):
    # Only the opening differs. The first and last lights line up at 0
    # and 3.5 seconds whenever the calendar has at least two late nights.
    nights = late_nights(rows)
    if nights < 2:
        return "soundtrack-calm.m4a"
    if nights < 20:
        return "soundtrack-sparse.m4a"
    return "soundtrack.m4a"


def settings(args, data):
    count = len(data["moments"])
    saved = data.get("video", {})
    picks = saved.get("picks", list(range(min(2, count))))
    if args.stats_only:
        picks = []
    elif args.video_moments is not None:
        try:
            picks = [int(x) - 1 for x in args.video_moments.split(",")]
        except ValueError:
            raise ValueError("Use --video-moments 1 or --video-moments 2,1") from None
    if (
        not isinstance(picks, list)
        or len(picks) > 2
        or any(type(i) is not int or not 0 <= i < count for i in picks)
        or len(set(picks)) != len(picks)
    ):
        raise ValueError(
            f"Choose one or two distinct story numbers. This recap has {count}."
        )
    shape = args.format or saved.get("format", "vertical")
    # The first dot is on frame zero. The other dates have 3.5 seconds
    # to light up in order, matching the editor's automatic rate in film.js.
    fps = args.fps or saved.get("fps", 60 if late_nights(data["rows"]) > 106 else 30)
    if shape not in ("vertical", "feed", "wide") or fps not in (30, 60):
        raise ValueError("Unsupported video format or frame rate")
    icons_only = not args.hide_labels and (
        args.logos_only or saved.get("logosOnly") is True
    )
    return {
        "format": shape,
        "picks": picks,
        "music": not args.silent and saved.get("music", True) is True,
        "labels": not args.hide_labels
        and not icons_only
        and saved.get("labels", True) is True,
        **({"logosOnly": True} if icons_only else {}),
        "fps": fps,
    }


def read_report(path):
    # Only take the serialized data. Never run scripts from an existing report.
    text = path.read_text(encoding="utf-8")
    try:
        payload = text.split("const data = ", 1)[1]
        data, _ = json.JSONDecoder().raw_decode(payload)
        if (
            not isinstance(data, dict)
            or not {"year", "mode", "zone", "rows", "moments"} <= data.keys()
        ):
            raise ValueError
        if (
            not isinstance(data["rows"], list)
            or not data["rows"]
            or not isinstance(data["moments"], list)
            or not isinstance(data.get("video", {}), dict)
        ):
            raise ValueError
        return data
    except (IndexError, ValueError):
        raise ValueError(
            "Expected a Sleep Wrapped HTML report. Regenerate it with wrapped.py."
        ) from None


def check_target(path):
    if path.suffix.lower() != ".mp4" or path.exists() or path.is_symlink():
        raise ValueError("Choose a new .mp4 file")
    if not path.parent.is_dir():
        raise ValueError("The MP4 output folder does not exist")


def find_browser(preferred=None):
    custom = preferred or os.environ.get("SLEEP_WRAPPED_BROWSER")
    if custom:
        candidate = shutil.which(str(Path(custom).expanduser()))
        if candidate:
            return candidate
        raise ValueError(
            "Can't find the browser executable. Check --browser or SLEEP_WRAPPED_BROWSER."
        )
    candidates = [
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        "google-chrome",
        "google-chrome-stable",
        "microsoft-edge",
        "microsoft-edge-stable",
        "chromium",
        "chromium-browser",
    ]
    for folder in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"):
        if os.environ.get(folder):
            for exe in (
                "Google/Chrome/Application/chrome.exe",
                "Microsoft/Edge/Application/msedge.exe",
            ):
                candidates.append(str(Path(os.environ[folder]) / exe))
    for name in candidates:
        if result := shutil.which(name):
            return result
    raise ValueError(
        "No local Chrome or Edge found. Use --browser PATH or open the HTML in desktop Chrome and choose Make video."
    )


# Inject only into the temporary page, never into a user's normal recap.
RUNNER = """
<script>
  function saveRender(blob, name) {
    const link = document.createElement("a");
    link.download = name;
    link.href = URL.createObjectURL(blob);
    link.click();
  }
  (async () => {
    try {
      const options = __OPTIONS__;
      stop();
      cancelAnimationFrame(frame);
      await document.fonts.ready;
      const film = Reel.plan(options);
      const blob = await MovieFile.encode(film, {fps: options.fps});
      saveRender(blob, "render.mp4");
    } catch (error) {
      saveRender(new Blob(["failed"], {type:"text/plain"}), "render-error.txt");
    }
  })();
</script>
"""


def render(browser, directory, page):
    profile = directory / "profile"
    (profile / "Default").mkdir(parents=True)
    prefs = {
        "download": {
            "default_directory": str(directory),
            "prompt_for_download": False,
            "directory_upgrade": True,
        }
    }
    (profile / "Default/Preferences").write_text(json.dumps(prefs), encoding="utf-8")
    source = directory / "recap.html"
    source.write_text(page, encoding="utf-8")
    output = directory / "render.mp4"
    process = subprocess.Popen(
        [
            browser,
            "--headless",
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-background-networking",
            "--disable-sync",
            "--disable-extensions",
            "--disable-component-update",
            "--user-data-dir=" + str(profile),
            source.as_uri(),
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        deadline = time.monotonic() + 300
        while time.monotonic() < deadline:
            if output.is_file():
                # Chrome renames the completed download from .crdownload.
                with output.open("rb") as f:
                    if f.read(8)[4:] == b"ftyp" and output.stat().st_size > 1024:
                        return output
            if (directory / "render-error.txt").exists():
                raise ValueError(
                    "MP4 encoding failed. Try a current desktop Chrome with H.264 support at 30 fps, or use Make video in the report."
                )
            if process.poll() is not None:
                raise ValueError(
                    "The temporary browser closed. Try --browser PATH or Make video in the report."
                )
            time.sleep(0.15)
        raise ValueError("Browser export timed out. Try Make video in the report.")
    finally:
        if process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=6)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


def export(page, target, options, browser=None):
    check_target(target)
    app = find_browser(browser)
    runner = RUNNER.replace("__OPTIONS__", json.dumps(options))
    with tempfile.TemporaryDirectory(prefix="sleep-wrapped-") as tmp:
        movie = render(
            app, Path(tmp).resolve(), page.replace("</body>", runner + "</body>")
        )
        with (
            movie.open("rb") as src,
            open(target, "xb", opener=lambda p, f: os.open(p, f, 0o600)) as dst,
        ):
            shutil.copyfileobj(src, dst)
    print(
        target,
        "· 28s ·",
        options["format"],
        "·",
        options["fps"],
        "fps ·",
        len(options["picks"]),
        "moment" if len(options["picks"]) == 1 else "moments",
    )


def main():
    from wrapped import build_html

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", type=Path, help="a previously generated recap HTML")
    parser.add_argument("--out", type=Path, required=True, help="new .mp4 path")
    add_options(parser)
    args = parser.parse_args()
    try:
        check_target(args.out)
        data = read_report(args.report)
        options = settings(args, data)
        export(build_html(data), args.out, options, args.browser)
    except (ValueError, OSError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
