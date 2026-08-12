// The mobile design system: a handful of primitives that speak the desktop
// app's dark language (tokens only — no ad-hoc colors). Deliberately no UI
// library, matching the repo's ethos across desktop and web.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import type { Status } from "@pipeline/contracts";
import { LogoMark } from "./logo";
import { color, panel, radius, space, statusColor, text } from "./theme";
import { hueFor, monogram } from "../lib/format";
import Svg, { Circle as SvgCircle, Path as SvgPath, Rect as SvgRect } from "react-native-svg";
import { EMBLEM_VIEWBOX, demoEmblem, emblemUri, markLogoMissing, normalizeDomain } from "../lib/emblem";
import { DEMO } from "../auth/mode";
import { API_URL } from "../api/client";

/** The app's ground: near-black with the desktop's blue radial glow bleeding
 *  down from the top. `safeTop` is for screens that own their whole surface
 *  (the board, which draws its own brand header instead of a title bar). */
export function Screen({ children, style, safeTop }: { children: ReactNode; style?: StyleProp<ViewStyle>; safeTop?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, safeTop && { paddingTop: insets.top }, style]}>
      <LinearGradient
        colors={["rgba(47,129,247,0.16)", "rgba(47,129,247,0.04)", "transparent"]}
        style={StyleSheet.absoluteFill}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 0.45 }}
      />
      {children}
    </View>
  );
}

export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.panel, style]}>{children}</View>;
}

export function StatusDot({ status, size = 8 }: { status: Status; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: statusColor[status] }} />;
}

/** The company's emblem: its real logo when we can get one, and the lettered
 *  tile (deterministic hue, desktop's hueFor) when we can't — which is most of
 *  the time for small employers, so the monogram is a first-class result and
 *  not an error state.
 *
 *  The logo is drawn OVER the monogram and only revealed once it has actually
 *  decoded, so a slow or missing emblem never blinks an empty square. Real
 *  logos arrive dark-on-transparent far more often than not, hence the light
 *  tile behind them; the monogram keeps the dark tile it always had.
 *
 *  With a `ring` status it wears the desktop's headline-status halo — the 2px
 *  ring inset -3px from the tile (index.html `.avatar .ring`). */
export function Avatar({
  company,
  domain,
  size = 40,
  ring,
}: {
  company: string;
  domain?: string | null;
  size?: number;
  ring?: Status;
}) {
  const h = hueFor(company);
  const uri = DEMO ? null : emblemUri(domain, API_URL);
  // the demo has no server to fetch from, so it draws its own stand-in mark
  const stand = DEMO ? demoEmblem(normalizeDomain(domain) ?? company) : null;
  const [shown, setShown] = useState(false);
  const [dead, setDead] = useState(false);
  return (
    <View style={{ width: size, height: size }}>
      {ring ? (
        <View
          style={{
            position: "absolute",
            top: -3,
            left: -3,
            right: -3,
            bottom: -3,
            borderRadius: radius.sm + 3,
            borderWidth: 2,
            borderColor: `${statusColor[ring]}66`,
          }}
        />
      ) : null}
      <View
        style={{
          width: size,
          height: size,
          borderRadius: radius.sm,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: `hsla(${h}, 45%, 28%, 0.55)`,
          borderWidth: 1,
          borderColor: `hsla(${h}, 60%, 55%, 0.35)`,
        }}
      >
        <Text style={{ color: color.text, fontWeight: "800", fontSize: size * 0.4 }}>{monogram(company)}</Text>
      </View>
      {stand ? (
        <View
          style={{
            position: "absolute",
            width: size,
            height: size,
            borderRadius: radius.sm,
            overflow: "hidden",
            padding: Math.round(size * 0.12),
            backgroundColor: "rgba(255,255,255,0.94)",
          }}
        >
          <Svg width="100%" height="100%" viewBox={`0 0 ${EMBLEM_VIEWBOX} ${EMBLEM_VIEWBOX}`}>
            {stand.parts.map((p, i) =>
              p.kind === "circle" ? (
                <SvgCircle key={i} cx={p.cx} cy={p.cy} r={p.r} fill={stand.colors[p.tone]} />
              ) : p.kind === "rect" ? (
                <SvgRect key={i} x={p.x} y={p.y} width={p.w} height={p.h} rx={p.rx} fill={stand.colors[p.tone]} />
              ) : (
                <SvgPath key={i} d={p.d} fill={stand.colors[p.tone]} />
              ),
            )}
          </Svg>
        </View>
      ) : uri && !dead ? (
        <View
          style={{
            position: "absolute",
            width: size,
            height: size,
            borderRadius: radius.sm,
            overflow: "hidden",
            padding: Math.round(size * 0.12),
            backgroundColor: "rgba(255,255,255,0.94)",
            // held invisible until the bytes decode, so the monogram underneath
            // is what's on screen in the meantime
            opacity: shown ? 1 : 0,
          }}
        >
          <Image
            source={{ uri }}
            style={{ width: "100%", height: "100%" }}
            resizeMode="contain"
            accessible={false}
            onLoad={() => setShown(true)}
            onError={() => {
              // remembered app-wide: every other card for this company stops
              // asking too
              markLogoMissing(domain);
              setDead(true);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

/** Desktop `.btn`: 11px radius, 13.5px/650 label, and — for the primary kind —
 *  the top-lit blue gradient with its glow. `.btn.secondary` is the ghost;
 *  `.btn.reject-review` is the danger. */
export function Button({
  title,
  onPress,
  kind = "primary",
  disabled,
  style,
}: {
  title: string;
  onPress: () => void;
  kind?: "primary" | "ghost" | "danger";
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: disabled === true }}
      style={({ pressed }) => [
        styles.button,
        kind === "primary" ? styles.buttonPrimary : kind === "danger" ? styles.buttonDanger : styles.buttonGhost,
        (pressed || disabled) && { opacity: 0.6 },
        style,
      ]}
    >
      {kind === "primary" ? (
        <LinearGradient
          colors={["#3b8bff", color.blue]}
          style={[StyleSheet.absoluteFill, { borderRadius: radius.md }]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
        />
      ) : null}
      <Text
        style={[
          styles.buttonText,
          kind === "primary" && { color: color.white },
          kind === "danger" && { color: "#ffd2d8" },
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

export function Centered({ children }: { children: ReactNode }) {
  return <View style={styles.centered}>{children}</View>;
}

/** OS "reduce motion" preference — every animation in the app respects it. */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => live && setReduce(v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/** Content entrance: a short fade-and-rise. Under reduce-motion it renders
 *  statically — motion is a garnish here, never information. */
export function FadeIn({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const reduce = useReduceMotion();
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 260,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [progress, delay]);
  if (reduce) return <View style={style}>{children}</View>;
  return (
    <Animated.View
      style={[
        style,
        { opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Loading placeholder that holds the layout's shape (no spinner jump-cuts).
 *  Pulses gently; static under reduce-motion. */
export function Skeleton({ width, height = 14, radiusSize = 7, style }: { width: number | `${number}%`; height?: number; radiusSize?: number; style?: StyleProp<ViewStyle> }) {
  const reduce = useReduceMotion();
  const pulse = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduce]);
  return (
    <Animated.View
      style={[{ width, height, borderRadius: radiusSize, backgroundColor: color.elev, opacity: reduce ? 0.6 : pulse }, style]}
    />
  );
}

/** The board's shape while it loads — and it has to BE the board's shape, or the
 *  screen jumps the moment data lands. That means the brand row, the six stat
 *  tiles in two rows of three, the search field, then cards whose role rows sit
 *  in their own bordered well. Kept in step with `(tabs)/index.tsx` by hand;
 *  there is no way to derive it. */
export function BoardSkeleton() {
  return (
    <View style={{ padding: space.lg, gap: space.md }}>
      {/* brand row: 38px mark, wordmark over tagline, sync chip */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <Skeleton width={38} height={38} radiusSize={11} />
        <View style={{ gap: 6, flex: 1 }}>
          <Skeleton width="42%" height={16} />
          <Skeleton width="66%" height={11} />
        </View>
        <Skeleton width={92} height={30} radiusSize={15} />
      </View>
      {/* six stat tiles, three per row */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} width="31.5%" height={70} radiusSize={14} />
        ))}
      </View>
      <Skeleton width="100%" height={46} radiusSize={11} />
      {/* company cards, two per row — the emblem above the name, as the real
          compact card stacks them. A skeleton's whole job is to hold the shape
          the board is about to take, so this has to be kept in step by hand. */}
      {[0, 1, 2].map((row) => (
        <View key={row} style={{ flexDirection: "row", gap: 12 }}>
          {[0, 1].map((col) => (
            <View
              key={col}
              style={{
                flex: 1,
                borderWidth: 1,
                borderColor: color.border2,
                borderRadius: radius.md,
                paddingHorizontal: 13,
                paddingTop: 13,
                paddingBottom: 13,
                gap: 9,
              }}
            >
              <Skeleton width={36} height={36} radiusSize={11} />
              <View style={{ gap: 6 }}>
                <Skeleton width="72%" height={14} />
                <Skeleton width="45%" height={11} />
              </View>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** A list's shape while it loads (alerts, calendar): three row cards. */
export function ListSkeleton() {
  return (
    <View style={{ padding: space.lg, gap: space.md }}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.panel, { flexDirection: "row", alignItems: "center", gap: space.md }]}>
          <Skeleton width={40} height={40} radiusSize={10} />
          <View style={{ gap: 6, flex: 1 }}>
            <Skeleton width="65%" />
            <Skeleton width="40%" height={11} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Cold-start gate: the brand mark breathing, not a bare spinner — the splash
 *  hands off to this seamlessly. Static under reduce-motion. */
export function Booting() {
  const reduce = useReduceMotion();
  const pulse = useRef(new Animated.Value(0.7)).current;
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.7, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduce]);
  return (
    <Centered>
      <Animated.View style={{ opacity: reduce ? 1 : pulse, transform: [{ scale: reduce ? 1 : pulse.interpolate({ inputRange: [0.7, 1], outputRange: [0.97, 1] }) }] }}>
        <LogoMark size={72} />
      </Animated.View>
    </Centered>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Centered>
      <Text style={[text.base, { textAlign: "center", marginBottom: space.md }]}>{message}</Text>
      {onRetry ? <Button title="Try again" onPress={onRetry} kind="ghost" /> : null}
    </Centered>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <Centered>
      <Text style={[text.title, { textAlign: "center" }]}>{title}</Text>
      {hint ? <Text style={[text.dim, { textAlign: "center", marginTop: space.sm }]}>{hint}</Text> : null}
    </Centered>
  );
}

export function Label({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[text.faint, { textTransform: "uppercase", letterSpacing: 1, fontSize: 11 }, style]}>{children}</Text>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  panel: { ...panel, padding: space.lg },
  button: {
    borderRadius: radius.md,
    paddingVertical: space.md,
    paddingHorizontal: space.xl,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    minHeight: 44,
  },
  buttonText: { fontSize: 13.5, fontWeight: "700", color: color.text },
  buttonPrimary: {
    backgroundColor: color.blue,
    shadowColor: color.blue,
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  buttonGhost: { borderWidth: 1, borderColor: color.border2, backgroundColor: "rgba(255,255,255,0.04)" },
  buttonDanger: { borderWidth: 1, borderColor: "rgba(240,85,107,0.32)", backgroundColor: "rgba(240,85,107,0.10)" },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.xxl },
});
