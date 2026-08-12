// The mobile walkthrough: drives the demo build in a 390x844 Chromium and
// asserts the app's real behaviour end to end. It exists because "verified by
// screenshot" is not verification anyone else can repeat — this file is the
// claim, in a form the next person can re-run.
//
//   node e2e/build-demo.mjs && node e2e/walkthrough.mjs
//
// Screenshots land in e2e/out/shots/. Needs playwright-core and a Chromium;
// set CHROMIUM_PATH if it isn't at PLAYWRIGHT_BROWSERS_PATH/chromium*/chrome-linux/chrome.
import { createServer } from "node:http";
import { readFileSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DEMO_HTML } from "./build-demo.mjs";

// Resolved at run time rather than declared as a dependency: this harness is
// run by hand before pushing UI work, and nobody installing the app should pay
// for it. Set PLAYWRIGHT_CORE to its package directory if it isn't resolvable
// from here (ESM ignores NODE_PATH, so an explicit path is the escape hatch).
const pw = await import(
  process.env.PLAYWRIGHT_CORE ? pathToFileURL(join(process.env.PLAYWRIGHT_CORE, "index.js")).href : "playwright-core"
).catch((e) => {
  console.error(`playwright-core not found (${e.message}).`);
  console.error("Install it (npm i -g playwright-core) or set PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core");
  process.exit(1);
});
// it's CommonJS, so the named export only appears when Node's lexer finds it
const chromium = pw.chromium ?? pw.default?.chromium;

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = join(HERE, "out", "shots");
mkdirSync(SHOTS, { recursive: true });

function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH ?? "/opt/pw-browsers";
  if (!existsSync(root)) throw new Error(`no browser root at ${root} — set CHROMIUM_PATH`);
  // several chromium* dirs can coexist (versioned installs, a headless shell,
  // and an empty `chromium` placeholder) — take the first that has the binary
  const found = readdirSync(root)
    .filter((d) => d.startsWith("chromium") && !d.includes("headless"))
    .map((d) => join(root, d, "chrome-linux", "chrome"))
    .find((p) => existsSync(p));
  if (!found) throw new Error(`no chromium binary under ${root} — set CHROMIUM_PATH`);
  return found;
}

/** A finger: press, hold past the pick-up delay, drag in steps, lift. */
async function touchDrag(page, from, to, { hold = 480, steps = 14 } = {}) {
  const cdp = await page.context().newCDPSession(page);
  const at = (x, y) => [{ x: Math.round(x), y: Math.round(y), radiusX: 12, radiusY: 12, force: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(from.x, from.y) });
  await page.waitForTimeout(hold);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: at(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t),
    });
    await page.waitForTimeout(28);
  }
  await page.waitForTimeout(120);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

// Every company card ends this way. Deliberately NOT the drag hint: that hint
// is not on the label any more, precisely because a screen reader can't act on
// it.
const CARD = '[aria-label$="Open its positions."]';
const cardOrder = (page) => page.$$eval(CARD, (els) => els.map((e) => e.getAttribute("aria-label").split(",")[0]));

const checks = [];
const check = (name, ok) => {
  checks.push({ name, ok });
  console.log(`${ok ? "  ok" : "FAIL"}  ${name}`);
};

const html = readFileSync(DEMO_HTML);
const server = createServer((_, res) => res.writeHead(200, { "content-type": "text/html" }).end(html));
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch({ executablePath: findChromium(), args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const shot = async (name) => {
  await page.waitForTimeout(900);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

try {
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForTimeout(2500);

  // --- signed out: the desktop's brand row over a `.modal` -------------------
  await shot("00-signed-out");
  check("signed out shows the brand row, not a one-off hero", (await page.getByText("Job applications from your inbox").count()) > 0);
  check("and states what the screen is for", (await page.getByText("Try the demo").count()) > 0);

  // --- onboarding -----------------------------------------------------------
  await page.getByRole("button", { name: "Try the demo" }).first().click();
  await page.waitForTimeout(1200);
  await shot("00b-welcome");
  check("welcome opens with the modal heading pair", (await page.getByText("Three things worth knowing").count()) > 0);
  await page.getByText("Show me my board").first().click();
  await page.waitForTimeout(1500);
  await shot("01-board");
  check("board shows the brand header", (await page.getByText("Pipeline").count()) > 0);
  // the desktop's six tiles, always all six — zeros included
  for (const label of ["Total", "Active", "Interview", "Offers", "Rejected", "Cancelled"]) {
    check(`stat tile: ${label}`, (await page.getByLabel(new RegExp(`^${label}, \\d+$`)).count()) > 0);
  }

  // --- the company emblem ---------------------------------------------------
  // the light tile behind a logo exists only for an emblem, so counting it
  // counts the cards that actually drew one
  const emblems = await page.evaluate(
    () => [...document.querySelectorAll("*")].filter((e) => getComputedStyle(e).backgroundColor === "rgba(255, 255, 255, 0.94)").length,
  );
  check("company cards carry an emblem, not just a letter", emblems >= 4);

  // --- the board rearranges under a finger ----------------------------------
  const orderBefore = await cardOrder(page);
  check("the board is a hundred positions across many companies", orderBefore.length >= 30);
  const third = await page.locator(CARD).nth(2).boundingBox();
  const first = await page.locator(CARD).nth(0).boundingBox();
  await touchDrag(page, { x: third.x + third.width / 2, y: third.y + 24 }, { x: first.x + first.width / 2, y: first.y + 12 });
  await page.waitForTimeout(700);
  const orderAfter = await cardOrder(page);
  await shot("01b-rearranged");
  check("holding a card and dragging moves it", orderAfter[0] === orderBefore[2]);
  check("and every other card is still on the board", new Set(orderAfter).size === new Set(orderBefore).size);
  // the arrangement is the user's, so it has to outlive the screen
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("pipeline.board.order.v1") ?? "null"));
  check("the new arrangement is written down, not just drawn", Array.isArray(saved) && saved[0] === orderAfter[0]);
  // a drag is unperformable under a screen reader, so the same rearranging is
  // offered as an action — and the card must not promise a gesture instead
  const label = await page.locator(CARD).first().getAttribute("aria-label");
  check("a card's label doesn't promise a gesture a screen reader can't make", !/Hold and drag/.test(label ?? ""));

  // --- stat tiles filter the board -----------------------------------------
  const ACME_CARD = /^Acme Robotics, \d+ position/;
  const before = await page.getByLabel(ACME_CARD).count();
  await page.getByLabel(/^Offers, \d+$/).first().click();
  await page.waitForTimeout(700);
  check("an offers filter changes the board", (await page.getByLabel(ACME_CARD).count()) !== before);
  await page.getByLabel(/^Total, \d+$/).first().click();
  await page.waitForTimeout(700);

  // --- a card is the COMPANY; its positions live one tap in -----------------
  check(
    "a card shows the company and its count, not a list of jobs",
    (await page.getByLabel(/Product Designer, .*Open its history/).count()) === 0,
  );
  await page.getByLabel(ACME_CARD).first().click();
  await page.waitForTimeout(1000);
  await shot("02-company-island");
  check("tapping a company opens an island", (await page.getByLabel("Dismiss").count()) > 0);
  check("and it lists every position for that company", (await page.getByLabel(/Open its history\.$/).count()) >= 2);
  check("the company island says when it was first seen", (await page.getByText(/First seen .* · last activity /).count()) > 0);
  check("a company has no 'open full details' — there is no company page", (await page.getByText("Open full details").count()) === 0);

  // --- a position opens its own history ------------------------------------
  await page.getByLabel(/^Product Designer, /).first().click();
  await page.waitForTimeout(1000);
  await shot("02-island");
  check("a position opens its history in an island", (await page.getByText("Open full details").count()) > 0);
  check("the island names the record it is about", (await page.getByText("Product Designer", { exact: true }).count()) > 0);
  check("and says when it was first seen", (await page.getByText(/First seen .* · last activity /).count()) > 0);
  // the island earns its height: the facts, the message, then the history
  check("the island carries the extracted facts", (await page.getByLabel(/^Location: /).count()) > 0);
  check("and the latest message in its own words", (await page.getByText(/Good news — we'd love to invite you/).count()) > 0);
  // and there is a way back UP to the company, not only out
  await page.getByLabel(/^Back to Acme Robotics$/).first().click();
  await page.waitForTimeout(700);
  check("a position island can go back to its company", (await page.getByLabel(/Open its history\.$/).count()) >= 2);
  // tapping the scrim puts it away
  await page.getByLabel("Dismiss").first().click({ position: { x: 10, y: 10 } });
  await page.waitForTimeout(700);
  check("the scrim closes it", (await page.getByLabel("Dismiss").count()) === 0);
  await page.getByLabel(ACME_CARD).first().click();
  await page.waitForTimeout(800);
  await page.getByLabel(/^Product Designer, /).first().click();
  await page.waitForTimeout(900);

  // --- detail, reached from the island's own link ---------------------------
  await page.getByText("Open full details").first().click();
  await page.waitForTimeout(1300);
  await shot("03-detail");
  // a pushed screen must have a way back on every platform — the stack draws
  // one on native but not on web, where this was a dead end
  check("the detail screen has a back button", (await page.getByRole("button", { name: "Back" }).count()) > 0);
  const pill = page.getByLabel(/^Stage: .*\. Change it\.$/);
  check("the status pill is the stage control", (await pill.count()) > 0);
  check("the old chip row is gone", (await page.getByText("Move stage", { exact: true }).count()) === 0);
  // the detail's history is the SAME railed well the card opens — the timeline
  // and the message list both read as `.ev` rows, not as bespoke layouts
  check("the timeline reads as railed events", (await page.getByText(/From your email|Updated by you/).count()) > 0);
  // Messages render as `.ev` notes in the same well. The open-in-mailbox link
  // is NOT covered here: the demo has no real mailbox, so every fixture message
  // carries a null webLink and the link correctly never renders.
  await page.getByText("Messages", { exact: true }).first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await shot("03b-messages");
  check("messages sit on the timeline rail", (await page.getByText(/Thanks for applying|Good news|interview/i).count()) > 0);

  // --- the stage sheet ------------------------------------------------------
  await pill.first().click();
  await page.waitForTimeout(700);
  await shot("04-stage-sheet");
  check("the stage sheet opens", (await page.getByText("MOVE STAGE").count()) > 0);
  check("it lists every stage", (await page.getByRole("menuitem").count()) === 5);
  await page.getByRole("menuitem", { name: "Offer" }).first().click();
  await page.waitForTimeout(1400);
  check("the sheet closes on pick", (await page.getByText("MOVE STAGE").count()) === 0);
  check("the pill re-reads as the new stage", (await pill.first().getAttribute("aria-label")) === "Stage: Offer. Change it.");
  await page.goBack();
  await page.waitForTimeout(900);

  // --- adding a position by hand -------------------------------------------
  await page.getByLabel("Add position").first().click();
  await page.waitForTimeout(1000);
  await shot("05a-add-modal");
  check("the add modal opens with a heading and its reason", (await page.getByText("Add a position").count()) > 0);
  check("and offers a way out beside the primary", (await page.getByRole("button", { name: "Cancel" }).count()) > 0);
  await page.getByPlaceholder("Acme Robotics").fill("Umbrella Labs");
  await page.getByPlaceholder("Staff Engineer").fill("iOS Engineer");
  await page.getByLabel("Status Interview").first().click();
  await page.getByLabel("Add position", { exact: true }).last().click();
  await page.waitForTimeout(1100);
  await shot("05-added");
  check("the new position reaches the board", (await page.getByText("Umbrella Labs").count()) > 0);

  // --- and can be REMOVED again (desktop's rm-manual; synced records can't) --
  await page.getByLabel(/^Umbrella Labs, \d+ position/).first().click();
  await page.waitForTimeout(900);
  await page.getByLabel(/^iOS Engineer, /).first().click();
  await page.waitForTimeout(900);
  await page.getByText("Open full details").first().click();
  await page.waitForTimeout(1200);
  await page.getByLabel("Remove this position").click();
  await page.waitForTimeout(400);
  check("remove: first tap only ARMS", (await page.getByText("Tap again to confirm").count()) > 0);
  await page.getByLabel("Tap again to confirm removal").click();
  await page.waitForTimeout(1400);
  await shot("05b-removed");
  check("remove: second tap deletes and returns", (await page.getByText("Removed from your board").count()) > 0);
  check("remove: the record is gone from the board", (await page.getByText("Umbrella Labs").count()) === 0);

  // --- review queue ---------------------------------------------------------
  await page.getByText("Alerts", { exact: true }).first().click();
  await page.waitForTimeout(1100);
  await shot("06-alerts");
  check("alerts leads with the review count", (await page.getByText("Needs review").count()) > 0);
  await page.getByLabel(/^Review /).first().click();
  await page.waitForTimeout(1300);
  await shot("07-review");
  check("the review island shows classifier confidence", (await page.getByText(/% classifier confidence/).count()) > 0);
  await page.getByRole("button", { name: /^Yes — keep/ }).first().click();
  await page.waitForTimeout(1400);

  // --- calendar: the countdown must be the LOCAL-day answer -----------------
  // The demo seeds an interview at now+26h, so "tomorrow" — or "in 2 days"
  // when the run straddles local midnight. "today" would be the UTC-day bug.
  await page.getByText("Calendar", { exact: true }).first().click();
  await page.waitForTimeout(1100);
  await shot("08-calendar");
  check(
    "the interview countdown is a local-day answer",
    (await page.getByText(/Interview (tomorrow|in 2 days) · \d{2}:\d{2}/).count()) > 0,
  );

  // --- settings + stats -----------------------------------------------------
  await page.getByText("Settings", { exact: true }).first().click();
  await page.waitForTimeout(1000);
  await shot("09-settings");
  // Providers render as `.provbtn` rows — icon tile, name, subline, optional
  // tag. The demo reports both connect features OFF (you can't attach a real
  // mailbox to a demo), so the only row it can show is the tagged Gmail one.
  // The connectable variant is exercised by the same component, not here.
  check("mailbox providers are rows, not bare buttons", (await page.getByLabel(/^Gmail\. .+\. Soon$/).count()) > 0);
  await page.getByPlaceholder("delete").fill("delete");
  await page.waitForTimeout(500);
  check("account deletion arms only on the typed word", (await page.getByRole("button", { name: "Delete my account" }).count()) > 0);
  await page.getByLabel("Your numbers").first().click();
  await shot("10-stats");
  check("stats uses the desktop's section rules", (await page.getByText("Where everything stands").count()) > 0);
  for (const label of ["Companies", "In play", "Decided"]) {
    check(`stats tile: ${label}`, (await page.getByLabel(new RegExp(`^${label}, \\d+$`)).count()) > 0);
  }
  check("the reply-rate meter is announced as a progress bar", (await page.getByLabel(/^Reply rate \d+ percent$/).count()) > 0);

  check("no console errors anywhere in the walk", errors.length === 0);
  if (errors.length) console.log(errors.slice(0, 5));
} finally {
  await browser.close();
  server.close();
}

const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
if (failed.length) process.exit(1);
