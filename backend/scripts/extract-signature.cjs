#!/usr/bin/env node
/**
 * Turn a photo of a handwritten signature on paper into the transparent PNG that the
 * quotation / invoice / receipt template prints (src/assets/signature.png). Audit #132.
 *
 * It only decides, per pixel, "how much of this is blue ink" — it never redraws,
 * smooths or moves a stroke. Grey paper and shadows become transparent; isolated
 * specks are dropped; the ink is one consistent colour sampled from the photo.
 *
 * NOT part of the app: it needs `sharp`, which is not a project dependency. Run it from
 * a scratch folder (npm init -y && npm i sharp), then copy the result into src/assets/.
 *
 *   node extract-signature.cjs <photo.jpg> <out.png> [x0 y0 x1 y1]
 *
 * [x0 y0 x1 y1] crops to the part of the photo containing the signature, which keeps
 * unrelated marks (another signature, a ruled line) out of the result. Optional
 * environment variables: T0 / T1 (blueness thresholds; defaults 38/105, and 24/80 was
 * used for the shipped file — lower keeps more of the faint pen-lift tails), NOCROP=1.
 *
 * The shipped signature.png came from a 1200x1600 phone photo, cropped to
 * 190 690 730 1070, with T0=24 T1=80, and is 496x340 — about 440 dpi at its printed size.
 */

const sharp = require('sharp');

const [, , input, output, ...roi] = process.argv;
const T0 = Number(process.env.T0 || 38), T1 = Number(process.env.T1 || 105);

const smooth = (edge0, edge1, x) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

(async () => {
  let img = sharp(input).rotate(); // honour EXIF orientation
  if (roi.length === 4) {
    const [x0, y0, x1, y1] = roi.map(Number);
    img = img.extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 });
  }
  const { data, info } = await img.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;

  // 1. How much of each pixel is blue ink? Paper and shadows are grey (R≈G≈B);
  //    ballpoint ink is strongly blue, so B minus the mean of R and G separates them.
  const alpha = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
    const blueness = b - (r + g) / 2;
    const lum = 0.3 * r + 0.59 * g + 0.11 * b;
    let a = smooth(T0, T1, blueness);
    // very dense, dark ink reads as dark navy rather than vivid blue
    if (blueness > 22 && lum < 95) a = Math.max(a, smooth(30, 70, 130 - lum));
    alpha[i] = a;
  }

  // 2. Drop isolated specks (dust, paper grain that happened to look bluish):
  //    connected groups of ink smaller than MIN_AREA pixels.
  const MIN_AREA = Math.max(30, Math.round(W * H * 0.00012));
  const seen = new Uint8Array(W * H);
  const stack = [];
  let removed = 0;
  for (let start = 0; start < W * H; start++) {
    if (seen[start] || alpha[start] < 0.25) continue;
    const comp = [];
    stack.push(start);
    seen[start] = 1;
    while (stack.length) {
      const p = stack.pop();
      comp.push(p);
      const x = p % W, y = (p / W) | 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const q = ny * W + nx;
          if (!seen[q] && alpha[q] >= 0.25) { seen[q] = 1; stack.push(q); }
        }
      }
    }
    if (comp.length < MIN_AREA) { removed++; for (const p of comp) alpha[p] = 0; }
  }

  // 3. The ink colour: the median of clearly-ink pixels, so the whole signature is one
  //    consistent pen colour instead of inheriting the paper's tint at the edges.
  const vivid = [];
  for (let i = 0; i < W * H; i++) {
    if (alpha[i] > 0.5) {
      const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
      vivid.push([b - (r + g) / 2, r, g, b]);
    }
  }
  vivid.sort((x, y) => y[0] - x[0]);
  const top = vivid.slice(0, Math.max(1, Math.floor(vivid.length * 0.3)));
  const mean = (k) => Math.round(top.reduce((sum, p) => sum + p[k], 0) / top.length);
  const ink = [mean(1), mean(2), mean(3)];

  // 4. Tight crop with a small margin.
  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let i = 0; i < W * H; i++) {
    if (alpha[i] > 0.05) {
      const x = i % W, y = (i / W) | 0;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
  const pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.02);
  if (process.env.NOCROP) { minX = 0; minY = 0; maxX = W - 1; maxY = H - 1; }
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
  maxX = Math.min(W - 1, maxX + pad); maxY = Math.min(H - 1, maxY + pad);
  const cw = maxX - minX + 1, ch = maxY - minY + 1;

  const out = Buffer.alloc(cw * ch * 4);
  let inkPixels = 0;
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const i = (y + minY) * W + (x + minX);
      const o = (y * cw + x) * 4;
      out[o] = ink[0]; out[o + 1] = ink[1]; out[o + 2] = ink[2];
      out[o + 3] = Math.round(alpha[i] * 255);
      if (alpha[i] > 0.5) inkPixels++;
    }
  }
  await sharp(out, { raw: { width: cw, height: ch, channels: 4 } }).png({ compressionLevel: 9 }).toFile(output);
  console.log(JSON.stringify({ input: input.split(/[\\/]/).pop(), source: `${W}x${H}`, out: `${cw}x${ch}`, inkColour: ink, specksRemoved: removed, minSpeckArea: MIN_AREA, inkPixels }));
})();
