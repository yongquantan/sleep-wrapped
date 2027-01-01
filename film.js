// A deterministic 28-second edit. Preview, download and CLI all paint from
// the same clock. Never capture the report DOM, the desktop or a microphone.
const Reel = (() => {
  const formats = {
    vertical: [1080, 1920],
    feed: [1080, 1350],
    wide: [1920, 1080],
  };
  const beat = (t) => Math.exp(-frac(t * 2) * 7);
  const step = (t, start, end) => smooth((t - start) / (end - start));
  const url = "github.com/yongquantan/sleep-wrapped";
  const white = "#fffdfa",
    coral = "#ffad8b";
  const duration = 28;
  const { fps, lightAt } = nightTimeline(full.night);

  const number = dotNumber(full.night);
  const positions = nightPositions(full);

  function plan({
    picks = [0, 1].slice(0, stories.length),
    format = "vertical",
    music = true,
    labels = true,
    logosOnly = false,
  } = {}) {
    if (
      !Object.hasOwn(formats, format) ||
      !Array.isArray(picks) ||
      picks.length > 2 ||
      new Set(picks).size !== picks.length ||
      picks.some((i) => !Number.isInteger(i) || !stories[i])
    )
      throw Error("Choose up to two different moments from this recap.");
    labels = labels && !logosOnly;
    const showLogos = picks.length > 0 && (labels || logosOnly);
    const selected = picks.map((i) => {
      const s = stories[i];
      return {
        art: s.art,
        title: s.title,
        setup: data.moments[i].video_setup || s.body,
        quote: s.point,
        label: labels ? s.label : "",
        tool: showLogos ? s.trace[s.quoteIndex][1] : null,
        revealMark: showLogos && ToolMarks.has(i) ? i : null,
        // The alarm can use the time on the quoted line. No dates or traces.
        clockFace: labels ? s.trace[s.quoteIndex][0].slice(11, 19) : null,
      };
    });
    const [width, height] = formats[format];
    const first = selected.length === 2 ? selected[0] : null;
    const second = selected.at(-1) || null;
    const showRank = !!labels && selected.length > 0 && full.rank.length > 1;
    const withRace = !!first && showRank;
    // An award belongs to its evidence. Never retain it when that story is cut.
    const callback = picks.includes(0) ? award : null;
    const chapters = [
      [0, "Late nights"],
      [4.5, first?.title || "My year with AI"],
      [first ? 8.5 : 7.5, first ? "First quote" : "Busiest hour"],
      ...(withRace
        ? [
            [10.5, "Busiest hour"],
            [12.5, "Top tools"],
          ]
        : [
            [11, showRank ? "Top tools" : first ? "Busiest hour" : "My rhythm"],
          ]),
      [withRace ? 15 : 14, second?.title || "My calendar"],
      [
        20,
        second ? "Last quote" : full.night ? "Longest streak" : "Busiest day",
      ],
      [24, callback || "Year card"],
    ];
    const movie = {
      width,
      height,
      duration,
      format,
      music,
      first,
      second,
      showRank,
      withRace,
      fps,
      topTools: showLogos ? ToolMarks.top(full.rank) : [],
      callback,
      chapters,
      coverArt: callback ? selected[picks.indexOf(0)] : { art: "moon" },
    };
    movie.paint = renderer(movie);
    return movie;
  }
  // Balance headings and preserve whole words where possible. Break only the
  // overlong token, at grapheme boundaries, so CJK and emoji also fit.
  const graphemes =
    typeof Intl.Segmenter === "function"
      ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
      : null;
  const splitText = (s) =>
    graphemes ? [...graphemes.segment(s)].map((g) => g.segment) : [...s];
  function linesFor(c, text, limit) {
    const rows = [];
    let line = "";
    const fits = (str) => c.measureText(str).width <= limit;
    for (const word of text.trim().split(/\s+/u)) {
      const next = line ? line + " " + word : word;
      if (fits(next)) {
        line = next;
        continue;
      }
      if (line) rows.push(line);
      line = "";
      if (fits(word)) {
        line = word;
        continue;
      }
      for (const g of splitText(word)) {
        if (line && !fits(line + g)) {
          rows.push(line);
          line = "";
        }
        line += g;
      }
    }
    if (line) rows.push(line);
    return rows;
  }
  function renderer(movie) {
    const {
      width: W,
      height: H,
      first,
      second,
      showRank,
      withRace,
      callback,
    } = movie;
    const wide = W > H,
      tall = H > 1500,
      X = W / 2,
      Y = H / 2,
      margin = wide ? 109 : 76,
      top = wide ? 88 : tall ? 167 : 91,
      tx = wide ? 111 : X,
      tw = wide ? 854 : W - 2 * margin,
      align = wide ? "left" : "center",
      artX = wide ? 1404 : X,
      artY = wide ? 553 : tall ? 640 : 469;
    const memo = new Map();
    let c;
    function fade(value, paint) {
      if (value <= 0) return;
      c.save();
      c.globalAlpha *= clamp(value);
      paint();
      c.restore();
    }
    function move(t, start, draw, dy = 51, span = 0.34) {
      const k = ease((t - start) / span);
      fade(k * 1.3, () => local(c, 0, (1 - k) * dy, 0, 1, draw));
    }
    const text = (
      str,
      x,
      y,
      size,
      col = white,
      weight = 650,
      anchor = align,
      max = tw,
      space = -0.04,
    ) => lettering(c, str, x, y, size, col, weight, space, anchor, max);
    function setFont(size, face) {
      c.font =
        face === "serif"
          ? "italic " + size + "px Georgia, 'Times New Roman', serif"
          : (face === "body" ? 520 : 700) +
            " " +
            size +
            "px 'Helvetica Neue',Arial,sans-serif";
      c.letterSpacing = (face === "body" ? -0.023 : -0.046) * size + "px";
    }
    function fit(str, w, h, initial, face) {
      const key = JSON.stringify([str, w, h, initial, face]);
      if (memo.has(key)) return memo.get(key);
      const leading = face === "body" ? 1.19 : 1.052;
      let rows,
        size = initial;
      for (; size >= 18; size -= 2) {
        setFont(size, face);
        rows = linesFor(c, str, w);
        if (rows.length * size * leading <= h) break;
      }
      const height = size * leading;
      // Use leftover width to avoid a one-word last line.
      if (rows.length > 1) {
        for (let q = 0.96; q >= 0.65; q -= 0.04) {
          const alt = linesFor(c, str, w * q);
          if (alt.length > rows.length) break;
          const spread = (a) =>
            Math.max(...a.map((x) => c.measureText(x).width)) -
            Math.min(...a.map((x) => c.measureText(x).width));
          if (spread(alt) < spread(rows)) rows = alt;
        }
      }
      const out = { rows, size, height };
      memo.set(key, out);
      return out;
    }
    function paragraph(
      str,
      x,
      y,
      w,
      h,
      size,
      col,
      age = 1,
      face = "bold",
      anchor = align,
      accent = null,
    ) {
      const layout = fit(str, w, h, size, face);
      const offset =
        y - (layout.height * (layout.rows.length - 1)) / 2 + layout.size * 0.33;
      layout.rows.forEach((row, i) => {
        const italic =
          accent && layout.rows.length > 1 && i === layout.rows.length - 1;
        move(
          age,
          i * Math.min(0.052, 0.22 / layout.rows.length),
          () => {
            setFont(layout.size, italic ? "serif" : face);
            c.fillStyle = italic ? accent : col;
            c.textAlign = anchor;
            c.fillText(row, x, offset + i * layout.height, w);
          },
          layout.size * 0.4,
        );
      });
    }
    function mark(col = white, spark = gold) {
      brandMark(c, margin + 28, top - 14, col, spark, 0.78);
      text("Sleep Wrapped", margin + 70, top, 41, col, 650, "left", 470);
      text(
        (demo ? "DEMO   /   " : "") + data.year,
        W - margin,
        top,
        35,
        col,
        600,
        "right",
        345,
        0.005,
      );
    }
    function light(s, t) {
      sky(c, W, H, s, t * 0.76, !wide);
    }
    function sprinkle(t, x, y, span, palette) {
      const k = ease(t);
      fade((1 - clamp(t)) ** 0.67, () => {
        for (let i = 0; i < 50; i++) {
          const angle = i * 2.4 + k * 0.37,
            rad = span * (0.4 + 0.6 * noise(i)) * k;
          const px = x + rad * Math.cos(angle),
            py = y + rad * Math.sin(angle) + 150 * t * t;
          if ((wide && px < 1018) || (!wide && py > y + span * 0.48)) continue;
          local(c, px, py, angle + t * 3, 1, () => {
            const col = palette[i % palette.length];
            if (i % 5 === 0) sparkle(c, 0, 0, 19 + 19 * noise(i + 7), col);
            else rect(c, 0, 0, 12 + 30 * noise(i + 4), 10, 4, col);
          });
        }
      });
    }
    function art(s, x, y, w, t, opts = {}) {
      local(c, x, y, opts.angle || 0, w / 960, () => {
        c.translate(-480, -420);
        illustrate(c, s, t, opts);
      });
    }
    function chart(x, y, w, draw) {
      local(c, x, y, 0, w / 960, () => {
        c.translate(-480, -420);
        draw();
      });
    }
    function pulseDots(t, x, y, col) {
      const k = pop(t / 0.45);
      local(c, x, y, 0, k * (1 + 0.035 * beat(t)), () => {
        rect(c, -154, -56, 308, 112, [56, 56, 56, 13], col);
        for (let i = 0; i < 3; i++)
          dot(
            c,
            (i - 1) * 67,
            0,
            17 + 5 * beat(t),
            t >= (i + 1) * 0.5 ? ink : ink + "48",
          );
      });
    }
    function credit(s, x, y, size, color, anchor = align, max = tw) {
      const icon = ToolMarks.has(s.tool);
      if (!icon && !s.label) return;
      const side = icon ? size * (s.label ? 1.58 : 1.86) : 0;
      const gap = icon && s.label ? size * 0.4 : 0;
      c.save();
      c.font = "570 " + size + "px 'Helvetica Neue', Arial, sans-serif";
      c.letterSpacing = -size * 0.016 + "px";
      const width = Math.min(max - side - gap, c.measureText(s.label).width);
      const left = anchor === "center" ? x - (width + gap + side) / 2 : x;
      if (icon)
        ToolMarks.draw(c, s.tool, left + side / 2, y - size * 0.36, side);
      if (s.label)
        text(
          s.label,
          left + side + gap,
          y,
          size,
          color,
          570,
          "left",
          width,
          -0.016,
        );
      c.restore();
    }
    function moment(s, t, closer) {
      const [accent] = theme(s),
        hit = closer ? 6 : 5.5;
      const ready = step(t, 1.03, 1.41),
        pre = closer ? step(t, 3.68, 4.08) : step(t, 4.94, 5.35);
      if (t < hit) {
        light(s, t);
        const endY = tall ? 484 : 343;
        const y = wide ? artY : mix(artY - 16, endY, ready);
        const size = wide
          ? 897
          : mix(tall ? 878 : 714, tall ? 602 : 490, ready);
        sprinkle(t, artX, y, size * 0.86, [ivory, accent, gold]);
        const lid = closer ? 1 - step(t, 2.5, 4.04) : undefined;
        // Start inside the available space. An oversized alarm foot can
        // otherwise cover the app and time on the first frame of the post.
        const zoom = wide
          ? 1 + 0.2 * (1 - ease(t / 0.52))
          : 0.91 + 0.09 * pop(t / 0.46);
        art(s, artX, y, size * (zoom + 0.016 * beat(t)), t, {
          angle: -0.29 * (1 - ease(t / 0.55)),
          lid,
        });
        mark(white, accent);
        const center = wide ? 548 : tall ? 1256 : 1015;
        fade(1 - step(t, 1.06, 1.28), () => {
          move(t, -0.24, () =>
            credit(s, tx, center - (wide ? 206 : 184), 43, accent),
          );
          paragraph(
            s.title,
            tx,
            center,
            tw,
            wide ? 348 : 302,
            wide ? 151 : 148,
            white,
            t + (closer ? 0.09 : 0.28),
            "bold",
            align,
            accent,
          );
        });
        const by = wide ? 510 : tall ? 1083 : 865;
        if (t > 1.28) {
          const p = step(t, 1.28, 1.54);
          fade(p, () => {
            credit(s, tx, by - (wide ? 252 : tall ? 243 : 204), 41, accent);
            paragraph(
              s.setup,
              tx,
              by,
              tw,
              wide ? 427 : tall ? 458 : 363,
              wide ? 70 : tall ? 75 : 65,
              white,
              t - 1.28,
              "body",
            );
          });
        }
        if (pre) {
          const dotX = wide ? 264 : X,
            dotY = wide ? 859 : tall ? 1465 : 1170;
          pulseDots(closer ? t - 4 : t - 4.94, dotX, dotY, accent);
        }
        return;
      }
      const u = t - hit,
        k = pop(u / 0.54);
      if (closer) {
        c.fillStyle = accent;
        c.fillRect(0, 0, W, H);
        fade(0.34, () => {
          for (let i = 0; i < 12; i++) {
            let r = 20 + frac(i / 12 + u * 0.23) * Math.hypot(W, H) * 0.85;
            dot(c, artX, artY, r, null, 6 + 5 * beat(t), "#fff5d7");
          }
        });
      } else light(s, t);
      const y = wide ? artY : tall ? 586 : 409;
      const size = wide ? 815 : tall ? 866 : 628;
      sprinkle(u, artX, y, size * 0.95, [
        gold,
        closer ? ink : accent,
        ivory,
        lilac,
      ]);
      art(s, artX, y, size * (0.72 + 0.28 * k + 0.025 * beat(t)), u + 1.58, {
        lid: ease(u / 0.27),
        bare: closer,
        revealMark: s.revealMark,
        revealAge: u,
        angle: -0.09 + 0.065 * Math.sin(5 * u),
      });
      const ty = wide ? 528 : tall ? 1192 : 940,
        hh = wide ? 422 : tall ? 475 : 382;
      const boxX = wide ? 548 : X,
        bw = wide ? 900 : W - 126;
      const quote = s.quote;
      local(
        c,
        boxX,
        ty + 22 * (1 - k),
        -0.037 * (1 - k),
        0.88 + 0.12 * k,
        () => {
          if (!closer)
            rect(c, -bw / 2, -hh / 2, bw, hh, [68, 68, 68, 13], accent);
          paragraph(
            quote,
            0,
            0,
            bw - (closer ? 10 : 91),
            hh - (closer ? 0 : 62),
            closer ? 188 : 113,
            ink,
            u + 0.33,
            "bold",
            "center",
            closer ? ink : null,
          );
        },
      );
      move(u, 0.09, () =>
        credit(
          s,
          boxX,
          ty + hh / 2 + 85,
          43,
          closer ? ink : accent,
          "center",
          bw,
        ),
      );
      mark(closer ? ink : white, closer ? ink : accent);
    }
    function intro(t) {
      const s = { art: "moon" };
      light(s, t);
      sprinkle(t, artX, artY, 781, [gold, ivory, lilac]);
      art(
        s,
        artX,
        artY,
        (wide ? 904 : tall ? 958 : 728) *
          (1 + 0.1 * (1 - ease(t / 0.67)) + 0.015 * beat(t)),
        t + 0.29,
      );
      const cy = wide ? 555 : tall ? 1230 : 990;
      move(t, -0.1, () => text(n(full.total), tx, cy, 218, white, 750));
      move(t, 0.08, () =>
        text(
          full.total === 1 ? "AI prompt" : "AI prompts",
          tx,
          cy + 120,
          111,
          gold,
          640,
        ),
      );
      move(t, 0.23, () =>
        text(
          "Across " + quantity(full.days.size, "active date"),
          tx,
          cy + 210,
          51,
          ivory,
          470,
          align,
          tw,
          -0.02,
        ),
      );
      mark();
    }
    function peak(t) {
      light(hourly, t);
      const accent = theme(hourly)[0];
      chart(artX, wide ? 570 : tall ? 654 : 475, wide ? 887 : 895, () =>
        barsArt(
          c,
          (withRace ? t * 1.55 : t) + 0.09,
          full,
          full.peak,
          true,
          true,
        ),
      );
      const cy = wide ? 542 : tall ? 1233 : 945;
      move(t, -0.06, () => text(hourly.label, tx, cy - 115, 51, accent, 540));
      move(t, 0.06, () =>
        text(
          full.peak === 0 ? "Midnight" : hourLabel(full.peak),
          tx,
          cy + 54,
          171,
          white,
          700,
        ),
      );
      move(t, 0.18, () =>
        text(
          hourCount(full.peak) + " in that hour",
          tx,
          cy + 160,
          60,
          accent,
          550,
          align,
          tw,
          -0.022,
        ),
      );
      mark(white, accent);
    }
    function scatter(t, cy, width) {
      const size = (wide ? 29 : 34.7) * Math.min(1, 27 / number.width);
      const cx = wide ? 490 : X,
        top = wide ? 350 : tall ? 657 : 414;
      const scale = width / 960;
      const bright = new Path2D(),
        green = new Path2D(),
        glow = new Path2D();
      const vanish = smooth((t - 1.06) / 0.26);
      number.dots.forEach(({ x: j, y: r, night }, i) => {
        if (night === null ? vanish === 1 : t >= lightAt[night]) return;
        const column = j - (number.width - 1) / 2;
        const phase = j < 8 ? 0 : j < 18 ? 0.4 : 0.71;
        const bounce = Math.sin(Math.PI * clamp((t - phase) / 0.33));
        const pulse = clamp(1 - Math.abs(column + 13 - 34 * (t - 0.03)) / 3.5);
        let x = cx + column * size,
          y = top + (r - 6) * (wide ? 30 : tall ? 39 : 36) - 17 * bounce;
        let radius = ((14.5 + 1.4 * bounce + pulse) * size) / 34.7;
        if (night === null) radius *= 1 - vanish;
        else {
          const [px, py] = positions[night],
            u = night / Math.max(1, full.night - 1);
          const launch =
            1.04 +
            (wide ? 0.11 * u + 0.05 * noise(i) : 0.67 * u + 0.13 * noise(i));
          const q = smooth((t - launch) / (lightAt[night] - launch)),
            arc = Math.sin(q * Math.PI);
          x =
            mix(
              x,
              artX + (px - 480) * scale,
              wide ? smooth((t - launch) / 0.67) : q,
            ) +
            arc * (117 * (noise(i + 19) - 0.5) + 85 * Math.sin(u * TAU));
          y =
            mix(y, cy + (py - 420) * scale, q) +
            arc * (33 + 172 * noise(i + 392));
          radius = mix(radius, 10.2 * scale, q) - arc * 3.7;
          if (arc > 0.01) pixel(glow, x, y, radius + 2 * arc);
        }
        pixel(pulse > 0.65 ? bright : green, x, y, radius);
      });
      lightDots(c, glow, "#285f59", 12);
      lightDots(c, green, tones.nights[0], 11);
      lightDots(c, bright, "#efffff", 19);
      fade(1 - vanish, () => {
        const cx = wide ? artX : X,
          baseline = (wide ? 457 : tall ? 1070 : 788) + 60 * vanish;
        const str = full.night === 1 ? "night prompting" : "nights prompting";
        text(
          str,
          cx,
          baseline,
          wide ? 101 : 114,
          white,
          730,
          "center",
          wide ? 856 : 956,
          -0.055,
        );
        setFont(wide ? 113 : 126, "serif");
        c.textAlign = "center";
        c.fillStyle = tones.nights[0];
        c.fillText("past midnight.", cx, baseline + 140, wide ? 826 : 920);
      });
    }
    function nights(t) {
      light(tally, t);
      mark(white, theme(tally)[0]);
      const tools = movie.topTools;
      const row = tools.length > 0;
      const accent = theme(tally)[0];
      const y = wide ? artY : tall ? (row ? 938 : 1040) : row ? 700 : 760;
      const width = wide ? 897 : 970;
      const build = smooth((t - 1.32) / 0.46);
      fade(build, () => {
        chart(artX, y, width, () =>
          nightGrid(c, full, t, { compact: true, lightAt }),
        );
      });
      // In landscape the dots cross the headline on their way to the right.
      const title = wide ? smooth((t - 1.73) / 0.32) : build;
      fade(title, () => {
        local(c, 0, -53 * (1 - title), 0, 1, () => {
          const cy = wide ? 377 : tall ? 430 : 278;
          const max = wide ? 770 : tw;
          text(
            quantity(full.night, "night"),
            tx,
            cy,
            wide ? 169 : 185,
            white,
            730,
            align,
            max,
          );
          const fact = full.night && t >= 2.5;
          const by = cy + (tall ? 136 : 118);
          const rise = fact ? 15 * (1 - pop((t - 2.5) / 0.38)) : 0;
          setFont(fact ? 99 : 88, "serif");
          c.textAlign = align;
          c.fillStyle = accent;
          c.fillText(
            fact ? yearFact(full.night) : "prompting past midnight.",
            tx,
            by + rise,
            max,
          );
        });
      });
      if (t < 3.5) scatter(t, y, width);
      const side = wide ? 128 : tall ? 144 : 119;
      tools.forEach((tool, i) => {
        const age = Math.max(0, t - i * 0.125);
        const center = i - (tools.length - 1) / 2;
        const phase = 1 + 0.15 * Math.sin(Math.PI * clamp(age / 0.32));
        const x = wide
          ? tx + side * (0.6 + i * 1.16)
          : X + center * side * 1.16;
        const y =
          (wide ? 668 : tall ? 1372 : 1066) +
          center * center * 4 +
          side * 0.39 * (1 - phase);
        c.save();
        c.shadowColor = "#04041499";
        c.shadowBlur = 13;
        c.shadowOffsetY = 10;
        ToolMarks.draw(
          c,
          tool,
          x,
          y,
          side * phase * (1 + 0.025 * beat(age)),
          center * 0.071 + (1 - phase) * 0.35 + 0.025 * Math.sin(age * 4),
        );
        c.restore();
      });
      const foot = wide
        ? row
          ? 858
          : 725
        : tall
          ? row
            ? 1586
            : 1520
          : row
            ? 1233
            : 1134;
      paragraph(
        quantity(full.late, "prompt") + " from midnight to 6 am",
        tx,
        foot,
        tw,
        132,
        wide ? 51 : 52,
        ivory,
        1,
        "body",
      );
    }
    function leaderboard(t) {
      light(ranking, t);
      const y = wide ? Y + 57 : tall ? 1077 : 875,
        sz = wide ? 895 : tall ? 963 : 914;
      const cy = wide ? Y : tall ? 466 : 290;
      move(t, -0.12, () =>
        text("My top tools", tx, cy, wide ? 147 : 129, white, 720),
      );
      move(t, 0.02, () =>
        paragraph(
          "after midnight",
          tx,
          cy + 104,
          tw,
          133,
          116,
          lilac,
          1,
          "serif",
        ),
      );
      const position = clamp((t - 0.08) / (withRace ? 1.2 : 2)) * raceEnd;
      chart(wide ? artX : X, y, sz, () => standings(c, position, t + 0.44));
      mark(white, lilac);
    }
    function rhythm(t) {
      const s = { art: "chat" };
      light(s, t);
      const count = full.tools.size,
        all = tools.length;
      const quantityLine = count
        ? quantity(count, "tool") + " after midnight"
        : quantity(all, "tool") + " in all";
      const cy = wide ? Y : tall ? 1255 : 984;
      art(
        s,
        artX,
        artY,
        (wide ? 892 : tall ? 903 : 727) * (1 + 0.013 * beat(t)),
        t,
      );
      move(t, -0.07, () =>
        paragraph(
          quantityLine,
          tx,
          cy - 29,
          tw,
          277,
          121,
          white,
          1,
          "bold",
          align,
          theme(s)[0],
        ),
      );
      move(t, 0.11, () =>
        text(
          quantity(full.days.size, "active date") + " this year",
          tx,
          cy + 195,
          53,
          theme(s)[0],
          520,
        ),
      );
      mark(white, theme(s)[0]);
    }
    function streak(t) {
      const active = [...full.days.values()].map((x) => x.all);
      const anyLate = full.night > 0;
      const number = anyLate
        ? full.best
        : active.reduce((v, n) => Math.max(v, n), 0);
      const label = anyLate ? "My longest streak" : "My busiest day";
      const unit = anyLate
        ? number === 1
          ? "late night"
          : "late nights in a row"
        : number === 1
          ? "prompt"
          : "prompts";
      const s = { art: "hourglass" };
      const cy = wide ? Y : tall ? 1225 : 978;
      if (t < 6) {
        light(s, t);
        art(s, artX, artY, wide ? 918 : tall ? 962 : 745, t);
        move(t, -0.05, () =>
          paragraph(
            label,
            tx,
            cy - 20,
            tw,
            262,
            139,
            white,
            1,
            "bold",
            align,
            lilac,
          ),
        );
        if (t >= 4) pulseDots(t - 4, wide ? 260 : X, cy + 195, lilac);
        else
          move(t, 0.38, () =>
            text(
              anyLate
                ? "Consecutive nights with late prompts"
                : "All 24 hours counted",
              tx,
              cy + 173,
              51,
              lilac,
              500,
              align,
              tw,
              -0.02,
            ),
          );
      } else {
        c.fillStyle = lilac;
        c.fillRect(0, 0, W, H);
        sprinkle(t - 6, artX, artY, 852, [gold, ivory, ink]);
        art(
          s,
          artX,
          wide ? artY : tall ? 569 : 429,
          (wide ? 885 : tall ? 860 : 650) * (0.84 + 0.16 * pop((t - 6) / 0.48)),
          t,
          { bare: true },
        );
        text(label, tx, cy - 169, 52, ink, 570);
        text(n(number), tx, cy + 63, 245, ink, 750);
        paragraph(unit, tx, cy + 176, tw, 139, 104, ink, 1, "serif");
      }
      mark(t < 6 ? white : ink, t < 6 ? lilac : ink);
    }
    function finaleScene(t) {
      light({ art: "moon" }, t);
      const cardX = wide ? 1390 : X,
        cardY = wide ? 553 : tall ? 708 : 535;
      const scale = wide ? 0.78 : tall ? 0.87 : 0.7;
      const k = pop(t / 0.58);
      sprinkle(t, cardX, cardY, 971, [ivory, gold, lilac, coral]);
      local(
        c,
        cardX,
        cardY - 50 * (1 - k) + 7 * Math.sin(3 * t),
        -0.055 + 0.019 * Math.cos(t * 2) + 0.16 * (1 - k),
        scale * (0.75 + 0.25 * k),
        () => {
          c.shadowColor = "#04001699";
          c.shadowBlur = 45;
          c.shadowOffsetY = 28;
          rect(c, -510, -527, 1020, 1054, 52, "#ffe598");
          c.shadowColor = "transparent";
          const mask = new Path2D();
          mask.roundRect(-510, -527, 1020, 1054, 52);
          c.clip(mask);
          for (let i = 1; i < 22; i++)
            dot(c, 425, -477, i * 27, null, 3, "#cc574627");
          art(movie.coverArt, 0, -294, 518, t + 1.25, {
            bare: true,
            scale: 0.99,
          });
          sparkle(c, -330, -337, 57, "#e67350", 0.23, 6);
          sparkle(c, 301, -233, 74, lilac, 0.21, 6);
          text(
            callback ? "MOST LIKELY TO" : "MY YEAR IN AI",
            0,
            -32,
            36,
            ink,
            650,
            "center",
            900,
            0.056,
          );
          paragraph(
            callback || quantity(full.total, "AI prompt"),
            0,
            96,
            914,
            189,
            99,
            ink,
            t + 0.09,
            "bold",
            "center",
          );
          c.save();
          c.setLineDash([12, 11]);
          path(c, "M-510 247H510", null, 3, "#0e0e1860");
          c.restore();
          for (const sign of [-1, 1]) dot(c, 510 * sign, 247, 29, ink);
          const measures = [
            [full.night, "Late nights"],
            [full.late, "Late prompts"],
            [full.best, "Night streak"],
          ];
          for (let [i, [val, desc]] of measures.entries()) {
            const xp = (i - 1) * 319;
            move(t, 0.1 + 0.08 * i, () => {
              text(n(val), xp, 380, 89, ink, 720, "center", 293);
              text(desc, xp, 444, 39, ink, 540, "center", 299, -0.024);
            });
          }
        },
      );
      const cy = wide ? 529 : tall ? 1343 : 1061;
      move(t, 0.04, () =>
        text(
          "Sleep Wrapped",
          tx,
          cy,
          wide ? 132 : 129,
          white,
          710,
          align,
          wide ? 769 : tw,
        ),
      );
      move(t, 0.12, () =>
        paragraph(
          (demo ? "Demo  /  " : "") + data.year,
          tx,
          cy + 84,
          tw,
          123,
          112,
          gold,
          1,
          "serif",
        ),
      );
      move(t, 0.25, () =>
        text(
          url,
          tx,
          cy + (wide ? 223 : tall ? 226 : 198),
          46,
          ivory,
          520,
          align,
          wide ? 754 : tw,
          -0.019,
        ),
      );
    }
    return (ctx, t) => {
      c = ctx;
      c.save();
      c.lineJoin = c.lineCap = "round";
      c.textBaseline = "alphabetic";
      if (t < 4.5) nights(t);
      else if (t < (withRace ? 10.5 : 11)) {
        if (first)
          moment(first, t < 8.5 ? (t - 4.5) * (5.5 / 4) : t - 3, false);
        else if (t < 7.5) intro(t - 4.5);
        else peak(t - 7.5);
      } else if (withRace && t < 12.5) peak(t - 10.5);
      else if (t < (withRace ? 15 : 14)) {
        if (showRank) leaderboard(t - (withRace ? 12.5 : 11));
        else if (first) peak(t - 11);
        else rhythm(t - 11);
      } else if (t < 24) {
        // Compress only the lead-in. Both versions open the lid at 20 s.
        if (second)
          moment(second, withRace && t < 20 ? (t - 15) * 1.2 : t - 14, true);
        else streak(t - 14);
      } else finaleScene(t - 24);
      c.restore();
    };
  }
  return { plan, formats, duration };
})();
