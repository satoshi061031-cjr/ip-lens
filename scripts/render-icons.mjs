// Run from the repo root with Node 22 and sharp 0.35.4. No network requests.
// Pass the path to an Apple project to rebuild its catalogs (macOS iconutil required).
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";

const src = readFileSync("public/focus.svg", "utf8");
const night = src.replace("#15171d", "#f4f5f9").replace("#5755d7", "#a5a7ff");
const adaptive = src.replace("<title>", `<style>
    @media (prefers-color-scheme: dark) {
      g { fill: #f4f5f9 }
      circle { fill: #a5a7ff }
    }
  </style>
  <title>`);
writeFileSync("public/focus-dark.svg", night);
writeFileSync("public/favicon.svg", adaptive);

function artwork(icon, scale, surface = "") {
  const content = icon.split("</title>")[1].split("</svg>")[0];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
    ${surface}
    <g transform="translate(128 128) scale(${scale}) translate(-128 -128)">${content}</g>
  </svg>`;
}
const tile = (dark, scale = 0.8692) => artwork(dark ? night : src, scale,
  `<rect width="256" height="256" fill="${dark ? "#1c1e24" : "#f7f8fc"}"/>`);
async function png(svg, size, opaque = false) {
  const render = sharp(Buffer.from(svg), { density: Math.max(96, size * 72 / 256) })
    .resize(size, size, { kernel: "lanczos3" });
  if (opaque) render.removeAlpha();
  return render.png({ compressionLevel: 9 }).toBuffer();
}

// Embed lossless PNG frames in the classic ICO directory for older browsers.
const frames = [16, 32, 48];
const header = Buffer.alloc(6 + 16 * frames.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(frames.length, 4);
let offset = header.length;
const buffers = [header];
for (const [index, size] of frames.entries()) {
  const frame = await png(artwork(src, 1.06), size);
  const entry = 6 + 16 * index;
  header[entry] = header[entry + 1] = size;
  header.writeUInt16LE(1, entry + 4);
  header.writeUInt16LE(32, entry + 6);
  header.writeUInt32LE(frame.length, entry + 8);
  header.writeUInt32LE(offset, entry + 12);
  offset += frame.length;
  buffers.push(frame);
}
writeFileSync("public/favicon.ico", Buffer.concat(buffers));
writeFileSync("public/apple-touch-icon.png", await png(tile(false), 180, true));
for (const size of [192, 512]) {
  writeFileSync("public/icon-" + size + ".png", await png(tile(false), size, true));
}

if (process.argv[2]) {
  const root = join(process.argv[2], "IPLens");
  const badge = join(root, "Assets.xcassets/Brand.imageset");
  const home = join(root, "iOS.xcassets/AppIcon.appiconset");
  for (const dark of [false, true]) {
    const prefix = dark ? "Dark" : "";
    writeFileSync(join(badge, prefix + "Brand.png"), await png(artwork(dark ? night : src, 1.06), 128));
    writeFileSync(join(home, prefix + "AppIcon.png"), await png(tile(dark), 1024, true));
  }
  const work = mkdtempSync(join(tmpdir(), "ip-lens-icon-"));
  const iconset = join(work, "MacIcon.iconset");
  try {
    mkdirSync(iconset);
    // The Dock draws the icon in an inset square. Leave its outer corners transparent.
    const mac = artwork(src, 0.8692 * 206 / 256,
      '<rect x="25" y="25" width="206" height="206" rx="46.35" fill="#f7f8fc" stroke="#d8dbe1" stroke-width="1.25"/>');
    for (const size of [16, 32, 128, 256, 512]) {
      for (const scale of [1, 2]) {
        const file = "icon_" + size + "x" + size + (scale === 2 ? "@2x" : "") + ".png";
        writeFileSync(join(iconset, file), await png(mac, size * scale));
      }
    }
    execFileSync("iconutil", ["-c", "icns", iconset, "-o", join(root, "MacIcon.icns")]);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
