// Board presentation logic — pure and unit-tested. Grouping itself comes from
// @pipeline/contracts (boardFromApplications on the server); the phone only
// filters what the server grouped.
import type { Board, CompanyGroup, Status } from "@pipeline/contracts";

/** Case-insensitive company/role search over the server-grouped board. A group
 *  survives if its company matches (all positions shown) or any position's role
 *  matches (only matching positions shown). */
export function filterBoard(groups: CompanyGroup[], query: string): CompanyGroup[] {
  const q = query.trim().toLowerCase();
  if (!q) return groups;
  const out: CompanyGroup[] = [];
  for (const g of groups) {
    if (g.company.toLowerCase().includes(q)) {
      out.push(g);
      continue;
    }
    const roles = g.applications.filter((a) => a.role.toLowerCase().includes(q));
    if (roles.length) out.push({ ...g, applications: roles });
  }
  return out;
}

/** Status filter on top of search (tapping a count chip). */
export function filterByStatus(groups: CompanyGroup[], status: Status | null): CompanyGroup[] {
  if (!status) return groups;
  const out: CompanyGroup[] = [];
  for (const g of groups) {
    const matches = g.applications.filter((a) => a.status === status);
    if (matches.length) out.push({ ...g, applications: matches });
  }
  return out;
}

/** The six stat tiles, in the desktop's own order and wording (`renderStats`
 *  in index.html). Unlike the chip row this replaced, zeros are KEPT: the
 *  desktop always shows all six, and a "0 Offers" tile is information. Pure so
 *  it can be tested without a renderer. */
export interface StatTile {
  key: Status | "all";
  n: number;
  label: string;
}

export function statTiles(counts: Board["counts"]): StatTile[] {
  return [
    { key: "all", n: counts.total, label: "Total" },
    { key: "applied", n: counts.applied, label: "Active" },
    { key: "interview", n: counts.interview, label: "Interview" },
    { key: "offer", n: counts.offer, label: "Offers" },
    { key: "rejected", n: counts.rejected, label: "Rejected" },
    { key: "cancelled", n: counts.cancelled, label: "Cancelled" },
  ];
}

/** The desktop's `HEADLINE_ORDER` — which of a company's stages speaks for it.
 *  A company you have an offer from is an offer, however many rejections sit
 *  beside it. */
export const HEADLINE_ORDER: Status[] = ["offer", "interview", "applied", "cancelled", "rejected"];

/** A company's positions in the order that answers "where do I stand here":
 *  the most advanced stage first, most recent activity breaking ties. Sorting
 *  by date alone would bury an offer under a fresh rejection. */
export function sortByStage<T extends { status: Status; lastActivity: string }>(apps: readonly T[]): T[] {
  const rank = (s: Status) => {
    const i = HEADLINE_ORDER.indexOf(s);
    return i < 0 ? HEADLINE_ORDER.length : i;
  };
  return [...apps].sort((a, b) => rank(a.status) - rank(b.status) || b.lastActivity.localeCompare(a.lastActivity));
}

/* ---------------------------------------------------------------------------
   BOARD GRID — the desktop's `.board` is
   `grid-template-columns: repeat(auto-fill, minmax(330px, 1fr))`: it fills as
   many columns as the window can hold, at least 330px each. That rule is the
   one being ported; only the minimum changes, because 330px would give a phone
   exactly one column and the whole point of the grid is more than one.
   ------------------------------------------------------------------------- */

/** Narrowest a company card may be before it stops being readable — a role
 *  title needs roughly this much to show more than a word per line. */
export const MIN_CARD = 150;
export const CARD_GAP = 12;

/** How many columns fit in `width`, the desktop's auto-fill arithmetic. */
export function boardColumns(width: number, minCard = MIN_CARD, gap = CARD_GAP): number {
  if (!Number.isFinite(width) || width <= 0) return 1;
  // n columns need n*min + (n-1)*gap ≤ width  →  n ≤ (width + gap) / (min + gap)
  return Math.max(1, Math.floor((width + gap) / (minCard + gap)));
}
