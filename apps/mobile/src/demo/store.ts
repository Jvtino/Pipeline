// Demo mode's in-memory "server": the same classify → derive → serve pipeline
// the real backend runs, executed locally over the demo inbox. Implements
// exactly the endpoints the app calls, with the server's semantics (sticky
// overrides, review resolution, no-op-safe timelines). Nothing here runs in a
// real build — client.ts routes to it only when EXPO_PUBLIC_DEMO is set.
import { threadsToApplications } from "@pipeline/classify";
import { boardFromApplications, toCsv, type Application, type Status } from "@pipeline/contracts";
import { DEMO_THREADS } from "./data";

interface EventRow {
  status: Status;
  occurredAt: string;
  source: string;
}

interface DemoState {
  // reviewedAt rides on Application itself since the contract gained it
  apps: Map<string, Application & { overrideStatus?: Status }>;
  events: Map<string, EventRow[]>;
}

let state: DemoState | null = null;

function seed(): DemoState {
  const apps = new Map<string, Application & { overrideStatus?: Status }>();
  const events = new Map<string, EventRow[]>();
  for (const a of threadsToApplications(DEMO_THREADS)) {
    apps.set(a.threadId, { ...a });
    events.set(a.threadId, [{ status: a.status, occurredAt: a.firstSeen, source: "sync" }]);
  }

  // Guarantee the demo shows every feature regardless of classifier nuances:
  // one upcoming interview (calendar) and one hesitant classification (review).
  const acme = apps.get("demo:acme");
  if (acme) {
    const soon = new Date(Date.now() + 26 * 60 * 60 * 1000); // ~tomorrow: inside the "interview soon" window
    acme.enrichment = {
      ...acme.enrichment,
      // Both fields set together — overriding only the raw text would leave a
      // stale classifier-produced ISO twin pointing at a different date. No
      // zone suffix: wall-clock text shown as written, like real records.
      interviewDateTime: `${soon.toISOString().slice(0, 10)}T14:30:00`,
      interviewDateTimeIso: `${soon.toISOString().slice(0, 10)}T14:30:00`,
      location: "Berlin · hybrid",
      recruiterName: "Maya Lindqvist",
      recruiterTitle: "Talent Partner",
      recruiterEmail: "maya@acmerobotics.example",
    };
  }
  const stripe = apps.get("demo:stripe");
  if (stripe) {
    stripe.enrichment = { ...stripe.enrichment, compensation: "€95k–110k + equity", location: "Remote (EU)" };
  }
  const umbrella = apps.get("demo:umbrella");
  if (umbrella) {
    umbrella.confidence = 0.42;
    umbrella.classification = {
      eventType: "applied",
      confidence: 0.42,
      evidence: ["your application was sent"],
      negativeEvidence: [],
      requiresManualReview: true,
      reason: "job-board relay with no employer reply yet",
    };
  }
  return { apps, events };
}

const db = (): DemoState => (state ??= seed());

export function resetDemo(): void {
  state = null;
}

/** The demo build's export — the SAME builder the server route uses, so what
 *  the demo hands you and what a real account downloads are identical. */
export function demoCsv(): string {
  return toCsv([...db().apps.values()].map(coalesced));
}

const coalesced = (a: Application & { overrideStatus?: Status }): Application => ({
  ...a,
  status: a.overrideStatus ?? a.status,
  ...(a.overrideStatus ? { overridden: true } : {}), // same contract semantics as the real server
});

const today = (): string => new Date().toISOString();

function json(body: unknown, status = 200): { status: number; body: unknown } {
  return { status, body };
}

/** The demo request router — same paths, same envelopes as apps/api. */
export function demoHandle(path: string, init?: { method?: string; body?: string }): { status: number; body: unknown } {
  const method = (init?.method ?? "GET").toUpperCase();
  const payload = init?.body ? (JSON.parse(init.body) as Record<string, unknown>) : {};
  const s = db();
  const url = path.split("?")[0]!;

  if (url === "/api/meta") {
    return json({ ok: true, minMobileVersion: "0.0.0", features: { gmailConnect: false, microsoftConnect: false } });
  }
  if (url === "/auth/me") {
    return json({ user: { id: "demo", email: "demo@pipeline.local", plan: "free" } });
  }
  if (url === "/api/applications" && method === "GET") {
    return json(boardFromApplications([...s.apps.values()].map(coalesced), "demo"));
  }
  if (url === "/api/applications" && method === "POST") {
    const company = String(payload.company ?? "").trim();
    const role = String(payload.role ?? "").trim();
    const status = (payload.status as Status | undefined) ?? "applied";
    if (!company || !role) return json({ error: "company and role are required" }, 400);
    const threadId = `manual:${Math.random().toString(36).slice(2, 10)}`;
    // like the server: an explicit appliedOn backdates the record — strict
    // YYYY-MM-DD, anything else falls back to today
    const appliedOnDay = typeof payload.appliedOn === "string" ? /^(\d{4}-\d{2}-\d{2})/.exec(payload.appliedOn)?.[1] : undefined;
    const date = appliedOnDay && !Number.isNaN(Date.parse(`${appliedOnDay}T00:00:00Z`)) ? appliedOnDay : today().slice(0, 10);
    const app: Application = {
      id: threadId,
      threadId,
      company,
      companyDomain: "",
      role,
      status,
      firstSeen: date,
      lastActivity: date,
      snippet: "",
      manual: true,
    };
    s.apps.set(threadId, { ...app });
    s.events.set(threadId, [{ status, occurredAt: today(), source: "user" }]);
    return json({ application: app }, 201);
  }

  const delApp = /^\/api\/applications\/([^/]+)$/.exec(url);
  if (delApp && method === "DELETE") {
    const threadId = decodeURIComponent(delApp[1]!);
    // same rule as the server: only hand-added records can go
    if (!threadId.startsWith("manual:")) return json({ error: "only hand-added positions can be removed" }, 400);
    if (!s.apps.has(threadId)) return json({ error: "application not found" }, 404);
    s.apps.delete(threadId);
    s.events.delete(threadId);
    return json({ ok: true });
  }

  const patchApp = /^\/api\/applications\/([^/]+)$/.exec(url);
  if (patchApp && method === "PATCH") {
    const threadId = decodeURIComponent(patchApp[1]!);
    const app = s.apps.get(threadId);
    const status = payload.status as Status | undefined;
    if (!app) return json({ error: "application not found" }, 404);
    if (!status) return json({ error: "a valid status is required" }, 400);
    const before = coalesced(app).status;
    app.overrideStatus = status;
    app.reviewedAt = today();
    if (before !== status) s.events.get(threadId)!.push({ status, occurredAt: today(), source: "user" });
    return json({ application: coalesced(app) });
  }

  const sub = /^\/api\/applications\/([^/]+)\/(messages|events)$/.exec(url);
  if (sub && method === "GET") {
    const threadId = decodeURIComponent(sub[1]!);
    if (sub[2] === "events") return json({ events: s.events.get(threadId) ?? [] });
    const thread = DEMO_THREADS.find((t) => t.threadId === threadId);
    return json({
      messages: (thread?.messages ?? []).map((m) => ({
        date: m.date,
        from: m.from,
        bodyPreview: m.body.slice(0, 600),
        attachments: m.attachments ?? [],
        webLink: null,
      })),
    });
  }

  if (url === "/api/review" && method === "GET") {
    const items = [...s.apps.values()]
      .filter((a) => !a.manual && !a.reviewedAt && (a.classification?.requiresManualReview || (a.confidence ?? 1) < 0.5))
      .map(coalesced);
    return json({ applications: items });
  }
  const review = /^\/api\/review\/([^/]+)$/.exec(url);
  if (review && method === "POST") {
    const threadId = decodeURIComponent(review[1]!);
    const app = s.apps.get(threadId);
    if (!app) return json({ error: "application not found" }, 404);
    // the server 400s on unknown actions — a typo'd action must not silently confirm
    if (payload.action !== "confirm" && payload.action !== "set") {
      return json({ error: "action must be 'confirm' or 'set'" }, 400);
    }
    if (payload.action === "set") {
      const status = payload.status as Status | undefined;
      if (!status) return json({ error: "a valid status is required with action 'set'" }, 400);
      const before = coalesced(app).status;
      app.overrideStatus = status;
      if (before !== status) s.events.get(threadId)!.push({ status, occurredAt: today(), source: "user" });
    }
    app.reviewedAt = today();
    return json({ ok: true, application: coalesced(app) });
  }

  if (url === "/api/connections") {
    return json({ count: 1, mailboxes: [{ id: "demo:mailbox", provider: "demo", email: "demo@pipeline.local" }] });
  }
  if (url === "/api/account" && method === "DELETE") {
    resetDemo();
    return json({ ok: true });
  }
  if (url === "/api/devices" && method === "GET") return json({ devices: [] });

  return json({ error: `demo mode has no ${method} ${url}` }, 404);
}
