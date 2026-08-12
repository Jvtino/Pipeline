// The palette's readability, as a test rather than a promise.
//
// The last review measured two 11px labels at ~4.0:1 — under WCAG AA. The cause
// wasn't those two labels: the desktop's `--text-faint` is under 4.5:1 on every
// surface this app draws. The mobile theme raises it; these hold that line, so a
// future "sync the palette back to the desktop" can't quietly undo it.
import { describe, it, expect } from "vitest";
import { color as desktopColor } from "@pipeline/tokens";
import { composite, contrastRatio } from "../lib/contrast";
import { accent, color } from "./theme";

// Every opaque surface small text lands on, as the eye receives it.
const PAGE = desktopColor.bg;
const CARD = composite("#ffffff", 0.035, PAGE); // DesktopCard's top-lit gradient at its brightest
const WELL = composite("#000000", 0.18, CARD); // the recessed timeline well inside a card
const PANEL = desktopColor.panel;
const ELEV = desktopColor.elev;
const SURFACES = { PAGE, CARD, WELL, PANEL, ELEV };

const AA_SMALL = 4.5;

describe("text contrast on every surface", () => {
  for (const [name, surface] of Object.entries(SURFACES)) {
    it(`textFaint clears AA on ${name}`, () => {
      expect(contrastRatio(color.textFaint, surface)).toBeGreaterThanOrEqual(AA_SMALL);
    });
    it(`textDim clears AA on ${name}`, () => {
      expect(contrastRatio(color.textDim, surface)).toBeGreaterThanOrEqual(AA_SMALL);
    });
    it(`text clears AA on ${name}`, () => {
      expect(contrastRatio(color.text, surface)).toBeGreaterThanOrEqual(AA_SMALL);
    });
  }

  it("blue2 — every link and disclosure in the app — clears AA on a card", () => {
    expect(contrastRatio(color.blue2, CARD)).toBeGreaterThanOrEqual(AA_SMALL);
  });

  // The accents live outside the palette, so the per-surface loop above misses
  // them — and they carry the words that matter most: what went wrong, and what
  // worked. A failure message nobody can read is worse than no message.
  for (const [name, surface] of Object.entries(SURFACES)) {
    it(`the error accent clears AA on ${name}`, () => {
      expect(contrastRatio(accent.err, surface)).toBeGreaterThanOrEqual(AA_SMALL);
    });
    it(`the success accent clears AA on ${name}`, () => {
      expect(contrastRatio(accent.ok, surface)).toBeGreaterThanOrEqual(AA_SMALL);
    });
  }

  it("the provider tag clears AA on its own blue wash", () => {
    // the pill paints its own background, so it must be measured against that,
    // not against the panel underneath
    for (const under of [PANEL, ELEV, CARD]) {
      expect(contrastRatio(accent.tag, composite("#2f81f7", 0.14, under))).toBeGreaterThanOrEqual(AA_SMALL);
    }
  });

  it("documents WHY the phone departs from the desktop's faint colour", () => {
    // If this ever stops being true, the departure is no longer needed and the
    // override in theme.ts should go — the test says so out loud.
    expect(contrastRatio(desktopColor.textFaint, CARD)).toBeLessThan(AA_SMALL);
    expect(color.textFaint).not.toBe(desktopColor.textFaint);
  });

  it("keeps the rest of the palette identical to the desktop's", () => {
    const { textFaint: _mobile, ...mobileRest } = color;
    const { textFaint: _desktop, ...desktopRest } = desktopColor;
    expect(mobileRest).toEqual(desktopRest);
  });
});

describe("contrast maths", () => {
  it("is 21:1 for black on white and 1:1 for a colour on itself", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#2f81f7", "#2f81f7")).toBeCloseTo(1, 5);
  });

  it("is order-independent", () => {
    expect(contrastRatio(PAGE, color.text)).toBeCloseTo(contrastRatio(color.text, PAGE), 10);
  });

  it("composites an overlay onto its base", () => {
    expect(composite("#ffffff", 0, "#07090e")).toBe("#07090e");
    expect(composite("#ffffff", 1, "#07090e")).toBe("#ffffff");
    expect(composite("#ffffff", 0.5, "#000000")).toBe("#808080");
  });

  it("accepts shorthand hex and rejects anything else", () => {
    expect(contrastRatio("#fff", "#000")).toBeCloseTo(21, 5);
    expect(() => contrastRatio("rgba(0,0,0,.5)", "#000")).toThrow();
  });
});
