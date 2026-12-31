// Public-sized PNGs are redrawn without the private timeline or filter values.
function block(
  c,
  str,
  x,
  y,
  width,
  height,
  size,
  color,
  weight = 500,
  leading = 1.12,
  spacing = -0.035,
  center = false,
) {
  let lines;
  do {
    c.font = weight + " " + size + "px 'Helvetica Neue',Arial,sans-serif";
    c.letterSpacing = size * spacing + "px";
    lines = [""];
    for (const word of str.split(" ")) {
      const line = (lines.at(-1) + " " + word).trim();
      if (c.measureText(line).width <= width) {
        lines[lines.length - 1] = line;
        continue;
      }
      if (lines.at(-1)) lines.push("");
      for (const ch of word) {
        if (c.measureText(lines.at(-1) + ch).width > width) lines.push(ch);
        else lines[lines.length - 1] += ch;
      }
    }
    if (lines.length * size * leading <= height) break;
    size -= 2;
  } while (size > 15);
  if (lines.length === 2) {
    let longest = Math.max(...lines.map((s) => c.measureText(s).width));
    const tokens = str.split(" ");
    for (let j = 1; j < tokens.length; j++) {
      const pair = [tokens.slice(0, j).join(" "), tokens.slice(j).join(" ")];
      const w = Math.max(...pair.map((s) => c.measureText(s).width));
      if (w < longest) {
        longest = w;
        lines = pair;
      }
    }
  }
  if (center) y += (height - lines.length * size * leading) / 2;
  c.fillStyle = color;
  c.textAlign = "left";
  lines.forEach((line, i) =>
    c.fillText(line, x, y + size * (0.85 + i * leading), width),
  );
  return y + size * leading * lines.length;
}
function brandMark(c, x, y, color, accent, scale = 1) {
  local(c, x, y, 0, scale, () => {
    path(c, "M16 -32 A34 34 0 1 0 34 16 Q-17 22 16 -32", color, 0);
    sparkle(c, 28, -20, 19, accent);
  });
}
function coverBrand(c, fg, accent) {
  brandMark(c, 94, 85, fg, accent, 0.84);
  lettering(c, "Sleep Wrapped", 143, 100, 44, fg, 700, -0.046, "left");
  lettering(
    c,
    (demo ? "DEMO    /    " : "") + data.year,
    1008,
    96,
    32,
    fg,
    600,
    0.025,
    "right",
  );
}
function finalePoster(c, s) {
  c.fillStyle = "#ffe69e";
  c.fillRect(0, 0, 1080, 1350);
  for (let i = 0; i < 23; i++) {
    const r = 135 + i * 26;
    oval(c, 948, 14, r, r, null, 3, "#cd632623");
  }
  coverBrand(c, ink, "#d84738");
  local(c, 168, 93, 0, 0.765, () =>
    illustrate(c, stories[0] || { art: "moon" }, 1.6, {
      bare: true,
      scale: 0.96,
    }),
  );
  sparkle(c, 178, 318, 58, "#ea6953", -0.18, 6);
  sparkle(c, 862, 563, 77, "#a793ff", 0.21, 6);
  sparkle(c, 236, 585, 35, ivory, 0.2, 7);
  lettering(c, s.label.toUpperCase(), 71, 774, 32, ink, 650, 0.095, "left");
  block(c, s.title, 64, 801, 944, 218, 100, ink, 750, 1.01, -0.046);
  const left = 73,
    top = 1060;
  c.save();
  c.setLineDash([12, 11]);
  path(c, "M0 1058H1080", null, 3, "#3c2e19aa");
  c.restore();
  for (const edge of [0, 1080]) dot(c, edge, top, 24, ink);
  for (const [i, [num, label]] of [
    [full.night, "Late nights"],
    [full.late, "Late prompts"],
    [full.best, "Longest streak"],
  ].entries()) {
    const x = left + i * 320;
    lettering(c, n(num), x, 1166, 80, ink, 700, -0.0491, "left", 298);
    lettering(c, label, x, 1218, 31, ink, 500, -0.02, "left", 307);
  }
  rect(c, 0, 1261, 1080, 89, 0, ink);
  lettering(
    c,
    "github.com/yongquantan/sleep-wrapped",
    72,
    1318,
    32,
    ivory,
    500,
    -0.018,
    "left",
  );
}
function panel(
  s,
  canvas = $("poster"),
  stats = view === "activity" ? active : full,
) {
  const c = canvas.getContext("2d");
  if (s.kind === "guess" || (s.kind === "nights" && stats === full)) s = tally;
  const [accent] = theme(s);
  c.save();
  c.lineCap = c.lineJoin = "round";
  c.textBaseline = "alphabetic";
  if (s.kind === "finale") {
    finalePoster(c, s);
    c.restore();
    return;
  }
  sky(c, 1080, 1350, s, 0, true);
  coverBrand(c, ivory, accent);
  if (s.kind === "nights" || s.kind === "hour") {
    const yearly = s.kind === "nights",
      filtered = stats !== full;
    const subtitle = yearly
      ? filtered
        ? s.label
        : yearFact(stats.night)
      : s.label;
    block(c, s.title, 67, 159, 951, 148, 126, ivory, 720, 1.02, -0.05);
    lettering(c, subtitle, 74, 369, 65, accent, 520, -0.039, "left", 935);
    local(c, 60, yearly ? 276 : 330, 0, 1, () => {
      if (yearly) nightGrid(c, stats, 2, { compact: true });
      else barsArt(c, 2, stats, stats.peak, true, true);
    });
    if (yearly) {
      const desc = filtered
        ? s.body
        : quantity(stats.late, "prompt") + " from midnight to 6 am.";
      block(c, desc, 72, 973, 932, 122, 51, ivory, 540);
      block(c, s.point, 72, 1120, 932, 85, 47, accent, 550);
    } else {
      block(c, s.body, 72, 1057, 932, 163, 49, ivory, 500);
    }
  } else if (s.kind === "ranking") {
    block(
      c,
      "Your top tools",
      68,
      172,
      955,
      134,
      106,
      ivory,
      700,
      1.04,
      -0.048,
    );
    block(c, "Prompts between midnight and 6 am", 74, 310, 930, 91, 42, accent);
    local(c, 57, 405, 0, 1, () => standings(c, raceEnd, 3.6));
  } else {
    const isStory = s.kind === "story";
    const artScale = isStory ? 0.57 : 0.64;
    local(c, isStory ? 500 : 445, 97, 0, artScale, () =>
      renderArt(c, s, 1.6, { stats }),
    );
    if (isStory) {
      const [stamp, tool] = s.trace[s.quoteIndex];
      lettering(c, time(stamp), 68, 387, 79, accent, 700, -0.049, "left", 430);
      const logo = ToolMarks.has(tool);
      if (logo) ToolMarks.draw(c, tool, 103, 441, 62);
      block(c, tool, logo ? 152 : 72, 418, logo ? 320 : 399, 88, 40, ivory);
    } else block(c, s.label, 73, 350, 370, 142, 48, accent, 600);
    const bottom = block(
      c,
      s.title,
      66,
      577,
      952,
      222,
      106,
      ivory,
      700,
      1.025,
      -0.046,
    );
    const bodyBottom = block(
      c,
      s.body,
      73,
      Math.max(768, bottom + 24),
      930,
      205,
      48,
      "#e5e3f2",
      450,
      1.19,
      -0.022,
    );
    const y = Math.max(1030, bodyBottom + 30);
    if (isStory) {
      rect(c, 68, y, 944, 1214 - y, [47, 47, 47, 9], accent);
      block(
        c,
        s.point,
        106,
        y + 12,
        865,
        1214 - y - 24,
        63,
        ink,
        650,
        1.11,
        -0.04,
        true,
      );
    } else block(c, s.point, 73, y, 930, 1214 - y, 60, accent, 600);
  }
  rect(c, 72, 1247, 936, 2, 1, "#ffffff35");
  lettering(
    c,
    "github.com/yongquantan/sleep-wrapped",
    72,
    1308,
    32,
    "#deddea",
    500,
    -0.015,
    "left",
  );
  c.restore();
}
