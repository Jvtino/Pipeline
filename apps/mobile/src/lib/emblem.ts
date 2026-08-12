// Where a company's emblem comes from.
//
// Always our own server, never a logo service directly: the list of companies
// someone is applying to is exactly the kind of fact this product exists to
// keep to itself, and a phone asking "logo for monzo.com?" hands that list to a
// third party one card at a time. /api/logo/:domain does the asking, so the
// outside world sees a server curious about a domain and nothing about a
// person. See apps/api/src/logo-routes.ts.
//
// Deliberately free of react-native imports so it can be unit-tested: the
// caller passes in what the platform knows (where the API is), and the demo
// mark is returned as plain shape data for the renderer to draw.

/** Domains that have just failed to load. Remembered so a company with no logo
 *  costs one request rather than one per card per scroll — but remembered only
 *  for a WHILE, because the image layer reports "no logo" and "you were on the
 *  underground" identically, and one offline board load must not leave the
 *  whole app in monogram mode until it is restarted. */
const missing = new Map<string, number>();
const MISS_TTL_MS = 10 * 60 * 1000;

const HOSTNAME = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;

/** A hostname or nothing. Records carry whatever the classifier recovered,
 *  which for a hand-added position is the empty string. */
export function normalizeDomain(domain?: string | null): string | null {
  if (!domain) return null;
  const d = domain.trim().toLowerCase().replace(/^www\./, "");
  if (d.length > 253 || !HOSTNAME.test(d)) return null;
  if (/^\d+(\.\d+)*$/.test(d)) return null; // an address, not a company
  return d;
}

export function markLogoMissing(domain?: string | null, now = Date.now()): void {
  const d = normalizeDomain(domain);
  if (d) missing.set(d, now + MISS_TTL_MS);
}

export function isLogoMissing(domain?: string | null, now = Date.now()): boolean {
  const d = normalizeDomain(domain);
  if (d === null) return false;
  const until = missing.get(d);
  if (until === undefined) return false;
  if (until > now) return true;
  missing.delete(d);
  return false;
}

/** Test-only: the miss set outlives a component, so a suite that fills it has
 *  to be able to empty it again. */
export function resetMissingLogos(): void {
  missing.clear();
}

/** The real emblem's address — our own API, or nothing to ask for. */
export function emblemUri(domain: string | null | undefined, apiUrl: string, now = Date.now()): string | null {
  const d = normalizeDomain(domain);
  if (!d || isLogoMissing(d, now)) return null;
  return `${apiUrl}/api/logo/${d}`;
}

/**
 * The domain to ask about for a record, or null when its domain is not the
 * employer's.
 *
 * A record the classifier could not trace past the job board keeps the BOARD's
 * domain (`linkedin.com`, `myworkday.com`), so asking for its logo would put
 * LinkedIn's mark on a card that is not LinkedIn. Those are skipped.
 *
 * KNOWN LIMIT, deliberately not solved here: when the employer IS recovered
 * from an applicant-tracking email, the classifier has no domain to go with the
 * name and builds one (`guessCompanyDomain`: "Acme Robotics" → acmerobotics.com).
 * That guess is usually right, and suppressing every guessed domain would drop
 * the emblem for most companies that recruit through Greenhouse or Lever — but
 * when it is wrong it can show a different real company's logo. Telling the two
 * apart needs the classifier to say which domains it observed and which it
 * invented, which is its own change.
 */
export function emblemDomain(record: { companyDomain?: string; platformFallback?: boolean } | undefined | null): string | null {
  if (!record || record.platformFallback) return null;
  return record.companyDomain ?? null;
}

/* ---------------------------------------------------------------------------
   Demo mode.

   The demo has no server to proxy through and its companies are mostly
   invented, so there is no real emblem to fetch. Rather than show a board of
   monograms and leave the feature invisible, each domain gets its own
   generated mark — a stand-in that exercises exactly the same slot, sizing and
   status ring a real logo will occupy. It is a placeholder and is not claiming
   to be anyone's brand.

   Returned as SHAPES rather than an image: React Native's <Image> takes raster
   bytes, and its web build rejects an inline SVG data URI outright (verified —
   every card came back as a load error), so the renderer draws these with
   react-native-svg instead. That also means the stand-in works on a real
   device, not just in a browser.
   ------------------------------------------------------------------------- */

export type EmblemPart =
  | { kind: "circle"; cx: number; cy: number; r: number; tone: 0 | 1 }
  | { kind: "rect"; x: number; y: number; w: number; h: number; rx: number; tone: 0 | 1 }
  | { kind: "path"; d: string; tone: 0 | 1 };

export interface Emblem {
  /** [primary, secondary] — drawn dark-on-light, because that is how a real
   *  fetched logo arrives and the tile behind it is light for that reason. */
  colors: [string, string];
  parts: EmblemPart[];
  /** viewBox is always 0 0 SIZE SIZE */
  size: number;
}

export const EMBLEM_VIEWBOX = 64;

const hashOf = (s: string): number => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
};

function parts(n: number): EmblemPart[] {
  switch (n % 6) {
    case 0:
      return [
        { kind: "circle", cx: 32, cy: 32, r: 20, tone: 0 },
        { kind: "circle", cx: 41, cy: 25, r: 9, tone: 1 },
      ];
    case 1:
      return [
        { kind: "rect", x: 12, y: 12, w: 40, h: 40, rx: 11, tone: 0 },
        { kind: "rect", x: 26, y: 26, w: 26, h: 26, rx: 8, tone: 1 },
      ];
    case 2:
      return [
        { kind: "path", d: "M32 10 L54 50 H10 Z", tone: 0 },
        { kind: "path", d: "M32 30 L43 50 H21 Z", tone: 1 },
      ];
    case 3:
      return [
        { kind: "path", d: "M32 8 L52 20 V44 L32 56 L12 44 V20 Z", tone: 0 },
        { kind: "circle", cx: 32, cy: 32, r: 9, tone: 1 },
      ];
    case 4:
      return [
        { kind: "path", d: "M32 8 L56 32 L32 56 L8 32 Z", tone: 0 },
        { kind: "path", d: "M32 20 L44 32 L32 44 L20 32 Z", tone: 1 },
      ];
    default:
      return [
        { kind: "path", d: "M14 44 L30 16 L46 44 Z", tone: 0 },
        { kind: "rect", x: 14, y: 46, w: 36, h: 8, rx: 4, tone: 1 },
      ];
  }
}

export function demoEmblem(domain: string): Emblem {
  const h = hashOf(domain);
  const hue = h % 360;
  return {
    colors: [`hsl(${hue},62%,42%)`, `hsl(${(hue + 38) % 360},70%,58%)`],
    parts: parts(h >> 3),
    size: EMBLEM_VIEWBOX,
  };
}
