// Application detail: status (with the "move stage" picker — the user's word
// outranks the classifier), a railed timeline of recorded events, facts the
// classifier extracted from the mail (compensation/location/recruiter/
// interview), the ≤600-char snippet, and message previews with attachment
// metadata + open-in-mailbox links. The record itself comes from the board
// cache — no extra fetch for the header.
import { useEffect, useState } from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import type { Application, Status } from "@pipeline/contracts";
import { useBoard, useEvents, useMessages } from "../../../src/api/queries";
import { useOverrideStatus, useRemovePosition } from "../../../src/api/mutations";
import { daysUntil, localToday, parseInterview, untilLabel } from "../../../src/lib/calendar";
import { formatDate, senderName } from "../../../src/lib/format";
import { Avatar, EmptyState, Label, Panel, Screen } from "../../../src/ui/components";
import { FactRow, StatusLine, TimelineNote, TimelineRail, TimelineRows, TimelineWell } from "../../../src/ui/desktop";
import { StatusMenu, StatusPillButton } from "../../../src/ui/statusmenu";
import { toast } from "../../../src/ui/toast";
import { accent, color, space, statusColor, statusLabel, text } from "../../../src/ui/theme";
import { emblemDomain } from "../../../src/lib/emblem";

const open = (url: string) => void Linking.openURL(url).catch(() => {});

// The well is designed to sit inside a card with its own inset; inside a
// Panel that already pads, it goes flush.
const flushWell = { marginHorizontal: 0, marginTop: 0, marginBottom: 0 } as const;

export default function ApplicationDetail() {
  // expo-router has already percent-decoded the param (twice: path parsing and
  // useLocalSearchParams) — decoding again here corrupts ids containing "%".
  const { threadId: raw } = useLocalSearchParams<{ threadId: string }>();
  const threadId = raw ?? "";
  // Subscribed read — a bare qc.getQueryData snapshot would freeze this screen
  // on the value from first render while refetches update the cache under it.
  const board = useBoard();
  const app: Application | undefined = board.data?.groups.flatMap((g) => g.applications).find((a) => a.threadId === threadId);
  const events = useEvents(threadId);
  const messages = useMessages(threadId);
  const override = useOverrideStatus();
  const [menuOpen, setMenuOpen] = useState(false);

  if (!app) {
    return (
      <Screen>
        <EmptyState title="Not on your board" hint="This application may have been removed. Pull to refresh the board." />
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: app.company }} />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: space.xxl }}>
        <InterviewSoonBanner app={app} />
        <Panel style={{ flexDirection: "row", alignItems: "center", gap: space.lg }}>
          <Avatar company={app.company} domain={emblemDomain(app)} size={52} ring={app.status} />
          <View style={{ flex: 1, gap: space.xs }}>
            <Text style={[text.title]} numberOfLines={2}>
              {app.role}
            </Text>
            <Text style={text.dim}>{app.company}</Text>
            {/* desktop: the status pill IS the stage control */}
            <StatusPillButton
              status={app.status}
              overridden={app.overridden}
              disabled={override.isPending}
              onPress={() => setMenuOpen(true)}
            />
          </View>
        </Panel>

        {/* the stage control now lives on the pill above; only its
            consequences need saying here */}
        {override.isError ? (
          <Panel>
            <Text style={[text.faint, { color: statusColor.rejected }]}>Couldn't save — check your connection and try again.</Text>
          </Panel>
        ) : null}

        <Panel style={{ gap: space.sm }}>
          <Label>Timeline</Label>
          {/* the same railed well the board's cards open — a record's history
              reads identically whether you peek at it or open it */}
          <TimelineWell style={flushWell}>
            {events.data ? (
              <TimelineRows
                events={
                  events.data.events.length
                    ? events.data.events.map((e) => ({
                        status: e.status as Status,
                        occurredAt: e.occurredAt,
                        source: e.source,
                      }))
                    : [{ status: app.status, occurredAt: app.lastActivity, source: app.manual ? "user" : "sync" }]
                }
                formatDate={formatDate}
                statusLabel={statusLabel}
              />
            ) : (
              <Text style={[text.faint, { color: color.textDim }]}>
                {events.isError ? "Couldn't load the history." : "Loading history…"}
              </Text>
            )}
          </TimelineWell>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space.md }}>
            <Text style={text.faint}>First seen {formatDate(app.firstSeen)}</Text>
            <Text style={text.faint}>Last activity {formatDate(app.lastActivity)}</Text>
          </View>
          {app.reviewedAt ? (
            <Text style={text.faint}>✓ Reviewed by you · {formatDate(app.reviewedAt)}</Text>
          ) : null}
        </Panel>

        <FactsPanel app={app} />

        {app.snippet ? (
          <Panel style={{ gap: space.sm }}>
            <Label>Latest message</Label>
            <Text style={text.dim}>{app.snippet}</Text>
          </Panel>
        ) : null}

        {messages.data?.messages.length ? (
          <Panel style={{ gap: space.sm }}>
            <Label>Messages</Label>
            {/* the desktop shows mail as `.ev` rows on the same rail as the
                stage changes — same well, same type, a neutral node because a
                message has no stage of its own */}
            <TimelineWell style={flushWell}>
              <TimelineRail>
                {messages.data.messages.map((m, i) => (
                  <View key={`${m.date}-${i}`}>
                    <TimelineNote
                      title={senderName(m.from)}
                      body={m.bodyPreview}
                      meta={formatDate(m.date) + (m.attachments.length ? ` · ${m.attachments.map((a) => a.name).join(" · ")}` : "")}
                    />
                    {m.webLink ? (
                      <Pressable
                        onPress={() => open(m.webLink!)}
                        accessibilityRole="link"
                        accessibilityLabel={`Open the message from ${senderName(m.from)} in your mailbox`}
                        hitSlop={8}
                        style={{ minHeight: 44, justifyContent: "center" }}
                      >
                        <Text style={{ color: color.blue2, fontSize: 12, fontWeight: "700" }}>Open in mailbox ↗</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ))}
              </TimelineRail>
            </TimelineWell>
          </Panel>
        ) : null}

        {app.manual ? <RemoveManual threadId={threadId} /> : null}
      </ScrollView>
      <StatusMenu
        visible={menuOpen}
        current={app.status}
        busy={override.isPending}
        onClose={() => setMenuOpen(false)}
        onPick={(s) => {
          setMenuOpen(false);
          if (s !== app.status) override.mutate({ threadId, status: s });
        }}
      />
    </Screen>
  );
}

/** The desktop's `.rm-manual` — "Remove position", offered only on hand-added
 *  records (synced ones would resurrect on the next sync; the server refuses
 *  them too). Two taps on purpose: the first arms, the second deletes, and the
 *  arm disarms itself — a slip of the thumb must not destroy data. */
function RemoveManual({ threadId }: { threadId: string }) {
  const remove = useRemovePosition();
  const router = useRouter();
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <View style={{ gap: space.sm }}>
      <Text style={[text.faint, { textAlign: "center" }]}>Added by hand — no email thread attached.</Text>
      <Pressable
        onPress={() => {
          if (!armed) return setArmed(true);
          remove.mutate(threadId, {
            onSuccess: () => {
              toast("Removed from your board");
              router.back();
            },
          });
        }}
        disabled={remove.isPending}
        accessibilityRole="button"
        accessibilityLabel={armed ? "Tap again to confirm removal" : "Remove this position"}
        accessibilityState={{ disabled: remove.isPending }}
        style={({ pressed }) => [
          {
            alignSelf: "center",
            minHeight: 44,
            justifyContent: "center",
            paddingHorizontal: 14,
            borderRadius: 9,
            borderWidth: 1,
            // desktop .rm-manual: red-tinted border and wash, #ff7d90 label
            borderColor: armed ? "rgba(240,85,107,0.6)" : "rgba(240,85,107,0.3)",
            backgroundColor: armed ? "rgba(240,85,107,0.16)" : "rgba(240,85,107,0.08)",
          },
          (pressed || remove.isPending) && { opacity: 0.7 },
        ]}
      >
        <Text style={{ color: accent.err, fontSize: 12.5, fontWeight: "600" }}>
          {remove.isPending ? "Removing…" : armed ? "Tap again to confirm" : "Remove this position"}
        </Text>
      </Pressable>
      <StatusLine kind={remove.isError ? "error" : "idle"}>
        {remove.isError ? "Couldn't remove — check your connection and try again." : null}
      </StatusLine>
    </View>
  );
}

/** When the extracted interview is today or tomorrow, it deserves the top of
 *  the screen — amber-edged, with the join link one tap away. Day-based (not
 *  millisecond) window: extracted times are wall-clock text with an unknowable
 *  zone, so calendar-day distance is the only honest comparison — and regex
 *  parsing sidesteps Date.parse differences between Hermes and V8. */
function InterviewSoonBanner({ app }: { app: Application }) {
  // ISO twin for the math; the raw text stays the display truth elsewhere
  const raw = app.enrichment?.interviewDateTimeIso ?? app.enrichment?.interviewDateTime;
  const parsed = raw ? parseInterview(raw) : null;
  if (!parsed) return null; // prose dates ("June 12 at 2:30 PM ET") still show in the facts panel
  const days = daysUntil(parsed.day, localToday());
  if (days === null || days < 0 || days > 1) return null;
  const time = parsed.time;
  const day = untilLabel(parsed.day, localToday());
  return (
    <Panel style={{ borderColor: `${statusColor.interview}88`, gap: space.sm }}>
      <Text style={[text.base, { fontWeight: "700", color: statusColor.interview }]}>
        Interview {day}
        {time ? ` at ${time}` : ""}
      </Text>
      {app.enrichment?.interviewLink ? (
        <Pressable
          onPress={() => open(app.enrichment!.interviewLink!)}
          accessibilityRole="link"
          accessibilityLabel="Join the interview"
          hitSlop={12}
        >
          <Text style={[text.dim, { color: color.blue2 }]}>Join link ↗</Text>
        </Pressable>
      ) : null}
    </Panel>
  );
}

/** Facts the classifier extracted from the thread — shown only when present,
 *  each actionable where it can be (call, email, join link). */
function FactsPanel({ app }: { app: Application }) {
  const e = app.enrichment;
  if (!e) return null;
  const rows: { label: string; value: string; action?: () => void }[] = [];
  if (e.interviewDateTime) {
    // Machine-shaped → "Aug 8, 2026 at 14:30"; prose → shown exactly as the
    // email wrote it (formatDate already falls back to raw input).
    const parsed = parseInterview(e.interviewDateTime);
    rows.push({ label: "Interview", value: formatDate(e.interviewDateTime) + (parsed?.time ? ` at ${parsed.time}` : "") });
  }
  if (e.interviewLink) rows.push({ label: "Join link", value: e.interviewLink, action: () => open(e.interviewLink!) });
  if (e.compensation) rows.push({ label: "Compensation", value: e.compensation });
  if (e.location) rows.push({ label: "Location", value: e.location });
  if (e.recruiterName) {
    rows.push({
      label: "Recruiter",
      value: e.recruiterName + (e.recruiterTitle ? ` · ${e.recruiterTitle}` : ""),
    });
  }
  if (e.recruiterEmail) rows.push({ label: "Email", value: e.recruiterEmail, action: () => open(`mailto:${e.recruiterEmail}`) });
  if (e.recruiterPhone) rows.push({ label: "Phone", value: e.recruiterPhone, action: () => open(`tel:${e.recruiterPhone!.replace(/[^+\d]/g, "")}`) });
  if (!rows.length) return null;
  return (
    <Panel style={{ gap: space.sm }}>
      <Label>From your email</Label>
      {rows.map((r) => (
        <FactRow key={r.label + r.value} label={r.label} value={r.value} onPress={r.action} />
      ))}
      <Text style={text.faint}>Pulled automatically from the thread — verify anything important against the original email.</Text>
    </Panel>
  );
}
