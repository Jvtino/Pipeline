// The board's arrangement — which company sits where — kept on the device.
//
// Deliberately NOT server state, for the same reason pinning wasn't: where a
// card sits is a glance preference, not data. Local means it responds at the
// speed of a finger and costs no API surface.
//
// This REPLACES pinning. Dragging a card to the top is what pinning was for,
// and having both would mean two mechanisms fighting over the same first row —
// a pinned card can't be dragged below an unpinned one without one of them
// lying. Anyone who had pins keeps their arrangement: the old list is read once
// and becomes the front of the new order.
import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "pipeline.board.order.v1";
/** The old pinned-companies list. Read once, then left alone. */
const LEGACY_PINS_KEY = "pipeline.pins.v1";

export interface BoardOrder {
  order: readonly string[];
  isLoaded: boolean;
  /** Persist a whole arrangement — every visible card, top to bottom. */
  save: (next: readonly string[]) => void;
}

export function useBoardOrder(): BoardOrder {
  const [order, setOrder] = useState<readonly string[]>([]);
  const [isLoaded, setLoaded] = useState(false);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (raw) {
          const parsed: unknown = JSON.parse(raw);
          if (live && Array.isArray(parsed)) setOrder(parsed.filter((k): k is string => typeof k === "string"));
          return;
        }
        // First run since pinning went away: the pinned companies were the
        // ones the user wanted at the top, so that is exactly what they become.
        const pins = await AsyncStorage.getItem(LEGACY_PINS_KEY);
        if (!pins) return;
        const parsed: unknown = JSON.parse(pins);
        if (!Array.isArray(parsed)) return;
        const migrated = parsed.filter((k): k is string => typeof k === "string");
        if (!migrated.length) return;
        if (live) setOrder(migrated);
        await AsyncStorage.setItem(KEY, JSON.stringify(migrated));
      } catch {
        // unreadable storage just means an unarranged board, never a crash
      } finally {
        if (live) setLoaded(true);
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  const save = useCallback((next: readonly string[]) => {
    setOrder(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  return { order, isLoaded, save };
}
