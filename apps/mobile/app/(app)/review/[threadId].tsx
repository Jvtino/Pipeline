// Review modal — the two-tap confirmation this app exists for, laid out the way
// the desktop's `.review-island` lays it out: metadata tags, the subject large,
// the sender, the quoted excerpt in its recessed well, the classifier's own
// reason behind an info glyph, then two equal-weight actions and the learning
// footnote. Push notification taps land here.
import { useRef } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { STATUSES, type Application } from "@pipeline/contracts";
import { useReview } from "../../../src/api/queries";
import { useResolveReview } from "../../../src/api/mutations";
import { formatDate } from "../../../src/lib/format";
import { toast } from "../../../src/ui/toast";
import { Button, EmptyState, Label, Panel, Screen, StatusDot } from "../../../src/ui/components";
import { Excerpt, FootNote, ReasonRow, ReviewHead, ReviewTag } from "../../../src/ui/desktop";
import { color, radius, space, statusColor, statusLabel, text } from "../../../src/ui/theme";

export default function ReviewModal() {
  // expo-router already percent-decoded the param — decoding again corrupts
  // ids containing "%".
  const { threadId: raw } = useLocalSearchParams<{ threadId: string }>();
  const threadId = raw ?? "";
  const review = useReview();
  const resolve = useResolveReview();
  const router = useRouter();

  // Snapshot the record once seen: resolving invalidates ["review"], and the
  // refetch removes this item from the queue while the modal is still animating
  // out — without the snapshot the content flashes to "Already handled"
  // mid-dismiss.
  const seen = useRef<Application | undefined>(undefined);
  const live = review.data?.applications.find((a) => a.threadId === threadId);
  if (live && !seen.current) seen.current = live;
  const item = seen.current ?? live;

  if (!item) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Review" }} />
        <EmptyState title="Already handled" hint="This one is no longer waiting for review." />
      </Screen>
    );
  }

  const done = () => {
    toast("Thanks — board updated");
    router.back();
  };
  // the queue's own size, so the modal can say what the desktop's header says
  const waiting = review.data?.applications.length ?? 1;
  const confidence = item.classification ? Math.round(item.classification.confidence * 100) : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: item.company }} />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: space.xxl }}>
        <Panel style={{ gap: space.md }}>
          <ReviewHead
            title="Needs review"
            sub={`${waiting} uncertain message${waiting === 1 ? "" : "s"} remaining`}
          />

          {/* desktop .review-meta: the tag row */}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            <ReviewTag>{statusLabel[item.status]}</ReviewTag>
            {confidence !== null ? <ReviewTag>{confidence}% classifier confidence</ReviewTag> : null}
            <ReviewTag>{formatDate(item.lastActivity)}</ReviewTag>
          </View>

          {/* desktop .review-subject / .review-from */}
          <View style={{ gap: 6 }}>
            <Text style={{ color: color.text, fontSize: 20, fontWeight: "700", lineHeight: 25 }}>{item.role}</Text>
            <Text style={{ color: color.textDim, fontSize: 12.5 }}>{item.company}</Text>
          </View>

          {item.snippet ? <Excerpt>{item.snippet}</Excerpt> : null}

          <ReasonRow>
            {item.classification?.evidence.length
              ? `Read as “${statusLabel[item.status]}” from: ${item.classification.evidence.slice(0, 3).join("; ")}.`
              : "Pipeline wasn't confident about this one — your answer settles it."}
          </ReasonRow>
        </Panel>

        <Panel style={{ gap: space.md }}>
          {/* desktop .review-actions: two equal-weight choices, stacked on a phone */}
          <Button
            title={resolve.isPending ? "Saving…" : `Yes — keep “${statusLabel[item.status]}”`}
            onPress={() => resolve.mutate({ threadId, action: "confirm" }, { onSuccess: done })}
            disabled={resolve.isPending}
          />
          <Label>Or set the correct stage</Label>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            {STATUSES.filter((s) => s !== item.status).map((s) => (
              <Pressable
                key={s}
                disabled={resolve.isPending}
                onPress={() => resolve.mutate({ threadId, action: "set", status: s }, { onSuccess: done })}
                accessibilityRole="button"
                accessibilityLabel={`Set status to ${statusLabel[s]}`}
                hitSlop={6}
                style={({ pressed }) => [
                  {
                    flexDirection: "row",
                    alignItems: "center",
                    gap: space.xs + 2,
                    borderRadius: radius.pill,
                    borderWidth: 1,
                    borderColor: `${statusColor[s]}4d`,
                    backgroundColor: `${statusColor[s]}1f`,
                    paddingHorizontal: space.md,
                    paddingVertical: space.xs + 2,
                  },
                  pressed && { opacity: 0.7 },
                ]}
              >
                <StatusDot status={s} size={8} />
                <Text style={{ color: statusColor[s], fontSize: 11.5, fontWeight: "700" }}>{statusLabel[s]}</Text>
              </Pressable>
            ))}
          </View>
          {resolve.isError ? (
            <Text style={[text.faint, { color: statusColor.rejected }]}>Couldn't save — check your connection and try again.</Text>
          ) : null}
          <FootNote>
            Your answer is kept on your account and used to sort similar mail. Message bodies are never stored for learning.
          </FootNote>
        </Panel>
      </ScrollView>
    </Screen>
  );
}
