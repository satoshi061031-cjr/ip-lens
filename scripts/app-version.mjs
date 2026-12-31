/** Explicit public files only. No repository settings, credentials, reports or caches. */
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const shared = [
  "app/api/ip/route.ts", "app/globals.css", "app/layout.tsx", "app/page.tsx",
  "components/ip-identity.tsx", "components/lens-modals.tsx", "components/network-globe.tsx",
  "components/appearance.tsx", "components/sliding-nav.tsx", "components/site-header.tsx", "components/ui/button.tsx", "components/ui/dialog.tsx",
  ...["device-environment", "ip-ownership", "network-risk", "service-diagnostics", "speed-test"]
    .flatMap(name => ["components/" + name + ".tsx", "components/" + name + ".module.css"]),
  "components/language.tsx", "components/exit-diagnostics.tsx", "components/exit-diagnostics.module.css",
  "lib/service-summary.js", "lib/english.ts", "lib/exit-checks.js", "lib/exit-signals.js",
  "hooks/use-ip-lens.ts", "lib/device-environment.js", "lib/ip-intelligence.js", "lib/land-runs.json", "lib/utils.ts",
  "lib/network.js", "lib/network.d.ts", "lib/reputation.js", "lib/speed-test.js", "lib/speed-test.d.ts",
  "public/favicon.ico", "public/favicon.svg", "public/focus.svg", "public/focus-dark.svg",
  "public/apple-touch-icon.png", "public/icon-192.png", "public/icon-512.png", "public/site.webmanifest",
  "public/services/icons-credits.json",
  ...["antigravity", "bing", "claude", "github", "google-icon", "netflix", "openai", "reddit",
    "spotify", "tiktok", "wikipedia", "x", "youtube"].map(name => "public/services/" + name + ".svg"),
  "vendor/shadcn-tailwind-4.13.0.css", "vendor/shadcn-tailwind-4.13.0.LICENSE.md",
].sort();
const extras = [
  "scripts/app-version.mjs", "scripts/render-icons.mjs", "docs/network-speed-test.md", ".stitch/DESIGN.md", ".stitch/SITE.md",
  ...["device-environment", "exit-checks", "icons", "ip-intelligence", "network", "proxycheck", "reputation", "service-summary", "speed-test"].map(name => "tests/" + name + ".test.mjs"),
];
const files = [...shared, ...extras];
const manifest = "public/version.json";
const [mode, destination] = process.argv.slice(2);
const read = (dir, file) => readFileSync(join(dir, file));
function write(dir, file, content) {
  const path = join(dir, file);
  mkdirSync(dirname(path), {recursive:true});
  if (realpathSync(dirname(path)) !== dirname(path) || (existsSync(path) && !lstatSync(path).isFile())) {
    throw new Error("Invalid destination: " + path);
  }
  if (!existsSync(path) || !readFileSync(path).equals(content)) writeFileSync(path, content);
}
const hash = createHash("sha256");
for (const file of shared) {
  const bytes = read(root, file);
  hash.update(file + "\0" + bytes.length + "\0").update(bytes);
}
const revision = hash.digest("hex");
const stamp = Buffer.from(JSON.stringify({ revision }, null, 2) + "\n");
if (mode === "--files") {
  console.log(JSON.stringify([...files, manifest]));
} else {
  if (!mode || mode === "--sync") write(root, manifest, stamp);
  if (!read(root, manifest).equals(stamp)) throw new Error("Stale version. Run node scripts/app-version.mjs");
  if (mode === "--sync" || mode === "--compare") {
    const dir = realpathSync(resolve(destination));
    const pkg = JSON.parse(read(dir, "package.json"));
    if (pkg.name !== "ip-lens" || !existsSync(join(root, ".openai/hosting.json"))) {
      throw new Error("Expected the standalone IP Lens package as destination");
    }
    const sourceDeps = JSON.parse(read(root, "package-lock.json")).packages;
    const targetDeps = JSON.parse(read(dir, "package-lock.json")).packages;
    for (const name of [...Object.keys(pkg.dependencies), "tailwindcss", "tw-animate-css", "vite", "@tailwindcss/postcss"]) {
      const key = "node_modules/" + name;
      if (!sourceDeps[key] || sourceDeps[key].version !== targetDeps[key]?.version)
        throw new Error("Dependency mismatch: " + name);
    }
    const changed = [];
    for (const file of [...files, manifest]) {
      const content = read(root, file);
      if (mode === "--sync") write(dir, file, content);
      if (!existsSync(join(dir, file)) || !read(dir, file).equals(content)) changed.push(file);
    }
    if (changed.length) throw new Error("Different files: " + changed.join(", "));
  }
  console.log("IP Lens " + revision);
}
