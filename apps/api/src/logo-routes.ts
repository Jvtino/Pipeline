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

const MAX_BYTES = 256 * 1024;
const FETCH_TIMEOUT_MS = 4000;
/** A logo changes about never; a miss might be a provider hiccup, so it is
 *  forgotten far sooner than a hit. */
const HIT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MISS_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_ENTRIES = 2000;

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

  const remember = (domain: string, entry: Entry) => {
    // plain bounded cache: oldest insertion goes first, no LRU bookkeeping for
    // what is at most a couple of megabytes of icons
    if (cache.size >= MAX_ENTRIES) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(domain, entry);
  };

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
        const contentType = res.headers.get("content-type") ?? "";
        if (!contentType.startsWith("image/")) continue;
        const declared = Number(res.headers.get("content-length") ?? 0);
        if (declared > MAX_BYTES) continue;
        const body = Buffer.from(await res.arrayBuffer());
        // a zero-byte or absurd body is a provider saying "no" in a way that
        // isn't a 404
        if (!body.length || body.length > MAX_BYTES) continue;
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
      const entry = hit && hit.expires > Date.now() ? hit : await lookup(domain);
      if (entry !== hit) remember(domain, entry);

      if (!entry.body) {
        // 404 is the app's cue to draw the monogram instead — and it is cached
        // by the client too, so a company with no logo costs one request ever
        return reply.code(404).header("cache-control", "public, max-age=21600").send();
      }
      return reply
        .code(200)
        .header("content-type", entry.contentType)
        .header("cache-control", "public, max-age=2592000, immutable")
        .send(entry.body);
    },
  );
}
