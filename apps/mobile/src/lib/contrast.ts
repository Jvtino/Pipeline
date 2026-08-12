// WCAG relative-luminance maths, so the theme's readability claims are testable
// rather than asserted in a comment. Used only by tests — nothing renders it.
//
// Why it exists: the desktop palette's `--text-faint` measures under 4.5:1 on
// every surface in this app. On a monitor that's a stylistic choice; on a phone
// it carries the smallest type in the product. The mobile theme raises it, and
// `theme.test.ts` holds that line so a future palette sync can't quietly undo it.

/** sRGB channel → linear. */
function channel(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function rgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) throw new Error(`not a hex colour: ${hex}`);
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
}

export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio, 1–21. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Flatten a translucent overlay onto an opaque base — the app's surfaces are
 *  built this way (a card is white at 3.5% over the page; the timeline well is
 *  black at 18% over the card), so the ratio has to be measured against what
 *  the eye actually receives, not against the token underneath. */
export function composite(overlay: string, alpha: number, base: string): string {
  const o = rgb(overlay);
  const b = rgb(base);
  return (
    "#" +
    o
      .map((c, i) => Math.round(c * alpha + b[i]! * (1 - alpha)))
      .map((c) => c.toString(16).padStart(2, "0"))
      .join("")
  );
}
