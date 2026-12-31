// A 960 × 840 artboard, shared by the player and exported cards.
// The time argument makes the drawings deterministic at any point in a replay.
const TAU = 2 * Math.PI,
  clamp = (x, min = 0, max = 1) => Math.max(min, Math.min(max, x)),
  mix = (a, b, t) => a + (b - a) * t,
  ease = (x) => 1 - (1 - clamp(x)) ** 3,
  smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x)),
  pop = (x) => 1 - Math.cos(clamp(x) * 7) * (1 - clamp(x)) ** 3,
  frac = (x) => x - Math.floor(x),
  noise = (i) => frac(Math.sin(i * 389.13 + 23.4) * 9823.171);
const ink = "#100f21",
  ivory = "#fff9e4",
  gold = "#ffcb52",
  lilac = "#bda9ff",
  blue = "#7087ff";
const tones = {
  moon: ["#ffd975", "#403270", "#8b62e9"],
  alarm: ["#b6c6ff", "#293887", "#687cff"],
  laptop: ["#ffad8b", "#782e40", "#ff775b"],
  cursor: ["#aff6cb", "#075657", "#42bebe"],
  chat: ["#ffadd3", "#652351", "#fa72ae"],
  bulb: ["#ffe182", "#61391c", "#ff914a"],
  hourglass: ["#c8b2ff", "#532286", "#a16cfc"],
  nights: ["#7df5d9", "#0c4b46", "#1eb59e"],
  hour: ["#a69aff", "#33276f", "#7967ff"],
  ranking: ["#c7b4ff", "#352768", "#9870fd"],
  finale: ["#ffe393", "#592456", "#db6287"],
};
function theme(s) {
  return tones[s.art || s.kind] || tones.moon;
}
function path(c, shape, fill, width = 9, color = ink) {
  const p = typeof shape === "string" ? new Path2D(shape) : shape;
  if (fill) {
    c.fillStyle = fill;
    c.fill(p);
  }
  if (width) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke(p);
  }
}
function rect(c, x, y, w, h, r, fill, width = 0, color = ink) {
  let p = new Path2D();
  p.roundRect(x, y, w, h, r);
  path(c, p, fill, width, color);
}
function oval(c, x, y, rx, ry, fill, width = 0, color = ink) {
  let p = new Path2D();
  p.ellipse(x, y, rx, ry, 0, 0, TAU);
  path(c, p, fill, width, color);
}
function dot(c, x, y, r, fill, width = 0, color = ink) {
  oval(c, x, y, r, r, fill, width, color);
}
function local(c, x, y, rotation, scale, paint) {
  c.save();
  c.translate(x, y);
  c.rotate(rotation);
  c.scale(scale, scale);
  paint();
  c.restore();
}
function lettering(
  c,
  str,
  x,
  y,
  size,
  fill = ivory,
  weight = 700,
  spacing = -0.045,
  align = "center",
  max = 940,
) {
  c.font = weight + " " + size + "px 'Helvetica Neue',Arial,sans-serif";
  c.letterSpacing = size * spacing + "px";
  c.textAlign = align;
  c.fillStyle = fill;
  c.fillText(str, x, y, max);
}
function sparkle(c, x, y, r, color, rotate = 0, edge = 0) {
  local(c, x, y, rotate, r / 50, () =>
    path(
      c,
      "M0 -50 Q6 -6 44 0 Q6 6 0 50 Q-6 6 -44 0 Q-6 -6 0 -50Z",
      color,
      edge,
    ),
  );
}
// Screen-print dots. The canvas pattern is reused for the life of the page.
let stipple;
function shade(c, shape, opacity = 0.25) {
  if (!stipple) {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 15;
    let ctx = tile.getContext("2d");
    dot(ctx, 3.8, 3.8, 2.8, ink);
    dot(ctx, 11.25, 11.25, 2.8, ink);
    stipple = c.createPattern(tile, "repeat");
  }
  c.save();
  c.globalAlpha *= opacity;
  path(c, shape, stipple, 0);
  c.restore();
}
function trail(c, t, accent, depth = 1) {
  const spin = t * 0.4;
  local(c, 0, 0, -0.39 + 0.035 * Math.sin(spin), 1, () => {
    const ring = new Path2D();
    ring.ellipse(0, 0, 460, 211, 0, 0, TAU);
    path(c, ring, null, 2, accent + "4d");
    c.save();
    c.lineDashOffset = -t * 18;
    c.setLineDash([2, 13]);
    oval(c, 0, 0, 482, 231, null, 3, accent + "54");
    c.restore();
    for (let i = 0; i < 3; i++) {
      const a = spin + 2.2 * i;
      dot(
        c,
        460 * Math.cos(a),
        211 * Math.sin(a),
        5 + i * 2,
        i === 2 ? gold : ivory,
      );
    }
  });
  for (let i = 0; i < 19; i++) {
    const a = ((i + 0.5) * TAU) / 19 + 0.045 * Math.sin(spin + i);
    const x = Math.cos(a) * (370 + noise(i) * 82),
      y = Math.sin(a) * (327 + noise(i + 10) * 64);
    if (i % 3 === 0)
      sparkle(
        c,
        x,
        y,
        depth * (26 + 11 * Math.sin(i + 2.5 * t)),
        i % 2 ? accent : ivory,
        0.3 * Math.cos(i + t),
      );
    else dot(c, x, y, 2 + noise(i) * 3, accent + "a6");
  }
}
function sleepy(c, t) {
  // The expression alternates between a doze and a quick peek.
  let open =
    smooth(((t % 4.4) - 2.7) * 7) * (1 - smooth(((t % 4.4) - 3.26) * 9));
  for (let x of [-50, 50]) {
    local(c, x, 0, 0, 1, () => {
      path(c, "M-23 0 Q0 26 23 0", null, 9);
      if (open > 0) oval(c, 0, 5, 13 * open, 22 * open, ink);
      oval(c, Math.sign(x) * 23, 35, 23, 10, "#ed775b");
    });
  }
  oval(c, 0, 46, 11 + 2 * Math.cos(t * 4), 13 + 4 * Math.cos(t * 4), ink);
}
function zeds(c, t, x, y, scale = 1) {
  for (let i = 0; i < 3; i++) {
    const k = frac(t * 0.36 + i / 3);
    c.save();
    c.globalAlpha *= Math.sin(k * Math.PI) ** 0.6;
    local(
      c,
      x + k * 147 * scale,
      y - k * 172 * scale,
      0.34 * Math.sin(6 * k + t * 0.43),
      scale * (0.48 + 0.65 * k),
      () => {
        path(
          c,
          "M-35 -34 H30 V-19 L-7 17 H30 V36 H-35 V20 L3 -16 H-35 Z",
          ivory,
          6,
        );
      },
    );
    c.restore();
  }
}
function moon(c, t) {
  local(
    c,
    -15,
    6 + 10 * Math.sin(t * 1.5),
    -0.12 + 0.04 * Math.sin(t * 1.8),
    1,
    () => {
      const arc =
        "M71 -302 C-71 -205 -64 66 236 83 Q263 84 287 78 C220 311 -61 384 -231 214 C-441 3 -260 -367 71 -302Z";
      local(c, 13, 26, 0, 1, () => path(c, arc, "#bc6a31", 12));
      path(c, arc, gold, 12);
      const shadow =
        "M-283 125 C-130 326 123 236 218 87 L280 85 C208 309 -60 370 -224 211 Q-263 168 -283 125";
      path(c, shadow, "#ff9e3e", 0);
      shade(c, shadow);
      path(c, "M-284 -72 Q-231 -239 -50 -267", null, 17, "#fff6bd");
      dot(c, -287, -39, 9, "#fff6bd");
      local(c, -166, 35, 0.04, 1, () => sleepy(c, t));
      oval(c, -147, 178, 22, 16, "#df8639");
      dot(c, -105, 197, 9, "#df8639");
      dot(c, 48, 121, 14, "#df8639");
    },
  );
  local(
    c,
    163,
    -123,
    0.12 + 0.16 * Math.sin(t * 2),
    1 + 0.09 * Math.cos(t * 2),
    () => {
      sparkle(c, 0, 0, 104, "#ba9fff", 0, 5);
      sparkle(c, 0, 0, 65, ivory);
    },
  );
  zeds(c, t, 216, -143, 0.89);
}
function alarm(c, t, stamp, ring = 1) {
  const h = +stamp.slice(11, 13),
    m = +stamp.slice(14, 16);
  const j = Math.pow(0.5 + 0.5 * Math.cos(t * 3.1 - 1.6), 4) * ring;
  local(
    c,
    0,
    26 - 16 * j,
    -0.165 + 0.035 * Math.sin(t * 2) + j * 0.055 * Math.sin(50 * t),
    0.98,
    () => {
      for (let side of [-1, 1]) {
        c.save();
        c.scale(side, 1);
        path(
          c,
          "M105 202 L151 323 Q164 355 202 338 L213 332 Q238 319 217 292 L154 185Z",
          "#657aea",
          11,
        );
        path(c, "M172 285 L191 315", null, 9, "#a6caff");
        path(c, "M125 -182L217 -291", null, 35);
        path(c, "M125 -182L217 -291", null, 16, ivory);
        local(
          c,
          209,
          -261,
          0.63 + side * j * 0.19 * Math.sin(t * 43),
          1,
          () => {
            dot(c, 0, -87, 26, gold, 9);
            const bell = "M-117 3 Q-112 -85 0 -85 Q112 -85 117 3 Z";
            path(c, bell, blue, 11);
            path(c, "M-75 -26 Q-60 -54 -16 -58", null, 13, "#d6e1ff");
            shade(c, "M28 -78 Q104 -68 111 0 H35 Q59 -39 28 -78", 0.47);
            rect(c, -131, -4, 262, 32, 16, "#c3cfff", 10);
          },
        );
        local(c, 336, -206, 0, 1 + 0.085 * j, () => {
          path(c, "M13 -34 L62 -56 M27 2 L84 -2 M12 39 L58 56", null, 11, gold);
        });
        c.restore();
      }
      path(c, "M0 -254V-315", null, 26);
      rect(c, -47, -336, 94, 36, 16, gold, 10);
      dot(c, 10, 21, 273, "#384fb9", 12);
      dot(c, -5, 0, 270, "#819bff", 12);
      path(c, "M-242 -78 Q-203 -210 -69 -241", null, 14, "#cbdeff");
      shade(
        c,
        "M-103 244 Q201 192 241 -88 Q292 45 187 177 Q72 294 -103 244",
        0.37,
      );
      dot(c, -5, 0, 222, ivory, 10);
      local(c, -5, 0, 0, 1, () => {
        for (let i = 0; i < 60; i++)
          local(c, 0, 0, (i * TAU) / 60, 1, () => {
            if (i % 15 === 0) return;
            rect(
              c,
              i % 5 ? -2.3 : -5.5,
              -203,
              i % 5 ? 4.6 : 11,
              i % 5 ? 10 : 27,
              3,
              ink,
            );
          });
        for (let [label, x, y] of [
          ["12", 0, -144],
          ["3", 172, 19],
          ["6", 0, 190],
          ["9", -172, 19],
        ])
          lettering(c, label, x, y, 57, ink, 800);
        const arrive = 1 - ease(t / 0.94);
        local(c, 0, 0, (((h % 12) + m / 60) * TAU) / 12 - arrive * 1.1, 1, () =>
          rect(c, -12, -116, 24, 145, 13, ink),
        );
        local(c, 0, 0, (m * TAU) / 60 - arrive * 5.4, 1, () =>
          rect(c, -9, -151, 18, 186, 10, ink),
        );
        // The red hand is pinned to the quoted second once the hands settle.
        local(
          c,
          0,
          0,
          ((+stamp.slice(17, 19) || 0) * TAU) / 60 - arrive * 8,
          1,
          () => rect(c, -4, -171, 8, 216, 4, "#fb584a"),
        );
        dot(c, 0, 0, 20, "#ff785f", 8);
      });
    },
  );
}
function laptop(c, t, override, revealMark, age) {
  const k =
    override ??
    1 - smooth(((t % 5.6) - 1.7) / 0.8) + smooth(((t % 5.6) - 3.5) / 0.66);
  local(
    c,
    -6,
    18 - 127 * (1 - k),
    -0.115 + 0.045 * Math.cos(t * 1.9),
    0.97,
    () => {
      path(
        c,
        "M-291 146 H291 L377 249 V282 Q377 313 342 313 H-342 Q-377 313 -377 282 V249Z",
        "#df8979",
        11,
      );
      path(
        c,
        "M-291 128 H291 L377 249 Q377 272 347 272 H-347 Q-377 272 -377 249 Z",
        "#ffd9c6",
        10,
      );
      rect(c, -60, 272, 120, 13, 6, ink);
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 13; i++) {
          const x = (i - 6) * (38 + j * 2) - 16;
          rect(c, x, 155 + j * 19, 32 + j, 13, 3, ink);
        }
      path(c, "M-69 217 H69 L78 249 H-78 Z", null, 5);
      const angle = k * Math.PI * 0.6,
        high = 438 * Math.sin(angle) - 126 * Math.cos(angle),
        spread = 62 * (1 - k);
      c.save();
      c.translate(0, 138);
      if (high > 1) {
        c.scale(1 + spread / 300, high / 445);
        rect(c, -305, -454, 610, 464, 36, "#ff9577", 11);
        rect(c, -277, -422, 554, 394, 19, "#231938", 9);
        dot(c, 0, -438, 5, ink);
        if (ToolMarks.has(revealMark)) {
          // Keep the logo attached to the perspective and opening angle of the lid.
          const k = pop(age / 0.48);
          const glow = c.createRadialGradient(0, -207, 4, 0, -207, 243);
          glow.addColorStop(0, "#8562ff93");
          glow.addColorStop(1, "#8562ff00");
          rect(c, -265, -410, 530, 364, 17, glow);
          for (let i = 0; i < 8; i++) {
            const dx = i % 2 === 0 ? 1 : -1;
            const dy = Math.floor(i / 2);
            sparkle(
              c,
              dx * (159 + 35 * noise(i + 2)),
              -329 + 75 * dy + 7 * Math.sin(age * 4 + i),
              k * (10 + 7 * Math.cos(age * 7 + i)),
              i % 3 ? ivory : gold,
              age * 0.7,
            );
          }
          ToolMarks.draw(
            c,
            revealMark,
            0,
            -206,
            (0.75 + 0.25 * k) * 278 * (1 + 0.026 * Math.cos(age * 4 * Math.PI)),
            (k - 1) * 0.46,
          );
        } else {
          for (let x of [-97, 97]) {
            local(c, x, -217, 0, 1, () => {
              const openness =
                1 - 0.96 * Math.pow(0.5 + 0.5 * Math.cos(t * 3 - 3.2), 14);
              oval(c, 0, 0, 53, 82 * openness, ivory);
              oval(
                c,
                -12 + Math.sin(t * 3) * 19,
                4 * openness,
                20,
                41 * openness,
                ink,
              );
            });
          }
          path(c, "M-25 -120 Q0 -98 25 -120", null, 9, ivory);
        }
        for (let i = 0; i < 3; i++)
          rect(
            c,
            -240 + 26 * i,
            -384,
            14,
            14,
            7,
            [gold, "#ff8e74", "#93dfae"][i],
          );
        rect(c, 164, -380, 69, 9, 4, "#57446d");
      } else {
        c.scale(1, -high / 126);
        path(
          c,
          "M-298 -12 H298 L379 110 Q381 141 345 141 H-345 Q-381 141 -379 110Z",
          "#ffad8b",
          11,
        );
        path(c, "M-290 14 H282", null, 12, ivory);
        sparkle(c, 0, 57, 33, ink);
      }
      c.restore();
    },
  );
  if (k < 0.75) {
    c.save();
    c.globalAlpha *= 1 - smooth(k / 0.75);
    zeds(c, t, 6, -41, 1.6);
    c.restore();
  }
}
function cursor(c, t) {
  const tap = (0.5 + 0.5 * Math.cos(t * 3 - 2)) ** 12;
  local(c, -18, -68, 0.12, 0.98, () => {
    rect(c, -335, -119, 670, 276, 68, "#40819c", 12);
    rect(c, -335, -160 + tap * 38, 670, 269, 68, "#9cf7cc", 12);
    for (let i = 0; i < 3; i++) dot(c, -267 + i * 72, -42 + tap * 38, 17, ink);
    local(c, 0, tap * 38, 0, 1, () =>
      path(c, "M102 -46H235 M177 -104 L235 -46 L177 12", null, 24),
    );
  });
  local(
    c,
    -25 + 30 * Math.sin(t * 2.5),
    -6 + tap * 17,
    -0.25 + 0.05 * Math.sin(t),
    1 - tap * 0.1,
    () => {
      let outline =
        "M0 0 L16 301 L90 236 L133 347 L208 310 L155 203 L266 194 Z";
      local(c, 20, 20, 0, 1, () => path(c, outline, "#8960fb", 12));
      path(c, outline, ivory, 13);
    },
  );
  local(c, -40, -77, 0, 1 + tap * 0.22, () =>
    path(c, "M-39 -42L-102 -91 M-8 -67V-146 M34 -48L97 -117", null, 15, gold),
  );
}
function chat(c, t) {
  for (let j of [0, 1]) {
    local(
      c,
      j ? 102 : -112,
      (j ? 115 : -127) + 16 * Math.sin(2 * t + j),
      j ? 0.11 : -0.16,
      j ? 0.91 : 1,
      () => {
        c.scale(j ? -1 : 1, 1);
        let form =
          "M-167 -148 H166 Q242 -148 242 -72 V77 Q242 142 173 142 H-46 L-169 220 L-146 142 H-175 Q-242 142 -242 77 V-80 Q-242 -148 -167 -148Z";
        local(c, 6, 19, 0, 1, () =>
          path(c, form, j ? "#df5e98" : "#7988ff", 11),
        );
        path(c, form, j ? "#ffb3d6" : ivory, 11);
        if (j)
          for (let k = -1; k < 2; k++)
            dot(c, 95 * k, -4 - 24 * Math.max(0, Math.sin(t * 5 + k)), 32, ink);
        else {
          rect(c, -159, -51, 318, 30, 14, ink);
          rect(c, -159, 17, 184, 30, 14, ink);
        }
      },
    );
  }
}
function bulb(c, t) {
  local(c, 0, 8, 0.22 + 0.07 * Math.sin(t * 1.8), 1, () => {
    const body =
      "M-108 167 C-106 72 -245 65 -245 -104 A245 235 0 0 1 245 -104 C245 63 106 69 108 167 Z";
    path(c, body, gold, 13);
    shade(
      c,
      "M51 -332 Q274 -109 58 97 L57 157 H103 C106 63 236 53 239 -104 Q238 -284 51 -332",
    );
    path(c, "M-181 -120 Q-178 -233 -73 -263", null, 23, ivory);
    path(
      c,
      "M-52 157 C-61 45 -138 -28 -78 -63 C-24 -89 -40 -5 0 -5 C45 -5 28 -88 76 -62 C145 -25 57 45 52 163",
      null,
      13,
    );
    dot(c, 0, 270, 74, "#747de5", 11);
    for (let i = 0; i < 3; i++)
      rect(
        c,
        -123 + i * 7,
        155 + i * 42,
        246 - i * 14,
        48,
        22,
        i % 2 ? "#a4b7ff" : ivory,
        10,
      );
    for (let i of [-1, 1])
      local(c, 277 * i, 0, 0, 0.93 + 0.15 * Math.sin(4 * t), () => {
        c.scale(i, 1);
        path(
          c,
          "M43 -179 L89 -206 M41 -107 H121 M40 -22 L91 3",
          null,
          16,
          ivory,
        );
      });
  });
}
function hourglass(c, t) {
  const k = frac(t / 4);
  local(
    c,
    0,
    0,
    -0.25 + Math.PI * (Math.floor(t / 4) + smooth((k - 0.82) / 0.18)),
    1,
    () => {
      const side =
        "M-229 -277 C-230 -37 -31 -77 -29 0 C-31 77 -230 37 -229 277 H229 C230 37 31 77 29 0 C31 -77 230 -37 229 -277Z";
      path(c, side, "#c7beff", 12);
      c.save();
      c.clip(new Path2D(side));
      const s = clamp(k / 0.82);
      rect(c, -220, -214 * (1 - s), 440, 215 * (1 - s), 0, gold);
      rect(c, -7, -10, 14, 278, 7, gold);
      path(c, "M-243 265 L0 " + (256 - 202 * s) + " L243 265 Z", gold, 0);
      c.restore();
      path(c, side, null, 12);
      for (let i of [-1, 1])
        rect(c, -268, i * 299 - 33, 536, 66, 30, ivory, 12);
      path(c, "M-165 -219 Q-165 -143 -86 -111", null, 18, ivory);
    },
  );
}
function illustrate(c, s, t, opts = {}) {
  const [accent] = theme(s);
  local(c, 480, 420, 0, 1, () => {
    c.lineCap = c.lineJoin = "round";
    if (!opts.bare) trail(c, t, accent);
    const stamp =
      s.trace?.[s.quoteIndex]?.[0] ||
      "2000-01-01T" + (s.clockFace || "00:00:00");
    local(c, 0, 0, 0, opts.scale ?? 1, () => {
      if (s.art === "alarm") alarm(c, t, stamp, opts.ring);
      else if (s.art === "laptop")
        laptop(c, t, opts.lid, opts.revealMark, opts.revealAge ?? 1);
      else (({ moon, cursor, bulb, hourglass, chat })[s.art] || moon)(c, t);
      if (s.art !== "laptop" && ToolMarks.has(opts.revealMark)) {
        const size = pop((opts.revealAge ?? 1) / 0.46);
        ToolMarks.draw(c, opts.revealMark, 245, 158, 220 * size, 0.15 * size);
      }
    });
  });
}
