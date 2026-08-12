import { describe, it, expect } from "vitest";
import type { FastifyInstance } from "fastify";
import { boardSchema } from "@pipeline/contracts";
import { buildServer } from "./server";
import { signSession, SESSION_COOKIE } from "./auth";
import { DEMO_THREADS } from "./demo-data";

/** Log in via the dev login and return the session cookie pair for subsequent requests. */
export async function login(app: FastifyInstance, email = "demo@pipeline.local"): Promise<string> {
  const res = await app.inject({ method: "POST", url: "/auth/dev/login", payload: { email } });
  const setCookie = res.headers["set-cookie"];
  const raw = Array.isArray(setCookie) ? setCookie[0]! : (setCookie as string);
  return raw.split(";")[0]!; // "pipeline_session=..."
}

describe("api server (authenticated)", () => {
  it("GET /api/health is open", async () => {
    const app = await buildServer();
    try {
      expect((await app.inject({ method: "GET", url: "/api/health" })).json()).toEqual({ ok: true, service: "pipeline-api" });
    } finally {
      await app.close();
    }
  });

  it("rejects unauthenticated access to the board (401)", async () => {
    const app = await buildServer();
    try {
      expect((await app.inject({ method: "GET", url: "/api/applications" })).statusCode).toBe(401);
    } finally {
      await app.close();
    }
  });

  it("a signed-in user gets a seeded, contract-valid board", async () => {
    const app = await buildServer();
    try {
      const cookie = await login(app);
      const res = await app.inject({ method: "GET", url: "/api/applications", headers: { cookie } });
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(() => boardSchema.parse(body)).not.toThrow();
      expect(body.counts.total).toBe(DEMO_THREADS.length); // demo seeded on first login
      expect(body.groups.some((g: { company: string }) => g.company === "Acme Robotics")).toBe(true);
    } finally {
      await app.close();
    }
  });

  it("?groupLimit pages company groups; counts still cover the whole board", async () => {
    const app = await buildServer();
    try {
      const cookie = await login(app);
      const full = (await app.inject({ method: "GET", url: "/api/applications", headers: { cookie } })).json();
      const paged = (await app.inject({ method: "GET", url: "/api/applications?groupLimit=2&groupOffset=1", headers: { cookie } })).json();
      expect(() => boardSchema.parse(paged)).not.toThrow();
      expect(paged.groups.length).toBe(2);
      expect(paged.pagination).toEqual({ groupTotal: full.groups.length, groupOffset: 1, groupLimit: 2 });
      expect(paged.counts.total).toBe(full.counts.total); // paging never lies about totals
      // page 2 starts where page 1 ended (deterministic order)
      expect(paged.groups[0].company).toBe(full.groups[1].company);
      // garbage params read as absent, not as an error
      const garbage = (await app.inject({ method: "GET", url: "/api/applications?groupLimit=banana", headers: { cookie } })).json();
      expect(garbage.pagination).toBeUndefined();
      expect(garbage.groups.length).toBe(full.groups.length);
    } finally {
      await app.close();
    }
  });

  it("POST /api/sync is a clean no-op for a user with no mailbox", async () => {
    const app = await buildServer();
    try {
      const cookie = await login(app);
      const res = await app.inject({ method: "POST", url: "/api/sync", headers: { cookie } });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ connections: 0, results: [] });
    } finally {
      await app.close();
    }
  });

  it("POST /api/resync requires auth and is a safe no-op with no mailbox (keeps the demo board)", async () => {
    const app = await buildServer();
    try {
      expect((await app.inject({ method: "POST", url: "/api/resync" })).statusCode).toBe(401);
      const cookie = await login(app);
      const res = await app.inject({ method: "POST", url: "/api/resync", headers: { cookie } });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ removed: 0, connections: 0, results: [] });
      // the seeded demo board is untouched when there's nothing to rebuild from
      expect((await app.inject({ method: "GET", url: "/api/applications", headers: { cookie } })).json().counts.total).toBe(DEMO_THREADS.length);
    } finally {
      await app.close();
    }
  });

  it("GET /api/connections reports connected mailboxes (0 for a fresh user, 401 unauthenticated)", async () => {
    const app = await buildServer();
    try {
      expect((await app.inject({ method: "GET", url: "/api/connections" })).statusCode).toBe(401);
      const cookie = await login(app);
      const res = await app.inject({ method: "GET", url: "/api/connections", headers: { cookie } });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ count: 0, mailboxes: [] });
    } finally {
      await app.close();
    }
  });

  it("GET /api/applications/:threadId/messages is auth-gated, ownership-scoped, and empty-safe", async () => {
    const app = await buildServer();
    try {
      expect((await app.inject({ method: "GET", url: "/api/applications/t1/messages" })).statusCode).toBe(401);
      const cookie = await login(app);
      // A thread the user does not own → 404, no data leak.
      expect((await app.inject({ method: "GET", url: "/api/applications/not-yours/messages", headers: { cookie } })).statusCode).toBe(404);
      // An owned application with no stored messages (demo rows) → 200 + empty list.
      const board = (await app.inject({ method: "GET", url: "/api/applications", headers: { cookie } })).json();
      const threadId = board.groups[0].applications[0].threadId as string;
      const res = await app.inject({ method: "GET", url: `/api/applications/${encodeURIComponent(threadId)}/messages`, headers: { cookie } });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ messages: [] });
    } finally {
      await app.close();
    }
  });

  it("GET /api/documents is auth-gated and empty for a fresh user", async () => {
    const app = await buildServer();
    try {
      expect((await app.inject({ method: "GET", url: "/api/documents" })).statusCode).toBe(401);
      const cookie = await login(app);
      const res = await app.inject({ method: "GET", url: "/api/documents", headers: { cookie } });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ documents: [] });
    } finally {
      await app.close();
    }
  });

  it("DELETE /api/connections/:id requires auth and 404s for a connection you don't own", async () => {
    const app = await buildServer();
    try {
      expect((await app.inject({ method: "DELETE", url: "/api/connections/nope" })).statusCode).toBe(401);
      const cookie = await login(app);
      expect((await app.inject({ method: "DELETE", url: "/api/connections/nope", headers: { cookie } })).statusCode).toBe(404);
    } finally {
      await app.close();
    }
  });

  it("dev upgrade flips the plan and unlocks Pro routes", async () => {
    const app = await buildServer();
    try {
      const cookie = await login(app, "upgrader@x.com");
      expect((await app.inject({ method: "GET", url: "/auth/me", headers: { cookie } })).json().user.plan).toBe("free");
      expect((await app.inject({ method: "GET", url: "/api/reminders", headers: { cookie } })).statusCode).toBe(402);

      const up = await app.inject({ method: "POST", url: "/auth/dev/upgrade", headers: { cookie, "content-type": "application/json" }, payload: { plan: "pro" } });
      expect(up.statusCode).toBe(200);
      expect((await app.inject({ method: "GET", url: "/auth/me", headers: { cookie } })).json().user.plan).toBe("pro");
      expect((await app.inject({ method: "GET", url: "/api/reminders", headers: { cookie } })).statusCode).toBe(200);
    } finally {
      await app.close();
    }
  });

  it("treats a signed session for a missing user as unauthenticated (survives a local DB reset)", async () => {
    const prev = process.env.SESSION_SECRET;
    process.env.SESSION_SECRET = "test-secret-missing-user";
    try {
      const app = await buildServer();
      try {
        // A validly-signed cookie for a user that was never created — i.e. the DB
        // was reset out from under a live session. /auth/me must 401 so the client
        // re-logs-in and recreates the user, instead of letting a later mail-connection
        // save blow up on the users foreign key.
        const ghost = signSession(process.env.SESSION_SECRET!, { id: "ghost@x.com", email: "ghost@x.com" });
        const res = await app.inject({ method: "GET", url: "/auth/me", headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(ghost)}` } });
        expect(res.statusCode).toBe(401);
        // A real login still resolves normally.
        const cookie = await login(app);
        expect((await app.inject({ method: "GET", url: "/auth/me", headers: { cookie } })).statusCode).toBe(200);
      } finally {
        await app.close();
      }
    } finally {
      if (prev === undefined) delete process.env.SESSION_SECRET;
      else process.env.SESSION_SECRET = prev;
    }
  });

  it("isolates two users — each sees only their own board", async () => {
    const app = await buildServer();
    try {
      const a = await login(app, "alice@x.com");
      const b = await login(app, "bob@x.com");
      // both seeded with the same demo set, but as separate rows under separate users
      const boardA = (await app.inject({ method: "GET", url: "/api/applications", headers: { cookie: a } })).json();
      const boardB = (await app.inject({ method: "GET", url: "/api/applications", headers: { cookie: b } })).json();
      expect(boardA.counts.total).toBe(DEMO_THREADS.length);
      expect(boardB.counts.total).toBe(DEMO_THREADS.length);
      // /auth/me reflects the right identity per cookie
      expect((await app.inject({ method: "GET", url: "/auth/me", headers: { cookie: a } })).json().user.email).toBe("alice@x.com");
      expect((await app.inject({ method: "GET", url: "/auth/me", headers: { cookie: b } })).json().user.email).toBe("bob@x.com");
    } finally {
      await app.close();
    }
  });
});
