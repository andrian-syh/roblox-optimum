# Image intake

Every image takes the same path into Roblox, whether a person drew it, Figma exported it, or a model generated it. The path settles the rights, turns the file into a PNG at the size it displays, measures it, fixes its edges, and asks before the upload, because an upload is permanent.

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Vendor]** the tool maker's own docs or repository, **[Heuristic]** production practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a vendor enforces, and never report one above `Advisory`.

## Steps for every image

1. **Need:** the engine cannot draw it. Panels, corners, strokes, shadows, and gradients stay native; see [native-drawing.md](native-drawing.md).
2. **Rights:** the licence allows a commercial game. Generated images pass the gate in [generative-2d.md](generative-2d.md#licence-gate), and stock elements pass the one in [tool-connections.md](tool-connections.md#stock-and-template-content).
3. **Convert** to PNG at the largest size it displays, or twice that for a `SliceScale` or `UIScale` of `0.5`. Render SVG with the commands below, because Roblox takes no SVG.
4. **Measure** with the script below, and keep its numbers for the report.
5. **Fix** what it reports: bleed the edges, trim empty borders, or shrink the image. Fix a wrong drawing in its source file, never in the exported copy.
6. **Look** at the result on a light and a dark background at its display size.
7. **Check** its largest side with `check_ui_spec` (`imageSize`). Listing art follows [icons-and-thumbnails.md](icons-and-thumbnails.md) instead.
8. **Upload** after the user agrees to the exact list of files. Use the asset type `Image`, not `Decal`: a decal creates a separate image asset, and image properties need that second ID **[Roblox]** ([Assets API usage](https://create.roblox.com/docs/cloud/guides/usage-assets)). Uploading through Open Cloud follows `studio-ops` `references/open-cloud.md`.
9. **Record** the file name, asset ID, source, licence, and date in one list in the project, so nobody uploads the same image twice.

## SVG to PNG

Use the first tool that is installed:

| Tool | Command |
| :--- | :--- |
| resvg | `resvg -w 256 icon.svg icon.png` |
| Inkscape | `inkscape icon.svg --export-type=png --export-width=256 --export-filename=icon.png` |

Both **[Vendor]** ([resvg](https://github.com/linebender/resvg), [Inkscape](https://inkscape.org/doc/inkscape-man.html)). With neither, export the PNG from the design tool. Render each size from the SVG; never enlarge a PNG. An SVG can point at files and web addresses, so read one from a stranger before you render it.

## Measure and bleed

Save this as `roblox_image.mjs`. It needs Node.js 22.2 or later and nothing else, reads 8-bit PNG files, and never changes the source.

```bash
node roblox_image.mjs icon.png
node roblox_image.mjs icon.png --bleed icon-bled.png
```

```js
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { crc32, deflateSync, inflateSync } from "node:zlib";

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CHANNELS = { 0: 1, 2: 3, 4: 2, 6: 4 };
const COLOR_CHUNKS = new Set(["iCCP", "sRGB", "gAMA", "cHRM"]);
const MAX_PIXELS = 64_000_000;
const BLEED_PIXELS = 4;
const VISIBLE_ALPHA = 8;
const FRINGE_DISTANCE = 96;

function unfilter(raw, stride, height, size) {
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const type = raw[y * (stride + 1)];
    if (type > 4) throw new Error("the PNG has an unknown row filter");
    for (let x = 0; x < stride; x += 1) {
      const at = y * stride + x;
      const left = x >= size ? out[at - size] : 0;
      const up = y > 0 ? out[at - stride] : 0;
      const corner = x >= size && y > 0 ? out[at - stride - size] : 0;
      const guess = left + up - corner;
      const [a, b, c] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)];
      const paeth = a <= b && a <= c ? left : b <= c ? up : corner;
      const add = [0, left, up, (left + up) >> 1, paeth][type];
      out[at] = (raw[y * (stride + 1) + 1 + x] + add) & 255;
    }
  }
  return out;
}

function decode(file) {
  if (!file.subarray(0, 8).equals(SIGNATURE)) throw new Error("not a PNG file; export it as PNG first");
  let header;
  const data = [];
  const profile = [];
  for (let at = 8; at + 12 <= file.length;) {
    const length = file.readUInt32BE(at);
    const type = file.toString("latin1", at + 4, at + 8);
    const body = file.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") header = body;
    if (type === "tRNS") throw new Error("palette-style transparency; export it as 8-bit RGBA");
    if (type === "IDAT") data.push(body);
    if (COLOR_CHUNKS.has(type)) profile.push(file.subarray(at, at + length + 12));
    at += length + 12;
  }
  if (!header || data.length === 0) throw new Error("the PNG is incomplete");
  const [width, height, depth, color, interlace] = [header.readUInt32BE(0), header.readUInt32BE(4), header[8], header[9], header[12]];
  const size = CHANNELS[color];
  if (depth !== 8 || !size || interlace !== 0) throw new Error("export it as 8-bit RGB or RGBA without interlacing");
  if (width * height > MAX_PIXELS) throw new Error("the image is too large to measure");
  const raw = inflateSync(Buffer.concat(data), { maxOutputLength: (width * size + 1) * height });
  if (raw.length !== (width * size + 1) * height) throw new Error("the PNG is incomplete");
  const pixels = unfilter(raw, width * size, height, size);
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const gray = size < 3;
    for (let c = 0; c < 3; c += 1) rgba[i * 4 + c] = pixels[i * size + (gray ? 0 : c)];
    rgba[i * 4 + 3] = size === 4 || size === 2 ? pixels[i * size + size - 1] : 255;
  }
  return { width, height, rgba, profile, hasAlpha: size === 4 || size === 2 };
}

function encode({ width, height, rgba, profile }) {
  const chunk = (type, body) => {
    const out = Buffer.alloc(body.length + 12);
    out.writeUInt32BE(body.length, 0);
    out.write(type, 4, "latin1");
    body.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, body.length + 8)), body.length + 8);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  return Buffer.concat([SIGNATURE, chunk("IHDR", header), ...profile, chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

function neighbors({ width, height }, i) {
  const [x, y] = [i % width, Math.floor(i / width)];
  const out = [];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if ((dx || dy) && x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height) out.push(i + dy * width + dx);
    }
  }
  return out;
}

function measure(image) {
  const { width, height, rgba, hasAlpha } = image;
  let [clear, edge, fringe, left, top, right, bottom] = [0, 0, 0, width, height, -1, -1];
  for (let i = 0; i < width * height; i += 1) {
    if (rgba[i * 4 + 3] >= VISIBLE_ALPHA) {
      const [x, y] = [i % width, Math.floor(i / width)];
      [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y)];
      continue;
    }
    clear += 1;
    const seen = neighbors(image, i).filter((n) => rgba[n * 4 + 3] >= VISIBLE_ALPHA);
    if (seen.length === 0) continue;
    edge += 1;
    const distance = [0, 1, 2].reduce((sum, c) => sum + Math.abs(rgba[i * 4 + c] - seen.reduce((s, n) => s + rgba[n * 4 + c], 0) / seen.length), 0);
    if (distance > FRINGE_DISTANCE) fringe += 1;
  }
  return {
    width,
    height,
    imageSize: Math.max(width, height),
    hasAlpha,
    clearShare: Number((clear / (width * height)).toFixed(3)),
    content: right < 0 ? null : { left, top, right: width - 1 - right, bottom: height - 1 - bottom },
    fringeShare: edge === 0 ? 0 : Number((fringe / edge).toFixed(3)),
  };
}

function bleed(image) {
  const rgba = Buffer.from(image.rgba);
  let ring = [];
  for (let i = 0; i < image.width * image.height; i += 1) if (rgba[i * 4 + 3] >= VISIBLE_ALPHA) ring.push(i);
  const done = new Uint8Array(image.width * image.height);
  for (const i of ring) done[i] = 1;
  for (let pass = 0; pass < BLEED_PIXELS; pass += 1) {
    const next = new Set();
    for (const i of ring) for (const n of neighbors(image, i)) if (!done[n]) next.add(n);
    for (const i of next) {
      const seen = neighbors(image, i).filter((n) => done[n]);
      for (let c = 0; c < 3; c += 1) rgba[i * 4 + c] = Math.round(seen.reduce((s, n) => s + rgba[n * 4 + c], 0) / seen.length);
      rgba[i * 4 + 3] = Math.max(rgba[i * 4 + 3], 1);
    }
    for (const i of next) done[i] = 1;
    ring = [...next];
  }
  return { ...image, rgba };
}

const [source, flag, target] = process.argv.slice(2);
try {
  if (!source || (flag && (flag !== "--bleed" || !target))) throw new Error("usage: node roblox_image.mjs <in.png> [--bleed <out.png>]");
  let image = decode(readFileSync(source));
  if (flag) {
    if (existsSync(target)) throw new Error(`${target} already exists; choose a new name`);
    image = bleed(image);
    writeFileSync(target, encode(image), { flag: "wx" });
  }
  console.log(JSON.stringify({ file: target ?? source, ...measure(image) }));
} catch (error) {
  console.error(`roblox_image: ${error.message}`);
  process.exitCode = 1;
}
```

| Field | Read it as |
| :--- | :--- |
| `imageSize` | The largest side, for `check_ui_spec` |
| `clearShare` | The part of the image that is transparent. `0` on an icon means the background was baked in |
| `content` | Empty pixels on each side of the drawing; `null` means the image is empty. Uneven values put an icon off center |
| `fringeShare` | The part of the outline whose hidden color does not match the drawing. Above `0`, bleed the image |

`--bleed` copies the edge color `4` px outward. It gives those pixels an alpha of `1` out of `255` instead of `0`, because Roblox sets transparent pixels to black on upload **[Roblox]** ([ImageLabel](https://create.roblox.com/docs/reference/engine/classes/ImageLabel)). Roblox processes every image again, so look at the first uploaded icon on a light and a dark background before you upload the rest **[Heuristic]**. Skip the bleed for opaque images and for pixel art drawn with `ResampleMode = Pixelated`.

## Proof

1. Your report holds the measured line for each image, taken after the last fix.
2. No image reports a `content` of `null`, no cut-out icon reports `clearShare` `0`, and no smooth cut-out icon reports a `fringeShare` above `0`. Opaque art and pixel art are exempt from the last two.
3. The user approved the list of files before the first upload.
4. The project's asset list names the source, licence, and asset ID of each image.
