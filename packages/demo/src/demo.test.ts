// The fixture's contract with itself: what the threads are WRITTEN to say and
// what the classifier actually reads back must agree. A hundred hand-written
// threads is a hundred chances to word a rejection so it lands as "applied";
// this is the test that catches that instead of the board quietly lying.
import { describe, it, expect } from "vitest";
import { threadsToApplications } from "@pipeline/classify";
import { DEMO_THREADS, DEMO_EXPECTATIONS } from "./index";

const apps = threadsToApplications(DEMO_THREADS);
const byId = new Map(apps.map((a) => [a.threadId, a]));

describe("the demo inbox", () => {
  it("is a hundred positions", () => {
    expect(DEMO_THREADS.length).toBe(100);
    expect(apps.length).toBe(100);
  });

  it("gives most companies more than one position", () => {
    const perCompany = new Map<string, number>();
    for (const a of apps) {
      if (a.platformFallback) continue; // ATS-relay records never group
      perCompany.set(a.company, (perCompany.get(a.company) ?? 0) + 1);
    }
    const multi = [...perCompany.values()].filter((n) => n > 1).length;
    expect(perCompany.size).toBeGreaterThanOrEqual(30);
    expect(multi).toBeGreaterThanOrEqual(25);
  });

  it("shows every status, so no tile on the board is dead", () => {
    const seen = new Set(apps.map((a) => a.status));
    expect([...seen].sort()).toEqual(["applied", "cancelled", "interview", "offer", "rejected"]);
  });

  it("reads back exactly what each generated thread was written to say", () => {
    const wrong: string[] = [];
    for (const e of DEMO_EXPECTATIONS) {
      const a = byId.get(e.threadId);
      if (!a) {
        wrong.push(`${e.threadId}: missing`);
        continue;
      }
      if (a.company !== e.company) wrong.push(`${e.threadId}: company "${a.company}" ≠ "${e.company}"`);
      if (a.role !== e.role) wrong.push(`${e.threadId}: role "${a.role}" ≠ "${e.role}"`);
      if (a.status !== e.status) wrong.push(`${e.threadId}: status "${a.status}" ≠ "${e.status}"`);
    }
    expect(wrong).toEqual([]);
  });

  it("keeps every snippet inside the contract's 600-char cap", () => {
    for (const a of apps) expect(a.snippet.length).toBeLessThanOrEqual(600);
  });

  it("keeps the nine original threads addressable by name", () => {
    for (const id of ["stripe", "acme", "globex", "initech", "umbrella", "hooli", "notion", "figma", "vercel"]) {
      expect(byId.has(`demo:${id}`)).toBe(true);
    }
  });
});
