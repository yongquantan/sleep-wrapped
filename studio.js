// The editor is local to this tab. Only an explicit click can open a share sheet.
(() => {
  const dialog = $("studio"),
    canvas = $("screen"),
    ctx = canvas.getContext("2d", { alpha: false });
  const position = $("filmSeek"),
    play = $("filmPlay"),
    close = $("studioClose");
  const save = $("downloadMovie"),
    share = $("sendMovie"),
    status = $("filmStatus");
  const music = $("filmMusic"),
    labels = $("filmLabels"),
    choices = $("moviePicks");
  const defaults = stories.slice(0, 2).map((_, i) => i);
  const saved = data.video || {};
  let picks = saved.picks?.slice() || defaults.slice(),
    previous = defaults.slice(),
    format = saved.format || "vertical";
  music.disabled = !filmScore;
  music.checked = !music.disabled && saved.music !== false;
  if (music.disabled) music.parentElement.title = "This copy has no soundtrack.";
  labels.value = saved.logosOnly
    ? "logos"
    : saved.labels === false
      ? "off"
      : "full";
  let movie,
    elapsed = 0,
    raf = 0,
    soundtrack,
    controller,
    file;
  const stamp = (seconds) => "0:" + pad(Math.floor(seconds));
  function showFrame(t, source) {
    elapsed = clamp(t, 0, movie.duration);
    if (source) ctx.drawImage(source, 0, 0);
    else
      movie.paint(
        ctx,
        Math.min(elapsed, movie.duration - 1 / (saved.fps || movie.fps)),
      );
    const section = movie.chapters
      .filter(([time]) => time <= elapsed)
      .at(-1)[1];
    position.value = elapsed;
    position.setAttribute("aria-valuetext", stamp(elapsed) + " · " + section);
    $("filmTime").textContent = stamp(elapsed) + " / 0:28";
    canvas.setAttribute("aria-label", "Video preview · " + section);
  }
  function playback(playing) {
    play.setAttribute("aria-label", playing ? "Pause preview" : "Play preview");
    $("playIcon").toggleAttribute("hidden", playing);
    $("pauseIcon").toggleAttribute("hidden", !playing);
  }
  function pause() {
    cancelAnimationFrame(raf);
    raf = 0;
    soundtrack?.pause();
    playback(false);
  }
  function toggle() {
    if (controller) return;
    if (raf) {
      pause();
      return;
    }
    if (elapsed >= movie.duration - 0.02) showFrame(0);
    const start = performance.now() / 1000 - elapsed;
    if (movie.music) {
      if (!soundtrack)
        soundtrack = new Audio("data:audio/mp4;base64," + filmScore);
      soundtrack.currentTime = elapsed;
      soundtrack.play().catch((err) => {
        if (err.name !== "AbortError" && dialog.open)
          status.textContent = "This browser could not preview the music.";
      });
    }
    playback(true);
    function animate(now) {
      const clock =
        movie.music && !soundtrack.paused
          ? soundtrack.currentTime
          : now / 1000 - start;
      showFrame(clock);
      if (elapsed >= movie.duration) pause();
      else raf = requestAnimationFrame(animate);
    }
    raf = requestAnimationFrame(animate);
  }
  const zoom = $("filmZoom");
  function expand(on) {
    dialog.classList.toggle("expanded", on);
    const label = on ? "Back to editor" : "Expand preview";
    zoom.title = label;
    zoom.setAttribute("aria-label", label);
    zoom.setAttribute("aria-pressed", on);
    dialog.scrollTop = 0;
  }
  zoom.onclick = () => expand(!dialog.classList.contains("expanded"));
  function exitPreview(e) {
    if (dialog.classList.contains("expanded")) {
      e.preventDefault();
      expand(false);
      zoom.focus();
    }
  }
  dialog.addEventListener("cancel", exitPreview);
  for (const [i, b] of [...$("chapters").children].entries()) {
    b.onclick = () => {
      pause();
      showFrame([0, movie.first ? 12 : 9.5, 20.78, 25.5][i]);
    };
  }
  play.onclick = canvas.onclick = toggle;
  position.oninput = () => {
    pause();
    showFrame(+position.value);
  };
  dialog.addEventListener("keydown", (e) => {
    // Repeated native close requests are not always cancelable.
    if (e.key === "Escape") exitPreview(e);
    if (e.code === "Space" && !e.target.closest("button,a,input")) {
      e.preventDefault();
      toggle();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && raf) pause();
  });

  function discard() {
    if (save.hasAttribute("href")) URL.revokeObjectURL(save.href);
    save.removeAttribute("href");
    save.hidden = share.hidden = true;
    file = null;
    status.textContent = "";
  }
  function busy(on) {
    $("edits").disabled =
      zoom.disabled =
      play.disabled =
      position.disabled =
        on;
    $("createMovie").hidden = on || !!file;
    $("cancelMovie").hidden = !on;
    canvas.classList.toggle("rendering", on);
  }
  function refresh(at = 0) {
    pause();
    discard();
    busy(false);
    movie = Reel.plan({
      format,
      picks,
      music: music.checked,
      labels: labels.value === "full",
      logosOnly: labels.value === "logos",
    });
    canvas.width = movie.width;
    canvas.height = movie.height;
    $("filmInfo").textContent =
      (demo ? "Demo · " : "") +
      "28 seconds · " +
      movie.width +
      " × " +
      movie.height +
      " · MP4";
    for (const b of $("shapes").children)
      b.setAttribute("aria-pressed", b.dataset.ratio === format);
    for (const [i, b] of [...choices.children].entries()) {
      const order = picks.indexOf(i);
      b.setAttribute("aria-pressed", order >= 0);
      b.firstChild.textContent = order < 0 ? "+" : order + 1;
      b.title =
        order < 0
          ? picks.length === 2
            ? "Replace the second moment"
            : "Add to video"
          : "Remove from video";
      b.setAttribute(
        "aria-label",
        b.title +
          " · " +
          stories[i].title +
          " " +
          stories[i].point +
          (order >= 0 ? " · #" + (order + 1) : ""),
      );
    }
    $("swap").hidden = picks.length !== 2;
    $("numbersOnly").textContent = picks.length
      ? "Stats only"
      : "Restore picks";
    $("pickHint").textContent =
      picks.length === 2
        ? stories.length > 2
          ? "Pick another to replace #2, or tap a number to remove it."
          : "Tap a number to remove that moment."
        : picks.length === 1
          ? "One moment gets the final reveal."
          : "Stats only. No names, quotes or awards.";
    $("labelToggle").hidden = !picks.length;
    $("moviePrivacy").textContent = !picks.length
      ? "Only your numbers and charts. Your report stays on this device."
      : (labels.value === "full"
          ? "Review your quotes and tool names."
          : "Your words may still include names and times.") +
        " Nothing posts automatically.";
    showFrame(at);
  }
  for (const b of $("shapes").children)
    b.onclick = () => {
      if (format !== b.dataset.ratio) {
        format = b.dataset.ratio;
        refresh(elapsed);
      }
    };
  $("momentsSection").hidden = !stories.length;
  $("pickHeading").textContent = "Moments · " + stories.length;
  for (const [i, s] of stories.entries()) {
    const b = document.createElement("button"),
      index = document.createElement("span");
    const copy = document.createElement("div"),
      heading = document.createElement("strong"),
      quote = document.createElement("small");
    heading.textContent = s.title;
    quote.textContent = s.point;
    copy.append(heading, quote);
    b.append(index, copy);
    choices.append(b);
    b.onclick = () => {
      if (picks.includes(i)) {
        previous = picks.slice();
        picks = picks.filter((k) => k !== i);
      } else picks = [...picks.slice(0, 1), i];
      refresh(picks.length ? 20.7 : 1.4);
    };
  }
  $("swap").onclick = () => {
    picks.reverse();
    refresh(5.1);
  };
  $("numbersOnly").onclick = () => {
    if (picks.length) {
      previous = picks;
      picks = [];
    } else picks = previous.slice();
    refresh(0.78);
  };
  music.onchange = labels.onchange = () => refresh(elapsed);
  $("makeVideo").onclick = () => {
    stop();
    dialog.showModal();
    dialog.scrollTop = 0;
    refresh(0);
    ToolMarks.ready.then(() => {
      if (dialog.open && !raf && !controller) showFrame(elapsed);
    });
  };
  close.onclick = () => dialog.close();
  dialog.addEventListener("close", () => {
    expand(false);
    controller?.abort();
    controller = null;
    pause();
    discard();
    canvas.width = canvas.height = 1;
  });
  $("cancelMovie").onclick = () => controller?.abort();

  $("createMovie").onclick = async () => {
    pause();
    const task = (controller = new AbortController());
    const before = elapsed;
    busy(true);
    status.textContent = "Creating video…";
    try {
      const blob = await MovieFile.encode(movie, {
        signal: task.signal,
        fps: saved.fps || movie.fps,
        progress(fraction, source) {
          showFrame(fraction * movie.duration, source);
          status.textContent =
            "Creating video · " + Math.floor(fraction * 100) + "%";
        },
      });
      if (controller !== task) return;
      const name =
        "sleep-wrapped-" +
        (demo ? "demo-" : "") +
        data.year +
        "-" +
        format +
        (picks.length ? "" : "-stats") +
        ".mp4";
      file = new File([blob], name, { type: "video/mp4" });
      save.href = URL.createObjectURL(file);
      save.download = name;
      save.hidden = false;
      status.textContent =
        "Ready · " + (file.size / 1000000).toFixed(1) + " MB";
      share.hidden = !(
        navigator.share && navigator.canShare?.({ files: [file] })
      );
      save.focus({ preventScroll: true });
    } catch (err) {
      if (controller !== task) return;
      status.textContent = task.signal.aborted
        ? "Export canceled."
        : err.message || "Try exporting in desktop Chrome.";
    } finally {
      if (controller === task) {
        controller = null;
        busy(false);
        showFrame(before);
      }
    }
  };
  share.onclick = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file] });
    } catch (err) {
      if (err.name !== "AbortError")
        status.textContent = "Use Download MP4 to save a copy.";
    }
  };
})();
