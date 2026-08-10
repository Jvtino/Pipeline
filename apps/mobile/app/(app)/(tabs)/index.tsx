// The board: server-grouped company cards, search, status-chip filtering,
// pull-to-refresh, long-press to pin a company to the top (device-local).
// Offline shows the persisted cache + a banner.
import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import type { CompanyGroup, Status } from "@pipeline/contracts";
import { useBoard, useEvents } from "../../../src/api/queries";
import { AuthError } from "../../../src/api/client";
import { filterBoard, filterByStatus } from "../../../src/lib/board";
import { formatDate, relativeAge } from "../../../src/lib/format";
import { usePins, sortPinnedFirst } from "../../../src/lib/pins";
import { hapticSelect } from "../../../src/ui/feedback";
import { Avatar, BoardSkeleton, Button, EmptyState, ErrorState, FadeIn, Screen, StatusDot } from "../../../src/ui/components";
import { BrandHeader, Chevron, DesktopCard, InlineTimeline, SectionLabel, StatGrid } from "../../../src/ui/desktop";
import { color, radius, space, statusColor, statusLabel, text } from "../../../src/ui/theme";

export default function BoardScreen() {
  const board = useBoard();
  const router = useRouter();
  const { pinned, isLoaded: pinsLoaded, toggle } = usePins();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Status | null>(null);

  const groups = useMemo(
    () => (board.data ? sortPinnedFirst(filterByStatus(filterBoard(board.data.groups, query), status), pinned) : []),
    [board.data, query, status, pinned],
  );

  // Hold for pins too (they hydrate in milliseconds) — otherwise pinned cards
  // visibly leap to the top of an already-painted list on cold start.
  if ((board.isPending && !board.data) || !pinsLoaded) {
    return (
      <Screen>
        <BoardSkeleton />
      </Screen>
    );
  }
  if (board.isError && !board.data) {
    const msg = board.error instanceof AuthError ? "Your session ended — sign in again." : "Couldn't load your board.";
    return (
      <Screen>
        <ErrorState message={msg} onRetry={() => void board.refetch()} />
      </Screen>
    );
  }

  const counts = board.data!.counts;
  const offline = board.isError && !!board.data;

  return (
    <Screen safeTop>
      {offline ? (
        <View style={{ backgroundColor: color.blueDeep, paddingVertical: space.xs, alignItems: "center" }}>
          <Text style={text.faint}>Can't reach the server — showing your last update</Text>
        </View>
      ) : null}
      <FadeIn style={{ paddingHorizontal: space.lg, paddingTop: space.md, gap: space.md }}>
        {/* the desktop's sticky topbar, in phone order: brand → stats → search */}
        <BrandHeader chipLabel={board.data!.source === "demo" ? "Demo data" : board.data!.source} />
        <StatGrid counts={counts} active={status} onPick={setStatus} />
        <View>
          <TextInput
            style={{
              backgroundColor: color.elev,
              borderColor: color.border,
              borderWidth: 1,
              borderRadius: radius.sm,
              paddingHorizontal: space.lg,
              paddingRight: 40,
              paddingVertical: space.sm + 2,
              color: color.text,
              fontSize: 15,
            }}
            placeholder="Search company or role"
            placeholderTextColor={color.textFaint}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
          />
          {query ? (
            <Pressable
              onPress={() => setQuery("")}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              hitSlop={10}
              style={{ position: "absolute", right: 10, top: 0, bottom: 0, justifyContent: "center" }}
            >
              <Text style={[text.dim, { fontSize: 16 }]}>✕</Text>
            </Pressable>
          ) : null}
        </View>
      </FadeIn>
      <FlatList
        data={groups}
        // Platform-fallback groups ("Myworkday", …) all share the ATS name —
        // the contract keeps them one-per-thread, so the thread is the key.
        keyExtractor={(g) => (g.applications[0]?.platformFallback ? `ats:${g.applications[0].threadId}` : g.company + g.domain)}
        contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: space.xxl, flexGrow: 1 }}
        refreshControl={
          <RefreshControl refreshing={board.isRefetching} onRefresh={() => void board.refetch()} tintColor={color.blue} />
        }
        ListEmptyComponent={
          query || status ? (
            <EmptyState title="No matches" hint="Try a different search or clear the filter." />
          ) : (
            <View style={{ alignItems: "center", padding: space.xxl, gap: space.md }}>
              <Text style={[text.title, { textAlign: "center" }]}>Your board is empty</Text>
              <Text style={[text.dim, { textAlign: "center", marginBottom: space.sm }]}>
                Connect a mailbox and it fills itself — or start by hand.
              </Text>
              <Button title="Connect a mailbox" onPress={() => router.push("/(app)/(tabs)/settings")} style={{ alignSelf: "stretch" }} />
              <Button title="Add a position" kind="ghost" onPress={() => router.push("/(app)/add-position")} style={{ alignSelf: "stretch" }} />
            </View>
          )
        }
        renderItem={({ item, index }) => (
          <>
            {/* desktop's section rules: pinned cards sit under their own label,
                everything else under a dimmed one */}
            {index === 0 && pinned.has(item.company) ? <SectionLabel>⤒ Pinned</SectionLabel> : null}
            {index > 0 && !pinned.has(item.company) && pinned.has(groups[index - 1]!.company) ? (
              <SectionLabel>All companies</SectionLabel>
            ) : null}
            <CompanyCard
              group={item}
              isPinned={pinned.has(item.company)}
              onTogglePin={(company) => {
                hapticSelect();
                toggle(company);
              }}
              onOpen={(id) => router.push(`/(app)/application/${encodeURIComponent(id)}`)}
            />
          </>
        )}
      />
      <Pressable
        onPress={() => router.push("/(app)/add-position")}
        accessibilityRole="button"
        style={({ pressed }) => [
          {
            position: "absolute",
            right: space.xl,
            bottom: space.xl,
            width: 56,
            height: 56,
            borderRadius: 28,
            backgroundColor: color.blue,
            alignItems: "center",
            justifyContent: "center",
          },
          pressed && { opacity: 0.8 },
        ]}
        accessibilityLabel="Add position"
      >
        <Text style={{ color: color.white, fontSize: 28, lineHeight: 30, fontWeight: "600" }}>＋</Text>
      </Pressable>
    </Screen>
  );
}

/** One role's recorded history, fetched only once its row is opened. Falls back
 *  to the record's own last status so the well is never empty. */
function RoleTimeline({
  threadId,
  fallbackStatus,
  fallbackDate,
  onOpen,
}: {
  threadId: string;
  fallbackStatus: Status;
  fallbackDate: string;
  onOpen: (threadId: string) => void;
}) {
  const events = useEvents(threadId);
  const rows = events.data?.events.length
    ? events.data.events.map((e) => ({ status: e.status as Status, occurredAt: e.occurredAt, source: e.source }))
    : [{ status: fallbackStatus, occurredAt: fallbackDate, source: "sync" }];
  return (
    <InlineTimeline
      events={rows}
      loading={events.isPending}
      formatDate={formatDate}
      statusLabel={statusLabel}
      onOpenDetail={() => onOpen(threadId)}
    />
  );
}

function CompanyCard({
  group,
  isPinned,
  onTogglePin,
  onOpen,
}: {
  group: CompanyGroup;
  isPinned: boolean;
  onTogglePin: (company: string) => void;
  onOpen: (threadId: string) => void;
}) {
  // one dot per distinct status, board order — the company's story at a glance
  const distinct = [...new Set(group.applications.map((a) => a.status))];
  // A fallback group's "company" is a shared ATS name — pinning is keyed by
  // company, so it would pin every record relayed through that platform.
  const pinnable = !group.applications[0]?.platformFallback;
  // desktop's HEADLINE_ORDER: the most exciting status wears the avatar ring
  const headline = (["offer", "interview", "applied", "cancelled", "rejected"] as Status[]).find((s) => distinct.includes(s));
  // the desktop's signature: one role's history opens IN the card at a time
  const [openThread, setOpenThread] = useState<string | null>(null);
  return (
    <DesktopCard pinned={isPinned}>
      <Pressable
        onLongPress={pinnable ? () => onTogglePin(group.company) : undefined}
        delayLongPress={350}
        accessibilityRole="button"
        accessibilityLabel={pinnable ? `${group.company}. Long press to ${isPinned ? "unpin" : "pin"}.` : group.company}
        // desktop .chead: 15px/16px padding, 12px gap
        style={{ flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: 16, paddingVertical: 15 }}
      >
        <Avatar company={group.company} ring={headline} />
        <View style={{ flex: 1, minWidth: 0 }}>
          {/* desktop .cname: 15.5px / 720 weight / -0.2 tracking */}
          <Text style={{ color: color.text, fontSize: 15.5, fontWeight: "700", letterSpacing: -0.2 }} numberOfLines={1}>
            {isPinned ? "⤒ " : ""}
            {group.company}
          </Text>
          <Text style={{ color: color.textDim, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
            {group.applications.length === 1 ? "1 position" : `${group.applications.length} positions`}
          </Text>
        </View>
        <View style={{ flexDirection: "row", gap: 4 }}>
          {distinct.map((s) => (
            <StatusDot key={s} status={s} size={7} />
          ))}
        </View>
      </Pressable>
      {/* desktop .roles: rows sit in their own bordered well, 11px gaps */}
      <View style={{ borderTopWidth: 1, borderTopColor: color.border, paddingHorizontal: 8, paddingTop: 5, paddingBottom: 9 }}>
        {group.applications.map((a) => (
          <View key={a.threadId}>
            <Pressable
              onPress={() => setOpenThread((cur) => (cur === a.threadId ? null : a.threadId))}
              accessibilityRole="button"
              accessibilityLabel={`${a.role} at ${group.company}, ${statusLabel[a.status]}`}
              accessibilityState={{ expanded: openThread === a.threadId }}
              // desktop .role: 48px tall, 11px gap, 11px radius, tinted on press
              style={({ pressed }) => [
                {
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 11,
                  height: 48,
                  paddingHorizontal: 9,
                  borderRadius: 11,
                },
                (pressed || openThread === a.threadId) && { backgroundColor: "rgba(255,255,255,0.035)" },
              ]}
            >
              <StatusDot status={a.status} size={9} />
              <View style={{ flex: 1, minWidth: 0 }}>
                {/* desktop .rtitle: 14px / 600, single line */}
                <Text style={{ color: color.text, fontSize: 14, fontWeight: "600" }} numberOfLines={1}>
                  {a.role}
                </Text>
              </View>
              {/* desktop .when: 11.5px faint, right-aligned before the caret */}
              <Text style={{ color: color.textFaint, fontSize: 11.5 }}>{relativeAge(a.lastActivity)}</Text>
              <Chevron open={openThread === a.threadId} />
            </Pressable>
            {openThread === a.threadId ? <RoleTimeline threadId={a.threadId} fallbackStatus={a.status} fallbackDate={a.lastActivity} onOpen={onOpen} /> : null}
          </View>
        ))}
      </View>
    </DesktopCard>
  );
}
