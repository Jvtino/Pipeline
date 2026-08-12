// GET /api/logo/:domain — the company emblem shown on a board card.
//
// WHY THE SERVER FETCHES IT AND NOT THE PHONE
// Asking a logo service for "stripe.com, figma.com, monzo.com, …" tells that
// service exactly which companies the person is applying to. That is the same
// class of fact the whole product is built to keep private (derived records,
// never raw mail), so the lookup happens here: the phone only ever talks to us,
// and the outside world sees one server asking about a domain, unattached to
// any account.
//
// Deliberately UNAUTHENTICATED: an <Image> tag cannot carry a bearer token, and
// the response reveals nothing about a user — it is a public company's public
// logo. It is not a general proxy either: the domain must parse as a hostname
// and the only URLs ever fetched are the fixed templates below with that
// hostname substituted in.
import type { FastifyInstance } from "fastify";
import { rateLimited } from "./auth";

/** A hostname, and nothing else — no scheme, no port, no path, no credentials,
 *  no bare IP. Anchored and length-capped so it can't be smuggled into the
 *  provider URL as a path segment or query. */
const DOMAIN_RE = /^(?=.{1,253}$)[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;

/** Sources tried in order, first image wins. Overridable with LOGO_SOURCES
 *  (comma-separated, `{domain}` placeholder) so a provider that dies — and they
 *  do — is a config change, not an app-store release. */
const DEFAULT_SOURCES = [
  "https://logo.clearbit.com/{domain}",
  "https://icons.duckduckgo.com/ip3/{domain}.ico",
  "https://www.google.com/s2/favicons?domain={domain}&sz=128",
];

/** Formats we will serve. SVG is deliberately absent: an SVG is a document
 *  that can carry script, and one served from OUR origin runs with our origin's
 *  privileges — a logo provider would become a way to run code next to a user's
 *  board. Raster only, and the type we send is one of these rather than
 *  whatever the provider claimed. */
const ALLOWED_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/bmp",
  "image/x-icon",
  "image/vnd.microsoft.icon",
]);

const MAX_BYTES = 256 * 1024;
const FETCH_TIMEOUT_MS = 4000;
/** A logo changes about never; a miss might be a provider hiccup, so it is
 *  forgotten far sooner than a hit. */
const HIT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MISS_TTL_MS = 6 * 60 * 60 * 1000;
/** Bounded by BYTES, not entries: 2000 × 256 KiB would have been half a
 *  gigabyte, which is not what "a couple of megabytes of icons" meant. */
const MAX_CACHE_BYTES = 8 * 1024 * 1024;

interface Entry {
  expires: number;
  body: Buffer | null; // null = known miss, cached so we stop asking
  contentType: string;
}

export interface LogoRouteDeps {
  /** Injectable so tests never touch the network. */
  fetchImpl?: typeof fetch;
  sources?: string[];
}

export function isLogoDomain(value: string): boolean {
  const d = value.trim().toLowerCase();
  if (!DOMAIN_RE.test(d)) return false;
  // "1.2.3.4" parses as a hostname but is an address — never fetch one
  return !/^\d+(\.\d+)*$/.test(d);
}

export function registerLogoRoutes(app: FastifyInstance, deps: LogoRouteDeps = {}): void {
  const doFetch = deps.fetchImpl ?? fetch;
  const sources =
    deps.sources ??
    (process.env.LOGO_SOURCES?.split(",").map((s) => s.trim()).filter(Boolean) ?? DEFAULT_SOURCES);
  const cache = new Map<string, Entry>();
  /** Lookups already in flight, so twenty cards for one company on a cold
   *  cache make one trip to the provider chain rather than twenty. */
  const inFlight = new Map<string, Promise<Entry>>();
  let cachedBytes = 0;

  const remember = (domain: string, entry: Entry) => {
    // plain insertion-order eviction — no LRU bookkeeping for a few megabytes
    // of icons, but bounded by their actual size
    cachedBytes += entry.body?.length ?? 0;
    cache.set(domain, entry);
    while (cachedBytes > MAX_CACHE_BYTES) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cachedBytes -= cache.get(oldest)?.body?.length ?? 0;
      cache.delete(oldest);
    }
  };

  /** Read at most MAX_BYTES, and stop pulling as soon as that is exceeded — a
   *  provider that streams a gigabyte with no content-length must not be
   *  buffered in full before we decide we don't want it. */
  async function readCapped(res: Response): Promise<Buffer | null> {
    const reader = res.body?.getReader();
    if (!reader) return null;
    const chunks: Buffer[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(Buffer.from(value));
    }
    return total ? Buffer.concat(chunks) : null;
  }

  async function lookup(domain: string): Promise<Entry> {
    for (const template of sources) {
      const url = template.replace("{domain}", encodeURIComponent(domain));
      try {
        const res = await doFetch(url, {
          redirect: "follow",
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
          headers: { accept: "image/*" },
        });
        if (!res.ok) continue;
        // the type is matched against the allowlist, and the ALLOWLIST's value
        // is what we later send — never the provider's own string
        const contentType = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
        if (!ALLOWED_TYPES.has(contentType)) continue;
        if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) continue;
        // a zero-byte or oversized body is a provider saying "no" in a way that
        // isn't a 404
        const body = await readCapped(res);
        if (!body) continue;
        return { body, contentType, expires: Date.now() + HIT_TTL_MS };
      } catch {
        // timeout, DNS, TLS, aborted — try the next source
      }
    }
    return { body: null, contentType: "", expires: Date.now() + MISS_TTL_MS };
  }

  app.get<{ Params: { domain: string } }>(
    "/api/logo/:domain",
    rateLimited(120),
    async (req, reply) => {
      const domain = String(req.params.domain ?? "").trim().toLowerCase();
      if (!isLogoDomain(domain)) return reply.code(400).send({ error: "not a domain" });

      const hit = cache.get(domain);
      let entry: Entry;
      if (hit && hit.expires > Date.now()) {
        entry = hit;
      } else {
        let pending = inFlight.get(domain);
        if (!pending) {
          pending = lookup(domain).finally(() => inFlight.delete(domain));
          inFlight.set(domain, pending);
        }
        entry = await pending;
        if (cache.get(domain) !== entry) remember(domain, entry);
      }

      if (!entry.body) {
        // 404 is the app's cue to draw the monogram instead — and it is cached
        // by the client too, so a company with no logo costs one request ever
        return reply
          .code(404)
          .header("cache-control", "public, max-age=21600")
          .header("x-content-type-options", "nosniff")
          .send();
      }
      return reply
        .code(200)
        .header("content-type", entry.contentType)
        .header("cache-control", "public, max-age=2592000, immutable")
        // belt and braces beside the allowlist: never let a browser re-decide
        // what these bytes are
        .header("x-content-type-options", "nosniff")
        .send(entry.body);
    },
  );
}
