// Derive every beat from the same evening-date rows used by Activity.
const quantity = (v, s, p = s + "s") => n(v) + " " + (v === 1 ? s : p);
const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const hourLabel = (h) => (h % 12 || 12) + (h < 12 ? " am" : " pm");
const hourCount = (h) => quantity(full.bins[h], "prompt");
const order = (map) => [...map].sort((a, b) => b[1] - a[1]).slice(0, 5);
function monthSeries(rows) {
  const byMonth = months.map(() => new Map()),
    running = new Map();
  for (const [d, h, name, , v] of rows) {
    if (h >= 6) continue;
    const map = byMonth[+d.slice(5, 7) - 1];
    map.set(name, (map.get(name) || 0) + v);
  }
  const first = byMonth.findIndex((m) => m.size);
  const last = byMonth.reduce((a, m, i) => (m.size ? i : a), -1);
  if (first < 0) return [];
  return byMonth.slice(first, last + 1).map((map, i) => {
    for (const [tool, num] of map)
      running.set(tool, num + (running.get(tool) || 0));
    return {
      month: months[first + i],
      values: new Map(running),
      rank: order(running),
    };
  });
}
const series = monthSeries(data.rows),
  raceEnd = series.length - 1;
const tiedLeaders = [...full.tools].filter(
  ([, v]) => v === full.rank[0]?.[1],
).length;
const leader = full.rank[0]?.[0],
  leadMonths = series.filter(
    (m, i) =>
      i &&
      series[i - 1].rank[0][0] !== m.rank[0][0] &&
      m.rank[0][1] > m.rank[1]?.[1],
  );
const tally = {
  kind: "nights",
  label: "After midnight",
  title: quantity(full.night, "late night") + ".",
  body:
    "You sent " +
    quantity(full.late, "prompt") +
    " between midnight and 6 am. You used AI on " +
    quantity(full.days.size, "date") +
    " in all.",
  point: full.best
    ? "Longest streak  ·  " + quantity(full.best, "night")
    : "All quiet after midnight.",
};
const question = {
  kind: "guess",
  art: "nights",
  label: "Take a guess",
  title: "How many late nights?",
  body:
    "You used AI on " +
    quantity(full.days.size, "date") +
    ". How many had a prompt between midnight and 6 am?",
  point: "",
};
const hourly = {
  kind: "hour",
  label:
    full.bins.filter((v) => v === full.bins[full.peak]).length > 1
      ? "Tied for busiest hour"
      : "Busiest hour",
  title: full.peak === 0 ? "Midnight." : hourLabel(full.peak) + ".",
  body:
    "You sent " +
    quantity(full.bins[full.peak], "prompt") +
    " between " +
    hourLabel(full.peak) +
    " and " +
    hourLabel((full.peak + 1) % 24) +
    ". That’s " +
    Math.round(
      (100 * full.bins[full.peak]) / (full.peak < 6 ? full.late : full.total),
    ) +
    "% of " +
    (full.peak < 6 ? "your late prompts." : "all your prompts."),
  point: full.mid
    ? full.quiet +
      " of " +
      quantity(full.mid, "late night") +
      " had no prompts in the 11 pm hour."
    : "",
};
const ranking = {
  kind: "ranking",
  label: "After midnight  /  Top tools",
  title:
    series.length > 1 && full.tools.size > 1
      ? "Who took the lead?"
      : "Your night shift.",
  body: "Your top tools by total prompts between midnight and 6 am.",
  point: !full.rank.length
    ? ""
    : tiedLeaders > 1
      ? quantity(tiedLeaders, "tool") +
        " tied at " +
        quantity(full.rank[0][1], "prompt") +
        " each."
      : leader +
        " finished first with " +
        quantity(full.rank[0][1], "prompt") +
        ".",
};
const stories = data.moments.map((m, i) => ({
  kind: "story",
  art:
    m.art ||
    ["moon", "alarm", "laptop", "cursor", "chat", "bulb", "hourglass"][i % 7],
  label:
    m.trace[m.quote_index][1] + "   ·   " + time(m.trace[m.quote_index][0]),
  title: m.headline,
  body: m.caption,
  point: "“" + m.punchline + "”",
  trace: m.trace,
  quoteIndex: m.quote_index,
  revealMark: ToolMarks.has(i) ? i : null,
}));
const award = data.moments[0]?.award;
const finale = {
  kind: "finale",
  label: award ? "Most likely to" : "The year in review",
  title: award || "My year after midnight.",
  body: award
    ? stories[0].point
    : quantity(full.total, "prompt") +
      " across " +
      quantity(full.days.size, "active date") +
      ".",
  point: award
    ? stories[0].label
    : quantity(full.night, "late night") +
      "   ·   " +
      quantity(full.late, "late prompt"),
};
const slides = [];
if (stories.length) slides.push(stories[0]);
const quizAt = slides.length;
slides.push(full.days.size >= 3 && full.night ? question : tally);
if (stories[1]) slides.push(stories[1]);
slides.push(hourly);
if (stories[2]) slides.push(stories[2]);
if (full.rank.length) slides.push(ranking);
slides.push(...stories.slice(3), finale);
$("meta").textContent =
  (demo ? "Synthetic demo" : data.mode + " history") +
  "   ·   " +
  data.zone +
  "   ·   " +
  quantity(full.total, "prompt");

// Keep the question winnable even with a very short or sparse history.
function optionsFor(target, total) {
  const step = Math.max(1, Math.round(0.16 * total)),
    slot = (target + data.year) % 3;
  if (total < 3) return [];
  const picks = new Set([target]);
  for (let i = 0; i < 3; i++)
    picks.add(clamp(target + (i - slot) * step, 0, total));
  for (let d = 1; picks.size < 3; d++)
    for (const v of [target - d, target + d])
      if (v >= 0 && v <= total && picks.size < 3) picks.add(v);
  return [...picks].sort((a, b) => a - b);
}
const dateDots = months.flatMap((m, month) => {
  const len = new Date(Date.UTC(data.year, month + 1, 0)).getUTCDate();
  return Array.from({ length: len }, (_, day) => ({
    key: data.year + "-" + pad(month + 1) + "-" + pad(day + 1),
    month,
    day,
    phase: (month + (day + 1) / len) / 12,
  }));
});
function dial(c, stats, t, hidden = false, reveal = 1) {
  local(c, 480, 420, 0, 1, () => {
    let progress = ease(t / 1.34),
      answer = ease(reveal);
    oval(c, 0, 0, 207, 207, "#061f2555", 2, "#adfff142");
    for (let i = 0; i < 12; i++) {
      let a = (i * TAU) / 12;
      lettering(
        c,
        months[i],
        382 * Math.sin(a),
        -382 * Math.cos(a) + 9,
        26,
        "#c4e5e2",
        500,
        -0.015,
      );
    }
    for (const { key, month, day, phase } of dateDots) {
      let item = stats.days.get(key),
        late = !!item?.late,
        col = day % 5,
        row = Math.floor(day / 5);
      let a =
        TAU * (month / 12 + (col - 2) / 74) +
        (1 - progress) * (-0.8 - 0.4 * phase);
      let r =
        (236 + row * 18.6) * (1 - 0.38 * (1 - progress)) +
        (hidden ? Math.sin(phase * TAU * 3 - t * 2) * 5 : 0);
      let w = smooth((answer - phase * 0.87) * 8);
      let glow = !hidden && late ? w : 0;
      let active = hidden ? "#84f0d969" : item ? "#ccede55e" : "#b7d7db25";
      dot(
        c,
        r * Math.sin(a),
        -r * Math.cos(a),
        5.8 + glow * 1.85,
        glow > 0.05 ? "#8af9db" : active,
      );
      if (hidden && Math.abs(frac(t * 0.28) - phase) < 0.018)
        dot(c, r * Math.sin(a), -r * Math.cos(a), 7.2, ivory);
    }
    local(
      c,
      0,
      0,
      hidden ? 0.06 * Math.sin(t * 2) : 0,
      hidden ? 0.985 + 0.035 * Math.cos(t * 2) : 1,
      () => {
        lettering(
          c,
          hidden
            ? "?"
            : n(
                Math.round(
                  (100 * stats.night * answer) / Math.max(1, stats.days.size),
                ),
              ) + "%",
          0,
          42,
          hidden ? 204 : 129,
          "#edfff6",
          700,
          -0.069,
        );
        lettering(
          c,
          hidden ? "LATE NIGHTS" : "OF ACTIVE DATES",
          0,
          102,
          hidden ? 24 : 21,
          "#92f7e1",
          600,
          0.11,
        );
      },
    );
  });
}
function barsArt(c, t, stats, selected, range = false, compact = false) {
  const max = Math.max(...stats.bins, 1),
    bw = 36,
    offset = 66,
    peak = stats.peak;
  const marker = offset + bw * selected;
  let k = ease(t / 1.1);
  const height = (i) => 12 + (371 * stats.bins[i]) / max;
  if (compact) {
    lettering(c, "PROMPTS BY HOUR", 480, 103, 32, "#ffdf92", 600, 0.08);
  } else {
    lettering(
      c,
      hourLabel(selected),
      48,
      104,
      82,
      ivory,
      700,
      -0.055,
      "left",
      375,
    );
    lettering(
      c,
      quantity(stats.bins[selected], "prompt"),
      910,
      102,
      44,
      "#ffdf92",
      500,
      -0.025,
      "right",
      449,
    );
  }
  for (let j = 0; j < 4; j++) rect(c, 47, 584 - 128 * j, 864, 2, 1, "#fff2");
  for (let i of hours) {
    let ratio = pop((t - 0.014 * i) / 0.92),
      x = offset + bw * i,
      h = height(i) * ratio;
    let color =
      i === selected
        ? ivory
        : i === peak
          ? "#ffde7a"
          : i < 6
            ? "#ff9960"
            : "#ffe5c975";
    for (let y = 0; y < h; y += 17) {
      let radius = Math.min(1, (h - y) / 13);
      rect(c, x - 13, 584 - y, 26, 12 * radius, 6, color);
    }
    if (i % 3 === 0)
      lettering(c, pad(i), x, 655, 29, i === selected ? ivory : "#e6d6cd", 500);
  }
  if (k > 0.15)
    sparkle(
      c,
      marker,
      562 - height(selected) * pop((t - 0.014 * selected) / 0.92) - 12,
      23 * k,
      "#ffdc72",
      t * 0.6,
    );
  if (!range) lettering(c, "Prompts by hour", 480, 772, 30, "#ffe8c6", 500, 0);
}
const raceColors = [
  "#bda7ff",
  "#93f5dd",
  "#ffad90",
  "#ffe07a",
  "#ff9dce",
  "#9bbcff",
];
const racers = [...full.tools].sort((a, b) => b[1] - a[1]).map(([a]) => a);
const raceColor = (app) => raceColors[racers.indexOf(app) % raceColors.length];
function standings(c, position, t = 4) {
  const j = Math.min(raceEnd, Math.floor(position)),
    a = series[j],
    b = series[Math.min(j + 1, raceEnd)];
  const f = smooth((position - j - 0.23) / 0.7);
  const names = [...new Set([...a.rank, ...b.rank].map(([app]) => app))];
  const best = mix(a.rank[0][1], b.rank[0][1], f);
  const rowGap = Math.min(150, 540 / Math.max(1, full.rank.length - 1)),
    y0 = 176 + (540 - (full.rank.length - 1) * rowGap) * 0.4;
  const snapshot = series[Math.round(position)];
  lettering(c, snapshot.month, 40, 90, 84, ivory, 700, -0.07, "left");
  lettering(
    c,
    "CUMULATIVE PROMPTS",
    920,
    76,
    23,
    "#e2dbfa",
    600,
    0.08,
    "right",
  );
  const rank = (s, app) => {
    let i = s.rank.findIndex(([name]) => name === app);
    return i < 0 ? 5 : i;
  };
  const ordered = names
    .map((app) => ({
      app,
      v: Math.round(mix(a.values.get(app) || 0, b.values.get(app) || 0, f)),
      from: rank(a, app),
      to: rank(b, app),
    }))
    .sort((x, y) => x.v - y.v);
  for (const { app, v, from, to } of ordered) {
    const i = mix(from, to, f),
      height = 17,
      y = y0 + rowGap * i;
    if (i > 4.99 || !v) continue;
    const color = raceColor(app),
      gain = ease((t - i * 0.055) / 0.6);
    const moved = from !== to;
    c.save();
    c.globalAlpha *=
      gain *
      clamp(1 - (i - 4) * 3) *
      (moved && to > from ? 1 - smooth(Math.sin(f * Math.PI) / 0.79) : 1);
    lettering(c, pad(Math.round(i) + 1), 43, y, 32, color, 600, -0.02, "left");
    let name = app.length > 32 ? app.slice(0, 30) + "…" : app;
    const withMark = ToolMarks.has(app);
    if (withMark) ToolMarks.draw(c, app, 148, y - 17, 67);
    lettering(
      c,
      name,
      withMark ? 204 : 120,
      y,
      43,
      "#faf7ff",
      600,
      -0.032,
      "left",
      withMark ? 506 : 590,
    );
    lettering(c, n(v), 915, y, 42, color, 600, -0.04, "right", 195);
    rect(c, 44, y + 25, 870, height, 9, "#ffffff19");
    rect(
      c,
      44,
      y + 25,
      Math.max(6, ((870 * v) / Math.max(best, 1)) * gain),
      height,
      9,
      color,
    );
    c.restore();
  }
}
// The same night sky sits behind every scene. Only the light changes.
function sky(c, w, h, s, phase = 0, portrait = false) {
  const [accent, glow, shine] = theme(s);
  c.save();
  c.scale(w, h);
  c.fillStyle = "#0e0e18";
  c.fillRect(0, 0, 1, 1);
  function light(x, y, rx, ry, a, b) {
    c.save();
    c.translate(x, y);
    c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, a);
    g.addColorStop(0.53, b);
    g.addColorStop(1, b.slice(0, 7) + "00");
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  let x = portrait ? 0.59 : 0.82,
    y = portrait ? 0.24 : 0.55;
  light(
    x,
    y,
    portrait ? 0.93 : 0.68,
    portrait ? 0.62 : 1.05,
    glow + "ed",
    glow + "88",
  );
  light(
    x + 0.08 * Math.sin(phase),
    y + 0.2 * Math.cos(phase),
    portrait ? 0.7 : 0.46,
    portrait ? 0.4 : 0.76,
    shine + "83",
    glow + "20",
  );
  light(-0.04, -0.15, 0.71, 0.82, glow + "97", glow + "3e");
  light(1.1, 1.1, 0.52, 0.47, shine + "69", glow + "55");
  c.restore();
}
function paper() {
  const g = document.createElement("canvas");
  g.width = g.height = 160;
  const p = g.getContext("2d"),
    bitmap = p.createImageData(160, 160);
  for (let i = 0; i < bitmap.data.length; i += 4) {
    const value = 180 * noise(i);
    bitmap.data.set([value, value, value, 255], i);
  }
  p.putImageData(bitmap, 0, 0);
  $("grain").style.backgroundImage = "url(" + g.toDataURL() + ")";
}
paper();
const surface = $("art"),
  ctx = surface.getContext("2d"),
  back = $("sky");
const snapshot = document.createElement("canvas");
snapshot.width = surface.width;
snapshot.height = surface.height;
let at = 0,
  view = "stories",
  active = full,
  playing = false,
  paused = reduced.matches,
  first = true,
  frame;
let elapsed = 0,
  playTime = 0,
  transition = 0,
  last = 0,
  prevScene,
  answerTime = -1,
  raceTime = 0,
  racePos = 0,
  racing = false,
  chosen = full.peak;
let pointer = [0, 0],
  tilt = [0, 0],
  loopReady = false,
  posterCache;
const mobile = matchMedia("(max-width:800px)");
const duration = () =>
  slides[at].kind === "ranking" ? Math.max(7, series.length * 0.61 + 2.55) : 7;
const raceLength = Math.max(2, raceEnd * 0.61);
function renderArt(c, s, t, options = {}) {
  const stats = options.stats || full;
  if (s.kind === "story")
    illustrate(c, s, t, { ...options, revealMark: s.revealMark, revealAge: t });
  if (s.kind === "guess" || s.kind === "nights")
    dial(c, stats, t, s.kind === "guess", options.reveal ?? 1);
  if (s.kind === "hour")
    barsArt(c, t, stats, options.hour ?? stats.peak, !!options.range);
  if (s.kind === "ranking") standings(c, options.position ?? raceEnd, t);
  if (s.kind === "finale") {
    if (!posterCache) {
      posterCache = document.createElement("canvas");
      posterCache.width = 1080;
      posterCache.height = 1350;
      panel(finale, posterCache, full);
    }
    local(c, 480, 418, 0, 1, () => trail(c, t, theme(s)[0]));
    for (let i = 0; i < 32; i++) {
      const f = frac(t * 0.17 + noise(i)),
        x = 90 + 765 * noise(i + 11) + 60 * Math.sin(f * 6 + i),
        y = 820 * f;
      c.save();
      c.globalAlpha *= Math.sin(f * Math.PI);
      local(c, x, y, t * 3 + i, 1, () =>
        rect(c, -6, -12, 12, 26, 3, raceColors[i % 6]),
      );
      c.restore();
    }
    local(
      c,
      480,
      420 + 9 * Math.cos(t * 1.6),
      -0.09 + 0.025 * Math.cos(t * 1.5) + 0.09 * (options.tilt || 0),
      0.56,
      () => {
        c.shadowColor = "#0008";
        c.shadowBlur = 45;
        c.shadowOffsetY = 27;
        rect(c, -540, -675, 1080, 1350, 40, ink);
        c.shadowColor = "transparent";
        const outline = new Path2D();
        outline.roundRect(-540, -675, 1080, 1350, 40);
        c.clip(outline);
        c.drawImage(posterCache, -540, -675);
        const x = -1300 + 2400 * frac(t / 3.6);
        let g = c.createLinearGradient(x, -600, x + 410, -430);
        g.addColorStop(0, "#fff0");
        g.addColorStop(0.54, "#ffffff30");
        g.addColorStop(1, "#fff0");
        c.fillStyle = g;
        c.fillRect(-540, -675, 1080, 1350);
      },
    );
  }
}
function drawSky() {
  const c = back.getContext("2d");
  if (prevScene && transition < 0.7) {
    sky(c, back.width, back.height, prevScene, 0, mobile.matches);
    c.globalAlpha = smooth(transition / 0.7);
  }
  sky(
    c,
    back.width,
    back.height,
    slides[at],
    0.5 * (1 - ease(transition / 0.7)),
    mobile.matches,
  );
  c.globalAlpha = 1;
}
function render() {
  const s = slides[at],
    t = paused ? 1.56 : elapsed;
  const arriving = !paused && transition < 0.92;
  const f = arriving ? ease(transition / 0.88) : 1;
  if (transition < 0.8 || paused) drawSky();
  ctx.clearRect(0, 0, surface.width, surface.height);
  ctx.save();
  ctx.scale(surface.width / 960, surface.height / 840);
  if (arriving && prevScene && transition < 0.39) {
    const k = smooth(transition / 0.39);
    ctx.save();
    ctx.globalAlpha = 1 - k;
    local(ctx, 480 - 150 * k, 420, -k * 0.32, 1 - 0.45 * k, () =>
      ctx.drawImage(snapshot, -480, -420, 960, 840),
    );
    ctx.restore();
  }
  if (arriving) {
    for (let i = 0; i < 72; i++) {
      const a = i * 2.4 + f * 0.6,
        r = 65 + noise(i) * 375;
      ctx.save();
      ctx.globalAlpha *= 0.84 * Math.sin(Math.PI * clamp(transition / 0.92));
      local(
        ctx,
        480 + Math.cos(a) * r * f,
        420 + Math.sin(a) * r * f,
        a,
        1,
        () => rect(ctx, -8, 0, 8 + noise(i + 34) * 26, 4, 2, theme(s)[0]),
      );
      ctx.restore();
    }
  }
  const interactive = s.kind === "story" || s.kind === "finale";
  for (let i = 0; i < 2; i++) tilt[i] += (pointer[i] - tilt[i]) * 0.18;
  const dx = interactive && !paused ? tilt[0] * 18 : 0,
    dy = interactive && !paused ? tilt[1] * 10 : 0;
  const enter = arriving ? pop(transition / 0.92) : 1;
  ctx.globalAlpha *= smooth(transition / 0.32);
  local(
    ctx,
    480 + dx + 68 * (1 - f),
    420 + dy + 24 * (1 - f),
    interactive ? (1 - f) * 0.2 : 0,
    0.67 + 0.33 * enter,
    () => {
      ctx.translate(-480, -420);
      renderArt(ctx, s, t, {
        hour: chosen,
        position: racePos,
        range: true,
        reveal: answerTime < 0 || paused ? 1 : (elapsed - answerTime) / 1.36,
        tilt: dx / 18,
      });
    },
  );
  ctx.restore();
}
function schedule() {
  if (
    !frame &&
    !document.hidden &&
    view === "stories" &&
    !document.querySelector("dialog[open]")
  )
    frame = requestAnimationFrame(tick);
}
function tick(now) {
  frame = 0;
  if (
    document.hidden ||
    view !== "stories" ||
    document.querySelector("dialog[open]")
  ) {
    last = 0;
    return;
  }
  let dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
  if (last && dt < 0.025 && transition > 1.1 && !racing) {
    schedule();
    return;
  }
  last = now;
  const s = slides[at];
  if (playing) {
    playTime += dt;
    $("stage").style.setProperty("--portion", clamp(playTime / duration()));
    if (s.kind === "guess" && playTime > 3.25) {
      reveal(null);
      return;
    }
    if (playTime >= duration()) {
      if (at === slides.length - 1) return stop();
      draw(at + 1);
      return;
    }
  }
  if (!paused) {
    elapsed += dt;
    transition += dt;
  }
  if (racing) {
    raceTime += dt;
    racePos = clamp((raceTime - 0.48) / raceLength) * raceEnd;
    if (paused) racePos = Math.floor(racePos);
    if (racePos === raceEnd) racing = false;
    readout();
  }
  if (!paused || s.kind === "ranking") render();
  if (
    playing ||
    racing ||
    (!paused &&
      (s.kind === "story" ||
        s.kind === "finale" ||
        s.kind === "guess" ||
        s.kind === "hour" ||
        elapsed < 2.6))
  )
    schedule();
}
function restart() {
  cancelAnimationFrame(frame);
  frame = 0;
  last = 0;
  render();
  schedule();
}
function setPlay() {
  $("stage").classList.toggle("playing", playing);
  $("auto").innerHTML =
    '<svg viewBox="0 0 24 24" fill="currentColor">' +
    (playing
      ? '<path d="M5 4h5v16H5zM14 4h5v16h-5z"/>'
      : '<path d="M6 4a1 1 0 0 1 1.5-.87l14 8a1 1 0 0 1 0 1.74l-14 8A1 1 0 0 1 6 20z"/>') +
    "</svg>";
  const label = playing ? "Pause stories" : "Play stories";
  $("auto").title = label;
  $("auto").setAttribute("aria-label", label);
}
function stop() {
  playing = false;
  playTime = 0;
  setPlay();
}
function go(i) {
  stop();
  draw(i);
}
function button(label, cls, click) {
  const b = document.createElement("button");
  b.textContent = label;
  b.className = cls;
  b.onclick = click;
  $("options").append(b);
  return b;
}
function headline(kind, value) {
  const title = $("title");
  title.replaceChildren();
  const words = value.split(" ");
  const numeric = kind === "nights" || kind === "hour";
  const split = numeric
    ? 1
    : Math.max(
        1,
        words.length -
          (words.length >= 3 && words.slice(-2).join(" ").length <= 16 ? 2 : 1),
      );
  title.className = numeric ? "number" : value.length > 29 ? "compact" : "";
  if (words.length < 2) {
    title.textContent = value;
    return;
  }
  const em = document.createElement("em");
  em.textContent = words.slice(split).join(" ");
  title.append(words.slice(0, split).join(" ") + " ", em);
}
function storyCopy(s) {
  $("eyebrow").textContent = s.label;
  if (s.kind === "story")
    ToolMarks.attach($("eyebrow"), s.trace[s.quoteIndex][1]);
  headline(s.kind, s.title);
  $("caption").textContent = s.body;
  $("punch").textContent = s.point;
  $("options").replaceChildren();
  if (s.kind === "guess") {
    for (let v of optionsFor(full.night, full.days.size)) {
      const b = button(n(v), "choice", () => reveal(v));
      b.setAttribute("aria-label", "Guess " + quantity(v, "night"));
    }
  }
  if (s.kind === "finale") {
    button("Save my card", "solid", () => $("headSave").click());
    button("Make video", "make", () => $("makeVideo").click());
    button("Plan tomorrow  →", "thin", () => switchView("wind"));
  }
  if (s.kind === "ranking") {
    $("punch").textContent = "";
    if (leadMonths.length && series.length > 1)
      $("caption").textContent =
        "Watch your top tools trade places as the year unfolds. Each bar counts prompts from midnight to 6 am.";
  }
}
function reveal(value) {
  const by = value == null ? null : Math.abs(value - full.night);
  slides[quizAt] = {
    ...tally,
    label:
      by === null
        ? "The answer"
        : by === 0
          ? "Right on the money."
          : "You guessed " + n(value) + "  ·  Off by " + n(by),
  };
  if (!playing || value != null) stop();
  draw(quizAt, true);
  answerTime = 0;
  if (value != null) $("next").focus({ preventScroll: true });
}
function readout() {
  const s = slides[at],
    isRace = s.kind === "ranking";
  if (!isRace && s.kind !== "hour") return;
  const ix = isRace ? Math.round(racePos) : chosen;
  const current = isRace ? series[ix] : null;
  const label = isRace ? current.month : hourLabel(chosen);
  const stamp = s.kind + "-" + ix + "-" + racing + "-" + (racePos === raceEnd);
  if ($("current").dataset.stamp === stamp) return;
  $("current").dataset.stamp = stamp;
  $("current").textContent = label;
  $("scrub").value = ix;
  const summary = isRace
    ? label + " · " + current.rank.map(([a, k]) => a + " " + n(k)).join(", ")
    : label + " · " + hourCount(chosen);
  $("scrub").setAttribute("aria-valuetext", summary);
  $("artText").textContent = summary;
  if (isRace) {
    $("race").textContent = racing
      ? "Pause"
      : racePos >= raceEnd
        ? "Replay"
        : "Resume";
    if (leadMonths.length > 1) $("caption").textContent = ranking.body;
    if (!racing && racePos === raceEnd) {
      $("punch").textContent = ranking.point;
      if (leadMonths.length > 1) {
        const [first, last] = leadMonths.slice(-2);
        $("caption").textContent =
          first.rank[0][0] +
          " led in " +
          first.month +
          ". " +
          last.rank[0][0] +
          " took the lead in " +
          last.month +
          ". The race counts prompts from midnight to 6 am.";
      }
    } else
      $("punch").textContent =
        "Through " +
        label +
        "  ·  " +
        current.rank[0][0] +
        "  ·  " +
        n(current.rank[0][1]);
  }
}
function draw(i, answer = false) {
  const previous = slides[at];
  if (!first) {
    const g = snapshot.getContext("2d");
    g.clearRect(0, 0, snapshot.width, snapshot.height);
    g.drawImage(surface, 0, 0);
  }
  prevScene = first ? null : previous;
  first = false;
  at = (i + slides.length) % slides.length;
  if (at === 0 && !answer && full.days.size >= 3 && full.night)
    slides[quizAt] = question;
  const s = slides[at],
    stage = $("stage"),
    isRace = s.kind === "ranking",
    isHour = s.kind === "hour";
  elapsed = 0;
  transition = paused || answer ? 1 : 0;
  answerTime = answer ? 0 : -1;
  if (!answer) playTime = 0;
  stage.style.setProperty("--portion", playTime / duration());
  stage.dataset.kind = s.kind;
  const [accent, glow, shine] = theme(s);
  for (let [k, v] of Object.entries({ accent, glow, shine }))
    stage.style.setProperty("--" + k, v);
  $("dismiss").click();
  $("pos").textContent = pad(at + 1) + " / " + pad(slides.length);
  $("prev").disabled = at === 0;
  $("next").textContent =
    s.kind === "guess"
      ? "Reveal  →"
      : at === slides.length - 1
        ? "Replay  ↻"
        : "Next  →";
  $("proof").textContent = s.trace ? "Timeline ↗" : "Activity ↗";
  $("artText").textContent = "";
  delete $("current").dataset.stamp;
  storyCopy(s);
  $("details").hidden = !((isRace && raceEnd > 0) || isHour);
  $("scrub").setAttribute(
    "aria-label",
    isRace ? "Month of cumulative tool ranking" : "Inspect hour",
  );
  $("scrub").max = isRace ? Math.max(raceEnd, 0) : 23;
  $("race").hidden = !isRace;
  racing = !!(isRace && raceEnd > 0 && !paused);
  raceTime = 0;
  racePos = racing ? 0 : Math.max(raceEnd, 0);
  chosen = full.peak;
  readout();
  for (const [k, b] of [...$("segments").children].entries()) {
    b.className = k < at ? "past" : k === at ? "active" : "";
    b.setAttribute("aria-current", k === at ? "step" : "false");
    b.title = slides[k].title;
    b.setAttribute("aria-label", "Story " + (k + 1) + ", " + b.title);
  }
  $("scene").classList.remove("reveal");
  void $("scene").offsetWidth;
  if (!paused) $("scene").classList.add("reveal");
  drawSky();
  restart();
}
slides.forEach((s, i) => {
  let b = document.createElement("button");
  b.append(document.createElement("i"));
  b.onclick = () => go(i);
  $("segments").append(b);
});
function next() {
  if (slides[at].kind === "guess") {
    stop();
    reveal(null);
  } else go(at + 1);
}
$("next").onclick = next;
$("prev").onclick = () => go(at - 1);
// Tweened values are only for motion. Stopping always lands on a real month.
function seekMonth(position) {
  racing = false;
  racePos = Math.round(position);
  raceTime = 0.48 + (racePos / Math.max(1, raceEnd)) * raceLength;
  readout();
  render();
}
$("auto").onclick = () => {
  if (playing) {
    if (racing) seekMonth(racePos);
    return stop();
  }
  if (at === slides.length - 1) draw(0);
  if (slides[at].kind === "ranking" && racePos < raceEnd) racing = true;
  playing = true;
  playTime = 0;
  setPlay();
  schedule();
};
$("race").onclick = () => {
  stop();
  if (racing) return seekMonth(racePos);
  if (racePos === raceEnd) {
    raceTime = 0;
    racePos = 0;
  }
  racing = true;
  readout();
  restart();
};
$("scrub").oninput = () => {
  stop();
  if (slides[at].kind === "ranking") return seekMonth(Number($("scrub").value));
  chosen = Number($("scrub").value);
  readout();
  render();
};
function motion(value) {
  paused = value;
  $("motion").textContent = paused ? "Enable motion" : "Pause motion";
  if (paused) {
    transition = 1;
    if (loopReady && slides[at].kind === "ranking") seekMonth(racePos);
    $("scene").classList.remove("reveal");
  }
  if (loopReady) restart();
}
$("motion").onclick = () => {
  stop();
  motion(!paused);
};
reduced.onchange = (e) => motion(e.matches);
motion(paused);
loopReady = true;
setPlay();
surface.onpointermove = (e) => {
  const bounds = surface.getBoundingClientRect();
  pointer = [
    ((e.clientX - bounds.left) / bounds.width) * 2 - 1,
    ((e.clientY - bounds.top) / bounds.height) * 2 - 1,
  ];
  if (slides[at].kind === "hour" && e.pointerType === "mouse") {
    const w = Math.min(bounds.width, (bounds.height * 8) / 7);
    const x = ((e.clientX - bounds.left - 0.5 * (bounds.width - w)) * 960) / w;
    chosen = clamp(Math.round((x - 66) / 36), 0, 23);
    readout();
    render();
  }
};
surface.onpointerleave = () => (pointer = [0, 0]);
surface.onclick = () => {
  const s = slides[at];
  if (s.kind === "finale") $("headSave").click();
  else if (s.kind === "story" && !paused) go(at);
};
$("dismiss").onclick = () => {
  $("proofBox").hidden = true;
  $("proof").setAttribute("aria-expanded", "false");
};
$("proof").onclick = () => {
  const s = slides[at];
  stop();
  if (!s.trace) return switchView("activity");
  $("proofBox").hidden = !$("proofBox").hidden;
  $("proof").setAttribute("aria-expanded", !$("proofBox").hidden);
  $("proofTitle").textContent = demo ? "Demo timeline" : "Private timeline";
  $("trace").replaceChildren();
  for (const [j, [iso, tool]] of s.trace.entries()) {
    let li = document.createElement("li"),
      t = document.createElement("time");
    t.textContent = pretty(iso.slice(0, 10)) + "   " + iso.slice(11, 19);
    li.append(t, tool + (j === s.quoteIndex ? " · Quote" : ""));
    $("trace").append(li);
  }
};
$("about").onclick = () => {
  stop();
  $("info").showModal();
};
for (const d of document.querySelectorAll("dialog"))
  d.onclose = () => restart();
document.addEventListener("keydown", (e) => {
  if (
    view !== "stories" ||
    document.querySelector("dialog[open]") ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey ||
    e.target.matches("input, select")
  )
    return;
  if (e.key === "ArrowRight") next();
  if (e.key === "ArrowLeft" && at > 0) go(at - 1);
  if (e.key === "Escape") $("dismiss").click();
  if (e.code === "Space" && !e.target.closest("button,a")) {
    e.preventDefault();
    $("auto").click();
  }
});
let touch;
$("scene").ontouchstart = (e) =>
  (touch =
    e.touches.length === 1 && !e.target.closest("input,button")
      ? e.touches[0]
      : null);
$("scene").ontouchend = (e) => {
  if (!touch) return;
  let d = e.changedTouches[0].clientX - touch.clientX,
    dy = e.changedTouches[0].clientY - touch.clientY;
  if (Math.abs(d) > Math.max(50, Math.abs(dy) * 1.5)) {
    if (d < 0) next();
    else if (at) go(at - 1);
  }
  touch = null;
};
function switchView(id) {
  stop();
  view = id;
  document.body.classList.toggle("on-air", id === "stories");
  for (let b of document.querySelectorAll("nav button")) {
    let selected = id === b.dataset.view;
    b.setAttribute("aria-pressed", selected);
    $(b.dataset.view).hidden = !selected;
  }
  $("headSave").hidden = id === "wind";
  $("saveLabel").textContent =
    id === "activity" ? "Save summary" : "Save story";
  if (id === "activity") activity();
  if (id !== "stories") $("dismiss").click();
  else if (!first) restart();
}
for (const b of document.querySelectorAll("nav button"))
  b.onclick = () => switchView(b.dataset.view);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) restart();
});
mobile.onchange = () => {
  drawSky();
  restart();
};
