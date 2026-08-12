// The arithmetic behind a draggable grid, kept away from the renderer so it can
// be tested without one.
//
// Cards are NOT the same height — a company with three positions is taller than
// one with a single position — so the grid can't be a simple "index × row
// height" calculation. Each row is as tall as its tallest card, and every card
// in that row is given the row's full height as its band. That is what makes
// hit-testing work: the gaps between cards belong to a row rather than to
// nothing, so a finger between two cards still has an answer.

export interface Slot {
  x: number;
  y: number;
  w: number;
  /** the ROW's height, not the card's — see above */
  h: number;
}

export interface Layout {
  slots: Slot[];
  /** total content height, no trailing gap */
  height: number;
}

/** Where every card sits, given each one's natural height. */
export function layoutSlots(heights: number[], columns: number, width: number, gap: number): Layout {
  const cols = Math.max(1, Math.floor(columns));
  const w = cols === 1 ? width : (width - gap * (cols - 1)) / cols;
  const slots: Slot[] = [];
  let y = 0;
  for (let i = 0; i < heights.length; i += cols) {
    const row = heights.slice(i, i + cols);
    const rowH = Math.max(1, ...row);
    for (let c = 0; c < row.length; c++) slots.push({ x: c * (w + gap), y, w, h: rowH });
    y += rowH + gap;
  }
  return { slots, height: Math.max(0, y - gap) };
}

/** Which slot a point belongs to — nearest centre rather than strict
 *  containment, so a finger in a gap, past the last card, or off the side of
 *  the board always resolves to somewhere instead of nowhere. The vertical
 *  weighting makes the answer prefer the row the finger is actually in, which
 *  is what a dragging hand expects. */
export function indexAt(x: number, y: number, slots: Slot[]): number {
  let best = 0;
  let bestDistance = Infinity;
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i]!;
    const dx = Math.abs(x - (s.x + s.w / 2));
    const dy = Math.abs(y - (s.y + s.h / 2));
    const d = dx + dy * 1.35;
    if (d < bestDistance) {
      bestDistance = d;
      best = i;
    }
  }
  return best;
}

/** Pull one item out and put it back at another index. Returns the same array
 *  reference when nothing would change, so a render can skip the work. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

/* ---------------------------------------------------------------------------
   The saved arrangement.
   ------------------------------------------------------------------------- */

/** How a card is remembered in the saved order. Not `cardKey` (which mixes in
 *  the domain for React's benefit): a company name is what the OLD pinned list
 *  stored, so keying on it lets an existing arrangement carry straight over. */
export function orderKey(group: { company: string; applications: { platformFallback?: boolean; threadId: string }[] }): string {
  const first = group.applications[0];
  return first?.platformFallback ? `ats:${first.threadId}` : group.company;
}

/**
 * Apply a saved arrangement to whatever the server just sent.
 *
 * Cards the user has placed keep their places. Cards the arrangement has never
 * seen — a company that wrote for the first time this morning — go to the TOP
 * rather than the bottom: a board you've arranged is still a board where new
 * news should find you.
 */
export function applyOrder<T>(items: T[], keyOf: (item: T) => string, order: readonly string[]): T[] {
  if (!order.length) return items;
  const rank = new Map(order.map((k, i) => [k, i]));
  const placed: T[] = [];
  const fresh: T[] = [];
  for (const item of items) (rank.has(keyOf(item)) ? placed : fresh).push(item);
  placed.sort((a, b) => rank.get(keyOf(a))! - rank.get(keyOf(b))!);
  return [...fresh, ...placed];
}
