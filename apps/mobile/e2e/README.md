# Mobile walkthrough

A repeatable pass over the whole app, driven in a phone-sized browser against
the demo build. It exists so "verified" means something someone else can re-run.

```bash
cd apps/mobile
node e2e/build-demo.mjs      # export for web with demo data, inline into one HTML file
node e2e/walkthrough.mjs     # drive it at 390x844 and assert
```

`build-demo.mjs` writes `e2e/out/pipeline-demo.html`; `walkthrough.mjs` serves
that file, walks onboarding → board → stat filters → inline timeline → detail →
stage sheet → add position → review → calendar → settings → stats, asserts at
each step, screenshots into `e2e/out/shots/`, and fails on any console error.
Both `out/` and `dist-demo/` are gitignored.

## What it does and doesn't cover

The demo build swaps the API for in-memory fixtures (`src/demo/`), so this
exercises **the app**: routing, rendering, layout, local state, and the shape of
every screen. It does not exercise the server — that has its own vitest suites
under `apps/api`.

It is not wired into CI: it needs a Chromium binary, and the export step takes a
few minutes. Run it before pushing UI work.

## Requirements

- `playwright-core` (available in the workspace, or `npm i -g playwright-core`)
- A Chromium binary. The script looks under `$PLAYWRIGHT_BROWSERS_PATH`
  (default `/opt/pw-browsers`) for a `chromium*/chrome-linux/chrome`; override
  with `CHROMIUM_PATH=/path/to/chrome`.
