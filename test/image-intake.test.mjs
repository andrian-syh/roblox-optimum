/**
 * Runs the PNG measuring script that art-2d publishes in image-intake.md, so the page never ships broken code.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { crc32, deflateSync, inflateSync } from "node:zlib";

const PAGE = new URL("../packs/ui-2d/skills/art-2d/references/image-intake.md", import.meta.url);
const dir = mkdtempSync(join(tmpdir(), "roblox-image-"));
const script = join(dir, "roblox_image.mjs");
writeFileSync(script, readFileSync(PAGE, "utf8").match(/```js\r?\n([\s\S]*?)```/)[1]);
after(() => rmSync(dir, { recursive: true, force: true }));

function run(...args) {
  const result = spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
  return { ...result, report: result.status === 0 ? JSON.parse(result.stdout) : null };
}

function chunk(type, body) {
  const tagged = Buffer.concat([Buffer.from(type, "latin1"), body]);
  const out = Buffer.alloc(body.length + 12);
  out.writeUInt32BE(body.length, 0);
  tagged.copy(out, 4);
  out.writeUInt32BE(crc32(tagged), body.length + 8);
  return out;
}

/** Writes a PNG whose rows use the given filter types; `at` returns the channel bytes of one pixel. */
function png(name, width, height, { color = 6, depth = 8, interlace = 0, filters = [0], extra = [] }, at) {
  const size = { 2: 3, 3: 1, 6: 4 }[color];
  const stride = width * size;
  const plain = Buffer.alloc(stride * height);
  for (let i = 0; i < width * height; i += 1) plain.set(at(i % width, Math.floor(i / width)), i * size);
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const type = filters[y % filters.length];
    raw[y * (stride + 1)] = type;
    for (let x = 0; x < stride; x += 1) {
      const get = (dx, dy) => (x - dx < 0 || y - dy < 0 ? 0 : plain[(y - dy) * stride + x - dx]);
      const [a, b, c] = [get(size, 0), get(0, 1), get(size, 1)];
      const p = a + b - c;
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      raw[y * (stride + 1) + 1 + x] = plain[y * stride + x] - [0, a, b, (a + b) >> 1, paeth][type];
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([depth, color, 0, 0, interlace], 8);
  const file = join(dir, name);
  writeFileSync(file, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header), ...extra, chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]));
  return file;
}

const icon = (hidden) => (x, y) => (x >= 6 && x < 14 && y >= 5 && y < 13 ? [240, 180 + x, 40 + y, 255] : [...hidden, 0]);

test("measures size, empty borders, and a dark fringe through every PNG row filter", () => {
  const { report } = run(png("dark.png", 20, 20, { filters: [0, 1, 2, 3, 4] }, icon([0, 0, 0])));
  assert.equal(report.imageSize, 20);
  assert.equal(report.hasAlpha, true);
  assert.equal(report.clearShare, 0.84);
  assert.deepEqual(report.content, { left: 6, top: 5, right: 6, bottom: 7 });
  assert.equal(report.fringeShare, 1);
});

test("passes hidden pixels that already carry the edge color", () => {
  assert.equal(run(png("clean.png", 20, 20, {}, icon([240, 190, 50]))).report.fringeShare, 0);
});

test("bleeds four pixels outward, keeps visible pixels and the source, and refuses to overwrite", () => {
  const source = png("bleed.png", 20, 20, { filters: [4] }, icon([0, 0, 0]));
  const before = readFileSync(source);
  const target = join(dir, "bled.png");
  const { report } = run(source, "--bleed", target);
  assert.equal(report.fringeShare, 0);
  assert.deepEqual(report.content, { left: 6, top: 5, right: 6, bottom: 7 });
  assert.deepEqual(readFileSync(source), before);

  const file = readFileSync(target);
  const raw = inflateSync(file.subarray(41, 41 + file.readUInt32BE(33)));
  const pixel = (x, y) => [...raw.subarray(y * 81 + 1 + x * 4, y * 81 + 5 + x * 4)];
  assert.deepEqual(pixel(8, 8), [240, 188, 48, 255]);
  assert.equal(pixel(2, 8)[3], 1);
  assert.equal(pixel(2, 8)[0], 240);
  assert.deepEqual(pixel(1, 8), [0, 0, 0, 0]);

  const again = run(source, "--bleed", target);
  assert.equal(again.status, 1);
  assert.match(again.stderr, /already exists/);
});

test("keeps the color profile of the source, so colors do not shift", () => {
  const profile = chunk("iCCP", Buffer.from("Display P3\0\0profile", "latin1"));
  const source = png("profile.png", 20, 20, { extra: [profile] }, icon([0, 0, 0]));
  const target = join(dir, "profile-bled.png");
  assert.equal(run(source, "--bleed", target).status, 0);
  const output = readFileSync(target);
  assert.ok(output.indexOf(profile) > 0 && output.indexOf(profile) < output.indexOf("IDAT"));
});

test("reports a baked-in background and an empty image", () => {
  assert.equal(run(png("opaque.png", 8, 4, { color: 2 }, () => [9, 9, 9])).report.clearShare, 0);
  assert.equal(run(png("empty.png", 8, 4, {}, () => [0, 0, 0, 0])).report.content, null);
});

test("refuses files it cannot read correctly instead of guessing", () => {
  const cases = [
    [png("palette.png", 4, 4, { color: 3 }, () => [0]), /8-bit RGB or RGBA/],
    [png("deep.png", 4, 4, { depth: 16 }, () => [0, 0, 0, 0]), /8-bit RGB or RGBA/],
    [png("interlaced.png", 4, 4, { interlace: 1 }, () => [0, 0, 0, 0]), /without interlacing/],
    [png("trns.png", 4, 4, { color: 2, extra: [chunk("tRNS", Buffer.alloc(6))] }, () => [0, 0, 0]), /export it as 8-bit RGBA/],
  ];
  const svg = join(dir, "icon.png");
  writeFileSync(svg, "<svg/>");
  cases.push([svg, /not a PNG/], [join(dir, "missing.png"), /ENOENT/]);
  const cut = join(dir, "cut.png");
  writeFileSync(cut, readFileSync(cases[0][0]).subarray(0, 40));
  cases.push([cut, /incomplete/]);
  for (const [file, message] of cases) {
    const result = run(file);
    assert.equal(result.status, 1, file);
    assert.match(result.stderr, message);
  }
  assert.match(run().stderr, /usage/);
});
