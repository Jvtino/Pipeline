// Wrap the demo bundle in a phone.
//
//   node e2e/build-phone.mjs      # → apps/mobile/e2e/out/pipeline-phone.html
//
// A real emulator needs hardware virtualisation (Android) or macOS (iOS), so
// this is the honest substitute: the SAME app the demo runs, given a handset's
// exact point dimensions and its safe-area insets, inside a drawn bezel. It
// shows real layout at real sizes. It is NOT a native runtime, so it proves
// nothing about how scrolling or gestures feel under a thumb.
//
// TWO THINGS THAT LOOK EASIER THAN THEY ARE, both learned by doing them wrong:
//
// 1. The app must live in an IFRAME, not a div. A React Native <Modal> (the
//    island) is a fixed-position overlay against the VIEWPORT, and
//    `useWindowDimensions` — which caps the island's height — reports the
//    WINDOW, not the container. In a div both answer to the browser window and
//    the island escapes the phone. An iframe is its own viewport, which is
//    precisely what a phone screen is.
//
// 2. The iframe cannot use `srcdoc`. expo-router calls history.replaceState on
//    boot, and a srcdoc document throws SecurityError for that — the router
//    dies and the frame stays blank. So the page loads ITSELF into the frame
//    with ?app=1, which is a real same-origin URL, and in that mode writes out
//    the decoded bundle instead of the bezel.
//
// The bundle is embedded as base64. The obvious alternative — park the HTML in
// a text/plain block and neutralise its closing tags — is ambiguous: the
// bundle's own JavaScript already contains the sequence `<\/script`, so
// un-escaping corrupts it (verified: the frame loaded and threw SyntaxError).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "out");
export const PHONE_HTML = join(OUT, "pipeline-phone.html");

/** Point sizes and safe-area insets as the real devices report them. The app
 *  is given screen-minus-insets — the space a real app actually gets. */
const DEVICES = [
  { id: "ip15p", name: "iPhone 15 Pro", w: 393, h: 852, top: 59, bottom: 34, radius: 55, island: true },
  { id: "ipse", name: "iPhone SE", w: 375, h: 667, top: 20, bottom: 0, radius: 22, island: false },
  { id: "pixel8", name: "Pixel 8", w: 412, h: 915, top: 48, bottom: 24, radius: 34, island: false },
];

export function buildPhone(demoHtml = readFileSync(join(OUT, "pipeline-demo.html"), "utf8")) {
  const b64 = Buffer.from(demoHtml, "utf8").toString("base64");

  // charset FIRST: without it a host that serves text/html with no charset
  // leaves the browser guessing, and every em-dash renders as mojibake
  const page = `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pipeline on a phone</title>
<script type="text/plain" id="demo-src">${b64}</script>
<script>
  // ?app=1 — this document IS the phone screen: replace it with the bundle.
  //
  // NOT via document.write. That produces a document whose coordinates cannot
  // be mapped from outside the frame (an element 300px down the screen reported
  // as 2500px down the page), which breaks automated screenshots and anything
  // else driving the frame. Parsing the bundle and moving its nodes across
  // leaves an ordinary document behind. Scripts inserted as markup never run,
  // so they are re-created as fresh <script> elements, in order.
  if (new URLSearchParams(location.search).has("app")) {
    document.documentElement.style.visibility = "hidden"; // no flash of the bezel
    addEventListener("DOMContentLoaded", () => {
      const raw = document.getElementById("demo-src").textContent.trim();
      const html = new TextDecoder().decode(Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)));
      const parsed = new DOMParser().parseFromString(html, "text/html");

      document.head.innerHTML = "";
      for (const el of parsed.head.children) if (el.tagName !== "SCRIPT") document.head.appendChild(el.cloneNode(true));
      document.body.innerHTML = parsed.body.innerHTML;
      document.body.removeAttribute("style");
      for (const attr of [...parsed.body.attributes]) document.body.setAttribute(attr.name, attr.value);
      document.documentElement.style.visibility = "";

      for (const old of parsed.querySelectorAll("script")) {
        const el = document.createElement("script");
        for (const attr of [...old.attributes]) el.setAttribute(attr.name, attr.value);
        el.textContent = old.textContent;
        document.body.appendChild(el);
      }
    });
  }
</script>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  html, body { overflow-x: hidden; }
  body {
    margin: 0; min-height: 100vh;
    background: radial-gradient(1200px 600px at 50% -10%, #16202f 0%, #0a0d13 55%, #06080c 100%);
    color: #e8edf5;
    font: 14px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    display: flex; flex-direction: column; align-items: center; gap: 20px; padding: 28px 16px 44px;
  }
  h1 { font-size: 17px; font-weight: 650; letter-spacing: -0.2px; margin: 0; }
  .sub { color: #8a97ab; font-size: 12.5px; margin: -14px 0 0; text-align: center; max-width: 46ch; }
  .picker { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
  .picker button {
    font: inherit; font-size: 12.5px; font-weight: 600; color: #c6d2e4;
    background: #0f1622; border: 1px solid rgba(255,255,255,.13); border-radius: 999px;
    padding: 8px 15px; cursor: pointer;
  }
  .picker button[aria-pressed="true"] { color: #fff; background: #2f81f7; border-color: #2f81f7; }
  .picker button:focus-visible { outline: 2px solid #4f9cff; outline-offset: 2px; }

  /* The handset is drawn at TRUE size and then scaled to fit the window. The
     app inside keeps its exact device width in CSS pixels either way, so it
     always lays out as that phone — a narrow window shrinks the picture, never
     the device. Without this a small window clipped the phone and the board
     laid itself out for whatever width survived. */
  .stage { display: flex; justify-content: center; width: 100%; }
  .phone { position: relative; padding: 11px; transform-origin: top center; border-radius: calc(var(--r) + 11px);
    background: linear-gradient(160deg, #3a4150, #171c25 40%, #2b313c);
    box-shadow: 0 40px 90px rgba(0,0,0,.6), 0 0 0 1px rgba(255,255,255,.07) inset; }
  .screen { position: relative; width: var(--w); height: var(--h); border-radius: var(--r);
    overflow: hidden; background: #07090e; }
  .screen iframe { position: absolute; left: 0; width: var(--w); border: 0; display: block; }

  /* Drawn, not real. The app renders BENEATH it exactly as it would beneath a
     real one, because the frame is given screen-minus-insets. */
  .statusbar { position: absolute; inset: 0 0 auto 0; height: var(--top);
    display: flex; align-items: flex-end; justify-content: space-between;
    padding: 0 26px 7px; font-size: 13.5px; font-weight: 650; letter-spacing: .2px;
    color: #fff; pointer-events: none; z-index: 3; }
  .statusbar.compact { align-items: center; padding: 0 12px; font-size: 11.5px; }
  .island { position: absolute; top: 11px; left: 50%; transform: translateX(-50%);
    width: 122px; height: 35px; border-radius: 18px; background: #000; z-index: 4; }
  .glyphs { display: flex; align-items: center; gap: 5px; }
  .bars { display: flex; align-items: flex-end; gap: 2px; height: 10px; }
  .bars i { width: 3px; background: #fff; border-radius: 1px; display: block; }
  .batt { width: 24px; height: 11px; border: 1.5px solid rgba(255,255,255,.85); border-radius: 3px; position: relative; }
  .batt::after { content: ""; position: absolute; inset: 1.5px; right: 6px; background: #fff; border-radius: 1px; }
  .batt::before { content: ""; position: absolute; right: -3.5px; top: 3px; width: 2px; height: 5px;
    background: rgba(255,255,255,.85); border-radius: 0 1px 1px 0; }

  .home { position: absolute; left: 0; right: 0; bottom: 0; height: var(--bottom);
    display: flex; align-items: center; justify-content: center; pointer-events: none; z-index: 3; }
  .home span { width: 140px; height: 5px; border-radius: 3px; background: rgba(255,255,255,.55); }

  .note { color: #61708a; font-size: 11.5px; text-align: center; max-width: 56ch; }
  .note b { color: #8a97ab; font-weight: 600; }
</style>

<h1>Pipeline, at real handset size</h1>
<p class="sub">The same demo, given each device's exact point size and safe-area insets — the space a real app actually gets between the status bar and the home indicator.</p>

<div class="picker" role="group" aria-label="Device"></div>

<div class="stage" id="stage">
<div class="phone" id="phone">
  <div class="screen" id="screen">
    <div class="statusbar" id="statusbar">
      <span>9:41</span>
      <span class="glyphs">
        <span class="bars"><i style="height:4px"></i><i style="height:6px"></i><i style="height:8px"></i><i style="height:10px"></i></span>
        <span class="batt"></span>
      </span>
    </div>
    <div class="island" id="island"></div>
    <iframe id="app" title="Pipeline demo"></iframe>
    <div class="home" id="home"><span></span></div>
  </div>
</div>
</div>

<p class="note">A browser engine, not a phone: <b>real layout at real sizes</b>, but nothing here shows how scrolling or the drag gesture feel under an actual thumb. Rearranging the board needs a touch — use a touchscreen, or your browser's device-emulation mode.</p>

<script>
  const DEVICES = ${JSON.stringify(DEVICES)};
  const phone = document.getElementById("phone");
  const app = document.getElementById("app");
  const picker = document.querySelector(".picker");

  const stage = document.getElementById("stage");
  let current = null;

  /** Scale the drawn handset so the whole of it is always visible. */
  function fit() {
    if (!current) return;
    const outerW = current.w + 22;
    const outerH = current.h + 22;
    const roomW = Math.min(window.innerWidth - 32, 820);
    const roomH = window.innerHeight - 210;
    const scale = Math.min(1, roomW / outerW, roomH / outerH);
    phone.style.transform = scale < 1 ? "scale(" + scale + ")" : "";
    // the stage reserves the SCALED height, so the note below never overlaps
    stage.style.height = Math.ceil(outerH * scale) + "px";
  }
  addEventListener("resize", fit);

  function show(d) {
    current = d;
    phone.style.setProperty("--w", d.w + "px");
    phone.style.setProperty("--h", d.h + "px");
    phone.style.setProperty("--r", d.radius + "px");
    phone.style.setProperty("--top", d.top + "px");
    phone.style.setProperty("--bottom", d.bottom + "px");
    // what is left between the insets — same as on the device
    app.style.top = d.top + "px";
    app.style.height = (d.h - d.top - d.bottom) + "px";
    document.getElementById("island").style.display = d.island ? "block" : "none";
    document.getElementById("home").style.display = d.bottom ? "flex" : "none";
    document.getElementById("statusbar").className = "statusbar" + (d.top < 40 ? " compact" : "");
    for (const b of picker.children) b.setAttribute("aria-pressed", String(b.dataset.id === d.id));
    fit();
    // reloaded so the app lays out for the new size from a clean start
    app.src = location.pathname + "?app=1&d=" + d.id;
  }

  for (const d of DEVICES) {
    const b = document.createElement("button");
    b.textContent = d.name + " · " + d.w + "×" + d.h;
    b.dataset.id = d.id;
    b.onclick = () => show(d);
    picker.appendChild(b);
  }
  show(DEVICES[0]);
</script>
`;
  writeFileSync(PHONE_HTML, page);
  return PHONE_HTML;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = buildPhone();
  console.log("wrote", out, `${(readFileSync(out, "utf8").length / 1024 / 1024).toFixed(2)} MB`);
}
