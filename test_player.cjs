// Optional maintainer test. Uses only the fictional demo and local Chromium.
// Run with `node test_player.cjs` where Playwright and Chromium are available.
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

async function test(browser) {
  const p = await browser.newPage({
    offline: true,
    reducedMotion: "reduce",
    viewport: { width: 390, height: 844 },
  });
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (req) => {
    if (!req.url().startsWith("file:")) errors.push(req.url());
  });
  await p.goto(pathToFileURL(path.join(__dirname, "demo.html")).href);
  const report = await p.evaluate(() => ({
    mode: data.mode,
    rows: data.rows,
    paused,
  }));
  assert.equal(report.mode, "Demo");
  assert.equal(report.paused, true);
  const late = report.rows.filter(([, h]) => h < 6);
  const nights = new Set(late.map(([d]) => d)).size;
  await p.click("#proof");
  assert.match(await p.innerText("#trace li:first-child"), /00:07:00.+Quote/);
  await p.keyboard.press("Escape");
  await p.click("#next");
  const choices = await p.locator("#options .choice").allTextContents();
  assert.equal(new Set(choices).size, 3);
  await p
    .getByRole("button", { name: "Guess " + nights + " nights", exact: true })
    .click();
  assert.equal(await p.innerText("h1"), nights + " late nights.");
  const slider = p.locator("#scrub");
  assert.match(
    await slider.getAttribute("aria-valuetext"),
    new RegExp(nights + " of 365 nights"),
  );
  // Count the bright marks on the visible chart, independent of the headline.
  const painted = await p.evaluate(() => {
    const c = $("art");
    const { data: rgba } = c
      .getContext("2d")
      .getImageData(0, 0, c.width, c.height);
    const result = [];
    for (let month = 0; month < 12; month++) {
      for (let day = 0; day < 31; day++) {
        const x = Math.round(((110 + 26.6 * day) * c.width) / 960);
        const y = Math.round(((184 + 40 * month) * c.height) / 840);
        if (rgba[4 * (y * c.width + x) + 1] > 205)
          result.push([month + 1, day + 1]);
      }
    }
    return result;
  });
  assert.deepEqual(
    painted,
    [...new Set(late.map(([d]) => d))]
      .sort()
      .map((d) => d.split("-").slice(1).map(Number)),
  );
  for (const month of [2, 6, 11, 12]) {
    const count = new Set(
      late.filter(([date]) => +date.slice(5, 7) === month).map(([d]) => d),
    ).size;
    const total = new Date(Date.UTC(2026, month, 0)).getUTCDate();
    await slider.fill(String(month));
    assert(
      (await slider.getAttribute("aria-valuetext")).endsWith(
        count + " of " + total + " nights",
      ),
    );
  }
  await p
    .getByRole("button", {
      name: /Story .+, (Busiest hour|Midnight|\d+ [ap]m\.)/,
    })
    .click();
  for (const hour of [0, 6, 15, 23]) {
    await slider.fill(String(hour));
    const prompts = report.rows.reduce(
      (sum, [, h, , , v]) => sum + (h === hour ? v : 0),
      0,
    );
    assert.match(
      await slider.getAttribute("aria-valuetext"),
      new RegExp(" · " + prompts + " prompts?$"),
    );
  }
  await p.getByRole("button", { name: /Story .+, Who took the lead/ }).click();
  // Verify all month-end values independently, including the ranking order.
  for (let month = 12; month >= 1; month--) {
    await slider.fill(String(month - 1));
    const counts = new Map();
    for (const [date, , tool, , num] of late) {
      if (Number(date.slice(5, 7)) <= month)
        counts.set(tool, (counts.get(tool) || 0) + num);
    }
    assert.deepEqual(
      await p.evaluate(() => series[racePos].rank),
      [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5),
    );
  }
  await p.focus("#scrub");
  await p.keyboard.press("ArrowRight");
  assert.equal(await slider.inputValue(), "1");
  assert.match(await slider.getAttribute("aria-valuetext"), /^Feb/);
  await p.click("#motion");
  await p.click("#race");
  await p.waitForFunction(() => racePos > 1.2 && racing);
  await p.click("#race");
  assert(await p.evaluate(() => Number.isInteger(racePos) && !racing));
  await p.locator("#segments button").last().click();
  await p.click("#options .solid");
  assert(await p.isVisible("#preview"));
  await p.keyboard.press("Escape");
  await p.click("#next");
  assert.equal(await p.innerText("h1"), "A 49-minute goodnight.");
  for (const width of [320, 390, 801, 1366]) {
    await p.setViewportSize({ width, height: 780 });
    const overflow = await p.evaluate(() => {
      const bad = [];
      slides.forEach((s, i) => {
        go(i);
        if (
          document.documentElement.scrollWidth > innerWidth ||
          $("copy").scrollWidth > $("copy").clientWidth + 2
        )
          bad.push(s.title);
      });
      return bad;
    });
    assert.deepEqual(overflow, []);
  }
  assert.deepEqual(errors, []);
}
(async () => {
  const browser = await chromium.launch();
  try {
    await test(browser);
    console.log("Offline player passed.");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
