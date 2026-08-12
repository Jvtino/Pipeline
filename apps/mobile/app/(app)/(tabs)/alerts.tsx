// Alerts: the review queue — records the classifier wasn't sure about, each a
// two-tap confirmation. Push notifications deep-link here; this list is also the
// pull-model backstop for any missed push. Dressed like the desktop's review
// trigger (title + blue count badge) over its card surface.
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useReview } from "../../../src/api/queries";
import { formatDate } from "../../../src/lib/format";
import { Avatar, EmptyState, ErrorState, ListSkeleton, Screen, StatusDot } from "../../../src/ui/components";
import { Chevron, DesktopCard, SectionLabel } from "../../../src/ui/desktop";
import { color, space, statusColor, statusLabel, text } from "../../../src/ui/theme";
import { emblemDomain } from "../../../src/lib/emblem";

export default function AlertsScreen() {
  const review = useReview();
  const router = useRouter();

  if (review.isPending && !review.data) {
    return (
      <Screen>
        <ListSkeleton />
      </Screen>
    );
  }
  if (review.isError && !review.data) {
    return (
      <Screen>
        <ErrorState message="Couldn't load your review list." onRetry={() => void review.refetch()} />
      </Screen>
    );
  }

  const items = review.data!.applications;

  return (
    <Screen>
      <FlatList
        data={items}
        keyExtractor={(a) => a.threadId}
        contentContainerStyle={{ padding: space.lg, gap: space.md, flexGrow: 1 }}
        refreshControl={
          <RefreshControl refreshing={review.isRefetching} onRefresh={() => void review.refetch()} tintColor={color.blue} />
        }
        ListHeaderComponent={
          items.length ? (
            <View style={{ gap: space.sm, marginBottom: space.xs }}>
              {/* desktop's review trigger: the label wearing a blue count badge */}
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                <SectionLabel>Needs review</SectionLabel>
                <View
                  style={{
                    minWidth: 19,
                    height: 19,
                    borderRadius: 10,
                    paddingHorizontal: 5,
                    backgroundColor: color.blue,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                >
                  <Text style={{ color: color.white, fontSize: 10, fontWeight: "800" }}>{items.length}</Text>
                </View>
              </View>
              <Text style={text.dim}>
                Pipeline wasn't fully sure about {items.length === 1 ? "this one" : `these ${items.length}`} — a quick look keeps
                your board honest.
              </Text>
            </View>
          ) : null
        }
        ListEmptyComponent={
          <EmptyState title="All caught up" hint="When an email is hard to classify, it lands here for a two-tap confirmation. Right now the board speaks for itself." />
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push(`/(app)/review/${encodeURIComponent(item.threadId)}`)}
            accessibilityRole="button"
            accessibilityLabel={`Review ${item.company}, ${item.role}`}
          >
            {({ pressed }) => (
              <DesktopCard>
                {/* desktop .chead measurements, so a review row reads as a card */}
                <View
                  style={[
                    { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: 16, paddingVertical: 15 },
                    pressed && { backgroundColor: "rgba(255,255,255,0.035)" },
                  ]}
                >
                  <Avatar company={item.company} domain={emblemDomain(item)} ring={item.status} />
                  <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                    <Text style={{ color: color.text, fontSize: 15.5, fontWeight: "700", letterSpacing: -0.2 }} numberOfLines={1}>
                      {item.company}
                    </Text>
                    <Text style={{ color: color.textDim, fontSize: 12 }} numberOfLines={1}>
                      {item.role}
                    </Text>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
                      <StatusDot status={item.status} size={7} />
                      <Text style={{ color: statusColor[item.status], fontSize: 11.5, fontWeight: "700" }}>
                        {statusLabel[item.status]}
                      </Text>
                      <Text style={{ color: color.textFaint, fontSize: 11.5 }}>· {formatDate(item.lastActivity)}</Text>
                    </View>
                  </View>
                  <Chevron />
                </View>
              </DesktopCard>
            )}
          </Pressable>
        )}
      />
    </Screen>
  );
}
