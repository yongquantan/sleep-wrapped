// Static, local artwork only. Reuse one decoded image per app across aliases,
// the animated race, cards and the movie. Unknown tools keep their names.
const ToolMarks = (() => {
  const marks = new Map();
  const loading = Object.entries(logoFiles).map(
    async ([id, { svg, rows, reveals }]) => {
      const img = new Image();
      img.alt = "";
      img.dataset.logo = id;
      img.src = "data:image/svg+xml;base64," + svg;
      const mark = { id, img };
      for (const idx of rows) marks.set(data.rows[idx][2], mark);
      for (const index of reveals) marks.set(index, mark); // Numeric keys belong to editorial reveals.
      await img.decode();
    },
  );
  const ready = Promise.all(loading);
  function draw(c, name, x, y, side, angle = 0) {
    const mark = marks.get(name);
    if (!mark?.img.naturalWidth || side < 1) return;
    const { id, img } = mark;
    // Consistent rounded tiles, with extra space for narrow and padded marks.
    const fullBleed = id === "amp" || id === "insomnia";
    const inset = fullBleed
      ? 0
      : id === "codex-color"
        ? 0.88
        : id === "t3"
          ? 0.76
          : 0.68;
    const ratio = img.naturalWidth / img.naturalHeight;
    const w = inset ? inset * Math.min(ratio, 1) : 1;
    const h = inset ? inset * Math.min(1 / ratio, 1) : 1;
    local(c, x, y, angle, side, () => {
      const tile = new Path2D();
      tile.roundRect(-0.5, -0.5, 1, 1, 0.265);
      c.fillStyle = "#fffdf7";
      c.fill(tile);
      c.shadowColor = "transparent";
      c.strokeStyle = "#0a081c3d";
      c.lineWidth = 0.025;
      c.stroke(tile);
      c.clip(tile);
      c.drawImage(img, -w / 2, -h / 2, w, h);
      if (fullBleed) {
        c.strokeStyle = "#fffee680";
        c.lineWidth = 0.055;
        c.stroke(tile);
      }
    });
  }
  function attach(parent, name) {
    const entry = marks.get(name);
    if (!entry) return;
    const img = entry.img.cloneNode();
    img.className = "toolLogo";
    parent.prepend(img);
  }
  function top(rank) {
    const names = [],
      seen = new Set();
    for (const [app] of rank) {
      const id = marks.get(app)?.id;
      if (!id || seen.has(id)) continue;
      names.push(app);
      seen.add(id);
    }
    return names;
  }
  return { ready, draw, attach, top, has: (name) => marks.has(name) };
})();
