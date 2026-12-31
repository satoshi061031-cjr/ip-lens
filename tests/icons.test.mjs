import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = name => readFileSync(new URL("../public/" + name, import.meta.url));

test("header and tab icons use the same lens geometry and support both appearances", () => {
  const marks = ["focus.svg", "focus-dark.svg", "favicon.svg"].map(file => read(file).toString());
  const shapes = svg => svg.match(/<(?:path|circle)\b[^>]*>/g).map(tag => tag.replace(/ fill="[^"]*"/g, ""));
  for (const svg of marks) {
    assert.equal(shapes(svg).length, 3);
    assert.deepEqual(shapes(svg), shapes(marks[0]));
    assert.match(svg, /rotate\(-39 128 128\)/);
  }
  assert.match(marks[0], /#5755d7/);
  assert.match(marks[1], /#a5a7ff/);
  assert.match(marks[2], /prefers-color-scheme: dark/);
});

test("home screen assets have the declared sizes, with no alpha in touch icons", () => {
  const { icons } = JSON.parse(read("site.webmanifest"));
  const apple = {src: "/apple-touch-icon.png", sizes: "180x180"};
  for (const {src, sizes} of [...icons, apple]) {
    const png = read(src.slice(1));
    assert.equal(png.toString("hex", 0, 8), "89504e470d0a1a0a");
    assert.equal(png.readUInt32BE(16) + "x" + png.readUInt32BE(20), sizes);
    assert.equal(png[25], 2);
  }
  const ico = read("favicon.ico");
  assert.equal(ico.readUInt16LE(4), 3);
  assert.deepEqual([ico[6], ico[22], ico[38]], [16, 32, 48]);
});
