// Removing a hand-added position — the mobile twin of the desktop's
// `.rm-manual`. The rules under test: manual records delete cleanly (events
// and all), synced records are refused with a reason, and nobody can delete
// across accounts.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FastifyInstance } from "fastify";
import { buildServer } from "./server";

async function login(app: FastifyInstance, email: string): Promise<string> {
  const res = await app.inject({ method: "POST", url: "/auth/dev/login", payload: { email } });
  const setCookie = res.headers["set-cookie"];
  const raw = Array.isArray(setCookie) ? setCookie[0]! : (setCookie as string);
  return raw.split(";")[0]!;
}

describe("DELETE /api/applications/:threadId (manual records only)", () => {
  let home: string;
  const saved: Record<string, string | undefined> = {};
  const clear = (k: string) => {
    saved[k] = process.env[k];
    delete process.env[k];
  };

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "pipeline-rm-"));
    clear("DATABASE_URL");
    clear("PGLITE_DIR");
    clear("PIPELINE_MASTER_KEY");
    clear("SESSION_SECRET");
    saved.PIPELINE_HOME = process.env.PIPELINE_HOME;
    process.env.PIPELINE_HOME = home;
  });
  afterEach(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    rmSync(home, { recursive: true, force: true });
  });

  it("removes a manual record, refuses synced ones and other accounts", { timeout: 40_000 }, async () => {
    const app = await buildServer({ local: true });
    try {
      const cookie = await login(app, "rm@pipeline.local");

      // add one by hand
      const add = await app.inject({
        method: "POST",
        url: "/api/applications",
        headers: { cookie },
        payload: { company: "Rm Co", role: "Tester" },
      });
      expect(add.statusCode).toBe(201);
      const threadId = add.json().application.threadId as string;
      expect(threadId.startsWith("manual:")).toBe(true);
      const before = (await app.inject({ method: "GET", url: "/api/applications", headers: { cookie } })).json().counts.total;

      // another account cannot delete it
      const intruder = await login(app, "intruder@pipeline.local");
      const cross = await app.inject({
        method: "DELETE",
        url: `/api/applications/${encodeURIComponent(threadId)}`,
        headers: { cookie: intruder },
      });
      expect(cross.statusCode).toBe(404); // not theirs → as if it doesn't exist

      // a synced record is refused with a reason, not silently kept
      const board = (await app.inject({ method: "GET", url: "/api/applications", headers: { cookie } })).json();
      const synced = board.groups.flatMap((g: { applications: { threadId: string }[] }) => g.applications)
        .find((a: { threadId: string }) => !a.threadId.startsWith("manual:"));
      expect(synced).toBeTruthy();
      const refuse = await app.inject({
        method: "DELETE",
        url: `/api/applications/${encodeURIComponent(synced.threadId)}`,
        headers: { cookie },
      });
      expect(refuse.statusCode).toBe(400);

      // the owner removes it: gone from the board, events cascade, second try 404s
      const del = await app.inject({ method: "DELETE", url: `/api/applications/${encodeURIComponent(threadId)}`, headers: { cookie } });
      expect(del.statusCode).toBe(200);
      const after = (await app.inject({ method: "GET", url: "/api/applications", headers: { cookie } })).json();
      expect(after.counts.total).toBe(before - 1);
      const events = await app.inject({ method: "GET", url: `/api/applications/${encodeURIComponent(threadId)}/events`, headers: { cookie } });
      expect(events.statusCode).toBe(404);
      const again = await app.inject({ method: "DELETE", url: `/api/applications/${encodeURIComponent(threadId)}`, headers: { cookie } });
      expect(again.statusCode).toBe(404);
    } finally {
      await app.close();
    }
  });
});
