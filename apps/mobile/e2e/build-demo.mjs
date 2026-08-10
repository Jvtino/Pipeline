// Build the demo bundle the walkthrough drives: export the app for web with
// EXPO_PUBLIC_DEMO=1 (in-memory fixture data, no API), then fold the JS into a
// single self-contained HTML file so the harness can serve one static file.
//
//   node e2e/build-demo.mjs           # → apps/mobile/e2e/out/pipeline-demo.html
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, "..");
const DIST = join(APP, "dist-demo");
const OUT_DIR = join(HERE, "out");
export const DEMO_HTML = join(OUT_DIR, "pipeline-demo.html");

export function buildDemo() {
  rmSync(DIST, { recursive: true, force: true });
  execFileSync("npx", ["expo", "export", "--platform", "web", "--output-dir", "dist-demo"], {
    cwd: APP,
    env: { ...process.env, EXPO_PUBLIC_DEMO: "1" },
    stdio: "inherit",
  });

  const html = readFileSync(join(DIST, "index.html"), "utf8");
  const tag = html.match(/<script src="([^"]+\.js)"[^>]*><\/script>/);
  if (!tag) throw new Error("no bundle <script> in the exported index.html");
  const js = readFileSync(join(DIST, tag[1].replace(/^\//, "")), "utf8");
  mkdirSync(OUT_DIR, { recursive: true });
  // Function replacer, not a string one: the bundle contains `$&` and `$'`
  // sequences that String.replace would otherwise expand into garbage.
  writeFileSync(DEMO_HTML, html.replace(tag[0], () => `<script defer>${js}</script>`));
  return DEMO_HTML;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = buildDemo();
  console.log("wrote", out, `${(readFileSync(out, "utf8").length / 1024).toFixed(1)} kB`);
}
