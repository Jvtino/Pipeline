// Your numbers, at a glance: a hand-rolled donut of the board's statuses and
// the handful of figures worth knowing on a phone. Deep analytics stay on the
// web by design (plan §5) — this is the glance version.
//
// Dressed like the rest of the app now: the desktop's top-lit card surface,
// its `.seclabel` section rules, and the stat tile's own typography (big
// tracking-tight number over a dot-and-label line) rather than a second,
// unrelated set of figures.
import { ScrollView, Text, View } from "react-native";
import { Stack } from "expo-router";
import Svg, { Circle } from "react-native-svg";
import { STATUSES, type Board, type Status } from "@pipeline/contracts";
import { useBoard } from "../../src/api/queries";
import { ErrorState, FadeIn, ListSkeleton, Screen, StatusDot } from "../../src/ui/components";
import { DesktopCard, SectionLabel } from "../../src/ui/desktop";
import { color, space, statusColor, statusLabel, text } from "../../src/ui/theme";

const R = 64;
const STROKE = 18;
const CIRC = 2 * Math.PI * R;

function Donut({ counts }: { counts: Board["counts"] }) {
  const total = Math.max(1, counts.total);
  let acc = 0;
  const segments = STATUSES.filter((s) => counts[s] > 0).map((s) => {
    const frac = counts[s] / total;
    const seg = { status: s, offset: acc, frac };
    acc += frac;
    return seg;
  });
  return (
    <View style={{ alignItems: "center", justifyContent: "center" }}>
      <Svg width={(R + STROKE) * 2} height={(R + STROKE) * 2}>
        <Circle cx={R + STROKE} cy={R + STROKE} r={R} stroke={color.elev} strokeWidth={STROKE} fill="none" />
        {segments.map((seg) => (
          <Circle
            key={seg.status}
            cx={R + STROKE}
            cy={R + STROKE}
            r={R}
            stroke={statusColor[seg.status]}
            strokeWidth={STROKE}
            fill="none"
            strokeLinecap="butt"
            strokeDasharray={`${Math.max(1, seg.frac * CIRC - 2)} ${CIRC}`}
            strokeDashoffset={-seg.offset * CIRC}
            transform={`rotate(-90 ${R + STROKE} ${R + STROKE})`}
          />
        ))}
      </Svg>
      <View style={{ position: "absolute", alignItems: "center" }}>
        {/* the desktop's stat number, at hero size */}
        <Text
          numberOfLines={1}
          style={{ color: color.text, fontSize: 34, fontWeight: "800", letterSpacing: -0.8, fontVariant: ["tabular-nums"] }}
        >
          {counts.total}
        </Text>
        <Text style={{ color: color.textDim, fontSize: 12, fontWeight: "600" }}>applications</Text>
      </View>
    </View>
  );
}

export default function StatsScreen() {
  const board = useBoard();

  if (board.isPending && !board.data) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Your numbers" }} />
        <ListSkeleton />
      </Screen>
    );
  }
  const data = board.data;
  if (!data) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Your numbers" }} />
        <ErrorState message="Couldn't load your numbers." onRetry={() => void board.refetch()} />
      </Screen>
    );
  }

  const counts = data.counts;
  const companies = data.groups.length;
  const active = counts.applied + counts.interview;
  const decided = counts.offer + counts.rejected + counts.cancelled;
  const replyRate = counts.total ? Math.round(((counts.interview + counts.offer + counts.rejected) / counts.total) * 100) : 0;

  return (
    <Screen>
      <Stack.Screen options={{ title: "Your numbers" }} />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: space.xxl }}>
        <FadeIn style={{ gap: space.sm }}>
          <SectionLabel>Where everything stands</SectionLabel>
          <DesktopCard>
            <View style={{ alignItems: "center", gap: space.lg, paddingVertical: space.xl, paddingHorizontal: space.lg }}>
              <Donut counts={counts} />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md, justifyContent: "center" }}>
                {STATUSES.filter((s) => counts[s] > 0).map((s: Status) => (
                  <View key={s} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <StatusDot status={s} size={7} />
                    <Text style={{ color: color.textDim, fontSize: 12, fontWeight: "600", fontVariant: ["tabular-nums"] }}>
                      {statusLabel[s]} {counts[s]}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </DesktopCard>
        </FadeIn>

        <FadeIn delay={120} style={{ gap: space.sm }}>
          <SectionLabel>The shape of it</SectionLabel>
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <Tile label="Companies" value={companies} />
            <Tile label="In play" value={active} tint={statusColor.interview} />
            <Tile label="Decided" value={decided} tint={statusColor.offer} />
          </View>
        </FadeIn>

        <FadeIn delay={200} style={{ gap: space.sm }}>
          <SectionLabel>Reply rate</SectionLabel>
          <DesktopCard>
            <View style={{ padding: space.lg, gap: space.sm }}>
              <Text style={{ color: color.text, fontSize: 34, fontWeight: "800", letterSpacing: -0.8, fontVariant: ["tabular-nums"] }}>
                {replyRate}%
              </Text>
              {/* the desktop's own meter: hairline track, blue fill */}
              <View
                style={{ height: 8, borderRadius: 4, backgroundColor: color.elev, borderWidth: 1, borderColor: color.border, overflow: "hidden" }}
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 0, max: 100, now: replyRate }}
                accessibilityLabel={`Reply rate ${replyRate} percent`}
              >
                <View style={{ width: `${replyRate}%`, height: "100%", backgroundColor: color.blue }} />
              </View>
              <Text style={text.faint}>
                Applications that got any reply — an interview, an offer, or a rejection. Silence is the other {100 - replyRate}%.
              </Text>
            </View>
          </DesktopCard>
        </FadeIn>

        <Text style={[text.faint, { textAlign: "center" }]}>Deep analytics — funnels, sources, timing — live on the web app.</Text>
      </ScrollView>
    </Screen>
  );
}

/** The desktop's `.stat`: a tracking-tight number over a 12px/600 label. */
function Tile({ label, value, tint }: { label: string; value: number; tint?: string }) {
  return (
    <DesktopCard style={{ flex: 1, borderRadius: 14 }}>
      <View style={{ paddingHorizontal: 12, paddingVertical: 11 }} accessible accessibilityLabel={`${label}, ${value}`}>
        <Text
          style={{
            color: tint ?? color.text,
            fontSize: 25,
            fontWeight: "800",
            letterSpacing: -0.5,
            lineHeight: 27,
            fontVariant: ["tabular-nums"],
          }}
        >
          {value}
        </Text>
        {/* two lines, not one: at large Dynamic Type "Companies" outgrows a
            third of the screen, and wrapping beats truncating. Flex rows
            stretch to their tallest child, so the three tiles stay level. */}
        <Text style={{ color: color.textDim, fontSize: 12, fontWeight: "600", marginTop: 7 }} numberOfLines={2}>
          {label}
        </Text>
      </View>
    </DesktopCard>
  );
}
