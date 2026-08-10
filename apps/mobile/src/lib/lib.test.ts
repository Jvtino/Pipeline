// Pure-logic tests: board filtering, formatting, and the version gate — the
// parts of the app that run without any React Native runtime.
import { describe, it, expect } from "vitest";
import type { Application, CompanyGroup } from "@pipeline/contracts";
import { boardColumns, boardRowKey, boardRows, filterBoard, filterByStatus, statTiles } from "./board";
import { boardEvents, agenda, daysUntil, localToday, parseInterview, untilLabel, upcomingInterviews } from "./calendar";
import { formatDate, relativeAge, senderName, monogram, hueFor, exportFilename } from "./format";
import { sortPinnedFirst } from "./pins";
import { versionAtLeast } from "./version";

const app = (role: string, status: Application["status"] = "applied"): Application => ({
  id: `u:${role}`,
  threadId: `t-${role}`,
  company: "Acme",
  companyDomain: "acme.com",
  role,
  status,
  firstSeen: "2026-01-01",
  lastActivity: "2026-02-01",
  snippet: "",
  manual: false,
});

const groups: CompanyGroup[] = [
  { company: "Acme Robotics", domain: "acme.com", applications: [app("Staff Engineer"), app("Designer", "interview")] },
  { company: "Globex", domain: "globex.com", applications: [app("Engineer", "offer")] },
];

describe("filterBoard", () => {
  it("matches company names keeping all positions", () => {
    const out = filterBoard(groups, "acme");
    expect(out).toHaveLength(1);
    expect(out[0]!.applications).toHaveLength(2);
  });
  it("matches roles keeping only matching positions", () => {
    const out = filterBoard(groups, "engineer");
    expect(out.map((g) => g.company)).toEqual(["Acme Robotics", "Globex"]);
    expect(out[0]!.applications.map((a) => a.role)).toEqual(["Staff Engineer"]);
  });
  it("empty query is identity; no match is empty", () => {
    expect(filterBoard(groups, "  ")).toEqual(groups);
    expect(filterBoard(groups, "zzz")).toEqual([]);
  });
});

describe("filterByStatus", () => {
  it("keeps only groups/positions with the status", () => {
    const out = filterByStatus(groups, "interview");
    expect(out).toHaveLength(1);
    expect(out[0]!.applications.map((a) => a.role)).toEqual(["Designer"]);
  });
  it("null is identity", () => {
    expect(filterByStatus(groups, null)).toEqual(groups);
  });
});

describe("statTiles", () => {
  it("uses the desktop's order and labels", () => {
    const tiles = statTiles({ applied: 3, interview: 1, offer: 0, rejected: 2, cancelled: 0, total: 6 });
    expect(tiles.map((t) => t.label)).toEqual(["Total", "Active", "Interview", "Offers", "Rejected", "Cancelled"]);
    expect(tiles.map((t) => t.key)).toEqual(["all", "applied", "interview", "offer", "rejected", "cancelled"]);
  });

  it("keeps zero tiles — unlike the chip row it replaced, a zero is information", () => {
    const tiles = statTiles({ applied: 3, interview: 1, offer: 0, rejected: 2, cancelled: 0, total: 6 });
    expect(tiles).toHaveLength(6);
    expect(tiles.find((t) => t.key === "offer")).toEqual({ key: "offer", n: 0, label: "Offers" });
  });

  it("the Total tile reads the board total, not a sum of the others", () => {
    // total is server-computed; a hand-summed tile would drift the moment a
    // record carries a status the grid does not show
    expect(statTiles({ applied: 1, interview: 0, offer: 0, rejected: 0, cancelled: 0, total: 9 })[0]!.n).toBe(9);
  });
});

describe("format", () => {
  it("formats ISO dates and passes garbage through", () => {
    expect(formatDate("2026-02-01")).toBe("Feb 1, 2026");
    expect(formatDate("2026-11-23T10:00:00Z")).toBe("Nov 23, 2026");
    expect(formatDate("soon")).toBe("soon");
  });
  it("relative ages: today/days/weeks/months, future falls back to the date", () => {
    const now = new Date("2026-08-07T12:00:00Z");
    expect(relativeAge("2026-08-07", now)).toBe("today");
    expect(relativeAge("2026-08-04", now)).toBe("3d");
    expect(relativeAge("2026-07-17", now)).toBe("3w");
    expect(relativeAge("2026-05-01", now)).toBe("3mo");
    expect(relativeAge("2026-09-01", now)).toBe("Sep 1, 2026");
    expect(relativeAge("garbage", now)).toBe("garbage");
  });

  it("sortPinnedFirst floats pinned groups, keeps order within halves", () => {
    const gs = [{ company: "A" }, { company: "B" }, { company: "C" }];
    expect(sortPinnedFirst(gs, new Set(["C"])).map((g) => g.company)).toEqual(["C", "A", "B"]);
    expect(sortPinnedFirst(gs, new Set()).map((g) => g.company)).toEqual(["A", "B", "C"]);
  });

  it("extracts sender display names", () => {
    expect(senderName("Acme via Greenhouse <no-reply@greenhouse.io>")).toBe("Acme via Greenhouse");
    expect(senderName("no-reply@acme.com")).toBe("no-reply@acme.com");
  });
  it("monograms and stable hues", () => {
    expect(monogram("Acme Robotics")).toBe("AR");
    expect(monogram("stripe")).toBe("S");
    expect(hueFor("Acme")).toBe(hueFor("Acme"));
    expect(hueFor("Acme")).toBeGreaterThanOrEqual(0);
    expect(hueFor("Acme")).toBeLessThan(360);
  });
});

describe("calendar derivation", () => {
  const withInterview: Application = {
    ...app("Engineer", "interview"),
    enrichment: { interviewDateTime: "2026-08-10T14:30:00Z" },
  };
  const plain = app("Designer", "applied"); // lastActivity 2026-02-01

  it("derives interview + status events from the board", () => {
    const events = boardEvents([withInterview, plain]);
    expect(events).toHaveLength(3); // interview + its status activity + plain's activity
    const interview = events.find((e) => e.kind === "interview")!;
    expect(interview).toMatchObject({ date: "2026-08-10", time: "14:30", company: "Acme" });
  });

  it("groups into an agenda, newest day first, interviews before status events", () => {
    const days = agenda(boardEvents([withInterview, plain]));
    expect(days[0]!.date).toBe("2026-08-10");
    expect(days[0]!.events[0]!.kind).toBe("interview");
    expect(days.at(-1)!.date).toBe("2026-02-01");
  });

  it("parseInterview: machine shapes parse, prose stays raw (null)", () => {
    // the extractor emits whatever the email wrote — all of these are real shapes
    expect(parseInterview("2026-06-12T14:00:00Z")).toEqual({ day: "2026-06-12", time: "14:00" });
    expect(parseInterview("2026-06-12T14:00")).toEqual({ day: "2026-06-12", time: "14:00" });
    expect(parseInterview("2026-06-12 14:00")).toEqual({ day: "2026-06-12", time: "14:00" }); // Hermes can't Date.parse this — regex must
    expect(parseInterview("2026-06-12")).toEqual({ day: "2026-06-12", time: undefined });
    expect(parseInterview("Tuesday, June 12 at 2:30 PM ET")).toBeNull();
    expect(parseInterview("")).toBeNull();
  });

  it("daysUntil: signed calendar-day distance, null on garbage", () => {
    expect(daysUntil("2026-08-08", "2026-08-07")).toBe(1);
    expect(daysUntil("2026-08-07", "2026-08-07")).toBe(0);
    expect(daysUntil("2026-08-05", "2026-08-07")).toBe(-2);
    expect(daysUntil("garbage", "2026-08-07")).toBeNull();
  });

  it("untilLabel: today/tomorrow/in N days", () => {
    expect(untilLabel("2026-08-07", "2026-08-07")).toBe("today");
    expect(untilLabel("2026-08-08", "2026-08-07")).toBe("tomorrow");
    expect(untilLabel("2026-08-12", "2026-08-07")).toBe("in 5 days");
    expect(untilLabel("garbage", "2026-08-07")).toBe("today"); // NaN-safe
  });

  it("localToday: the LOCAL calendar day, not the UTC one", () => {
    // 11:30 pm local on Aug 7 — for anyone west of UTC, toISOString() would
    // already say Aug 8. localToday must stay on the wall-clock day.
    const lateEvening = new Date(2026, 7, 7, 23, 30);
    expect(localToday(lateEvening)).toBe("2026-08-07");
    expect(localToday(new Date(2026, 0, 1, 0, 0))).toBe("2026-01-01"); // zero-pads
    if (lateEvening.getTimezoneOffset() > 0) {
      expect(lateEvening.toISOString().slice(0, 10)).not.toBe(localToday(lateEvening));
    }
  });

  it("upcoming interviews: on/after today, soonest first; skips dateless enrichment", () => {
    const noDate: Application = { ...app("PM"), enrichment: { interviewDateTime: null } };
    const events = boardEvents([withInterview, noDate, plain]);
    expect(upcomingInterviews(events, "2026-08-01").map((e) => e.date)).toEqual(["2026-08-10"]);
    expect(upcomingInterviews(events, "2026-08-11")).toEqual([]); // already past
  });
});

describe("versionAtLeast (meta gate)", () => {
  it("compares dotted versions", () => {
    expect(versionAtLeast("1.2.3", "1.2.3")).toBe(true);
    expect(versionAtLeast("1.3.0", "1.2.9")).toBe(true);
    expect(versionAtLeast("1.2.3", "1.10.0")).toBe(false);
    expect(versionAtLeast("0.1.0", "0.0.0")).toBe(true);
  });
  it("malformed input can never lock users out", () => {
    expect(versionAtLeast("0.1.0", "not-a-version")).toBe(true);
  });
});

describe("export filename", () => {
  it("is dated from the LOCAL day, so exports don't collide or mislabel", () => {
    expect(exportFilename(new Date(2026, 7, 7, 23, 30))).toBe("pipeline-2026-08-07.csv");
    expect(exportFilename(new Date(2026, 0, 1, 0, 5))).toBe("pipeline-2026-01-01.csv"); // zero-padded
  });
});

describe("boardColumns", () => {
  // the desktop's own auto-fill arithmetic, at a phone-sized minimum
  it("fills as many columns as fit, never fewer than one", () => {
    expect(boardColumns(0)).toBe(1); // before first layout
    expect(boardColumns(-50)).toBe(1);
    expect(boardColumns(NaN)).toBe(1);
    expect(boardColumns(140)).toBe(1); // narrower than one card
  });

  it("gives a phone two columns and a tablet more", () => {
    expect(boardColumns(288)).toBe(1); // 320pt screen — too tight for two
    expect(boardColumns(343)).toBe(2); // 375pt
    expect(boardColumns(358)).toBe(2); // 390pt
    expect(boardColumns(398)).toBe(2); // 430pt
    expect(boardColumns(736)).toBe(4); // tablet
  });

  it("never packs a column narrower than the minimum", () => {
    for (const width of [200, 288, 343, 358, 398, 500, 736, 1024]) {
      const n = boardColumns(width);
      expect((width - 12 * (n - 1)) / n).toBeGreaterThanOrEqual(150 - 0.001);
    }
  });
});

describe("boardRows", () => {
  const g = (company: string) => ({ company, domain: `${company}.com`, applications: [] }) as never;
  const none = () => false;

  it("chunks into rows of the column count", () => {
    const rows = boardRows([g("a"), g("b"), g("c")], 2, none);
    expect(rows.map((r) => (r.kind === "cards" ? r.cards.length : r.label))).toEqual([2, 1]);
  });

  it("never lets a pinned card share a row with an unpinned one", () => {
    // one pinned, two not, two columns: the pinned row must stop at one
    const rows = boardRows([g("p"), g("a"), g("b")], 2, (x) => x.company === "p");
    expect(rows[0]).toEqual({ kind: "label", label: "⤒ Pinned" });
    expect(rows[1]).toEqual({ kind: "cards", cards: [g("p")] });
    expect(rows[2]).toEqual({ kind: "label", label: "All companies" });
    expect(rows[3]!.kind === "cards" && rows[3]!.cards.length).toBe(2);
  });

  it("shows no section rules when nothing is pinned", () => {
    expect(boardRows([g("a"), g("b")], 2, none).every((r) => r.kind === "cards")).toBe(true);
  });

  it("omits the trailing rule when everything is pinned", () => {
    const rows = boardRows([g("a")], 2, () => true);
    expect(rows.map((r) => r.kind)).toEqual(["label", "cards"]);
  });

  it("survives a nonsense column count rather than looping forever", () => {
    expect(boardRows([g("a"), g("b")], 0, none)).toHaveLength(2);
    expect(boardRows([g("a"), g("b")], 1.7, none)).toHaveLength(2);
  });

  it("keys rows uniquely, including repeated labels", () => {
    const rows = boardRows([g("p"), g("a"), g("b")], 1, (x) => x.company === "p");
    const keys = rows.map(boardRowKey);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
