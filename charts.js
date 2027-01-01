// These dot charts use the same 960 × 840 drawing space in the player,
// the movie and the PNGs. The calendar is exact. Plot heights are scaled.
const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const calendar = months.map((_, m) => {
  const length = new Date(Date.UTC(data.year, m + 1, 0)).getUTCDate();
  return Array.from(
    { length },
    (_, i) => data.year + "-" + pad(m + 1) + "-" + pad(i + 1),
  );
});
const yearLength = calendar.flat().length;
function nightReading(stats, month) {
  const dates = calendar[month];
  if (dates && !dates.some((date) => stats.days.has(date))) return "No records";
  const count = dates
    ? dates.filter((date) => stats.days.get(date)?.late).length
    : stats.night;
  return n(count) + " of " + (dates?.length ?? yearLength) + " nights";
}

function yearFact(count) {
  if (count === yearLength) return "Every night of " + data.year + ".";
  if (count * 2 === yearLength) return "Half the year.";
  if (count * 2 > yearLength && count * 3 < yearLength * 2)
    return "Over half the year.";
  const pct = Math.round((count * 1000) / yearLength) / 10;
  return n(pct) + "% of the year.";
}

// Batch circles of the same colour in a single path for real-time preview.
function pixel(path, x, y, r) {
  if (r <= 0) return;
  path.moveTo(x + r, y);
  path.arc(x, y, r, 0, TAU);
}
function lightDots(c, path, color, blur = 0) {
  c.save();
  c.fillStyle = color;
  if (blur) {
    c.shadowBlur = blur * Math.hypot(c.getTransform().a, c.getTransform().b);
    c.shadowColor = color + "66";
  }
  c.fill(path);
  c.restore();
}

const calendarY = 184,
  monthStep = 40;
const mystery = [
  "0111110",
  "1100011",
  "1000011",
  "0000111",
  "0001100",
  "0011000",
  "0011000",
  "0000000",
  "0011000",
  "0011000",
];

// Rows share a baseline, with a narrower cell for the numeral one.
const dotFont =
  `..#####.. ...###. ..#####.. ..#####.. ....###.. ######### ..#####.. ######### ..#####.. ..#####..
.#######. ..####. .#######. .#######. ...####.. ######### .#######. ######### .#######. .#######.
###...### .#####. ###...### ###...### ...####.. ###...... ###...### ......### ###...### ###...###
###...### ######. ###...### ###...### ..#####.. ###...... ###...... ......### ###...### ###...###
###...### ...###. ......### ......### .###.##.. #######.. ###...... .....###. ###...### ###...###
###...### ...###. .....###. ...#####. .##..##.. ########. ########. .....###. .#######. .########
###...### ...###. ....###.. ...#####. ###..##.. ......### ######### ....###.. ..#####.. ..#######
###...### ...###. ...###... ......### ##...##.. ......### ###...### ....###.. .#######. ......###
###...### ...###. ..###.... ......### ######### ......### ###...### ...###... ###...### ......###
###...### ...###. .###..... ###...### ######### ###...### ###...### ...###... ###...### ###...###
###...### ...###. ###...... ###...### .....##.. ###...### ###...### ..###.... ###...### ###...###
.#######. .###### ######### .#######. .....##.. .#######. .#######. ..###.... .#######. .#######.
..#####.. .###### ######### ..#####.. .....##.. ..#####.. ..#####.. .###..... ..#####.. ..#####..`
    .split("\n")
    .map((row) => row.split(" "));

function dotNumber(count) {
  const digits = [...String(count)];
  const rows = dotFont.map((row) =>
    digits.map((digit) => row[digit]).join("."),
  );
  const points = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++)
      if (row[x] === "#") points.push({ x, y });
  });
  // A legible digit takes many dots even for a single night. Surplus
  // strokes dissolve. On busier calendars several dates share a launch point.
  const length = Math.max(count, points.length);
  const dots = Array.from({ length }, (_, i) => ({
    ...points[Math.floor((i * points.length) / length)],
    night: null,
  }));
  for (let i = 0; i < count; i++)
    dots[Math.floor((i * length) / count)].night = i;
  return { width: rows[0].length, dots };
}

function nightTimeline(count) {
  const fps = count > 106 ? 60 : 30;
  const lightAt = Array.from(
    { length: count },
    (_, i) => 1.78 + 1.72 * (i / Math.max(1, count - 1)),
  );
  return { fps, lightAt };
}

const compactStart = 82,
  compactStep = 28;
function nightPositions(stats) {
  return calendar.flatMap((days, m) =>
    days.flatMap((date, d) =>
      stats.days.get(date)?.late
        ? [[compactStart + d * compactStep, calendarY + m * monthStep]]
        : [],
    ),
  );
}

function nightGrid(
  c,
  stats,
  t,
  { hidden = false, reveal = 1, month = -1, compact = false, lightAt } = {},
) {
  const accent = tones.nights[0];
  const selected = month >= 0 && !hidden;
  const start = compact ? compactStart : 110;
  const step = compact ? compactStep : 26.6;
  const on = new Path2D(),
    off = new Path2D(),
    empty = new Path2D(),
    flare = new Path2D();
  const advance = clamp(reveal) * 1.16;
  let night = 0;
  if (!compact) {
    const title = selected ? months[month] : String(data.year);
    lettering(c, title, 27, 101, 72, ivory, 700, -0.052, "left");
    lettering(
      c,
      hidden ? "One dot per night" : nightReading(stats, month),
      923,
      96,
      45,
      accent,
      550,
      -0.025,
      "right",
      600,
    );
  }
  for (const [m, dates] of calendar.entries()) {
    const y = calendarY + m * monthStep;
    const focus = month === m;
    if (focus) rect(c, 9, y - 19, 940, 38, 19, "#7deed91e");
    lettering(
      c,
      months[m],
      compact ? 57 : 80,
      y + 10,
      compact ? 29 : 30,
      focus ? accent : "#bcc1ce",
      focus ? 700 : 500,
      -0.02,
      "right",
    );
    for (const [d, date] of dates.entries()) {
      const x = start + d * step;
      if (hidden) {
        const mark = mystery[m - 1]?.[d - 12] === "1";
        const wave = (Math.sin(t * 3 - d * 0.28 - m * 0.18) + 1) * 0.5;
        pixel(mark ? on : empty, x, y, mark ? 9.6 + 1.8 * wave : 4 + 2 * wave);
        continue;
      }
      const day = stats.days.get(date);
      if (lightAt) {
        // Only a recorded late night takes a turn. Keep both kinds of
        // unlit date on the calendar even before the first light arrives.
        if (!day?.late) {
          pixel(day ? off : empty, x, y, day ? 7.6 : 5.4);
          continue;
        }
        const age = t - lightAt[night++];
        if (age < 0) pixel(empty, x, y, 5.4);
        else {
          const newest = night === lightAt.length || t < lightAt[night];
          const glow = 1 - smooth(age / 0.12);
          pixel(newest && age < 0.12 ? flare : on, x, y, 10.2 + glow * 3.2);
        }
        continue;
      }
      const age = advance - ((m / 12) * 0.73 + (d / 31) * 0.27);
      const enter = smooth(age / 0.16);
      const flash = Math.sin(enter * Math.PI);
      const lit = day?.late > 0 && age > 0;
      const radius = lit ? 9.4 : day && age > 0 ? 7.6 : 5.4;
      const r = mix(5.4, radius, enter) + flash * 2 + (focus ? 1 : 0);
      pixel(
        lit ? (flash > 0.55 ? flare : on) : day && age > 0 ? off : empty,
        x,
        y,
        r,
      );
    }
  }
  lightDots(c, empty, "#373e4c");
  lightDots(c, off, "#727e8e");
  lightDots(c, on, accent, 11);
  lightDots(c, flare, "#edfffa", 16);
  if (!hidden && !compact) {
    for (const [x, col, label] of [
      [40, accent, "Late prompt"],
      [389, "#8795a7", "Earlier only"],
      [703, "#495465", "No record"],
    ]) {
      dot(c, x, 708, 9, col);
      lettering(c, label, x + 23, 718, 34, "#ccd1db", 500, -0.01, "left", 257);
    }
  }
}

const hourX = 66,
  hourStep = 36;
function barsArt(c, t, stats, selected, range = false, compact = false) {
  const max = Math.max(...stats.bins, 1),
    accent = tones.hour[0];
  const dots = new Path2D(),
    active = new Path2D(),
    tops = new Path2D();
  if (!compact) {
    dot(c, 73, 80, 38, accent);
    path(c, "M73 56 V80 H55", null, 7, "#17142b");
    lettering(
      c,
      hourLabel(selected),
      135,
      107,
      78,
      ivory,
      700,
      -0.054,
      "left",
      348,
    );
    lettering(
      c,
      quantity(stats.bins[selected], "prompt"),
      919,
      98,
      45,
      accent,
      550,
      -0.025,
      "right",
      425,
    );
  }
  // Three points per row let tall and short columns share the same scale.
  for (const i of hours) {
    const progress = ease((t - i * 0.014) / 0.88);
    const rows = stats.bins[i]
      ? Math.max(1, Math.round((stats.bins[i] / max) * (compact ? 59 : 50)))
      : 0;
    const height = rows * progress;
    const x = hourX + i * hourStep;
    const focus = i === selected;
    if (focus && rows) {
      const g = c.createLinearGradient(x, 620 - 9 * height, x, 632);
      g.addColorStop(0, accent + "22");
      g.addColorStop(1, accent + "00");
      rect(c, x - 16, 616 - 9 * height, 32, 9 * height + 15, 12, g);
    }
    for (let row = 0; row < height; row++) {
      const y = 619 - row * 9.1;
      const r = (focus ? 3.85 : 3.1) * Math.min(1, height - row);
      const chart = !focus ? dots : row >= rows - 2 ? tops : active;
      for (const col of [-1, 0, 1]) pixel(chart, x + col * 9.1, y, r);
    }
    if (i % 6 === 0 || i === 23) {
      lettering(
        c,
        hourLabel(i),
        x,
        687,
        31,
        focus ? accent : "#bac0cf",
        500,
        -0.015,
      );
    }
  }
  lightDots(c, dots, "#717389");
  lightDots(c, active, accent, 15);
  lightDots(c, tops, "#efedff", 17);
  if (!range) lettering(c, "Prompts by hour", 480, 777, 31, "#d9d9ea", 500, 0);
}

function rankingDots(c, y, ratio, color) {
  const dim = new Path2D(),
    lit = new Path2D();
  const steps = 108;
  const count = ratio <= 0 ? 0 : Math.max(1, Math.round(steps * clamp(ratio)));
  for (let i = 0; i < steps; i++) {
    for (const r of [-1, 0, 1])
      pixel(
        i < count ? lit : dim,
        47 + i * 8.08,
        y + r * 8,
        i < count ? 3.1 : 2.1,
      );
  }
  lightDots(c, dim, "#3d394f");
  lightDots(c, lit, color, 5);
}
