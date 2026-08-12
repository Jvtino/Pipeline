// Pipeline hosted API (Fastify). Now reads the board from PERSISTED, per-user
// derived records (Postgres via @pipeline/db), not a recompute on every call.
// Demo data is seeded for a stand-in dev user. Real OAuth connect, per-user
// auth, encrypted-token storage (the @pipeline/crypto + @pipeline/db plumbing is
// already in place), and incremental sync are the next steps (plan §8/§10).
import Fastify from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { boardSchema, pageBoard } from "@pipeline/contracts";

/** A non-negative integer query param, capped; anything else means "absent". */
function pageParam(raw: string | undefined, cap: number): number | undefined {
  if (raw === undefined) return undefined;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? Math.min(n, cap) : undefined;
}
import {
  getBoardForUser,
  getUser,
  upsertUser,
  setUserPlan,
  getMailConnections,
  rebuildSyncedApplications,
  deleteMailConnection,
  applicationBelongsTo,
  listThreadMessages,
  listUserAttachments,
  listStatusEvents,
} from "@pipeline/db";
import { issueLicense } from "@pipeline/license";
import type { HttpTransport } from "@pipeline/providers";
import { initStore, seedDemoForUser, resolveMasterKey } from "./store";
import { loadProviderConfigs } from "./config";
import { registerOAuthRoutes } from "./oauth-routes";
import { registerAuthRoutes, resolveDevLoginEnabled } from "./auth-routes";
import { registerProRoutes } from "./pro-routes";
import { clerkConfigFromEnv, createBearerVerifier, clerkIdentityDeleter, type BearerVerifier } from "./clerk";
import { registerMobileRoutes } from "./mobile-routes";
import { registerLogoRoutes } from "./logo-routes";
import { expoPushGateway } from "./push";
import { notifyTransitions, notifyInterviewReminders, type NotifyDeps } from "./notifications";
import { memoryPendingStore, redisPendingStore } from "./pending-store";
import { boardSourceLabel } from "./board-source";
import { backgroundSyncStatus, setBackgroundSync } from "./background-sync";
import { startSyncScheduler } from "./scheduler";
import { syncAllConnections } from "./sync-service";
import { verifyWebhookSignature, planFromEvent, type BillingEvent } from "./billing";
import {
  resolveSessionSecret,
  verifySession,
  readCookie,
  requireUser,
  rateLimited,
  SESSION_COOKIE,
  type RequestWithUser,
} from "./auth";

export interface ServerOptions {
  transport?: HttpTransport; // injected in tests; defaults to real fetch
  // Fetcher for company emblems. Injected in tests so the logo route never
  // reaches the network there; defaults to real fetch.
  logoFetch?: typeof fetch;
  // Local single-user mode (the desktop launcher): persist the master key,
  // session secret and DB to ~/.pipeline so connected mailboxes survive a
  // restart. Defaults to off, so tests stay ephemeral + isolated. Hosted
  // deployments leave this off and supply the secrets/DATABASE_URL via env.
  local?: boolean;
  // Bearer identity verifier (mobile clients). Injected in tests; defaults to
  // the Clerk JWKS verifier when CLERK_ISSUER is set, else bearer auth is off.
  verifyBearer?: BearerVerifier;
}

export async function buildServer(opts: ServerOptions = {}) {
  const local = opts.local ?? false;
  // trustProxy: hosted deploys sit behind Render's router (and Vercel's /api
  // rewrite), so req.ip must come from X-Forwarded-For or every client shares
  // the proxy's address — which would make the per-IP rate limits one global
  // bucket. Harmless locally (no proxy → header absent).
  const app = Fastify({ logger: true, trustProxy: true });
  app.register(cors, { origin: true });

  const store = await initStore(local);
  const masterKey = resolveMasterKey(local);
  const configs = loadProviderConfigs(process.env);
  app.addHook("onClose", async () => {
    await store.close();
  });

  // Capture the raw JSON body (needed to verify webhook HMAC signatures) while
  // still parsing it normally for every other route.
  app.addContentTypeParser("application/json", { parseAs: "string" }, (_req, body, done) => {
    (_req as { rawBody?: string }).rawBody = body as string;
    try {
      done(null, (body as string).length ? JSON.parse(body as string) : {});
    } catch (err) {
      done(err as Error, undefined);
    }
  });

  // Rate limiting is opt-in per route (config.rateLimit) — registered here so
  // sensitive routes (auth, sync, devices) can throttle without slowing reads.
  await app.register(rateLimit, { global: false });

  // Resolve the authenticated user on every request: a Bearer token (mobile,
  // verified against the IdP's JWKS) outranks the legacy session cookie
  // (web/desktop) — both land on the same `req.user` seam.
  const sessionSecret = resolveSessionSecret(local);
  const verifyBearer = opts.verifyBearer ?? (() => {
    const cfg = clerkConfigFromEnv();
    return cfg ? createBearerVerifier(cfg) : null;
  })();

  // First-sight provisioning, deduplicated by IN-FLIGHT promise (not a done-set):
  // a phone's first launch fires several API calls in parallel with the same
  // token, and seedDemoForUser is check-then-act — concurrent racers would seed
  // duplicate demo timeline events. Sharing one promise per user id makes every
  // concurrent request await the same provisioning pass. Account deletion must
  // evict its entry (see /api/account) or a deleted user's still-valid token
  // would skip re-provisioning and hit FK failures on writes.
  const provisioning = new Map<string, Promise<{ id: string; email: string }>>();
  const ensureBearerUser = (identity: { id: string; email: string }) => {
    const inFlight = provisioning.get(identity.id);
    if (inFlight) return inFlight;
    const work = (async () => {
      const existing = await getUser(store.db, identity.id);
      if (existing) {
        return { ...identity, email: existing.email }; // DB email is authoritative once created
      }
      try {
        await upsertUser(store.db, { id: identity.id, email: identity.email });
      } catch {
        // The email already belongs to a different (legacy cookie-era) user id.
        // Deliberately do NOT link the accounts — a per-subject sentinel keeps
        // the UNIQUE email column valid and the identities separate.
        identity = { ...identity, email: `${identity.id}@clerk.local` };
        await upsertUser(store.db, { id: identity.id, email: identity.email });
      }
      await seedDemoForUser(store.db, identity.id); // a first board is never empty
      return identity;
    })();
    // Cache the settled promise for process lifetime; drop it on failure so a
    // transient DB error doesn't poison the user forever.
    provisioning.set(
      identity.id,
      work.catch((err) => {
        provisioning.delete(identity.id);
        throw err;
      }),
    );
    return provisioning.get(identity.id)!;
  };

  app.addHook("preHandler", async (req) => {
    if (verifyBearer) {
      const identity = await verifyBearer(req.headers.authorization);
      if (identity) {
        (req as RequestWithUser).user = await ensureBearerUser(identity);
        return;
      }
    }
    const user = verifySession(sessionSecret, readCookie(req, SESSION_COOKIE));
    if (user) (req as RequestWithUser).user = user;
  });

  registerAuthRoutes(app, {
    db: store.db,
    sessionSecret,
    devLoginEnabled: resolveDevLoginEnabled(process.env, local),
    onNewUser: seedDemoForUser,
  });

  app.get("/api/health", async () => ({ ok: true, service: "pipeline-api" }));

  app.get("/api/applications", async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return reply;
    const q = req.query as { groupLimit?: string; groupOffset?: string };
    // Optional paging over company GROUPS (the board's render unit): additive —
    // no params serves the full board exactly as before. Counts always cover
    // the whole board. Limit capped so a typo can't request the world twice.
    const groupLimit = pageParam(q.groupLimit, 500);
    const groupOffset = pageParam(q.groupOffset, Number.MAX_SAFE_INTEGER);
    // The board's `source` is user-facing copy (the mobile header chip prints
    // it verbatim), so it has to describe what actually fed the board.
    const board = await getBoardForUser(store.db, user.id, boardSourceLabel(await getMailConnections(store.db, user.id)));
    return boardSchema.parse(pageBoard(board, groupLimit, groupOffset)); // validate against the shared contract before returning
  });

  // Trigger an incremental sync of the signed-in user's connected mailboxes.
  app.post("/api/sync", rateLimited(12), async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return reply;
    return syncAllConnections({ db: store.db, masterKey, userId: user.id, configs, transport: opts.transport });
  });

  // Rebuild the board from the connected mailboxes. Clears the AUTO-SYNCED
  // applications (keeping manual + annotated ones), resets the sync cursors, then
  // runs a full sync so only mail that passes the CURRENT relevance gate is
  // re-listed. This is the recovery path after a bad sync floods the board with
  // non-application mail — the gate fix stops new floods; this clears an old one.
  app.post("/api/resync", rateLimited(6), async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return reply;
    // No mailbox to rebuild from → safe no-op (don't clear the seeded demo board).
    if ((await getMailConnections(store.db, user.id)).length === 0) return { removed: 0, connections: 0, results: [] };
    // The web app annotates applications in a client-side overlay the server
    // can't see; it sends those thread ids so the rebuild keeps them too.
    const rawKeep = (req.body as { keepThreadIds?: unknown } | undefined)?.keepThreadIds;
    const keepThreadIds = Array.isArray(rawKeep)
      ? rawKeep.filter((t): t is string => typeof t === "string" && t.length > 0 && t.length <= 256).slice(0, 5000)
      : [];
    const { removed } = await rebuildSyncedApplications(store.db, user.id, keepThreadIds);
    const summary = await syncAllConnections({ db: store.db, masterKey, userId: user.id, configs, transport: opts.transport });
    return { removed, ...summary };
  });

  // Connected mailboxes (metadata only — no secrets). Powers the header's
  // "Connected: N E-mails" chip and the Settings mailbox list.
  app.get("/api/connections", async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return reply;
    const mailboxes = await getMailConnections(store.db, user.id);
    return { count: mailboxes.length, mailboxes: mailboxes.map((m) => ({ id: m.id, provider: m.provider, email: m.email })) };
  });

  // A thread's stored message previews (drawer Email tab). Plain auth, not the
  // Pro gate — this is the user's own derived data at the same privacy level as
  // the board's snippet (<=600-char previews + attachment metadata, never raw).
  app.get("/api/applications/:threadId/messages", async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return reply;
    const threadId = (req.params as { threadId?: string }).threadId ?? "";
    if (!(await applicationBelongsTo(store.db, user.id, `${user.id}:${threadId}`)))
      return reply.code(404).send({ error: "application not found" });
    const messages = await listThreadMessages(store.db, user.id, threadId);
    return { messages: messages.map((m) => ({ date: m.date, from: m.from, bodyPreview: m.bodyPreview, attachments: m.attachments ?? [], webLink: m.webLink })) };
  });

  // The recorded status timeline for one application (drives the drawer's
  // progress timeline with real dates instead of inferred ones).
  app.get("/api/applications/:threadId/events", async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return reply;
    const threadId = (req.params as { threadId?: string }).threadId ?? "";
    if (!(await applicationBelongsTo(store.db, user.id, `${user.id}:${threadId}`)))
      return reply.code(404).send({ error: "application not found" });
    return { events: await listStatusEvents(store.db, user.id, threadId) };
  });

  // Always-local background sync — the in-app control for the macOS LaunchAgent
  // (Settings → Sync). Only a local macOS install can toggle it; a hosted deploy
  // syncs server-side already. See background-sync.ts for the safety notes.
  app.get("/api/background-sync", async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return reply;
    return backgroundSyncStatus({ local });
  });
  app.post("/api/background-sync", async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return reply;
    const body = (req.body ?? {}) as { enabled?: unknown; intervalMinutes?: unknown };
    try {
      return await setBackgroundSync({
        local,
        enabled: body.enabled === true,
        intervalMinutes: typeof body.intervalMinutes === "number" ? body.intervalMinutes : undefined,
      });
    } catch (e) {
      req.log.error(e);
      return reply.code(500).send({ error: "Couldn't change background sync. See ~/Library/Logs/PipelineSync.log." });
    }
  });

  // Every synced attachment (METADATA only) across the user's applications —
  // powers the Documents tab's "from your emails" section.
  app.get("/api/documents", async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return reply;
    return { documents: await listUserAttachments(store.db, user.id) };
  });

  // Disconnect a mailbox for real: delete the connection row (the encrypted
  // token goes with it, and sync_state cascades), so background sync stops
  // reading the account. Scoped to the signed-in owner.
  app.delete("/api/connections/:id", async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return reply;
    const id = (req.params as { id?: string }).id ?? "";
    const removed = await deleteMailConnection(store.db, user.id, id);
    if (!removed) return reply.code(404).send({ error: "connection not found" });
    return { ok: true };
  });

  // Pro-tier routes (analytics, reminders, export, notes/contacts) — all gated.
  const licensePublicKey = process.env.PIPELINE_LICENSE_PUBLIC_KEY;
  registerProRoutes(app, { db: store.db, licensePublicKey });

  // Merchant-of-Record billing webhook: verify HMAC, then upgrade/downgrade the
  // user's plan and (if a signing key is configured) hand back a license token.
  const billingSecret = process.env.BILLING_WEBHOOK_SECRET;
  const licensePrivateKey = process.env.PIPELINE_LICENSE_PRIVATE_KEY;
  app.post("/webhooks/billing", async (req, reply) => {
    if (!billingSecret) return reply.code(503).send({ error: "billing not configured" });
    const raw = (req as { rawBody?: string }).rawBody ?? "";
    const signature = (req.headers["x-signature"] as string) ?? "";
    if (!verifyWebhookSignature(raw, billingSecret, signature)) {
      return reply.code(401).send({ error: "bad signature" });
    }
    const change = planFromEvent(req.body as BillingEvent);
    if (change) await setUserPlan(store.db, change.userId, change.plan);
    let license: string | undefined;
    if (change && change.plan !== "free" && licensePrivateKey) {
      license = issueLicense(licensePrivateKey, { sub: change.userId, plan: change.plan, iat: Date.now() });
    }
    return { ok: true, change, license };
  });

  // OAuth state store: Redis (multi-replica) when configured, else in-memory.
  const pending = process.env.REDIS_URL ? redisPendingStore(process.env.REDIS_URL) : memoryPendingStore();
  registerOAuthRoutes(app, {
    db: store.db,
    masterKey,
    resolveUserId: (req) => (req as RequestWithUser).user?.id ?? null,
    configs,
    transport: opts.transport,
    publicUrl: process.env.PUBLIC_URL ?? "http://localhost:3001",
    webUrl: process.env.WEB_URL ?? "http://localhost:5173",
    pending,
    mobileReturnUrl: process.env.MOBILE_REDIRECT_URL,
  });

  // Company emblems for board cards. Unauthenticated by necessity (an <Image>
  // carries no token) and by safety (it says nothing about any user) — the
  // point of it living here is that the phone never asks a logo service which
  // companies its owner applied to.
  registerLogoRoutes(app, { fetchImpl: opts.logoFetch });

  // Mobile endpoints: devices/push, server-side writes, review queue, connect
  // tokens (shares the OAuth pending store), account deletion, meta/flags.
  registerMobileRoutes(app, {
    db: store.db,
    masterKey,
    configs,
    transport: opts.transport,
    pending,
    forgetUser: (userId) => void provisioning.delete(userId),
    deleteIdentity: clerkIdentityDeleter() ?? undefined,
  });

  // Background sync scheduler — opt-in via SYNC_INTERVAL_MS (off in tests/dev
  // by default; the dedicated worker process is the preferred home). Push
  // notifications ride the transition stream here too — the DB dedupe ledger
  // makes overlap with the worker send-once safe.
  const intervalMs = Number(process.env.SYNC_INTERVAL_MS ?? 0);
  if (intervalMs > 0) {
    const notify: NotifyDeps = { db: store.db, gateway: expoPushGateway(), log: (m) => app.log.info(m) };
    const stop = startSyncScheduler(
      {
        db: store.db,
        masterKey,
        configs,
        transport: opts.transport,
        onTransitions: (userId, transitions) => notifyTransitions(notify, userId, transitions),
      },
      intervalMs,
      (m) => app.log.info(m),
    );
    const reminderHandle = setInterval(() => void notifyInterviewReminders(notify).catch((e) => app.log.warn(e)), Math.min(intervalMs, 5 * 60 * 1000));
    if (typeof reminderHandle.unref === "function") reminderHandle.unref();
    app.addHook("onClose", async () => {
      clearInterval(reminderHandle);
      stop();
    });
  }

  return app;
}

// Only start a listener when run directly (so tests can import buildServer()).
const isDirectRun = process.argv[1] && import.meta.url === `file://${process.argv[1]}`;
if (isDirectRun) {
  const port = Number(process.env.PORT ?? 3001);
  // Local single-user run (the double-click launcher): no managed Postgres →
  // persist secrets + DB to ~/.pipeline so connected mailboxes survive a restart.
  // A hosted deploy sets DATABASE_URL, which keeps this off (and can opt out
  // explicitly with PIPELINE_LOCAL=false).
  const local = !process.env.DATABASE_URL && process.env.PIPELINE_LOCAL !== "false";
  buildServer({ local })
    .then((app) =>
      app.listen({ port, host: "0.0.0.0" }).then(() => {
        app.log.info(`Pipeline API ready on http://localhost:${port}/api/applications`);
        if (local) app.log.info("Local mode: mailboxes + session persist in ~/.pipeline (set PIPELINE_HOME to change).");
      }),
    )
    .catch((err) => {
      // eslint-disable-next-line no-console
      console.error(err);
      process.exit(1);
    });
}
