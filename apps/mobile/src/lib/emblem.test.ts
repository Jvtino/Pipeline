// The emblem lookup. The privacy-relevant assertion is the first one under
// emblemUri: every URL this module ever produces points at our own API, because
// a direct request to a logo service would tell that service which companies
// the person is applying to.
import { describe, it, expect, beforeEach } from "vitest";
import { demoEmblem, emblemUri, isLogoMissing, markLogoMissing, normalizeDomain, resetMissingLogos } from "./emblem";

const API = "https://api.example.test";

beforeEach(resetMissingLogos);

describe("normalizeDomain", () => {
  it("keeps a hostname, lowercased and stripped of www", () => {
    expect(normalizeDomain("Stripe.com")).toBe("stripe.com");
    expect(normalizeDomain("www.Monzo.com")).toBe("monzo.com");
    expect(normalizeDomain("  mail.notion.so  ")).toBe("mail.notion.so");
  });

  it("rejects everything that is not one", () => {
    // a hand-added position carries "" — the commonest case by far
    for (const bad of ["", null, undefined, "localhost", "127.0.0.1", "example.com/x", "a b.com", "http://x.com", `${"a".repeat(300)}.com`]) {
      expect(normalizeDomain(bad as string | null)).toBeNull();
    }
  });
});

describe("emblemUri", () => {
  it("points at our own API and never at a logo service", () => {
    expect(emblemUri("stripe.com", API)).toBe("https://api.example.test/api/logo/stripe.com");
  });

  it("has nothing to show for a record with no domain", () => {
    expect(emblemUri("", API)).toBeNull();
    expect(emblemUri(null, API)).toBeNull();
  });

  it("stops asking once a domain is known to have no logo", () => {
    expect(emblemUri("nowhere.example", API)).not.toBeNull();
    markLogoMissing("nowhere.example");
    expect(isLogoMissing("nowhere.example")).toBe(true);
    expect(emblemUri("nowhere.example", API)).toBeNull();
    // the miss is per company, not global
    expect(emblemUri("stripe.com", API)).not.toBeNull();
  });

  it("treats www and bare host as the same company", () => {
    markLogoMissing("www.monzo.com");
    expect(emblemUri("monzo.com", API)).toBeNull();
  });
});

describe("demoEmblem", () => {
  it("is stable for a domain and different between domains", () => {
    expect(demoEmblem("stripe.com")).toEqual(demoEmblem("stripe.com"));
    expect(demoEmblem("stripe.com")).not.toEqual(demoEmblem("figma.com"));
  });

  it("draws a real variety of marks rather than one shape recoloured", () => {
    const domains = ["stripe.com", "figma.com", "monzo.com", "linear.app", "wise.com", "adyen.com", "klarna.com", "miro.com"];
    const shapes = new Set(domains.map((d) => JSON.stringify(demoEmblem(d).parts)));
    expect(shapes.size).toBeGreaterThan(2);
  });

  it("returns shapes a renderer can draw, inside the viewBox", () => {
    for (const d of ["stripe.com", "a.co", "mail.notion.so"]) {
      const e = demoEmblem(d);
      expect(e.parts.length).toBeGreaterThan(0);
      expect(e.colors).toHaveLength(2);
      for (const p of e.parts) {
        expect(["circle", "rect", "path"]).toContain(p.kind);
        expect([0, 1]).toContain(p.tone);
        if (p.kind === "circle") expect(p.r).toBeGreaterThan(0);
        if (p.kind === "rect") expect(p.w).toBeGreaterThan(0);
        if (p.kind === "path") expect(p.d).toMatch(/^M[\d\s.LHVZ-]+$/i);
      }
    }
  });
});
