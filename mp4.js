// A fixed-rate AVC movie, optionally carrying the original score. All media
// stays in this document. No microphone, screen recorder, server or library.
const MovieFile = (() => {
  const rate = 48000; // The score's movie timescale.
  const ascii = (s) => new TextEncoder().encode(s);
  const zero = (n) => new Uint8Array(n);
  function words(bytes, values) {
    const array = zero(bytes * values.length),
      v = new DataView(array.buffer);
    values.forEach((x, i) =>
      bytes === 2 ? v.setUint16(i * bytes, x) : v.setUint32(i * bytes, x),
    );
    return array;
  }
  const u16 = (...v) => words(2, v);
  const u32 = (...v) => words(4, v);
  function join(parts) {
    const data = zero(parts.reduce((n, p) => n + p.length, 0));
    let offset = 0;
    for (const part of parts) {
      data.set(part, offset);
      offset += part.length;
    }
    return data;
  }
  function box(type, ...parts) {
    return join([
      u32(8 + parts.reduce((n, p) => n + p.length, 0)),
      ascii(type),
      ...parts,
    ]);
  }
  const versioned = (kind, ...data) => box(kind, u32(0), ...data);
  const matrix = u32(65536, 0, 0, 0, 65536, 0, 0, 0, 1 << 30);

  // The bundled AAC file has one track in one chunk. Preserve its sample
  // tables and priming edit verbatim. Only its absolute file offset changes.
  function child(parent, type) {
    const view = new DataView(parent.buffer, parent.byteOffset, parent.length);
    for (let i = 0; i + 8 <= parent.length;) {
      const size = view.getUint32(i);
      if (size < 8 || size > parent.length - i) break;
      if (String.fromCharCode(...parent.subarray(i + 4, i + 8)) === type)
        return parent.subarray(i, i + size);
      i += size;
    }
    throw Error("Invalid soundtrack");
  }
  function audioTrack(base64, duration) {
    const bytes = Uint8Array.from(atob(base64), (x) => x.charCodeAt(0));
    const audio = child(bytes, "mdat").subarray(8);
    const moov = child(bytes, "moov").subarray(8),
      mh = child(moov, "mvhd");
    const v = new DataView(mh.buffer, mh.byteOffset, mh.length);
    const track = child(moov, "trak");
    let table = track;
    for (const name of ["mdia", "minf", "stbl", "stco"])
      table = child(table.subarray(8), name);
    const offsets = new DataView(table.buffer, table.byteOffset, table.length);
    if (
      v.getUint32(20) !== rate ||
      v.getUint32(24) !== duration ||
      offsets.getUint32(12) !== 1 ||
      offsets.getUint32(16) !== audio.byteOffset
    )
      throw Error("The soundtrack and picture lengths must match.");
    return {
      track,
      audio,
      move(offset) {
        offsets.setUint32(16, offset);
      },
    };
  }
  function mux(width, height, fps, frames, description, sound) {
    const duration = (frames.length * rate) / fps;
    const music = sound ? audioTrack(sound, duration) : null;
    const ftyp = box(
      "ftyp",
      ascii("isom"),
      u32(512),
      ascii("isomiso2avc1mp41"),
    );
    const header = versioned(
      "mvhd",
      zero(8),
      u32(rate, duration, 65536),
      u16(256),
      zero(10),
      matrix,
      zero(24),
      u32(3),
    );
    const tkhd = box(
      "tkhd",
      u32(3, 0, 0, 2, 0, duration),
      zero(16),
      matrix,
      u32(width * 65536, height * 65536),
    );
    const mdhd = versioned("mdhd", u32(0, 0, rate, duration), u16(0x55c4, 0));
    const hdlr = versioned(
      "hdlr",
      u32(0),
      ascii("vide"),
      zero(12),
      ascii("Video\0"),
    );
    const dinf = box("dinf", versioned("dref", u32(1), box("url ", u32(1))));
    const avc1 = box(
      "avc1",
      zero(6),
      u16(1),
      zero(16),
      u16(width, height),
      u32(72 << 16, 72 << 16, 0),
      u16(1),
      zero(32),
      u16(24, 65535),
      box("avcC", description),
    );
    const keyframes = frames.flatMap(({ key }, i) => (key ? [i + 1] : []));
    const tables = [
      versioned("stsd", u32(1), avc1),
      versioned("stts", u32(1, frames.length, rate / fps)),
      versioned("stss", u32(keyframes.length, ...keyframes)),
      versioned("stsc", u32(1, 1, frames.length, 1)),
      versioned(
        "stsz",
        u32(0, frames.length, ...frames.map((f) => f.bytes.length)),
      ),
    ];
    function movie(offset) {
      const samples = box("stbl", ...tables, versioned("stco", u32(1, offset)));
      const minf = box("minf", box("vmhd", u32(1), zero(8)), dinf, samples);
      const video = box("trak", tkhd, box("mdia", mdhd, hdlr, minf));
      return box("moov", header, video, music ? music.track : zero(0));
    }
    const start = ftyp.length + movie(0).length + 8;
    music?.move(start);
    const audio = music?.audio || zero(0);
    const length =
      audio.length + frames.reduce((n, f) => n + f.bytes.length, 0);
    return new Blob(
      [
        ftyp,
        movie(start + audio.length),
        u32(length + 8),
        ascii("mdat"),
        audio,
        ...frames.map((f) => f.bytes),
      ],
      { type: "video/mp4" },
    );
  }
  const unsupported =
    "MP4 export needs a browser with H.264 encoding. Open this report in a current desktop Chrome or Edge.";
  async function encode(film, { signal, progress = () => {}, fps = 30 } = {}) {
    if (!window.VideoEncoder || !window.VideoFrame) throw Error(unsupported);
    await ToolMarks.ready;
    const { width, height } = film;
    // Constrained baseline avoids B frames. Presentation and decode order
    // must coincide for the single fixed-rate timing table above.
    const config = {
      codec: fps === 60 ? "avc1.42E02A" : "avc1.42E028",
      width,
      height,
      bitrate: fps === 60 ? 7400000 : 4200000,
      framerate: fps,
      latencyMode: "quality",
      avc: { format: "avc" },
    };
    if (!(await VideoEncoder.isConfigSupported(config)).supported)
      throw Error(unsupported);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const c = canvas.getContext("2d", { alpha: false });
    const frames = [],
      count = film.duration * fps;
    let description,
      failed = false;
    const timestamp = (i) => Math.round((i * 1e6) / fps);
    const encoder = new VideoEncoder({
      output(chunk, meta) {
        const record = meta?.decoderConfig?.description;
        if (record) {
          const next = new Uint8Array(record);
          if (
            description &&
            (description.length !== next.length ||
              next.some((x, i) => x !== description[i]))
          )
            failed = true;
          description = next;
        }
        if (Math.abs(chunk.timestamp - timestamp(frames.length)) > 1)
          failed = true;
        const bytes = zero(chunk.byteLength);
        chunk.copyTo(bytes);
        frames.push({ key: chunk.type === "key", bytes });
      },
      error() {
        failed = true;
      },
    });
    try {
      encoder.configure(config);
      for (let i = 0; i < count; i++) {
        signal?.throwIfAborted();
        if (failed) throw Error(unsupported);
        film.paint(c, i / fps);
        const video = new VideoFrame(canvas, {
          timestamp: timestamp(i),
          duration: timestamp(i + 1) - timestamp(i),
        });
        try {
          encoder.encode(video, { keyFrame: i % fps === 0 });
        } finally {
          video.close();
        }
        if (i % 6 === 5) {
          progress((i + 1) / count, canvas);
          if (encoder.encodeQueueSize > 6) await encoder.flush();
          else await new Promise((resolve) => setTimeout(resolve, 0));
        }
      }
      await encoder.flush();
      signal?.throwIfAborted();
      if (
        failed ||
        frames.length !== count ||
        !frames[0]?.key ||
        !description?.length
      )
        throw Error(
          "The browser skipped frames. Close other video tasks and retry in desktop Chrome.",
        );
      return mux(
        width,
        height,
        fps,
        frames,
        description,
        film.music ? filmScore : "",
      );
    } finally {
      if (encoder.state !== "closed") encoder.close();
      canvas.width = canvas.height = 1;
    }
  }
  return { encode };
})();
