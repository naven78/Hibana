// Client port of chrome_lens_ocr 0.3.0 (see Lens-NOTICE.txt).
// Keep uint64 values as BigInt, and skip unknown fields in the Lens response.
function number(n) {
  const a = [];
  let v = BigInt(n);
  while (v > 127n) {
    a.push(Number(v & 127n) | 128);
    v >>= 7n;
  }
  a.push(Number(v));
  return Uint8Array.from(a);
}
function join(...fields) {
  const buf = new Uint8Array(fields.reduce((n, x) => n + x.length, 0));
  let at = 0;
  for (const f of fields) {
    buf.set(f, at);
    at += f.length;
  }
  return buf;
}
const int = (id, n) => join(number(id * 8), number(n));
const msg = (id, ...parts) => {
  const body = join(...parts);
  return join(number(id * 8 + 2), number(body.length), body);
};
const str = (id, text) => msg(id, new TextEncoder().encode(text));
export function request(bytes, width, height) {
  const nonce = crypto.getRandomValues(new BigUint64Array(1))[0];
  const context = msg(
    1,
    msg(3, int(1, nonce), int(2, 1), int(3, 1)),
    msg(
      4,
      int(1, 3),
      int(2, 4),
      msg(4, str(1, 'jp'), str(2, 'US'), str(3, 'America/New_York')),
    ),
  );
  return msg(
    1,
    context,
    msg(3, msg(1, msg(1, bytes)), msg(3, int(1, width), int(2, height))),
  );
}
function fields(bytes, wanted) {
  if (!bytes) return [];
  let i = 0;
  const out = [];
  function read() {
    let n = 0;
    for (let j = 0; j < 10 && i < bytes.length; j++) {
      const v = bytes[i++];
      n += (v & 127) * 2 ** (7 * j);
      if (v < 128) return n;
    }
    throw Error('Invalid number');
  }
  while (i < bytes.length) {
    const tag = read(),
      type = tag % 8,
      key = Math.floor(tag / 8);
    if (!key) throw Error('Missing field');
    if (!type) {
      const n = read();
      if (key === wanted) out.push(n | 0);
      continue;
    }
    const length = type === 1 ? 8 : type === 2 ? read() : type === 5 ? 4 : -1;
    if (length < 0 || i + length > bytes.length)
      throw Error('Invalid response');
    if (key === wanted) out.push(bytes.subarray(i, i + length));
    i += length;
  }
  return out;
}
const one = (bytes, id) => fields(bytes, id)[0];
const text = (bytes, id) => new TextDecoder().decode(one(bytes, id));
function geometry(raw, width, height) {
  const box = one(raw, 1);
  if (!box) return;
  const f = n => {
    const v = one(box, n);
    return v?.length === 4
      ? new DataView(v.buffer, v.byteOffset, 4).getFloat32(0, true)
      : 0;
  };
  let x = f(1) * width,
    y = f(2) * height,
    w = f(3) * width,
    h = f(4) * height,
    a = (f(5) * 180) / Math.PI;
  if (
    ![x, y, w, h, a].every(Number.isFinite) ||
    x < 0 ||
    y < 0 ||
    x > width ||
    y > height ||
    w <= 0 ||
    h <= 0
  )
    return;
  if (h > w && Math.abs(a) < 35) {
    [w, h] = [h, w];
    a += 90;
  }
  if (a < -60 && a > -120) a += 180;
  return { x, y, w, h, a };
}
const jp = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
export function parse(bytes, width, height) {
  const lines = [];
  const layout = one(one(one(bytes, 2), 3), 1);
  for (const paragraph of fields(layout, 1)) {
    for (const row of fields(paragraph, 2)) {
      const box = geometry(one(row, 2), width, height);
      const words = fields(row, 1).map(word => ({
        value: text(word, 2),
        sep: text(word, 3),
        rect: geometry(one(word, 4), width, height),
      }));
      if (!box) {
        for (const word of words)
          if (word.rect && word.value.trim())
            lines.push({ ...word.rect, text: word.value.trim() });
        continue;
      }
      const raw = words
        .map(w => w.value + w.sep)
        .join('')
        .trim();
      const label = jp.test(raw) ? raw.replace(/\s/g, '') : raw;
      if (!label || label.length > 1000) continue;
      const centers = [];
      const rad = (box.a * Math.PI) / 180;
      for (const word of words) {
        if (!word.rect) break;
        const r = word.rect;
        const mid =
          0.5 +
          ((r.x - box.x) * Math.cos(rad) + (r.y - box.y) * Math.sin(rad)) /
            box.w;
        const len = word.value.replace(/\s/g, '').length;
        for (let i = 0; i < len; i++)
          centers.push(mid + (((i + 0.5) / len - 0.5) * r.w) / box.w);
      }
      if (
        centers.length === label.length &&
        centers.every((x, i) => x >= 0 && x <= 1 && (!i || x > centers[i - 1]))
      )
        box.centers = centers;
      lines.push({ ...box, text: label });
    }
  }
  return lines;
}
export function parseScreen(bytes) {
  const rect = raw => {
    if (!raw) return;
    const n = id => one(raw, id) || 0;
    const f = one(raw, 5);
    let a =
      f?.length === 4
        ? new DataView(f.buffer, f.byteOffset, 4).getFloat32(0, true)
        : 0;
    const rad = (a * Math.PI) / 180,
      c = Math.cos(rad),
      s = Math.sin(rad);
    let w = n(3),
      h = n(4);
    if (!w || !h) return;
    const x = n(1) + (w * c - h * s) / 2,
      y = n(2) + (w * s + h * c) / 2;
    if (h > w && Math.abs(a) < 45) {
      a += 90;
      [h, w] = [w, h];
    }
    return { x, y, w, h, a };
  };
  const lines = [];
  for (const row of fields(bytes, 2)) {
    const b = rect(one(row, 2)),
      label = text(row, 3).trim();
    if (!b || !label) continue;
    const chars = fields(row, 1)
      .flatMap(w => fields(w, 1))
      .map(s => rect(one(s, 1)))
      .filter(Boolean);
    if (chars.length === label.length) {
      const rad = (b.a * Math.PI) / 180;
      const c = chars.map(
        r =>
          0.5 +
          ((r.x - b.x) * Math.cos(rad) + (r.y - b.y) * Math.sin(rad)) / b.w,
      );
      if (c.every((v, i) => v >= 0 && v <= 1 && (!i || v > c[i - 1])))
        b.centers = c;
    }
    lines.push({ ...b, text: label });
  }
  return lines;
}
export async function readNative(blob, engine, desktop) {
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = Math.min(
      engine === 'screen' &&
        new URLSearchParams(location.hash.slice(1)).has('fine')
        ? 1.45
        : 1,
      (engine === 'lens' ? 1500 : 3200) / Math.max(bitmap.width, bitmap.height),
    );
    const w = Math.round(bitmap.width * scale),
      h = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, w, h);
    let lines;
    if (engine === 'screen') {
      const bytes = await desktop.screen(
        w,
        h,
        ctx.getImageData(0, 0, w, h).data,
      );
      lines = parseScreen(bytes);
    } else {
      const png = await new Promise(ok => canvas.toBlob(ok, 'image/png'));
      const data = request(new Uint8Array(await png.arrayBuffer()), w, h);
      const bytes = desktop
        ? await desktop.lens(data)
        : await androidLens(data);
      lines = parse(bytes, w, h);
    }
    if (!lines.length) throw Error('empty');
    return { lines, w, h };
  } finally {
    bitmap.close();
  }
}
async function androidLens(data) {
  const input = await new Promise((ok, fail) => {
    const reader = new FileReader();
    reader.onload = () => ok(reader.result.split(',')[1]);
    reader.onerror = fail;
    reader.readAsDataURL(new Blob([data]));
  });
  return new Promise((ok, fail) => {
    const id = crypto.randomUUID();
    const timer = setTimeout(() => {
      delete window[id];
      fail(Error('timeout'));
    }, 24000);
    window[id] = b => {
      clearTimeout(timer);
      delete window[id];
      if (!b) return fail(Error('Lens'));
      ok(Uint8Array.from(atob(b), c => c.charCodeAt(0)));
    };
    window.HibanaLens.send(id, input);
  });
}
