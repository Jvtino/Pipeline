// The board's `source` is user-facing copy: the mobile app prints it verbatim
// in its header chip beside a glowing "live" dot. It used to be pinned to the
// literal "demo", so anyone with a real connected mailbox was told their own
// mail was demo data.
import { describe, it, expect } from "vitest";
import { boardSourceLabel } from "./board-source";

describe("boardSourceLabel", () => {
  it("says 'demo' only when nothing is connected", () => {
    expect(boardSourceLabel([])).toBe("demo");
  });

  it("names the mailbox once one is connected — never 'demo' again", () => {
    expect(boardSourceLabel([{ email: "someone@outlook.com", provider: "microsoft" }])).toBe("someone@outlook.com");
  });

  it("counts them when there is no single address to name", () => {
    expect(
      boardSourceLabel([
        { email: "a@outlook.com", provider: "microsoft" },
        { email: "b@gmail.com", provider: "google" },
      ]),
    ).toBe("2 mailboxes");
  });

  it("falls back to the provider rather than showing an empty chip", () => {
    expect(boardSourceLabel([{ email: "", provider: "microsoft" }])).toBe("microsoft");
  });
});
