// Calendar: upcoming interviews on top (the part a phone is actually for),
// then the full agenda of dated activity, newest day first.
import { SectionList, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useBoard } from "../../../src/api/queries";
import { agenda, boardEvents, localToday, untilLabel, upcomingInterviews, type CalendarEvent } from "../../../src/lib/calendar";
import { formatDate } from "../../../src/lib/format";
import { Avatar, EmptyState, ErrorState, ListSkeleton, Screen, StatusDot } from "../../../src/ui/components";
import { Chevron, DesktopCard, SectionLabel } from "../../../src/ui/desktop";
import { color, space, statusColor, statusLabel, text } from "../../../src/ui/theme";
import { Pressable } from "react-native";

export default function CalendarScreen() {
  const board = useBoard();
  const router = useRouter();

  if (board.isPending && !board.data) {
    return (
      <Screen>
        <ListSkeleton />
      </Screen>
    );
  }
  if (board.isError && !board.data) {
    return (
      <Screen>
        <ErrorState message="Couldn't load your calendar." onRetry={() => void board.refetch()} />
      </Screen>
    );
  }

  const apps = board.data!.groups.flatMap((g) => g.applications);
  const events = boardEvents(apps);
  const today = localToday();
  const upcoming = upcomingInterviews(events, today);
  const days = agenda(events.filter((e) => !(e.kind === "interview" && e.date >= today)));

  const sections = [
    ...(upcoming.length ? [{ title: "Upcoming interviews", data: upcoming }] : []),
    ...days.map((d) => ({ title: formatDate(d.date), data: d.events })),
  ];

  if (!sections.length) {
    return (
      <Screen>
        <EmptyState title="No dated activity yet" hint="Interview dates found in your email, and status changes, will appear here." />
      </Screen>
    );
  }

  return (
    <Screen>
      <SectionList
        sections={sections}
        keyExtractor={(e, i) => `${e.threadId}-${e.kind}-${e.date}-${i}`}
        contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl }}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <View style={{ marginTop: space.lg, marginBottom: space.sm }}>
            <SectionLabel>{section.title}</SectionLabel>
          </View>
        )}
        renderItem={({ item }) => (
          <EventRow event={item} today={today} onOpen={(id) => router.push(`/(app)/application/${encodeURIComponent(id)}`)} />
        )}
      />
    </Screen>
  );
}

function EventRow({ event, today, onOpen }: { event: CalendarEvent; today: string; onOpen: (threadId: string) => void }) {
  const upcoming = event.kind === "interview" && event.date >= today;
  return (
    <Pressable
      onPress={() => onOpen(event.threadId)}
      accessibilityRole="button"
      accessibilityLabel={`${event.company}, ${event.role}${event.kind === "interview" ? ", interview" : ""}`}
    >
      {({ pressed }) => (
        <DesktopCard
          style={[
            { marginBottom: space.sm },
            // an interview still ahead of you wears the amber edge, as on the desktop
            event.kind === "interview" && upcoming ? { borderColor: `${statusColor.interview}66` } : null,
          ]}
        >
          {/* desktop .chead proportions; an upcoming interview takes the amber edge */}
          <View
            style={[
              { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: 14, paddingVertical: 13 },
              pressed && { backgroundColor: "rgba(255,255,255,0.035)" },
            ]}
          >
            <Avatar company={event.company} domain={event.companyDomain} size={36} ring={event.kind === "interview" ? "interview" : undefined} />
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Text style={{ color: color.text, fontSize: 14, fontWeight: "600" }} numberOfLines={1}>
                {event.company} — {event.role}
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <StatusDot status={event.status} size={7} />
                <Text
                  style={{
                    color: event.kind === "interview" ? statusColor.interview : color.textFaint,
                    fontSize: 11.5,
                    fontWeight: event.kind === "interview" ? "700" : "500",
                    flexShrink: 1,
                  }}
                  numberOfLines={1}
                >
                  {event.kind === "interview"
                    ? upcoming
                      ? `Interview ${untilLabel(event.date, today)}${event.time ? ` · ${event.time}` : ""}`
                      : `Interview${event.time ? ` at ${event.time}` : ""} · ${formatDate(event.date)}`
                    : statusLabel[event.status]}
                </Text>
              </View>
            </View>
            <Chevron />
          </View>
        </DesktopCard>
      )}
    </Pressable>
  );
}
