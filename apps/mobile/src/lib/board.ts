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

/** A laid-out board: full-width section rules interleaved with rows of cards.
 *  Rows are built here rather than left to flex-wrap so a pinned run can never
 *  share a row with an unpinned one, and so the list has one item per row. */
export type BoardRow =
  | { kind: "label"; label: string }
  | { kind: "cards"; cards: CompanyGroup[] };

export function boardRows(
  groups: CompanyGroup[],
  columns: number,
  isPinned: (g: CompanyGroup) => boolean,
): BoardRow[] {
  const cols = Math.max(1, Math.floor(columns));
  const rows: BoardRow[] = [];
  const chunk = (list: CompanyGroup[]) => {
    for (let i = 0; i < list.length; i += cols) rows.push({ kind: "cards", cards: list.slice(i, i + cols) });
  };
  const pinned = groups.filter(isPinned);
  const rest = groups.filter((g) => !isPinned(g));
  if (pinned.length) {
    rows.push({ kind: "label", label: "⤒ Pinned" });
    chunk(pinned);
    if (rest.length) rows.push({ kind: "label", label: "All companies" });
  }
  chunk(rest);
  return rows;
}

/** Stable identity for a card, including the ATS-fallback case where many
 *  groups share one company name. */
export function cardKey(g: CompanyGroup): string {
  return g.applications[0]?.platformFallback ? `ats:${g.applications[0].threadId}` : g.company + g.domain;
}

export function boardRowKey(row: BoardRow, index: number): string {
  return row.kind === "label" ? `label:${row.label}` : `row:${index}:${cardKey(row.cards[0]!)}`;
}
