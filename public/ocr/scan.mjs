import * as ort from './ort.wasm.bundle.min.mjs';
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href;
const canvas = (w, h) => new OffscreenCanvas(w, h);
let mangaMode = false;
// A single resident model per worker bounds memory on Android. Jobs are serialized
// because inference sessions and mangaMode are not safe to switch during a scan.
let cached, running = false, queued, revision = 0;
const emit = (job, message) => postMessage({ id: job.id, engine: job.engine, ...message });
const load = async file => {
  const res = await fetch('./' + file);
  if (!res.ok) throw Error(file);
  return new Uint8Array(await res.arrayBuffer());
};
async function release(model) {
  if (!model) return;
  await Promise.allSettled([model.det?.release(), model.rec?.release()]);
}
async function modelFor(job) {
  if (cached?.engine === job.engine) return cached;
  await release(cached);
  cached = undefined;
  const manga = job.engine === 'manga';
  const model = { engine: job.engine };
  try {
    emit(job, { phase: 'model', progress: '0/2' });
    model.keys = JSON.parse(new TextDecoder().decode(await load(manga ? 'manga_keys.json' : 'keys.json')));
    model.det = await ort.InferenceSession.create(await load(manga ? 'manga_det.onnx' : 'det.onnx'));
    emit(job, { phase: 'model', progress: '1/2' });
    if (queued && queued.engine !== job.engine) throw Error('Superseded model');
    model.rec = await ort.InferenceSession.create(await load(manga ? 'manga_rec.onnx' : 'rec.onnx'));
    emit(job, { phase: 'model', progress: '2/2' });
    cached = model;
    return model;
  } catch (error) {
    await release(model);
    throw error;
  }
}
async function drain() {
  if (running) return;
  running = true;
  try {
    while (queued) {
      const job = queued;
      queued = undefined;
      const stale = () => job.revision !== revision;
      try {
        const model = await modelFor(job);
        if (stale()) continue;
        if (!job.image) { emit(job, { ready: true }); continue; }
        mangaMode = model.engine === 'manga';
        const lines = await scan(job.image, model.det, model.rec, model.keys, job.mode,
          (i, n) => { if (!stale()) emit(job, { progress: i + '/' + n }); }, stale);
        if (!stale()) emit(job, { lines });
      } catch (error) {
        if (!stale()) emit(job, { error: String(error) });
      } finally { job.image?.close(); }
    }
  } finally { running = false; }
}
self.onmessage = ({ data }) => {
  if (data.op === 'cancel') {
    revision++;
    queued?.image?.close(); queued = undefined;
    return;
  }
  const engine = data.engine === 'manga' ? 'manga' : 'v5';
  queued?.image?.close();
  queued = { ...data, engine, revision: ++revision };
  void drain();
};
function regions(prob, w, h, scale) {
  const seen = new Uint8Array(w * h),
    queue = new Int32Array(w * h),
    out = [];
  for (let seed = 0; seed < prob.length; seed++) {
    if (seen[seed] || prob[seed] < (mangaMode ? 0.15 : 0.34)) continue;
    let n = 1,
      sum = 0;
    queue[0] = seed;
    seen[seed] = 1;
    for (let i = 0; i < n; i++) {
      const p = queue[i];
      sum += prob[p];
      for (let q of [p - w, p + w, p - 1, p + 1])
        if (
          !seen[q] &&
          prob[q] > (mangaMode ? 0.15 : 0.33) &&
          Math.abs((q % w) - (p % w)) < 2
        ) {
          seen[q] = 1;
          queue[n++] = q;
        }
    }
    if (n < 13 || sum / n < (mangaMode ? 0.25 : 0.48) || n > w * h * 0.25)
      continue;
    let best = Infinity,
      box;
    for (let deg = -88; deg <= 90; deg += 2) {
      const a = (deg * Math.PI) / 180,
        c = Math.cos(a),
        s = Math.sin(a);
      let l = 1e5,
        t = 1e5,
        r = -1e5,
        b = -1e5;
      for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 1500))) {
        const x = queue[i] % w,
          y = Math.floor(queue[i] / w),
          u = x * c + y * s,
          v = -x * s + y * c;
        l = Math.min(l, u);
        r = Math.max(r, u);
        t = Math.min(t, v);
        b = Math.max(b, v);
      }
      if (r - l < b - t) continue;
      const area = (r - l + 1) * (b - t + 1);
      if (area < best) {
        best = area;
        const pad = ((mangaMode ? 0.7 : 0.79) * area) / (r - l + b - t + 2);
        box = {
          x: ((r + l) * c - (b + t) * s) / 2 / scale,
          y: ((r + l) * s + (b + t) * c) / 2 / scale,
          w: (r - l + pad * 2 + 1) / scale,
          h: (b - t + pad * 2 + 1) / scale,
          a: deg < -55 ? deg + 180 : deg,
        };
      }
    }
    if (box && box.h * scale > 6 && n / best > 0.16) out.push(box);
  }
  return out.sort((a, b) => a.y - b.y);
}
async function infer(net, canvas, det) {
  const { width: w, height: h } = canvas,
    n = w * h,
    d = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const input = new Float32Array(n * 3);
  for (let k = 0; k < 3; k++) {
    const m = det ? [0.485, 0.456, 0.406][k] : 0.5,
      sd = det ? [0.229, 0.224, 0.225][k] : 0.5;
    for (let i = 0; i < n; i++)
      input[k * n + i] = (d[i * 4 + 2 - k] / 255 - m) / sd;
  }
  const res = await net.run({
    [net.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, h, w]),
  });
  return res[net.outputNames[0]];
}
async function scan(image, det, rec, keys, mode, progress, stale = () => false) {
  // Keep detector memory bounded on tall pages. Overlap preserves text near seams.
  const fine = mode === 'fine',
    long = Math.max(image.width, image.height);
  const scale = Math.min(fine ? 2.4 : 1.65, (fine ? 2352 : 1920) / long);
  const limit = fine ? 1280 : 1088;
  function tiles(length) {
    const size = Math.min(length, Math.floor(limit / scale));
    const count = 1 + Math.ceil((length - size) / (size * 0.78));
    return Array.from({ length: count }, (_, i) => {
      const start = Math.round(((length - size) * i) / Math.max(1, count - 1));
      return { start, size };
    });
  }
  const boxes = [];
  for (const { start: y, size: h } of tiles(image.height)) {
    for (const { start: x, size: w } of tiles(image.width)) {
      if (stale()) return [];
      const target = canvas(
        Math.ceil((w * scale) / 32) * 32,
        Math.ceil((h * scale) / 32) * 32,
      );
      const ctx = target.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, target.width, target.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, x, y, w, h, 0, 0, w * scale, h * scale);
      const found = regions(
        (await infer(det, target, true)).data,
        target.width,
        target.height,
        scale,
      );
      for (const b of found) {
        const a = (b.a * Math.PI) / 180;
        const dx =
          (Math.abs(Math.cos(a)) * b.w + Math.abs(Math.sin(a)) * b.h) / 2;
        const dy =
          (Math.abs(Math.sin(a)) * b.w + Math.abs(Math.cos(a)) * b.h) / 2;
        b.edge =
          (x > 0 && b.x - dx < 3) ||
          (y > 0 && b.y - dy < 3) ||
          (x + w < image.width && b.x + dx > w - 3) ||
          (y + h < image.height && b.y + dy > h - 3);
        b.x += x;
        b.y += y;
        boxes.push(b);
      }
      target.width = target.height = 1;
    }
  }
  // Use the complete crop when two tiles found the same line.
  boxes.sort((a, b) => Number(a.edge) - Number(b.edge) || b.w - a.w);
  const kept = [];
  for (const b of boxes) {
    if (
      !kept.some(k => {
        const a = (k.a * Math.PI) / 180,
          dx = b.x - k.x,
          dy = b.y - k.y;
        return (
          Math.abs(Math.sin(a - (b.a * Math.PI) / 180)) < 0.5 &&
          Math.abs(dx * Math.sin(a) - dy * Math.cos(a)) <
            Math.min(k.h, b.h) * 0.5 &&
          Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) <
            (k.w + b.w) / 2 - 0.66 * Math.min(k.w, b.w)
        );
      })
    )
      kept.push(b);
  }
  boxes.splice(0, boxes.length, ...kept.sort((a, b) => a.y - b.y));
  const results = [];
  async function decode(box, angle, upright = false) {
    let len = Math.min(1536, Math.max(24, Math.round((48 * box.w) / box.h))),
      crop = canvas(Math.max(mangaMode ? 24 : 160, Math.ceil(len / 8) * 8), 48),
      c = crop.getContext('2d');
    c.fillStyle = '#808080';
    c.fillRect(0, 0, crop.width, 48);
    c.beginPath();
    c.rect(0, 0, len, 48);
    c.clip();
    c.fillStyle = 'white';
    c.fillRect(0, 0, len, 48);
    c.translate(len / 2, 24);
    c.scale(len / box.w, 48 / box.h);
    c.rotate((-angle * Math.PI) / 180);
    c.translate(-box.x, -box.y);
    c.drawImage(image, 0, 0);
    let glyphs;
    if (upright) {
      // A vertical Japanese line has upright glyphs. Find gaps between them
      // on the rectified strip and turn each glyph back independently.
      const pixels = c.getImageData(0, 0, len, 48).data;
      const ink = new Float32Array(len);
      for (let x = 0; x < len; x++)
        for (let y = 5; y < 43; y++) {
          const i = 4 * (y * len + x);
          if (pixels[i] + pixels[i + 1] + pixels[i + 2] < 330) ink[x]++;
        }
      let start = 0;
      const parts = [];
      for (let x = 0; x <= len; x++) {
        if (x < len && ink[x] > 0) continue;
        if (x - start >= 2) {
          const prev = parts.at(-1);
          if (prev && x - prev.start < 35 && start - prev.end <= 5)
            prev.end = x;
          else parts.push({ start, end: x });
        }
        start = x + 1;
      }
      while (parts.length > 1 && parts[0].start === 0 && parts[0].end < 13)
        parts.shift();
      while (
        parts.length > 1 &&
        parts.at(-1).end >= len - 3 &&
        parts.at(-1).start > len - 10
      )
        parts.pop();
      glyphs = parts.map(p => ({
        center: (p.start + p.end) / 2 / len,
        height: p.end - p.start,
      }));
      if (
        !parts.length ||
        parts.length > 38 ||
        parts.some(p => p.end - p.start > 50)
      )
        return null;
      const strip = canvas(Math.max(160, parts.length * 40), 48),
        cx = strip.getContext('2d');
      cx.fillStyle = '#808080';
      cx.fillRect(0, 0, strip.width, 48);
      cx.fillStyle = 'white';
      cx.fillRect(0, 0, parts.length * 40, 48);
      parts.forEach(({ start, end }, j) => {
        cx.save();
        cx.translate(20 + j * 40, 24);
        cx.rotate(Math.PI / 2);
        if (parts.length > 3)
          cx.drawImage(
            crop,
            start,
            5,
            end - start,
            38,
            -(end - start) / 2,
            -19,
            end - start,
            38,
          );
        else
          cx.drawImage(
            crop,
            start,
            0,
            end - start,
            48,
            -(end - start) / 2,
            -20,
            end - start,
            40,
          );
        cx.restore();
      });
      crop = strip;
      len = parts.length * 40;
    }
    const { data, dims } = await infer(rec, crop, false),
      size = dims[2];
    let text = '',
      centers = [],
      total = 0,
      prev = -1,
      num = 0;
    for (let j = 0; j < data.length; j += size) {
      let id = 0;
      for (let i = 1; i < size; i++) if (data[j + i] > data[j + id]) id = i;
      if (id && id !== prev && keys[id]) {
        centers.push(
          Math.min(0.998, (((j / size + 0.5) / dims[1]) * crop.width) / len),
        );
        text += keys[id];
        total += data[j + id];
        num++;
      }
      prev = id;
    }
    if (glyphs && glyphs.length === num) centers = glyphs.map(p => p.center);
    return {
      ...box,
      a: angle,
      glyphs,
      centers,
      text: text.trim(),
      confidence: total / (num || 1),
    };
  }
  for (let i = 0; i < boxes.length; i++) {
    if (stale()) return [];
    let box = boxes[i],
      line = await decode(box, box.a);
    if (
      (!mangaMode || line.confidence < 0.5) &&
      box.a > 55 &&
      (fine || line.confidence < 0.96)
    ) {
      const alt = await decode(box, box.a, true);
      if (
        alt &&
        /[ぁ-ヿ一-龯]/.test(alt.text) &&
        alt.confidence > line.confidence + 0.06
      )
        line = alt;
      // Vertical small kana occupy less of the column than their neighbours.
      const parts = alt?.glyphs;
      if (parts) {
        const heights = parts
          .map(p => p.height)
          .filter(h => h > 12)
          .sort((a, b) => a - b);
        const normal = heights[Math.floor(heights.length / 2)];
        const chars = Array.from(line.text);
        const offset = parts.length - chars.length;
        if (
          heights.length >= 4 &&
          offset >= 0 &&
          offset <= 2 &&
          parts.slice(0, offset).every(p => p.height < 9)
        ) {
          for (let j = 1; j < chars.length - 1; j++) {
            const p = parts[j + offset];
            if (
              /[つツ]/.test(chars[j]) &&
              p.height < normal * 0.73 &&
              p.height > normal * 0.38 &&
              /[ぁ-ヿ一-龯]/.test(chars[j + 1])
            )
              chars[j] = chars[j] === 'つ' ? 'っ' : 'ッ';
          }
          if (offset === 2 && /[:：]/.test(chars[0]) && parts[2].height < 9)
            chars[0] = '…';
          line.text = chars.join('');
          if (offset === 0) line.centers = parts.map(p => p.center);
        }
      }
    }
    if (
      line.confidence < 0.7 ||
      (fine && line.confidence < 0.91 && !/[ぁ-ヿ一-龯]/.test(line.text))
    ) {
      const alt = await decode(box, box.a + 180);
      if (
        alt.confidence * Math.min(3, alt.text.length) >
        line.confidence * Math.min(3, line.text.length)
      )
        line = alt;
    }
    // Retry uncertain manga columns with narrower side margins to exclude neighbouring ink.
    if (mangaMode && box.a > 55 && line.confidence < (fine ? 0.93 : 0.82)) {
      const alt = await decode(
        { ...box, w: box.w * 1.06, h: box.h * 0.86 },
        box.a,
      );
      const count = s => (s.match(/[ぁ-ヿ一-龯]/g) || []).length;
      if (
        alt.confidence > line.confidence + 0.02 &&
        count(alt.text) >= count(line.text) &&
        alt.text.length >= line.text.length &&
        count(alt.text) > 0
      )
        line = alt;
    }
    if (line.text && line.confidence > (mangaMode ? 0.53 : 0.33)) {
      delete line.glyphs;
      results.push(line);
    }
    progress(i + 1, boxes.length);
  }
  return results;
}
