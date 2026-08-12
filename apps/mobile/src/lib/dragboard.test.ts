// The maths a dragging finger depends on. Every one of these is a bug you'd
// otherwise only find by dragging a card and watching it land in the wrong place.
import { describe, it, expect } from "vitest";
import { applyOrder, indexAt, layoutSlots, moveItem, orderKey } from "./dragboard";

const g = (company: string, fallback = false) => ({
  company,
  applications: [{ threadId: `t:${company}`, ...(fallback ? { platformFallback: true } : {}) }],
});

describe("layoutSlots", () => {
  it("splits the width evenly between columns, minus the gaps", () => {
    const { slots } = layoutSlots([100, 100, 100], 2, 312, 12);
    expect(slots[0]).toEqual({ x: 0, y: 0, w: 150, h: 100 });
    expect(slots[1]).toEqual({ x: 162, y: 0, w: 150, h: 100 });
  });

  it("gives a single column the whole width", () => {
    const { slots } = layoutSlots([80], 1, 320, 12);
    expect(slots[0]!.w).toBe(320);
  });

  it("makes a row as tall as its tallest card, and says so for every card in it", () => {
    // this is what lets a finger in the whitespace beside a short card still
    // resolve to that card's row
    const { slots } = layoutSlots([60, 140, 90], 2, 312, 12);
    expect(slots[0]!.h).toBe(140);
    expect(slots[1]!.h).toBe(140);
    expect(slots[0]!.y).toBe(0);
    expect(slots[2]!.y).toBe(152); // 140 + gap
    expect(slots[2]!.h).toBe(90); // last row is a lone card
  });

  it("reports content height with no trailing gap", () => {
    expect(layoutSlots([60, 140, 90], 2, 312, 12).height).toBe(140 + 12 + 90);
    expect(layoutSlots([], 2, 312, 12).height).toBe(0);
  });

  it("survives nonsense rather than looping or dividing by zero", () => {
    expect(layoutSlots([50], 0, 300, 12).slots).toHaveLength(1);
    expect(layoutSlots([50, 50], 1.7, 300, 12).slots).toHaveLength(2);
    expect(layoutSlots([0, 0], 2, 300, 12).slots[0]!.h).toBe(1);
  });
});

describe("indexAt", () => {
  const { slots } = layoutSlots([100, 100, 100, 100], 2, 312, 12);

  it("finds the card a point is inside", () => {
    expect(indexAt(75, 50, slots)).toBe(0);
    expect(indexAt(237, 50, slots)).toBe(1);
    expect(indexAt(75, 162, slots)).toBe(2);
    expect(indexAt(237, 162, slots)).toBe(3);
  });

  it("answers for a point in the gap between two cards", () => {
    expect([0, 1]).toContain(indexAt(156, 50, slots));
  });

  it("answers for a point past the end of the board", () => {
    expect(indexAt(237, 9999, slots)).toBe(3);
  });

  it("answers for a point above and left of everything", () => {
    expect(indexAt(-400, -400, slots)).toBe(0);
  });

  it("prefers the row the finger is in over a nearer column", () => {
    // just below the boundary, far left: row 2's left card, not row 1's right
    expect(indexAt(10, 170, slots)).toBe(2);
  });

  it("has an answer for an empty board", () => {
    expect(indexAt(10, 10, [])).toBe(0);
  });
});

describe("moveItem", () => {
  const list = ["a", "b", "c", "d"];

  it("moves forward and backward", () => {
    expect(moveItem(list, 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(list, 3, 1)).toEqual(["a", "d", "b", "c"]);
  });

  it("returns the same array when nothing would change, so renders can skip", () => {
    expect(moveItem(list, 1, 1)).toBe(list);
    expect(moveItem(list, -1, 2)).toBe(list);
    expect(moveItem(list, 0, 99)).toBe(list);
  });

  it("does not mutate its input", () => {
    moveItem(list, 0, 3);
    expect(list).toEqual(["a", "b", "c", "d"]);
  });
});

describe("orderKey", () => {
  it("remembers an ordinary company by name, matching the old pinned list", () => {
    expect(orderKey(g("Stripe"))).toBe("Stripe");
  });

  it("keeps ATS-relayed records apart — they share a display name but are different employers", () => {
    expect(orderKey(g("Linkedin", true))).toBe("ats:t:Linkedin");
    expect(orderKey(g("Linkedin", true))).not.toBe(orderKey(g("Linkedin")));
  });
});

describe("applyOrder", () => {
  const key = (s: string) => s;

  it("leaves the server's order alone when nothing has been arranged", () => {
    expect(applyOrder(["a", "b", "c"], key, [])).toEqual(["a", "b", "c"]);
  });

  it("puts arranged cards where they were put", () => {
    expect(applyOrder(["a", "b", "c"], key, ["c", "a", "b"])).toEqual(["c", "a", "b"]);
  });

  it("floats a company it has never seen to the top, not the bottom", () => {
    // a first email from someone new should find you, not hide under forty cards
    expect(applyOrder(["a", "new", "b"], key, ["a", "b"])).toEqual(["new", "a", "b"]);
  });

  it("keeps the server's own order among several new arrivals", () => {
    expect(applyOrder(["x", "a", "y"], key, ["a"])).toEqual(["x", "y", "a"]);
  });

  it("ignores remembered cards that are no longer on the board", () => {
    expect(applyOrder(["a", "b"], key, ["gone", "b", "vanished", "a"])).toEqual(["b", "a"]);
  });

  it("does not mutate its input", () => {
    const items = ["a", "b", "c"];
    applyOrder(items, key, ["c", "b", "a"]);
    expect(items).toEqual(["a", "b", "c"]);
  });
});
