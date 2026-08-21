// The desktop app's own furniture, translated to a phone.
//
// These components exist to make the phone READ as Pipeline-the-desktop-app:
// the brand header with its live sync chip, the six stat tiles, the top-lit
// card surface, the 48px role row. Measurements come straight from
// index.html's stylesheet (noted per component) rather than being re-invented,
// because "resembles the desktop" is the requirement — not "is inspired by".
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import type { Board, Status } from "@pipeline/contracts";
import { LogoMark } from "./logo";
import { Avatar, StatusDot, useReduceMotion } from "./components";
// the tile list itself is pure (and unit-tested) — this file only dresses it
import { statTiles } from "../lib/board";
import { accent, color, radius, space, statusColor } from "./theme";

/* ---------------------------------------------------------------------------
   BRAND HEADER — desktop `header.top`: 42px logo, 19px/700 title with a -0.2
   letter-spacing, 12.5px dim tagline, and the sync "chip" (pill, 1px border,
   glowing 7px dot).
   ------------------------------------------------------------------------- */
export function BrandHeader({
  chipLabel,
  onChipPress,
  logoSize = 38,
}: {
  /** The sync chip. Omitted on signed-out screens — there's no board to sync. */
  chipLabel?: string;
  onChipPress?: () => void;
  logoSize?: number;
}) {
  return (
    <View style={styles.brandRow}>
      <View style={styles.logoShadow}>
        <LogoMark size={logoSize} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.brandTitle}>Pipeline</Text>
        {/* the desktop's own shorter phrasing (its window title) — the full
            "straight from your inbox" line doesn't fit beside the sync chip */}
        <Text style={styles.brandTagline} numberOfLines={1}>
          Job applications from your inbox
        </Text>
      </View>
      {chipLabel !== undefined ? (
        <Pressable
          onPress={onChipPress}
          disabled={!onChipPress}
          accessibilityRole={onChipPress ? "button" : undefined}
          accessibilityLabel={`Source: ${chipLabel}`}
          hitSlop={8}
          style={({ pressed }) => [styles.chip, pressed && { borderColor: color.blue }]}
        >
          {/* the desktop's glow is a CSS box-shadow; RN's shadow* props are
              iOS-only, so the halo is drawn as a translucent ring that renders
              on both platforms */}
          <View style={styles.chipHalo}>
            <View style={styles.chipDot} />
          </View>
          <Text style={styles.chipText} numberOfLines={1}>
            {chipLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ---------------------------------------------------------------------------
   STATUS CHIP — desktop `.pill`: a status-tinted pill, used wherever a stage is
   offered as a choice (the review island, the add-position form). One component
   because three near-identical hand-rolled copies had already drifted apart in
   dot size, label weight and tint — and two of them were under the 44pt minimum.
   ------------------------------------------------------------------------- */
export function StatusChip({
  status,
  label,
  selected,
  onPress,
  disabled,
  accessibilityLabel,
}: {
  status: Status;
  label: string;
  /** Some chips pick from a set (add-position); others are one-shot actions
   *  (the review island). Only the former have a chosen one to mark. */
  selected?: boolean;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={selected === undefined ? { disabled: disabled === true } : { selected, disabled: disabled === true }}
      style={({ pressed }) => [
        styles.statusChip,
        {
          borderColor: selected ? statusColor[status] : `${statusColor[status]}4d`,
          backgroundColor: `${statusColor[status]}${selected ? "33" : "1f"}`,
        },
        pressed && { opacity: 0.7 },
        disabled && { opacity: 0.5 },
      ]}
    >
      <StatusDot status={status} size={8} />
      <Text style={[styles.statusChipText, { color: statusColor[status] }]}>{label}</Text>
    </Pressable>
  );
}

/* ---------------------------------------------------------------------------
   STAT TILES — desktop `.stats`: six tiles, big status-coloured number
   (27px/760, -0.5 tracking) over a dot+label line; the active one takes a blue
   border and glow. The desktop drops to 2 columns under 760px; a phone gets 3,
   so all six stay visible without pushing the board off-screen.
   ------------------------------------------------------------------------- */
const STAT_GAP = space.sm;
/** Below this the third column can't hold "Cancelled" — the desktop makes the
 *  same call at its own breakpoints (6 → 3 columns ≤980px → 2 ≤760px). */
const STAT_MIN_TILE = 104;

export function StatGrid({
  counts,
  active,
  onPick,
}: {
  counts: Board["counts"];
  active: Status | null;
  onPick: (status: Status | null) => void;
}) {
  // Column count is measured, not inferred from flex. A percentage width is
  // ignored once flexBasis is set, and a minWidth+flexGrow row will happily fit
  // four tiles on a large phone and two on a small one — neither is the
  // desktop's grid. Measuring gives exactly the intended columns everywhere.
  const [width, setWidth] = useState(0);
  const cols = width && width < STAT_MIN_TILE * 3 + STAT_GAP * 2 ? 2 : 3;
  const tileWidth = width ? (width - STAT_GAP * (cols - 1)) / cols : undefined;
  return (
    <View style={styles.statGrid} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {statTiles(counts).map((t) => {
        const isActive = t.key === "all" ? active === null : active === t.key;
        return (
          <Pressable
            key={t.key}
            onPress={() => onPick(t.key === "all" ? null : (t.key as Status))}
            accessibilityRole="button"
            accessibilityLabel={`${t.label}, ${t.n}`}
            accessibilityState={{ selected: isActive }}
            style={({ pressed }) => [
              styles.stat,
              // until the first layout lands, one per row rather than a flash of
              // mis-sized tiles
              tileWidth ? { width: tileWidth } : { width: "100%" },
              isActive && styles.statActive,
              pressed && { opacity: 0.75 },
            ]}
          >
            <Text style={[styles.statN, { color: t.key === "all" ? color.text : statusColor[t.key as Status] }]}>{t.n}</Text>
            <View style={styles.statLabelRow}>
              {t.key !== "all" ? <StatusDot status={t.key as Status} size={7} /> : null}
              <Text style={styles.statLabel} numberOfLines={1}>
                {t.label}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------------------------------------------------------------------------
   CARD — desktop `.card`: 16px radius, hairline border, and the top-lit
   gradient (rgba(255,255,255,.03) → transparent) that gives every surface its
   lift. Pinned cards take the blue-tinted border.
   ------------------------------------------------------------------------- */
export function DesktopCard({ children, pinned, style }: { children: ReactNode; pinned?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.card, pinned && styles.cardPinned, style]}>
      <LinearGradient
        colors={["rgba(255,255,255,0.035)", "rgba(255,255,255,0)"]}
        style={StyleSheet.absoluteFill}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
      />
      {children}
    </View>
  );
}

/** Desktop `.chev` — the disclosure caret on every role row, rotating when open. */
export function Chevron({ open }: { open?: boolean }) {
  return (
    <Text style={[styles.chev, open && { transform: [{ rotate: "90deg" }] }]} accessibilityElementsHidden importantForAccessibility="no">
      ›
    </Text>
  );
}

/** One position inside a company's island — the desktop's `.role` row, given
 *  the island's full width instead of half a card's.
 *
 *  It carries more than the title because the island has the room and because
 *  "why is it at this stage" is the question the row raises: the last thing the
 *  employer said, quoted in the desktop's recessed excerpt, and the interview
 *  date when there is one. Both are omitted when absent rather than padded
 *  around — a row for a position nobody has replied to is simply shorter. */
export function PositionRow({
  role,
  status,
  statusLabel,
  age,
  interview,
  excerpt,
  onPress,
}: {
  role: string;
  status: Status;
  statusLabel: string;
  age: string;
  /** e.g. "Aug 22, 2026 at 14:30" — only when the record actually has one. */
  interview?: string;
  /** The latest message, in the employer's own words. */
  excerpt?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${role}, ${statusLabel}, last activity ${age}. Open its history.`}
      style={({ pressed }) => [styles.positionRow, pressed && { backgroundColor: "rgba(255,255,255,0.035)" }]}
    >
      <View style={styles.positionHead}>
        <View style={[styles.positionDot, { backgroundColor: statusColor[status] }]} />
        <View style={{ flex: 1 }}>
          <Text style={styles.positionTitle} numberOfLines={2}>
            {role}
          </Text>
          <Text style={styles.positionMeta} numberOfLines={1}>
            {statusLabel} · {age}
          </Text>
        </View>
        <Chevron />
      </View>
      {interview ? (
        <Text style={styles.positionWhen} numberOfLines={1}>
          Interview {interview}
        </Text>
      ) : null}
      {excerpt ? (
        // The well is a View and the clamp is on the Text inside it. With the
        // padding and border on the clamped element itself, the box ends up a
        // line taller than the clamp and a third line leaks out, cut in half.
        <View style={styles.positionExcerptBox}>
          <Text style={styles.positionExcerpt} numberOfLines={2}>
            {excerpt}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** Desktop `.seclabel` — the uppercase section rule above pinned cards. */
export function SectionLabel({ children }: { children: ReactNode }) {
  return <Text style={styles.secLabel}>{children}</Text>;
}

/* ---------------------------------------------------------------------------
   INLINE TIMELINE — desktop `.timeline` / `.tl`: the card's signature move.
   Tapping a role opens its history IN PLACE (recessed well, hairline border)
   rather than navigating away: a vertical rail with a status node per event,
   each with a bold label line, the source, and the date.
   ------------------------------------------------------------------------- */
export interface TimelineEvent {
  status: Status;
  occurredAt: string;
  source: string;
  /** Desktop `.ebody` — the sentence under the label, when there is one. */
  body?: string;
}

/** Desktop `.timeline` — the recessed well every railed list sits in. */
export function TimelineWell({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.timeline, style]}>{children}</View>;
}

/** Desktop `.tl` — the indented column with its 2px rail, behind whatever rows
 *  it's given. Every railed list in the app draws it through here so the rail's
 *  position and contrast are defined once. */
export function TimelineRail({ children }: { children: ReactNode }) {
  return (
    <View style={styles.tl}>
      <View style={styles.tlRail} />
      {children}
    </View>
  );
}

/** Desktop `.ev` rows for stage changes. Used by the card's inline timeline AND
 *  the detail screen, so a record's history reads identically whether it's
 *  peeked at or opened. */
export function TimelineRows({
  events,
  formatDate,
  statusLabel,
}: {
  events: TimelineEvent[];
  formatDate: (iso: string) => string;
  statusLabel: Record<Status, string>;
}) {
  return (
    <TimelineRail>
      {events.map((e, i) => (
        <View key={`${e.occurredAt}-${i}`} style={styles.ev}>
          <View style={[styles.evNode, { backgroundColor: statusColor[e.status] }]} />
          <Text style={styles.evSub}>
            {statusLabel[e.status]}
            <Text style={styles.evFrom}> · {e.source === "user" ? "Updated by you" : "From your email"}</Text>
          </Text>
          {e.body ? <Text style={styles.evBody}>{e.body}</Text> : null}
          <Text style={styles.evMeta}>{formatDate(e.occurredAt)}</Text>
        </View>
      ))}
    </TimelineRail>
  );
}

/** Desktop `.ev` for something that isn't a stage change — a message. It has no
 *  status, so its node is neutral; the type scale is the timeline's. */
export function TimelineNote({ title, body, meta }: { title: string; body?: string; meta?: string }) {
  return (
    <View style={styles.ev}>
      <View style={[styles.evNode, styles.evNodeNeutral]} />
      <Text style={styles.evSub} numberOfLines={1}>
        {title}
      </Text>
      {body ? (
        <Text style={styles.evBody} numberOfLines={4}>
          {body}
        </Text>
      ) : null}
      {meta ? <Text style={styles.evMeta}>{meta}</Text> : null}
    </View>
  );
}

/** The way back off a pushed screen.
 *
 *  Expo Router's stack header renders its own back control on native but NOT on
 *  web, where it draws the title alone — so a pushed screen opened in a browser
 *  had no way out at all. This is explicit, so it exists on every platform.
 *
 *  `onPress` must handle the no-history case: a notification tap can deep-link
 *  straight to a detail screen with nothing behind it, and `back()` on an empty
 *  stack does nothing — stranding the user exactly as before. */
export function HeaderBack({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Back"
      hitSlop={12}
      style={({ pressed }) => [styles.headerBack, pressed && { opacity: 0.6 }]}
    >
      <Text style={styles.headerBackGlyph}>‹</Text>
    </Pressable>
  );
}

/** Desktop `.pill` — a status as a LABEL. The stage control (`.pill.statbtn`)
 *  is the same shape wearing a caret; the caret is the affordance, so a pill
 *  without one is deliberately not a button. */
export function StatusBadge({ status, label }: { status: Status; label: string }) {
  return (
    <View style={[styles.badge, { borderColor: `${statusColor[status]}4d`, backgroundColor: `${statusColor[status]}1f` }]}>
      <StatusDot status={status} size={8} />
      <Text style={[styles.badgeText, { color: statusColor[status] }]}>{label}</Text>
    </View>
  );
}

/** Desktop `.rowline` — a label and its value, the shape every extracted fact
 *  takes. Shared by the island and the detail screen so the two can't drift. */
export function FactRow({
  label,
  value,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  value: string;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? "link" : undefined}
      accessibilityLabel={accessibilityLabel ?? `${label}: ${value}`}
      hitSlop={onPress ? 8 : undefined}
      style={({ pressed }) => [styles.factRow, pressed && onPress && { opacity: 0.6 }]}
    >
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={[styles.factValue, onPress && { color: color.blue2 }]} numberOfLines={2}>
        {value}
      </Text>
    </Pressable>
  );
}

/* ---------------------------------------------------------------------------
   ISLAND — desktop `.application-overlay` + `.app-island`: a role's history
   drops from the top of the screen over a dimmed board. 20px radius, a lifted
   gradient surface, a big soft shadow, and the desktop's own entrance —
   `translateY(-12px) scale(.97)` easing out over 420ms with the content
   arriving a beat later.

   This replaced expanding the timeline inside the card. That worked when a card
   was the full width of the phone; once the board became a grid, the well had
   half a phone to live in and the history came out cramped. The island is the
   desktop's answer to exactly that, and it is where the desktop puts a record's
   detail anyway.
   ------------------------------------------------------------------------- */
export function RoleIsland({
  visible,
  company,
  domain,
  role,
  status,
  statusLabel,
  footer,
  onClose,
  onBack,
  onOpenDetail,
  children,
}: {
  visible: boolean;
  company: string;
  domain?: string | null;
  /** The line under the company — one role's title, or "3 positions". */
  role: string;
  /** Omitted for a company, which has no single stage of its own. */
  status?: Status;
  statusLabel?: string;
  /** The desktop's `.detail-actions` line — first seen, last activity. */
  footer?: string;
  onClose: () => void;
  /** Present when this island was opened from another one — the way back up. */
  onBack?: () => void;
  /** Omitted when there is nothing deeper to open (a company has no page). */
  onOpenDetail?: () => void;
  children: ReactNode;
}) {
  const reduce = useReduceMotion();
  const insets = useSafeAreaInsets();
  const { height: screenH } = useWindowDimensions();
  const enter = useRef(new Animated.Value(0)).current;
  // The desktop caps its island at `min(510px, 100vh - 142px)`. On a phone the
  // same idea, in phone proportions: take most of the screen, leaving enough
  // board visible above and below to show it IS an overlay.
  // The desktop caps its island at `min(510px, 100vh - 142px)` because it sits
  // on a wide window with room around it; a phone has no "around it", so the
  // ceiling here is nearly the whole screen.
  //
  // There is deliberately NO floor. A floor is what produced a panel with a
  // third of itself empty: height reserved that the content could not fill.
  // The rows carry real detail instead, so a record with something to say
  // reaches the ceiling on its own and one with little to say stays small.
  const maxHeight = Math.max(280, screenH - insets.top - insets.bottom - 56);

  useEffect(() => {
    if (!visible) return;
    enter.setValue(reduce ? 1 : 0);
    if (reduce) return;
    Animated.timing(enter, {
      toValue: 1,
      duration: 420,
      // the desktop's own curve: cubic-bezier(.16, 1, .3, 1)
      easing: Easing.bezier(0.16, 1, 0.3, 1),
      useNativeDriver: true,
    }).start();
  }, [visible, reduce, enter]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {/* desktop `.application-overlay`: the board stays visible underneath,
          only dimmed. RN has no cheap backdrop blur, so the scrim carries a
          little more of the separation than the desktop's .30 does. */}
      <Pressable
        style={[styles.islandScrim, { paddingTop: insets.top + 22, paddingBottom: insets.bottom + 18 }]}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Dismiss"
      >
        <Animated.View
          style={[
            styles.island,
            {
              maxHeight,
              opacity: enter,
              transform: [
                { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) },
                { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) },
              ],
            },
          ]}
        >
          {/* swallow taps on the island itself — only the scrim closes */}
          <Pressable onPress={() => {}} style={{ flexShrink: 1 }}>
            {/* desktop `.detail-hero` */}
            <View style={styles.islandHero}>
              {onBack ? (
                <Pressable
                  onPress={onBack}
                  accessibilityRole="button"
                  accessibilityLabel={`Back to ${company}`}
                  hitSlop={10}
                  style={({ pressed }) => [styles.iconBtn, pressed && { borderColor: color.blue }]}
                >
                  <Text style={styles.iconBtnGlyph}>‹</Text>
                </Pressable>
              ) : null}
              <Avatar company={company} domain={domain} size={44} ring={status} />
              <View style={{ flex: 1 }}>
                <Text style={styles.islandCompany} numberOfLines={1}>
                  {company}
                </Text>
                <Text style={styles.islandRole} numberOfLines={2}>
                  {role}
                </Text>
              </View>
              {/* desktop `.island-close` */}
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close"
                hitSlop={10}
                style={({ pressed }) => [styles.iconBtn, pressed && { borderColor: color.blue }]}
              >
                <Text style={styles.iconBtnGlyph}>✕</Text>
              </Pressable>
            </View>
            {status || footer ? (
              <View style={styles.islandMeta}>
                {status && statusLabel ? <StatusBadge status={status} label={statusLabel} /> : null}
                {footer ? (
                  <Text style={styles.islandFooter} numberOfLines={2}>
                    {footer}
                  </Text>
                ) : null}
              </View>
            ) : null}
            {/* desktop `.app-island-body` — scrolls if the history is long */}
            <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={styles.islandBody}>
              {children}
            </ScrollView>
            {/* Pinned to the bottom rather than trailing the content: the panel
                is taller than most records need, and a link floating in the
                middle of the leftover space reads as unfinished. Down here the
                height looks deliberate and the tap lands under the thumb. */}
            {onOpenDetail ? (
              <Pressable
                onPress={onOpenDetail}
                accessibilityRole="button"
                accessibilityLabel="Open full details"
                style={({ pressed }) => [styles.islandFoot, pressed && { opacity: 0.7 }]}
              >
                <Text style={styles.tlOpen}>Open full details ›</Text>
              </Pressable>
            ) : null}
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

/* ---------------------------------------------------------------------------
   REVIEW ISLAND — desktop `.review-*`: the "needs review" dialog. Its shape is
   deliberate and worth keeping: metadata tags, then the subject at 20px, the
   sender, the quoted excerpt in a recessed well, the classifier's reason with
   an info glyph, then two equal-weight actions and a learning footnote.
   ------------------------------------------------------------------------- */

/** Desktop `.review-tag` — uppercase 10.5px/800 metadata pill. */
export function ReviewTag({ children }: { children: ReactNode }) {
  return <Text style={styles.reviewTag}>{children}</Text>;
}

/** Desktop `.review-head` — title over a one-line count, above a hairline. */
export function ReviewHead({ title, sub }: { title: string; sub: string }) {
  return (
    <View style={styles.reviewHead}>
      <Text style={styles.reviewTitle}>{title}</Text>
      <Text style={styles.reviewSub}>{sub}</Text>
    </View>
  );
}

/** Desktop `.review-excerpt` — the quoted message, recessed and easy on the eye. */
export function Excerpt({ children }: { children: ReactNode }) {
  return <Text style={styles.excerpt}>{children}</Text>;
}

/** Desktop `.review-reason` — the classifier's own words, behind an info glyph. */
export function ReasonRow({ children }: { children: ReactNode }) {
  return (
    <View style={styles.reasonRow}>
      <Text style={styles.reasonGlyph} accessibilityElementsHidden importantForAccessibility="no">
        ⓘ
      </Text>
      <Text style={styles.reasonText}>{children}</Text>
    </View>
  );
}

/** Desktop `.review-learned` — the footnote under a hairline rule. */
export function FootNote({ children }: { children: ReactNode }) {
  return <Text style={styles.footNote}>{children}</Text>;
}

/** Desktop `.acct-row` — a connected mailbox / provider line: name, kind, action. */
export function AcctRow({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.acctRow, style]}>{children}</View>;
}

/* ---------------------------------------------------------------------------
   MODAL CHROME — desktop `.modal`: an elevated 18px-radius surface that opens
   with an 18px heading and a 13.5px dim line saying what it's for, and closes
   with an `.actions` row of two equal-width buttons. Every "do a thing" surface
   in the desktop app is built this way; the phone's were generic panels.
   ------------------------------------------------------------------------- */

/** Desktop `.modal h2` + `.modal p` — the heading pair every modal opens with. */
export function ModalHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.modalTitle}>{title}</Text>
      {children ? <Text style={styles.modalSub}>{children}</Text> : null}
    </View>
  );
}

/** Desktop `.modal .actions` — equal-width buttons, cancel first. */
export function ModalActions({ children }: { children: ReactNode }) {
  return <View style={styles.modalActions}>{children}</View>;
}

/** Desktop `.cmsg` — the inline status line a modal speaks through. This is the
 *  desktop's whole feedback mechanism: no toasts, just a line under the form
 *  that turns red on failure and green on success. It reserves its own height so
 *  appearing never shifts the buttons under the user's thumb. */
export function StatusLine({ kind, children }: { kind: "error" | "ok" | "busy" | "idle"; children?: ReactNode }) {
  return (
    <Text
      style={[
        styles.cmsg,
        kind === "error" && styles.cmsgErr,
        kind === "ok" && styles.cmsgOk,
        kind === "busy" && styles.cmsgBusy,
      ]}
      accessibilityLiveRegion={kind === "idle" ? "none" : "polite"}
      accessibilityRole={kind === "error" ? "alert" : undefined}
    >
      {children ?? " "}
    </Text>
  );
}

/** Desktop `.provbtn` — a mailbox provider offered for connection: icon tile,
 *  name over a subline, and an optional tag pill on the right. */
export function ProviderRow({
  icon,
  name,
  hint,
  tag,
  onPress,
  disabled,
}: {
  icon: string;
  name: string;
  hint: string;
  tag?: string;
  onPress?: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || !onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${name}. ${hint}${tag ? `. ${tag}` : ""}`}
      accessibilityState={{ disabled: disabled === true }}
      style={({ pressed }) => [
        styles.provRow,
        pressed && { borderColor: color.blue, backgroundColor: "rgba(47,129,247,0.09)" },
        disabled && { opacity: 0.55 },
      ]}
    >
      <View style={styles.provIcon}>
        {/* decorative furniture in a fixed 34pt tile, as on the desktop — it
            must not grow past its own box at large Dynamic Type */}
        <Text style={{ fontSize: 15 }} allowFontScaling={false}>
          {icon}
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.provName}>{name}</Text>
        <Text style={styles.provHint}>{hint}</Text>
      </View>
      {tag ? <Text style={styles.provTag}>{tag}</Text> : null}
    </Pressable>
  );
}

/* ---------------------------------------------------------------------------
   FIELDS — desktop `.field` and `.search`: panel-coloured input on a hairline
   border, and a focus state that both recolours the border and lays a soft blue
   ring around it. That focus ring is the desktop's most-repeated affordance;
   without it typing on the phone feels like a different product.
   ------------------------------------------------------------------------- */

/** Desktop `.field` — uppercase 11px/800 label over a 13.5px input. */
export function Field({
  label,
  style,
  ...props
}: TextInputProps & { label?: string; style?: StyleProp<TextStyle> }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 5 }}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={color.textFaint}
        accessibilityLabel={props.accessibilityLabel ?? label}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[styles.fieldInput, focused && styles.fieldFocus, style]}
      />
    </View>
  );
}

/** Desktop `.search` — 11px radius, a leading magnifier, and the same blue ring. */
export function SearchField({
  value,
  onChangeText,
  placeholder,
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View>
      <Text style={styles.searchGlyph} accessibilityElementsHidden importantForAccessibility="no">
        ⌕
      </Text>
      <TextInput
        style={[styles.searchInput, focused && styles.fieldFocus]}
        placeholder={placeholder}
        placeholderTextColor={color.textFaint}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoCapitalize="none"
        accessibilityLabel={placeholder}
      />
      {value ? (
        <Pressable
          onPress={() => onChangeText("")}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          hitSlop={10}
          style={styles.searchClear}
        >
          <Text style={{ color: color.textDim, fontSize: 16 }}>✕</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  brandRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  logoShadow: {
    borderRadius: 11,
    shadowColor: color.blue,
    shadowOpacity: 0.4,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  brandTitle: { color: color.text, fontSize: 19, fontWeight: "700", letterSpacing: -0.2 },
  brandTagline: { color: color.textDim, fontSize: 12.5, marginTop: 1 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border2,
    backgroundColor: "rgba(255,255,255,0.03)",
    maxWidth: 118,
  },
  chipHalo: {
    width: 13,
    height: 13,
    borderRadius: 6.5,
    backgroundColor: "rgba(79,156,255,0.28)",
    alignItems: "center",
    justifyContent: "center",
  },
  chipDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: color.blue2 },
  chipText: { color: color.textDim, fontSize: 12.5, fontWeight: "600", flexShrink: 1 },

  // desktop .pill, at a size a thumb can actually hit
  statusChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    minHeight: 44,
  },
  statusChipText: { fontSize: 11.5, fontWeight: "700" },

  statGrid: { flexDirection: "row", flexWrap: "wrap", gap: STAT_GAP },
  stat: {
    // width comes from the measured column count (see StatGrid)
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: "rgba(255,255,255,0.035)",
  },
  statActive: {
    borderColor: color.blue,
    shadowColor: color.blue,
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  statN: { fontSize: 25, fontWeight: "800", letterSpacing: -0.5, lineHeight: 27 },
  statLabelRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 7 },
  statLabel: { color: color.textDim, fontSize: 12, fontWeight: "600", flexShrink: 1 },

  card: {
    borderWidth: 1,
    // The desktop's `.card` uses `--border` and reveals `--border-2` on hover.
    // A touchscreen has no hover, and at this size the fainter hairline drops
    // under the 3:1 a component boundary needs — so the phone starts where the
    // desktop's hover ends.
    borderColor: color.border2,
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: "transparent",
  },
  cardPinned: { borderColor: "rgba(47,129,247,0.42)" },

  chev: { color: color.textFaint, fontSize: 18, lineHeight: 20 },
  positionRow: {
    // the desktop's 48px role rhythm as a floor, never a cap
    minHeight: 52,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 11,
    gap: 7,
  },
  positionHead: { flexDirection: "row", alignItems: "center", gap: 11 },
  positionDot: { width: 9, height: 9, borderRadius: 4.5 },
  positionTitle: { color: color.text, fontSize: 14.5, fontWeight: "600" },
  positionMeta: { color: color.textFaint, fontSize: 11.5, marginTop: 2 },
  // aligned under the title, past the dot, so the block reads as one thing
  positionWhen: { color: accent.tag, fontSize: 11.5, fontWeight: "600", marginLeft: 20 },
  // the desktop's `.review-excerpt`, at row scale
  positionExcerptBox: {
    marginLeft: 20,
    backgroundColor: "rgba(255,255,255,0.03)",
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
    overflow: "hidden",
  },
  positionExcerpt: { color: color.textDim, fontSize: 12, lineHeight: 17 },

  secLabel: {
    color: color.textDim,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
    paddingHorizontal: 2,
    paddingTop: 6,
  },

  // desktop .timeline: recessed well, hairline border, 10px radius
  timeline: {
    backgroundColor: "rgba(0,0,0,0.18)",
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginHorizontal: 9,
    marginTop: 2,
    marginBottom: 8,
    gap: 4,
  },
  tlLoading: { color: color.textFaint, fontSize: 12, paddingVertical: 6 },
  tl: { paddingLeft: 20 },
  // the rail reads as structure, so it needs the 3:1 non-text contrast the
  // desktop gets for free from a bigger, brighter screen
  tlRail: { position: "absolute", left: 5, top: 10, bottom: 10, width: 2, backgroundColor: "rgba(255,255,255,0.22)" },
  ev: { paddingVertical: 7 },
  evNode: { position: "absolute", left: -19, top: 11, width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: color.bg },
  // a message has no stage, so its node carries no status colour
  evNodeNeutral: { backgroundColor: color.textFaint },
  evSub: { color: color.text, fontSize: 13, fontWeight: "600" },
  evFrom: { color: color.textDim, fontSize: 13, fontWeight: "500" },
  // desktop .ebody: 12px dim at 1.45
  evBody: { color: color.textDim, fontSize: 12, lineHeight: 17, marginTop: 2 },
  evMeta: { color: color.textFaint, fontSize: 11, marginTop: 3 },
  // 12px text + 16px padding = 44pt, the iOS minimum; hitSlop takes Android's 48
  tlOpenHit: { minHeight: 44, justifyContent: "center" },
  tlOpen: { color: color.blue2, fontSize: 12, fontWeight: "700" },

  // desktop .review-head: 18px title, 12px dim line, hairline under
  reviewHead: { borderBottomWidth: 1, borderBottomColor: color.border, paddingBottom: space.md, gap: 3 },
  reviewTitle: { color: color.text, fontSize: 18, fontWeight: "700", lineHeight: 22 },
  reviewSub: { color: color.textDim, fontSize: 12 },
  // desktop .review-tag: 4/8 padding, pill, uppercase 10.5/800
  reviewTag: {
    color: color.textDim,
    fontSize: 10.5,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 0.4,
    borderWidth: 1,
    borderColor: color.border2,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 4,
    overflow: "hidden",
  },
  // desktop .review-excerpt: recessed well, 13px/1.55, slightly cooler than body
  excerpt: {
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.18)",
    color: "#cbd4e1",
    fontSize: 13,
    lineHeight: 20,
    paddingHorizontal: 15,
    paddingVertical: 14,
  },
  reasonRow: { flexDirection: "row", gap: 9, alignItems: "flex-start" },
  reasonGlyph: { color: color.blue2, fontSize: 14, lineHeight: 19 },
  reasonText: { flex: 1, color: color.textDim, fontSize: 12.5, lineHeight: 19 },
  footNote: {
    color: color.textFaint,
    fontSize: 11.5,
    lineHeight: 17,
    borderTopWidth: 1,
    borderTopColor: color.border,
    paddingTop: 14,
  },
  // no negative margin: the header gives it almost no left inset to begin
  // with, and pulling left clipped the glyph off the edge of the screen
  headerBack: { minWidth: 44, minHeight: 44, justifyContent: "center", paddingLeft: 4, paddingRight: 8 },
  headerBackGlyph: { color: color.blue2, fontSize: 28, lineHeight: 32, fontWeight: "500" },

  // desktop .pill, as a label rather than a control (no caret)
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  badgeText: { fontSize: 11.5, fontWeight: "700" },

  // desktop .application-overlay: dims the board, anchors the island to the top
  islandScrim: { flex: 1, backgroundColor: "rgba(3,5,9,0.6)", paddingHorizontal: 14, justifyContent: "flex-start" },
  // desktop .rowline
  factRow: { flexDirection: "row", gap: 12, paddingVertical: 5 },
  factLabel: { color: color.textFaint, fontSize: 11.5, width: 84, paddingTop: 1 },
  factValue: { flex: 1, color: color.textDim, fontSize: 12.5, lineHeight: 17 },
  // desktop .app-island: 20px radius, lifted surface, deep shadow
  island: {
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
    borderRadius: 20,
    backgroundColor: color.elev,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.58,
    shadowRadius: 40,
    shadowOffset: { width: 0, height: 24 },
    elevation: 16,
  },
  // desktop .detail-hero: 18px padding, avatar + title block + close
  islandHero: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingTop: 18 },
  // desktop .detail-titleline h2 at 23px; a phone takes 20 so a long name fits
  islandCompany: { color: color.text, fontSize: 20, fontWeight: "700", letterSpacing: -0.35, lineHeight: 24 },
  // desktop .detail-role: 13.5px / 650 dim
  islandRole: { color: color.textDim, fontSize: 13.5, fontWeight: "600", marginTop: 4, lineHeight: 18 },
  islandMeta: { paddingHorizontal: 18, paddingTop: 12, gap: 7 },
  islandFooter: { color: color.textFaint, fontSize: 11.5, lineHeight: 16 },
  islandBody: { paddingHorizontal: 18, paddingBottom: 14, paddingTop: 12 },
  islandFoot: {
    borderTopWidth: 1,
    borderTopColor: color.border,
    paddingHorizontal: 18,
    // the 44pt minimum, with the bottom of the panel under it
    minHeight: 48,
    justifyContent: "center",
  },
  // desktop .iconbtn: 32px square, 10px radius
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: "rgba(255,255,255,0.025)",
    alignItems: "center",
    justifyContent: "center",
  },
  iconBtnGlyph: { color: color.textDim, fontSize: 14, lineHeight: 16 },

  // desktop .modal h2 / .modal p
  modalTitle: { color: color.text, fontSize: 18, fontWeight: "700", lineHeight: 23 },
  modalSub: { color: color.textDim, fontSize: 13.5, lineHeight: 19 },
  // desktop .modal .actions: two equal-width buttons, 9px apart
  modalActions: { flexDirection: "row", gap: 9 },
  // desktop .cmsg: 12px, holds its line so nothing jumps when it fills
  cmsg: { fontSize: 12, lineHeight: 17, minHeight: 17, color: "transparent" },
  cmsgErr: { color: accent.err },
  cmsgOk: { color: accent.ok },
  cmsgBusy: { color: color.textDim },

  // desktop .provbtn: 12px padding, 12px radius, faintly lit
  provRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.02)",
  },
  provIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  provName: { color: color.text, fontSize: 13.5, fontWeight: "700" },
  provHint: { color: color.textFaint, fontSize: 11.5, marginTop: 1 },
  provTag: {
    color: accent.tag,
    fontSize: 10.5,
    fontWeight: "700",
    backgroundColor: accent.tagBg,
    borderWidth: 1,
    borderColor: accent.tagBorder,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: "hidden",
  },

  // desktop .field: 11px/800 uppercase label, panel-coloured 13.5px input
  fieldLabel: { color: color.textDim, fontSize: 11, fontWeight: "800", letterSpacing: 0.55, textTransform: "uppercase" },
  fieldInput: {
    backgroundColor: color.panel,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: 9,
    paddingHorizontal: 11,
    // a phone needs a 44pt target where the desktop needs 9px of padding
    paddingVertical: 12,
    color: color.text,
    fontSize: 13.5,
  },
  // Desktop's focus state is a blue border inside a soft blue ring. The border
  // is the signal that renders everywhere; the ring is an iOS-only enhancement
  // (RN's shadow* props don't reach Android, and elevation can't tint), so the
  // field is never relying on it to look focused.
  fieldFocus: {
    borderColor: color.blue,
    shadowColor: color.blue,
    shadowOpacity: 0.45,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
    elevation: 2,
  },
  // desktop .search: 11px radius, 14px text, room for the leading glyph
  searchInput: {
    backgroundColor: color.panel,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: 11,
    paddingLeft: 36,
    paddingRight: 38,
    paddingVertical: 12,
    color: color.text,
    fontSize: 14,
  },
  searchGlyph: { position: "absolute", left: 12, top: 0, bottom: 0, color: color.textFaint, fontSize: 17, lineHeight: 46 },
  searchClear: { position: "absolute", right: 10, top: 0, bottom: 0, justifyContent: "center" },

  // desktop .acct-row: 9/11 padding, 10px radius, hairline border
  acctRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: 10,
  },
});
