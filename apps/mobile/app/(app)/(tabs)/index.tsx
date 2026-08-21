// The board: the desktop's brand header and six stat tiles over server-grouped
// company cards. A card is the COMPANY — tapping it opens an island listing
// that company's positions, and tapping one of those opens its history. The
// tiles filter; search filters; holding a card picks it up so the board can be
// arranged by hand (that arrangement is device-local and replaced pinning).
// Offline shows the persisted cache + a banner.
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, Text, View } from "react-native";
import { Linking } from "react-native";
import { useRouter } from "expo-router";
import type { Application, CompanyGroup, Status } from "@pipeline/contracts";
import { useBoard, useEvents } from "../../../src/api/queries";
import { AuthError } from "../../../src/api/client";
import { CARD_GAP, HEADLINE_ORDER, boardColumns, filterBoard, filterByStatus, sortByStage } from "../../../src/lib/board";
import { applyOrder, orderKey } from "../../../src/lib/dragboard";
import { useBoardOrder } from "../../../src/lib/boardorder";
import { parseInterview } from "../../../src/lib/calendar";
import { formatDate, relativeAge } from "../../../src/lib/format";
import { Avatar, BoardSkeleton, Button, EmptyState, ErrorState, FadeIn, Screen, StatusDot } from "../../../src/ui/components";
import { DragBoard, PICKUP_MS } from "../../../src/ui/dragboard";
import {
  BrandHeader,
  DesktopCard,
  Excerpt,
  FactRow,
  PositionRow,
  RoleIsland,
  SearchField,
  SectionLabel,
  StatGrid,
  TimelineRows,
  TimelineWell,
} from "../../../src/ui/desktop";
import { color, space, statusLabel, text } from "../../../src/ui/theme";
import { emblemDomain } from "../../../src/lib/emblem";

const openUrl = (url: string) => void Linking.openURL(url).catch(() => {});

export default function BoardScreen() {
  const board = useBoard();
  const router = useRouter();
  const { order, isLoaded: orderLoaded, save } = useBoardOrder();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Status | null>(null);
  // What the island is showing, held as KEYS rather than as the records
  // themselves: a refresh replaces every object on the board, and an island
  // holding the old copy would quietly show yesterday's stage. It also lives at
  // the list level, not inside a card — the island outlives the card that
  // opened it.
  const [openCompany, setOpenCompany] = useState<string | null>(null);
  const [openThread, setOpenThread] = useState<string | null>(null);
  // The list's own inner width, so the grid can do the desktop's auto-fill
  // arithmetic instead of assuming a phone. 0 until first layout.
  const [listWidth, setListWidth] = useState(0);

  const groups = useMemo(
    () => (board.data ? applyOrder(filterByStatus(filterBoard(board.data.groups, query), status), orderKey, order) : []),
    [board.data, query, status, order],
  );
  // If the open company drops off the board (a refresh, a filter), the island
  // closes itself rather than showing a record that is no longer there.
  const openGroup = openCompany ? (groups.find((g) => orderKey(g) === openCompany) ?? null) : null;
  const openApp = openGroup && openThread ? (openGroup.applications.find((a) => a.threadId === openThread) ?? null) : null;
  const closeIsland = () => {
    setOpenCompany(null);
    setOpenThread(null);
  };
  const columns = boardColumns(listWidth);
  // Rearranging a filtered board would be a lie: the cards being hidden still
  // have positions, and dropping one "third from the top" of four visible
  // cards says nothing about where it sits among forty.
  const arranging = !query && !status;

  // Hold for the saved arrangement too (it hydrates in milliseconds) —
  // otherwise arranged cards visibly leap into place on an already-painted list.
  if ((board.isPending && !board.data) || !orderLoaded) {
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
      <DragBoard
        items={groups}
        keyOf={orderKey}
        columns={columns}
        width={listWidth}
        gap={CARD_GAP}
        enabled={arranging}
        padding={space.lg}
        // clearance for the add button, which floats over the last row
        paddingBottom={72}
        onMeasureWidth={setListWidth}
        onReorder={save}
        refreshControl={
          <RefreshControl refreshing={board.isRefetching} onRefresh={() => void board.refetch()} tintColor={color.blue} />
        }
        empty={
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
        renderItem={(g, { dragging, move, canMove }) => (
          <CompanyCard
            group={g}
            compact={columns > 1}
            dragging={dragging}
            arranging={arranging}
            onMove={canMove ? move : undefined}
            open={openCompany === orderKey(g)}
            onOpen={() => setOpenCompany(orderKey(g))}
          />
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
      {openGroup && openApp ? (
        <RoleHistoryIsland
          key={openApp.threadId}
          company={openGroup.company}
          app={openApp}
          onClose={closeIsland}
          onBack={() => setOpenThread(null)}
          onOpenDetail={() => {
            const id = openApp.threadId;
            closeIsland();
            router.push(`/(app)/application/${encodeURIComponent(id)}`);
          }}
        />
      ) : openGroup ? (
        <CompanyIsland key={openCompany!} group={openGroup} onClose={closeIsland} onOpenRole={setOpenThread} />
      ) : null}
    </Screen>
  );
}

/** The desktop's island, filled with what the record actually knows: the facts
 *  the classifier pulled out of the mail, the latest message in its own words,
 *  and the recorded history. Everything that doesn't fit — every message, the
 *  attachments — is one tap further on, behind "Open full details".
 *
 *  The events fetch starts when the island opens, and nothing is invented while
 *  it's in flight: a placeholder row would print "From your email" over a guess. */
function RoleHistoryIsland({
  company,
  app,
  onClose,
  onBack,
  onOpenDetail,
}: {
  company: string;
  app: Application;
  onClose: () => void;
  onBack: () => void;
  onOpenDetail: () => void;
}) {
  const events = useEvents(app.threadId);
  const rows = events.data?.events.map((e) => ({ status: e.status as Status, occurredAt: e.occurredAt, source: e.source })) ?? [];
  const e = app.enrichment;
  // Only facts that exist, in the order they matter to someone job-hunting:
  // when the interview is, how to join it, then the terms, then who to ask.
  const facts: { label: string; value: string; onPress?: () => void }[] = [];
  if (e?.interviewDateTime) {
    const parsed = parseInterview(e.interviewDateTime);
    facts.push({ label: "Interview", value: formatDate(e.interviewDateTime) + (parsed?.time ? ` at ${parsed.time}` : "") });
  }
  if (e?.interviewLink) facts.push({ label: "Join link", value: "Open the meeting", onPress: () => openUrl(e.interviewLink!) });
  if (e?.compensation) facts.push({ label: "Compensation", value: e.compensation });
  if (e?.location) facts.push({ label: "Location", value: e.location });
  if (e?.recruiterName) facts.push({ label: "Recruiter", value: e.recruiterName + (e.recruiterTitle ? ` · ${e.recruiterTitle}` : "") });
  if (e?.recruiterEmail) facts.push({ label: "Email", value: e.recruiterEmail, onPress: () => openUrl(`mailto:${e.recruiterEmail}`) });

  return (
    <RoleIsland
      visible
      company={company}
      domain={emblemDomain(app)}
      role={app.role}
      status={app.status}
      statusLabel={statusLabel[app.status]}
      // the desktop's `.detail-actions` line
      footer={`First seen ${formatDate(app.firstSeen)} · last activity ${formatDate(app.lastActivity)}`}
      onClose={onClose}
      onBack={onBack}
      onOpenDetail={onOpenDetail}
    >
      {facts.length ? (
        <View style={{ gap: 2, marginBottom: space.md }}>
          <SectionLabel>From your email</SectionLabel>
          <View style={{ marginTop: 4 }}>
            {facts.map((f) => (
              <FactRow key={f.label} label={f.label} value={f.value} onPress={f.onPress} />
            ))}
          </View>
        </View>
      ) : null}

      {app.snippet ? (
        <View style={{ gap: 6, marginBottom: space.md }}>
          <SectionLabel>Latest message</SectionLabel>
          <Excerpt>{app.snippet}</Excerpt>
        </View>
      ) : null}

      <View style={{ gap: 6 }}>
        <SectionLabel>Timeline</SectionLabel>
        <TimelineWell style={{ marginHorizontal: 0, marginTop: 0, marginBottom: 0 }}>
          {rows.length ? (
            <TimelineRows events={rows} formatDate={formatDate} statusLabel={statusLabel} />
          ) : (
            <Text style={[text.faint, { color: color.textDim }]}>
              {events.isError ? "Couldn't load the history." : events.data ? "No history recorded yet." : "Loading history…"}
            </Text>
          )}
        </TimelineWell>
      </View>
    </RoleIsland>
  );
}

/** "Aug 22, 2026 at 14:30" when the record carries an interview, otherwise
 *  nothing. Never a guess — a row with no date shows no date line. */
function interviewLine(a: Application): string | undefined {
  const when = a.enrichment?.interviewDateTime;
  if (!when) return undefined;
  const parsed = parseInterview(when);
  return formatDate(when) + (parsed?.time ? ` at ${parsed.time}` : "");
}

/** The company's island: every position it has, and nothing else. This is what
 *  a card used to hold — moved off the board so a card can be the company and
 *  only the company, and given the full width of the island so a job title has
 *  room to be a job title.
 *
 *  Positions are listed in the board's own status order (the most interesting
 *  first), because "where do I stand with this company" is answered by the
 *  offer or the interview, not by whichever email arrived last. */
function CompanyIsland({
  group,
  onClose,
  onOpenRole,
}: {
  group: CompanyGroup;
  onClose: () => void;
  onOpenRole: (threadId: string) => void;
}) {
  const apps = useMemo(() => sortByStage(group.applications), [group.applications]);
  const first = apps.reduce((min, a) => (a.firstSeen < min ? a.firstSeen : min), apps[0]?.firstSeen ?? "");
  const last = apps.reduce((max, a) => (a.lastActivity > max ? a.lastActivity : max), "");
  return (
    <RoleIsland
      visible
      company={group.company}
      domain={emblemDomain(group.applications[0])}
      role={apps.length === 1 ? "1 position" : `${apps.length} positions`}
      footer={first ? `First seen ${formatDate(first)} · last activity ${formatDate(last)}` : undefined}
      onClose={onClose}
    >
      <SectionLabel>Positions</SectionLabel>
      <View style={{ marginTop: 6 }}>
        {apps.map((a) => (
          <PositionRow
            key={a.threadId}
            role={a.role}
            status={a.status}
            statusLabel={statusLabel[a.status]}
            age={relativeAge(a.lastActivity)}
            interview={interviewLine(a)}
            excerpt={a.snippet || undefined}
            onPress={() => onOpenRole(a.threadId)}
          />
        ))}
      </View>
    </RoleIsland>
  );
}

function CompanyCard({
  group,
  compact,
  dragging,
  arranging,
  onMove,
  open,
  onOpen,
}: {
  group: CompanyGroup;
  /** In a multi-column grid a card is roughly half a phone wide, so the mark
   *  moves above the name instead of sitting beside it. Same parts, restacked. */
  compact?: boolean;
  /** True while this card is the one in the air. */
  dragging?: boolean;
  /** Whether holding a card picks it up right now (off while filtering). */
  arranging?: boolean;
  /** Shift this card one place. Present only while the board is arrangeable —
   *  it is what makes rearranging possible without the drag gesture. */
  onMove?: (delta: -1 | 1) => void;
  /** True while this company's island is the one open. */
  open?: boolean;
  onOpen: () => void;
}) {
  // one dot per distinct status, board order — the company's story at a glance
  const distinct = [...new Set(group.applications.map((a) => a.status))];
  // desktop's HEADLINE_ORDER: the most exciting status wears the emblem's ring
  const headline = HEADLINE_ORDER.find((s) => distinct.includes(s));
  const count = group.applications.length;
  // A hold is the start of a drag, so it must not also read as a tap when the
  // finger lifts without moving — RN suppresses onPress once onLongPress fires.
  const holdProps = arranging ? { onLongPress: () => {}, delayLongPress: PICKUP_MS - 20 } : null;
  return (
    <DesktopCard pinned={dragging || open}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${group.company}, ${count === 1 ? "1 position" : `${count} positions`}. Open its positions.`}
        // A hold-and-drag can't be performed under a screen reader, where a
        // touch moves focus rather than grabbing. The same rearranging is
        // offered as actions instead, so the hint is never a promise the user
        // can't act on.
        accessibilityHint={onMove ? "Hold and drag to move this card, or use the actions to move it one place." : undefined}
        accessibilityActions={
          onMove
            ? [
                { name: "moveUp", label: "Move earlier" },
                { name: "moveDown", label: "Move later" },
              ]
            : undefined
        }
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === "moveUp") onMove?.(-1);
          if (e.nativeEvent.actionName === "moveDown") onMove?.(1);
        }}
        {...holdProps}
        // desktop .chead: 15px/16px padding, 12px gap
        style={
          compact
            ? { paddingHorizontal: 13, paddingTop: 13, paddingBottom: 13, gap: 9 }
            : { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: 16, paddingVertical: 15 }
        }
      >
        {/* narrow: mark and status dots share the top line, name goes beneath */}
        <View style={compact ? { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" } : undefined}>
          <Avatar company={group.company} domain={emblemDomain(group.applications[0])} size={compact ? 36 : 40} ring={headline} />
          {compact ? <SummaryDots statuses={distinct} /> : null}
        </View>
        <View style={compact ? undefined : { flex: 1 }}>
          {/* desktop .cname: 15.5px / 720 weight / -0.2 tracking */}
          <Text
            style={{ color: color.text, fontSize: compact ? 14.5 : 15.5, fontWeight: "700", letterSpacing: -0.2 }}
            numberOfLines={2}
          >
            {group.company}
          </Text>
          <Text style={{ color: color.textDim, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
            {count === 1 ? "1 position" : `${count} positions`}
          </Text>
        </View>
        {compact ? null : <SummaryDots statuses={distinct} />}
      </Pressable>
    </DesktopCard>
  );
}

function SummaryDots({ statuses }: { statuses: Status[] }) {
  return (
    <View style={{ flexDirection: "row", gap: 4, paddingTop: 4 }}>
      {statuses.map((s) => (
        <StatusDot key={s} status={s} size={7} />
      ))}
    </View>
  );
}
