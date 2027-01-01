// Optional end-to-end test of the checked-in fictional demo. No files are shared.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs/promises");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

async function testArtwork(browser) {
  // A second fictional report exercises all bundled SVGs. The product in
  // this punchline must never enter the list of tools that received prompts.
  const fixture = `
from datetime import datetime, timezone
from logos import APPS
from moments import record, verify
from wrapped import build_html

rows = [["2026-01-01", 1, labels[0], "Unknown", 1]
        for stem, labels in APPS.items() if stem != "opencode"]
event = record(datetime(2026, 1, 2, 1, tzinfo=timezone.utc), "Pi", "Ask OpenCode to ask me.", "a")
picks = [{"events": [event["id"]], "title": "One question.", "setup": "I asked Pi.",
          "quote": event["text"], "art": "laptop", "reveal_logo": "OpenCode"}]
print(build_html({"mode": "Demo", "year": 2026, "zone": "UTC",
                  "rows": rows, "moments": verify([event], picks)}))
`;
  const html = execFileSync("python3", ["-c", fixture], {
    cwd: __dirname,
    encoding: "utf8",
    maxBuffer: 4 * 1024 * 1024,
  });
  const p = await browser.newPage({ offline: true, reducedMotion: "reduce" });
  const errors = [];
  p.on("pageerror", (error) => errors.push(error.message));
  p.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  await p.setContent(html);
  const result = await p.evaluate(async () => {
    await ToolMarks.ready;
    const c = document.createElement("canvas").getContext("2d");
    const shown = new Set();
    c.drawImage = (img) => shown.add(img.dataset.logo);
    function painted(options, time) {
      shown.clear();
      Reel.plan(options).paint(c, time);
      return [...shown].sort();
    }
    return {
      complete: data.rows.every((row) => ToolMarks.has(row[2])),
      counted: full.tools.has("OpenCode"),
      before: painted({}, 18.2),
      after: painted({}, 20.8),
      hidden: painted({ labels: false }, 20.8),
      removed: painted({ picks: [] }, 20.8),
    };
  });
  assert.deepEqual(result, {
    complete: true,
    counted: false,
    before: ["pi"],
    after: ["opencode", "pi"],
    hidden: [],
    removed: [],
  });
  assert.deepEqual(errors, []);
  await p.close();
}

async function test(browser) {
  const p = await browser.newPage({
    offline: true,
    reducedMotion: "reduce",
    viewport: { width: 390, height: 844 },
  });
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (req) => {
    if (!/^(file:|data:|blob:)/.test(req.url())) errors.push(req.url());
  });
  await p.addInitScript(() => {
    window.shared = [];
    Object.defineProperties(navigator, {
      canShare: { value: ({ files }) => files[0].type === "video/mp4" },
      share: {
        value: async ({ files }) =>
          shared.push(files.map((f) => [f.name, f.type])),
      },
    });
  });
  await p.goto(pathToFileURL(path.join(__dirname, "demo.html")).href);
  assert.equal(await p.evaluate(() => data.mode), "Demo");
  await p.evaluate(() => ToolMarks.ready);
  assert.equal(
    await p.getAttribute("#eyebrow img", "data-logo"),
    "claude-color",
  );
  const marks = await p.evaluate(() => {
    const c = document.createElement("canvas").getContext("2d"),
      images = [];
    c.drawImage = (img) => {
      if (img.dataset?.logo) images.push(img.dataset.logo);
    };
    function at(options, times) {
      const m = Reel.plan(options);
      c.canvas.width = m.width;
      c.canvas.height = m.height;
      images.length = 0;
      for (const t of times) m.paint(c, t);
      return images.slice();
    }
    const sample = [0, 0.8, 3.5, 6.2, 10.25, 13.8, 17, 21.1, 25.5];
    return {
      first: at({}, [5.1]),
      row: at({}, [0]),
      last: at({}, [20.8]),
      race: at({}, [13.8]),
      hidden: at({ labels: false }, sample),
      stats: at({ picks: [] }, sample),
      icons: at({ logosOnly: true }, [3.8]),
      removed: at({ picks: [1] }, [20.8]),
    };
  });
  assert.deepEqual(marks.first, ["claude-color"]);
  assert.deepEqual(marks.last, ["pi"]);
  assert.deepEqual(marks.row, [
    "pi",
    "claude-color",
    "devin",
    "opencode",
    "codex-color",
  ]);
  assert.deepEqual(marks.icons, marks.row);
  assert.deepEqual(marks.race.sort(), marks.row.slice().sort());
  assert.deepEqual(marks.hidden, []);
  assert.deepEqual(marks.stats, []);
  assert.deepEqual(marks.removed, ["pi"]);
  await p.evaluate(() => {
    for (let count = 0; count <= 366; count++) {
      const { dots, width } = dotNumber(count);
      const { lightAt } = nightTimeline(count);
      const arrivals = dots.filter((d) => d.night !== null);
      if (
        !dots.length ||
        dots.some((d) => d.x < 0 || d.x >= width || d.y < 0 || d.y >= 13)
      )
        throw Error("Invalid dot numeral for " + count);
      if (arrivals.length !== count || arrivals.some((d, i) => d.night !== i))
        throw Error("Dates lost or duplicated at " + count);
      if (
        lightAt.length !== count ||
        lightAt.some(
          (t, i) => t < 1.78 || t > 3.5 || (i && t <= lightAt[i - 1]),
        )
      )
        throw Error("Dates out of order at " + count);
    }
  });
  // Read the calendar layer before dots in flight pass over it. Once the
  // dots have landed, check the complete frame including all overlays.
  const opening = await p.evaluate(() => {
    const m = Reel.plan({ format: "feed" });
    const c = document
      .createElement("canvas")
      .getContext("2d", { willReadFrequently: true });
    c.canvas.width = m.width / 3;
    c.canvas.height = m.height / 3;
    c.scale(1 / 3, 1 / 3);
    const read = () =>
      c.getImageData(0, 0, c.canvas.width, c.canvas.height).data;
    m.paint(c, 0);
    const start = read();
    // Top strokes of the demo's 1, 5 and 8, and the gaps between them.
    const lit = (x) =>
      start[
        4 * (66 * c.canvas.width + Math.floor((540 + (x - 13) * 34.7) / 3)) + 1
      ] > 182;
    if (![4, 10, 21].every(lit) || [7, 17].some(lit))
      throw Error("Missing dot headline");
    const dates = calendar.flatMap((days, month) =>
      days.map((date, i) => {
        const x = Math.floor((540 + ((82 + i * 28 - 480) * 970) / 960) / 3);
        const y = Math.floor(
          (700 + ((184 + month * 40 - 420) * 970) / 960) / 3,
        );
        return { date, green: 4 * (y * c.canvas.width + x) + 1 };
      }),
    );
    const expected = [
      ...new Set(data.rows.filter(([, h]) => h < 6).map(([day]) => day)),
    ].sort();
    let finished,
      layer,
      previous = 0;
    const original = nightGrid;
    try {
      nightGrid = (...args) => {
        original(...args);
        layer = read();
      };
      for (let frame = 0; frame < 4.5 * m.fps; frame++) {
        const t = frame / m.fps;
        layer = null;
        m.paint(c, t);
        const pixels = t >= 3.5 ? read() : layer;
        if (!pixels) continue;
        const actual = dates
          .filter((d) => pixels[d.green] > 182)
          .map((d) => d.date);
        if (
          actual.some((date, i) => date !== expected[i]) ||
          actual.length < previous
        )
          throw Error("Wrong calendar at frame " + frame);
        if (actual.length > previous + 2)
          throw Error("Skipped dates at " + frame);
        previous = actual.length;
        if (previous === expected.length) finished ??= t;
      }
    } finally {
      nightGrid = original;
    }
    return [m.fps, previous, finished];
  });
  assert.deepEqual(opening, [60, 158, 3.5]);
  await p.click("#makeVideo");
  assert(await p.isVisible("#studio"));
  assert.match(
    await p.getAttribute("#filmSeek", "aria-valuetext"),
    /Late nights/,
  );
  for (const [width, height] of [
    [320, 700],
    [390, 844],
    [768, 792],
    [1280, 820],
  ]) {
    await p.setViewportSize({ width, height });
    for (const [format, w, h] of [
      ["vertical", 1080, 1920],
      ["wide", 1920, 1080],
      ["feed", 1080, 1350],
    ]) {
      await p.click('[data-ratio="' + format + '"]');
      const result = await p.evaluate(() => {
        const d = $("studio"),
          c = $("screen");
        return [
          c.width,
          c.height,
          d.scrollWidth <= d.clientWidth + 1,
          Math.abs(c.clientWidth / c.clientHeight - c.width / c.height) < 0.01,
          $("createMovie").getBoundingClientRect().bottom <= innerHeight + 2,
        ];
      });
      assert.deepEqual(result, [w, h, true, true, true], width + " " + format);
    }
  }
  const selection = () =>
    p.locator("#moviePicks button span").allTextContents();
  assert.deepEqual(await selection(), ["1", "2", "+"]);
  await p.click("#filmPlay");
  await p.waitForFunction(() => +$("filmSeek").value > 0.26);
  await p.click("#filmPlay");
  assert.equal(await p.innerText("#filmStatus"), "");
  await p.fill("#filmSeek", "20.7");
  assert.match(
    await p.getAttribute("#filmSeek", "aria-valuetext"),
    /Last quote/,
  );
  for (let i = 0; i < 4; i++) {
    await p.click("#filmZoom");
    assert(await p.isVisible("#chapters"));
    await p.click("#chapters button:last-child");
    assert.equal(await p.inputValue("#filmSeek"), "25.5");
    await p.keyboard.press("Escape");
    assert(await p.isVisible("#studio"));
    assert(await p.isHidden("#chapters"));
  }
  await p.click("#swap");
  assert.deepEqual(await selection(), ["2", "1", "+"]);
  assert.match(
    await p.getAttribute("#filmSeek", "aria-valuetext"),
    /The perfect button/,
  );
  await p.click("#moviePicks button:last-child");
  assert.deepEqual(await selection(), ["+", "1", "2"]);
  await p.click("#moviePicks button:nth-child(2)");
  assert.deepEqual(await selection(), ["+", "+", "1"]);
  await p.click("#numbersOnly");
  assert.deepEqual(await selection(), ["+", "+", "+"]);
  assert(await p.isHidden("#labelToggle"));
  await p.click("#numbersOnly");
  assert.deepEqual(await selection(), ["+", "+", "1"]);
  await p.selectOption("#filmLabels", "logos");
  assert.equal(await p.inputValue("#filmLabels"), "logos");
  await p.selectOption("#filmLabels", "off");
  assert.match(await p.innerText("#moviePrivacy"), /still include/);

  const draws = await p.evaluate(() => {
    // Inspect what actually gets painted, including the final award, not
    // only the metadata or a screenshot of the controls.
    const c = document.createElement("canvas").getContext("2d");
    const drawn = [];
    c.fillText = (s) => drawn.push(String(s));
    function sample(fields) {
      const film = Reel.plan(fields);
      c.canvas.width = film.width;
      c.canvas.height = film.height;
      drawn.length = 0;
      for (const t of [0, 2, 2.6, 4.6, 6.6, 9.7, 11.7, 13.8, 15, 17, 21, 26])
        film.paint(c, t);
      return drawn.join(" ").replace(/\s+/g, " ");
    }
    return {
      main: sample({}),
      swapped: sample({ picks: [1, 0] }),
      one: sample({ picks: [2], labels: false }),
      none: sample({ picks: [] }),
      count: full.total,
    };
  });
  assert.match(
    draws.main,
    /I'm going to bed.*What if we just remove the button/,
  );
  assert.match(draws.main, /Turn goodnight into a group project/);
  assert.match(
    draws.main,
    /158 nights.*prompting past midnight.*43\.3% of the year.*I'm going to bed.*Busiest hour.*My top tools.*What if we just remove/,
  );
  assert.match(
    draws.swapped,
    /What if we just remove the button.*I'm going to bed/,
  );
  assert.match(draws.one, /Can you break the tie/);
  assert.doesNotMatch(
    draws.one,
    /12:07|1:55|CUMULATIVE|goodnight|button|going to bed/i,
  );
  assert.doesNotMatch(
    draws.none,
    /Claude|Devin|Codex|12:07|1:55|CUMULATIVE|goodnight|button|break the tie|going to bed/i,
  );
  assert.equal(draws.count, 1763);
  for (const text of [draws.main, draws.one, draws.none]) {
    assert.match(text, /158 nights prompting past midnight/);
    assert.match(text, /255 prompts from midnight to 6 am/);
    assert.match(text, /DEMO/);
  }
  await p.click("#createMovie");
  await p.click("#cancelMovie");
  await p.waitForFunction(() =>
    $("filmStatus").textContent.includes("canceled"),
  );
  assert(await p.isHidden("#downloadMovie"));
  await p.click("#createMovie");
  await p.waitForSelector("#downloadMovie", { timeout: 120000 });
  assert.deepEqual(await p.evaluate(() => shared), []);
  const meta = await p.evaluate(async () => {
    const video = document.createElement("video");
    video.muted = true;
    video.src = $("downloadMovie").href;
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = () => {
        video.currentTime = 21;
      };
      video.onerror = () => reject(new Error("Cannot decode generated video"));
      video.onseeked = resolve;
    });
    return [video.videoWidth, video.videoHeight, video.duration];
  });
  assert.deepEqual(meta, [1080, 1350, 28]);
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    p.click("#downloadMovie"),
  ]);
  assert.equal(
    download.suggestedFilename(),
    "sleep-wrapped-demo-2026-feed.mp4",
  );
  const bytes = await fs.readFile(await download.path());
  for (const atom of ["ftyp", "avc1", "mp4a", "mdat"])
    assert(bytes.includes(atom));
  for (const key of [
    "quote_index",
    "punchline",
    "going to bed",
    "goodnight",
    'trace":',
  ])
    assert(!bytes.includes(key));
  await p.click("#sendMovie");
  assert.deepEqual(await p.evaluate(() => shared), [
    [[download.suggestedFilename(), "video/mp4"]],
  ]);
  await p.click("#filmMusic");
  assert(await p.isHidden("#downloadMovie"));
  assert.equal(await p.getAttribute("#downloadMovie", "href"), null);
  await p.click("#numbersOnly");
  await p.click("#createMovie");
  await p.waitForSelector("#downloadMovie", { timeout: 120000 });
  const [silent] = await Promise.all([
    p.waitForEvent("download"),
    p.click("#downloadMovie"),
  ]);
  const silentBytes = await fs.readFile(await silent.path());
  assert(!silentBytes.includes("mp4a"));
  assert(silentBytes.includes("avc1"));
  await p.keyboard.press("Escape");
  await p.waitForSelector("#studio", { state: "hidden" });
  await p.locator("#segments button").last().click();
  await p.click("#options .make");
  await p.evaluate(() => {
    window.VideoEncoder = undefined;
  });
  await p.click("#createMovie");
  await p.waitForFunction(() => $("filmStatus").textContent.includes("Chrome"));
  assert(await p.isVisible("#createMovie"));
  await p.click("#studioClose");
  assert.deepEqual(errors, []);
  await p.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    await testArtwork(browser);
    await test(browser);
    console.log("Offline video editor and both MP4 exports passed.");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
