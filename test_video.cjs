// Optional end-to-end test of the checked-in fictional demo. No files are shared.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs/promises");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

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
  await p.click("#makeVideo");
  assert(await p.isVisible("#studio"));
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
  await p.click("#moviePicks button:last-child");
  assert.deepEqual(await selection(), ["+", "1", "2"]);
  await p.click("#moviePicks button:nth-child(2)");
  assert.deepEqual(await selection(), ["+", "+", "1"]);
  await p.click("#numbersOnly");
  assert.deepEqual(await selection(), ["+", "+", "+"]);
  assert(await p.isHidden("#labelToggle"));
  await p.click("#numbersOnly");
  assert.deepEqual(await selection(), ["+", "+", "1"]);
  await p.click("#filmLabels");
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
      for (const t of [0.9, 2.6, 4.6, 6.6, 9.7, 13.8, 15, 17, 21, 26])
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
    assert.match(text, /158 late nights/);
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
    await test(browser);
    console.log("Offline video editor and both MP4 exports passed.");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
