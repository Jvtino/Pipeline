// The board: the desktop's brand header and six stat tiles over server-grouped
// company cards. The tiles filter; search filters; a role row expands its
// timeline in place; long-press pins a company to the top (device-local).
// Offline shows the persisted cache + a banner.
import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { useRouter } from "expo-router";
import type { CompanyGroup, Status } from "@pipeline/contracts";
import { useBoard, useEvents } from "../../../src/api/queries";
import { AuthError } from "../../../src/api/client";
import { CARD_GAP, boardColumns, boardRowKey, boardRows, cardKey, filterBoard, filterByStatus } from "../../../src/lib/board";
import { formatDate, relativeAge } from "../../../src/lib/format";
import { usePins, sortPinnedFirst } from "../../../src/lib/pins";
import { hapticSelect } from "../../../src/ui/feedback";
import { Avatar, BoardSkeleton, Button, EmptyState, ErrorState, FadeIn, Screen, StatusDot } from "../../../src/ui/components";
import { BrandHeader, Chevron, DesktopCard, InlineTimeline, SearchField, SectionLabel, StatGrid } from "../../../src/ui/desktop";
import { color, space, statusLabel, text } from "../../../src/ui/theme";

export default function BoardScreen() {
  const board = useBoard();
  const router = useRouter();
  const { pinned, isLoaded: pinsLoaded, toggle } = usePins();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Status | null>(null);
  // Which role's timeline is open, held HERE rather than inside the card.
  // FlatList unmounts cells that scroll out of its window, so per-card state
  // silently resets — and the list has already recorded the taller expanded
  // height, so the remounted collapsed cell yanks everything below it upward.
  // One id at the list level survives recycling. (The desktop is single-open
  // per card; one open row overall is the same rule on a one-column phone.)
  const [openThread, setOpenThread] = useState<string | null>(null);
  // The list's own inner width, so the grid can do the desktop's auto-fill
  // arithmetic instead of assuming a phone. 0 until first layout.
  const [listWidth, setListWidth] = useState(0);

  const groups = useMemo(
    () => (board.data ? sortPinnedFirst(filterByStatus(filterBoard(board.data.groups, query), status), pinned) : []),
    [board.data, query, status, pinned],
  );
  const columns = boardColumns(listWidth);
  const rows = useMemo(() => boardRows(groups, columns, (g) => pinned.has(g.company)), [groups, columns, pinned]);

  // Hold for pins too (they hydrate in milliseconds) — otherwise pinned cards
  // visibly leap to the top of an already-painted list on cold start.
  if ((board.isPending && !board.data) || !pinsLoaded) {
    return (
      // this tab draws its own header, so every branch owes the status-bar
      // inset — without it the skeleton starts under the notch and jumps
      <Screen safeTop>
        <BoardSkeleton />
      </Screen>
    );
  }
  if (board.isError && !board.data) {
    const msg = board.error instanceof AuthError ? "Your session ended — sign in again." : "Couldn't load your board.";
    return (
      <Screen safeTop>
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
        <SearchField value={query} onChangeText={setQuery} placeholder="Search company or role" />
      </FadeIn>
      <FlatList
        data={rows}
        keyExtractor={boardRowKey}
        // measured here, not guessed: the column count is the desktop's own
        // auto-fill arithmetic against the list's real width
        onLayout={(e) => setListWidth(e.nativeEvent.layout.width - space.lg * 2)}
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
        renderItem={({ item }) =>
          item.kind === "label" ? (
            // the desktop's section rules — full width, never inside a column
            <SectionLabel>{item.label}</SectionLabel>
          ) : (
            // desktop `.board`: `align-items: start`, so a card that grows
            // (an opened timeline) doesn't stretch its neighbour to match
            <View style={{ flexDirection: "row", gap: CARD_GAP, alignItems: "flex-start" }}>
              {item.cards.map((g) => (
                <View key={cardKey(g)} style={{ flex: 1, minWidth: 0 }}>
                  <CompanyCard
                    group={g}
                    compact={columns > 1}
                    isPinned={pinned.has(g.company)}
                    openThread={openThread}
                    onToggleThread={(id) => setOpenThread((cur) => (cur === id ? null : id))}
                    onTogglePin={(company) => {
                      hapticSelect();
                      toggle(company);
                    }}
                    onOpen={(id) => router.push(`/(app)/application/${encodeURIComponent(id)}`)}
                  />
                </View>
              ))}
              {/* a short last row keeps its cards at column width rather than
                  letting one stretch across the board */}
              {Array.from({ length: columns - item.cards.length }, (_, i) => (
                <View key={`pad${i}`} style={{ flex: 1 }} />
              ))}
            </View>
          )
        }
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
 *  to the record's own last status so a served-but-empty history still says
 *  something — but only once the fetch has actually landed. Inventing a row
 *  while it's in flight would print "From your email" over a guess, and get it
 *  wrong outright for a hand-added position. */
function RoleTimeline({
  threadId,
  fallbackStatus,
  fallbackDate,
  fallbackManual,
  compact,
  onOpen,
}: {
  threadId: string;
  fallbackStatus: Status;
  fallbackDate: string;
  fallbackManual: boolean;
  compact?: boolean;
  onOpen: (threadId: string) => void;
}) {
  const events = useEvents(threadId);
  const rows = !events.data
    ? []
    : events.data.events.length
      ? events.data.events.map((e) => ({ status: e.status as Status, occurredAt: e.occurredAt, source: e.source }))
      : [{ status: fallbackStatus, occurredAt: fallbackDate, source: fallbackManual ? "user" : "sync" }];
  return (
    <InlineTimeline
      events={rows}
      loading={events.isPending}
      compact={compact}
      formatDate={formatDate}
      statusLabel={statusLabel}
      onOpenDetail={() => onOpen(threadId)}
    />
  );
}

function CompanyCard({
  group,
  isPinned,
  compact,
  openThread,
  onToggleThread,
  onTogglePin,
  onOpen,
}: {
  group: CompanyGroup;
  isPinned: boolean;
  /** In a multi-column grid a card is roughly half a phone wide. The desktop's
   *  side-by-side header doesn't survive that, so the mark moves above the name
   *  and the role rows stack their age under the title. Same parts, restacked. */
  compact?: boolean;
  openThread: string | null;
  onToggleThread: (threadId: string) => void;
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
  return (
    <DesktopCard pinned={isPinned}>
      <Pressable
        onLongPress={pinnable ? () => onTogglePin(group.company) : undefined}
        delayLongPress={350}
        accessibilityRole="button"
        accessibilityLabel={pinnable ? `${group.company}. Long press to ${isPinned ? "unpin" : "pin"}.` : group.company}
        // desktop .chead: 15px/16px padding, 12px gap
        style={
          compact
            ? { paddingHorizontal: 13, paddingTop: 13, paddingBottom: 12, gap: 9 }
            : { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: 16, paddingVertical: 15 }
        }
      >
        {/* narrow: mark and status dots share the top line, name goes beneath */}
        <View style={compact ? { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" } : undefined}>
          <Avatar company={group.company} size={compact ? 36 : 40} ring={headline} />
          {compact ? (
            <View style={{ flexDirection: "row", gap: 4, paddingTop: 4 }}>
              {distinct.map((s) => (
                <StatusDot key={s} status={s} size={7} />
              ))}
            </View>
          ) : null}
        </View>
        <View style={compact ? undefined : { flex: 1 }}>
          {/* desktop .cname: 15.5px / 720 weight / -0.2 tracking */}
          <Text
            style={{ color: color.text, fontSize: compact ? 14.5 : 15.5, fontWeight: "700", letterSpacing: -0.2 }}
            numberOfLines={2}
          >
            {isPinned ? "⤒ " : ""}
            {group.company}
          </Text>
          <Text style={{ color: color.textDim, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
            {group.applications.length === 1 ? "1 position" : `${group.applications.length} positions`}
          </Text>
        </View>
        {compact ? null : (
          <View style={{ flexDirection: "row", gap: 4 }}>
            {distinct.map((s) => (
              <StatusDot key={s} status={s} size={7} />
            ))}
          </View>
        )}
      </Pressable>
      {/* desktop .roles: rows sit in their own bordered well, 11px gaps */}
      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: color.border,
          paddingHorizontal: compact ? 5 : 8,
          paddingTop: 5,
          paddingBottom: 9,
        }}
      >
        {group.applications.map((a) => (
          <View key={a.threadId}>
            <Pressable
              onPress={() => onToggleThread(a.threadId)}
              accessibilityRole="button"
              accessibilityLabel={`${a.role} at ${group.company}, ${statusLabel[a.status]}`}
              accessibilityState={{ expanded: openThread === a.threadId }}
              // desktop .role: 48px tall, 11px gap, 11px radius, tinted on press
              style={({ pressed }) => [
                {
                  flexDirection: "row",
                  alignItems: "center",
                  gap: compact ? 8 : 11,
                  // the desktop's 48px rhythm as a FLOOR, not a cap — a hard
                  // height clips the title at large Dynamic Type sizes
                  minHeight: 48,
                  paddingVertical: 6,
                  paddingHorizontal: compact ? 7 : 9,
                  borderRadius: 11,
                },
                (pressed || openThread === a.threadId) && { backgroundColor: "rgba(255,255,255,0.035)" },
              ]}
            >
              <StatusDot status={a.status} size={9} />
              <View style={{ flex: 1 }}>
                {/* desktop .rtitle: 14px / 600, single line. Narrow columns give
                    it two lines and drop the age underneath, rather than
                    truncating every title to a word and a half. */}
                <Text
                  style={{ color: color.text, fontSize: compact ? 13 : 14, fontWeight: "600" }}
                  numberOfLines={compact ? 2 : 1}
                >
                  {a.role}
                </Text>
                {compact ? (
                  <Text style={{ color: color.textFaint, fontSize: 11, marginTop: 2 }} numberOfLines={1}>
                    {relativeAge(a.lastActivity)}
                  </Text>
                ) : null}
              </View>
              {/* desktop .when: 11.5px faint, right-aligned before the caret */}
              {compact ? null : (
                <Text style={{ color: color.textFaint, fontSize: 11.5, flexShrink: 0 }} numberOfLines={1}>
                  {relativeAge(a.lastActivity)}
                </Text>
              )}
              <Chevron open={openThread === a.threadId} />
            </Pressable>
            {openThread === a.threadId ? (
              <RoleTimeline
                threadId={a.threadId}
                fallbackStatus={a.status}
                fallbackDate={a.lastActivity}
                fallbackManual={a.manual === true}
                compact={compact}
                onOpen={onOpen}
              />
            ) : null}
          </View>
        ))}
      </View>
    </DesktopCard>
  );
}
