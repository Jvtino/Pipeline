// The emblem proxy. What matters here is not that a logo comes back — that is
// the provider's job — but that this route can only ever ask a provider about
// something shaped like a hostname, gives a clean "no" the app can draw a
// monogram for, and stops asking once it knows the answer.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FastifyInstance } from "fastify";
import { buildServer } from "./server";
import { isLogoDomain } from "./logo-routes";

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");

/** A stub provider chain: records every URL asked for, answers from a table. */
function stubFetch(table: Record<string, { status: number; type?: string; body?: Buffer; noLength?: boolean }>) {
  const asked: string[] = [];
  const impl = (async (input: string | URL | Request) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    asked.push(url);
    const hit = table[url] ?? { status: 404 };
    if (hit.status !== 200) return new Response(null, { status: hit.status });
    const bytes = hit.body ?? PNG;
    const headers: Record<string, string> = { "content-type": hit.type ?? "image/png" };
    // a provider that streams without declaring a length is the case the
    // size cap has to survive
    const body = hit.noLength
      ? new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new Uint8Array(bytes));
            controller.close();
          },
        })
      : bytes;
    return new Response(body as BodyInit, { status: 200, headers });
  }) as unknown as typeof fetch;
  return { impl, asked };
}

const SOURCES = ["https://first.example/{domain}", "https://second.example/{domain}.ico"];

describe("isLogoDomain", () => {
  it("accepts real hostnames", () => {
    for (const d of ["stripe.com", "mail.notion.so", "a.co", "my-company.co.uk"]) {
      expect(isLogoDomain(d)).toBe(true);
    }
  });

  it("refuses anything that is not purely a hostname", () => {
    for (const d of [
      "",
      "localhost",
      "127.0.0.1",
      "10.0.0.1",
      "example.com/../../etc/passwd",
      "example.com:8080",
      "http://example.com",
      "user@example.com",
      "exa mple.com",
      "-bad.com",
      `${"a".repeat(300)}.com`,
    ]) {
      expect(isLogoDomain(d), d).toBe(false);
    }
  });
});

describe("GET /api/logo/:domain", () => {
  let home: string;
  let app: FastifyInstance;
  const saved: Record<string, string | undefined> = {};
  const clear = (k: string) => {
    saved[k] = process.env[k];
    delete process.env[k];
  };

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "pipeline-logo-"));
    clear("DATABASE_URL");
    clear("PGLITE_DIR");
    process.env.PIPELINE_HOME = home;
    process.env.LOGO_SOURCES = SOURCES.join(",");
  });

  afterEach(async () => {
    await app?.close();
    rmSync(home, { recursive: true, force: true });
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    delete process.env.LOGO_SOURCES;
  });

  const build = async (fetchImpl: typeof fetch) => {
    app = await buildServer({ local: true, logoFetch: fetchImpl });
    await app.ready();
    return app;
  };

  it("serves the first provider that has an image", async () => {
    const { impl, asked } = stubFetch({ "https://first.example/stripe.com": { status: 200 } });
    await build(impl);
    const res = await app.inject({ method: "GET", url: "/api/logo/stripe.com" });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toBe("image/png");
    expect(res.headers["cache-control"]).toContain("max-age=");
    expect(asked).toEqual(["https://first.example/stripe.com"]);
  });

  it("falls through to the next provider when the first has nothing", async () => {
    const { impl, asked } = stubFetch({ "https://second.example/figma.com.ico": { status: 200, type: "image/x-icon" } });
    await build(impl);
    const res = await app.inject({ method: "GET", url: "/api/logo/figma.com" });
    expect(res.statusCode).toBe(200);
    expect(asked).toHaveLength(2);
  });

  it("404s when no provider has one, so the app can draw a monogram", async () => {
    const { impl } = stubFetch({});
    await build(impl);
    const res = await app.inject({ method: "GET", url: "/api/logo/nowhere.example" });
    expect(res.statusCode).toBe(404);
  });

  it("ignores a provider that answers with something that is not an image", async () => {
    const { impl } = stubFetch({ "https://first.example/evil.com": { status: 200, type: "text/html" } });
    await build(impl);
    const res = await app.inject({ method: "GET", url: "/api/logo/evil.com" });
    expect(res.statusCode).toBe(404);
  });

  it("never asks a provider anything that is not a hostname", async () => {
    const { impl, asked } = stubFetch({});
    await build(impl);
    for (const bad of ["127.0.0.1", "localhost", encodeURIComponent("example.com:22"), encodeURIComponent("a b.com")]) {
      const res = await app.inject({ method: "GET", url: `/api/logo/${bad}` });
      expect(res.statusCode, bad).toBe(400);
    }
    expect(asked).toEqual([]);
  });

  it("asks once per domain — a hit and a miss are both remembered", async () => {
    const { impl, asked } = stubFetch({ "https://first.example/stripe.com": { status: 200 } });
    await build(impl);
    for (let i = 0; i < 3; i++) await app.inject({ method: "GET", url: "/api/logo/stripe.com" });
    expect(asked).toEqual(["https://first.example/stripe.com"]);

    const before = asked.length;
    for (let i = 0; i < 3; i++) await app.inject({ method: "GET", url: "/api/logo/gone.example" });
    // two providers tried once, then the miss is cached
    expect(asked.length - before).toBe(2);
  });

  it("survives a provider that hangs or throws", async () => {
    const impl = (async () => {
      throw new Error("ECONNRESET");
    }) as unknown as typeof fetch;
    await build(impl);
    const res = await app.inject({ method: "GET", url: "/api/logo/broken.example" });
    expect(res.statusCode).toBe(404);
  });
});

describe("GET /api/logo/:domain — what it will and won't serve", () => {
  let home: string;
  let app: FastifyInstance;
  const saved: Record<string, string | undefined> = {};
  const clear = (k: string) => {
    saved[k] = process.env[k];
    delete process.env[k];
  };

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "pipeline-logo2-"));
    clear("DATABASE_URL");
    clear("PGLITE_DIR");
    process.env.PIPELINE_HOME = home;
    process.env.LOGO_SOURCES = SOURCES.join(",");
  });

  afterEach(async () => {
    await app?.close();
    rmSync(home, { recursive: true, force: true });
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    delete process.env.LOGO_SOURCES;
  });

  const build = async (fetchImpl: typeof fetch) => {
    app = await buildServer({ local: true, logoFetch: fetchImpl });
    await app.ready();
    return app;
  };

  it("refuses SVG — it would be scriptable code served from our own origin", async () => {
    const { impl } = stubFetch({
      "https://first.example/evil.com": { status: 200, type: "image/svg+xml", body: Buffer.from("<svg onload=alert(1)/>") },
    });
    await build(impl);
    const res = await app.inject({ method: "GET", url: "/api/logo/evil.com" });
    expect(res.statusCode).toBe(404);
  });

  it("serves an allowlisted type and forbids the browser re-deciding what it is", async () => {
    const { impl } = stubFetch({ "https://first.example/stripe.com": { status: 200, type: "image/png" } });
    await build(impl);
    const res = await app.inject({ method: "GET", url: "/api/logo/stripe.com" });
    expect(res.statusCode).toBe(200);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("sends the allowlisted type, not the provider's own string", async () => {
    const { impl } = stubFetch({ "https://first.example/stripe.com": { status: 200, type: "image/png; charset=utf-8" } });
    await build(impl);
    const res = await app.inject({ method: "GET", url: "/api/logo/stripe.com" });
    expect(res.headers["content-type"]).toBe("image/png");
  });

  it("nosniff rides the 404 too", async () => {
    const { impl } = stubFetch({});
    await build(impl);
    const res = await app.inject({ method: "GET", url: "/api/logo/nowhere.example" });
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("stops reading a provider that streams more than the cap with no length", async () => {
    const huge = Buffer.alloc(300 * 1024, 1);
    const { impl } = stubFetch({ "https://first.example/big.example": { status: 200, noLength: true, body: huge } });
    await build(impl);
    const res = await app.inject({ method: "GET", url: "/api/logo/big.example" });
    expect(res.statusCode).toBe(404);
  });

  it("accepts a streamed body that is within the cap", async () => {
    const { impl } = stubFetch({ "https://first.example/ok.example": { status: 200, noLength: true } });
    await build(impl);
    const res = await app.inject({ method: "GET", url: "/api/logo/ok.example" });
    expect(res.statusCode).toBe(200);
  });

  it("makes one trip to the providers when a whole board asks at once", async () => {
    const { impl, asked } = stubFetch({ "https://first.example/stripe.com": { status: 200 } });
    await build(impl);
    const all = await Promise.all(
      Array.from({ length: 12 }, () => app.inject({ method: "GET", url: "/api/logo/stripe.com" })),
    );
    expect(all.every((r) => r.statusCode === 200)).toBe(true);
    expect(asked).toEqual(["https://first.example/stripe.com"]);
  });
});
