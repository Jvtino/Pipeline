// The mobile theme IS the tokens package — this module just adds RN-specific
// derivations. Styling rule: if a value isn't a token, it isn't in the design.
import { color as desktopColor, statusColor, statusLabel, radius, space, font, shadow, STATUSES } from "@pipeline/tokens";

/** One deliberate departure from the desktop palette.
 *
 *  `--text-faint` is `#61708a`, which measures **3.74–3.98:1** against every
 *  surface in this app (page, card, panel, the recessed timeline well). WCAG AA
 *  wants 4.5:1 for anything under 24px, and on a phone this token carries the
 *  smallest type in the product — 11px dates, sources and hints, read at arm's
 *  length in daylight. On a colour-managed 27" monitor that shortfall is a
 *  stylistic choice; in a hand it's a legibility bug.
 *
 *  `#7482a0` is the nearest value up the same hue ramp that clears 4.5:1
 *  everywhere (worst case 4.86:1 on the lit card surface). The tokens package
 *  stays a faithful transcription of the desktop's `:root` — the adjustment
 *  lives here, where "this is the phone" is the reason. */
const color = { ...desktopColor, textFaint: "#7482a0" } as const;

export { color, statusColor, statusLabel, radius, space, font, shadow, STATUSES };

/** Three accents the palette proper doesn't carry, taken from the desktop's own
 *  CSS: `.cmsg.err` / `.cmsg.ok` (the colours an inline message turns) and the
 *  `.prov .tag` pill. Named here rather than inlined per screen so they can't
 *  drift, and so `theme.test.ts` can hold them to the same contrast floor as
 *  everything else. */
export const accent = {
  err: "#ff7d90",
  ok: "#5fe0b0",
  tag: "#9cc2ff",
  /** the wash `tag` sits on — a blue at 14% over the surface beneath */
  tagBg: "rgba(47,129,247,0.14)",
  tagBorder: "rgba(47,129,247,0.3)",
} as const;

/** Body text style everything inherits from (desktop: 15px/1.5 system stack). */
export const text = {
  base: { color: color.text, fontSize: font.size.md, lineHeight: font.size.md * font.lineHeight },
  dim: { color: color.textDim, fontSize: font.size.md, lineHeight: font.size.md * font.lineHeight },
  faint: { color: color.textFaint, fontSize: font.size.sm, lineHeight: font.size.sm * font.lineHeight },
  title: { color: color.text, fontSize: font.size.xl, fontWeight: font.weight.bold as "700" },
  hero: { color: color.text, fontSize: font.size.hero, fontWeight: font.weight.bold as "700" },
} as const;

/** The desktop's panel look: raised dark surface with a hairline border. */
export const panel = {
  backgroundColor: color.panel,
  borderColor: color.border,
  borderWidth: 1,
  borderRadius: radius.md,
} as const;
