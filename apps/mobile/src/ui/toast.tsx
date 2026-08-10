// A one-message toast, kept deliberately rare.
//
// The desktop has no toast at all — it speaks through `.cmsg`, an inline line
// inside the modal that turns red on failure and green on success. That's the
// better pattern and it's now used everywhere the phone can: the add-position
// modal, sign-in, sign-up, password reset, connect-a-mailbox, export, delete.
//
// It can't cover one case. A phone modal *dismisses* on success and returns you
// to the board, so a line inside it has nobody left to read it. That's what this
// is for, and only that — so it wears the desktop's `.cmsg` colours on the
// `.modal` surface, and says the same kind of thing.
//
// Imperative `toast()` from anywhere; the single Host lives in the root layout.
// Auto-dismisses; never stacks (a second message replaces the first — this is a
// whisper channel, not a log).
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, Text, View } from "react-native";
import { accent, color, space } from "./theme";

type Kind = "success" | "error";
let emit: (msg: string, kind: Kind) => void = () => {};

export function toast(message: string, kind: Kind = "success"): void {
  // iOS VoiceOver ignores live regions (Android/web prop) — announce directly,
  // since for some actions the toast is the only confirmation there is.
  if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(message);
  emit(message, kind);
}

export function ToastHost() {
  const [current, setCurrent] = useState<{ msg: string; kind: Kind; key: number } | null>(null);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    emit = (msg, kind) => setCurrent({ msg, kind, key: Date.now() });
    return () => {
      emit = () => {};
    };
  }, []);

  useEffect(() => {
    if (!current) return;
    const mine = current.key; // a stale fade-out must never erase a newer toast
    progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    const t = setTimeout(() => {
      Animated.timing(progress, { toValue: 0, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(
        ({ finished }) => finished && setCurrent((c) => (c?.key === mine ? null : c)),
      );
    }, 2400);
    return () => clearTimeout(t);
  }, [current, progress]);

  if (!current) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 96, alignItems: "center" }}>
      <Animated.View
        accessibilityLiveRegion="polite"
        style={{
          opacity: progress,
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
          // desktop `.modal`: elevated surface, border-2, 18px radius
          backgroundColor: color.elev,
          borderColor: color.border2,
          borderWidth: 1,
          borderRadius: 18,
          paddingHorizontal: space.lg,
          paddingVertical: space.md,
          maxWidth: "86%",
          shadowColor: "#000",
          shadowOpacity: 0.45,
          shadowRadius: 20,
          shadowOffset: { width: 0, height: 10 },
          elevation: 8,
        }}
      >
        {/* desktop `.cmsg.ok` / `.cmsg.err` — the same two colours it uses */}
        <Text style={{ fontSize: 13.5, lineHeight: 19, color: current.kind === "error" ? accent.err : accent.ok }}>
          {current.msg}
        </Text>
      </Animated.View>
    </View>
  );
}
