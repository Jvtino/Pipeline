// Add a position by hand (modal). Server-persisted (threadId manual:<uuid>),
// so it shows up on every device — unlike the web app's local-only overlay.
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { STATUSES, type Status } from "@pipeline/contracts";
import { useAddPosition } from "../../src/api/mutations";
import { hapticSelect } from "../../src/ui/feedback";
import { toast } from "../../src/ui/toast";
import { Button, Label, Panel, Screen, StatusDot } from "../../src/ui/components";
import { Field, ModalActions, ModalHead, StatusLine } from "../../src/ui/desktop";
import { color, radius, space, statusColor, statusLabel, text } from "../../src/ui/theme";

export default function AddPositionScreen() {
  const router = useRouter();
  const add = useAddPosition();
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState<Status>("applied");

  const submit = () => {
    add.mutate(
      { company, role, status },
      {
        onSuccess: () => {
          toast(`${company.trim()} added to your board`);
          router.back();
        },
      },
    );
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: "Add position", presentation: "modal", headerShown: true }} />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md }}>
          <Panel style={{ gap: space.md }}>
            {/* desktop `.modal`: an 18px heading over the line that says why */}
            <ModalHead title="Add a position">
              Track an application Pipeline didn't pick up from your inbox — one a recruiter raised by phone, say.
            </ModalHead>
            {/* desktop `.field`: uppercase label, panel input, blue focus ring */}
            <Field label="Company" placeholder="Acme Robotics" value={company} onChangeText={setCompany} />
            <Field label="Role" placeholder="Staff Engineer" value={role} onChangeText={setRole} />
            <View style={{ gap: space.sm }}>
              <Label>Status</Label>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
                {STATUSES.map((s) => {
                  const active = status === s;
                  return (
                    <Pressable
                      key={s}
                      onPress={() => {
                        hapticSelect();
                        setStatus(s);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Status ${statusLabel[s]}`}
                      accessibilityState={{ selected: active }}
                      hitSlop={6}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: space.xs + 2,
                        borderRadius: radius.pill,
                        borderWidth: 1,
                        borderColor: active ? statusColor[s] : color.border,
                        backgroundColor: active ? `${statusColor[s]}22` : color.elev,
                        paddingHorizontal: space.md,
                        paddingVertical: space.xs + 1,
                      }}
                    >
                      <StatusDot status={s} size={7} />
                      <Text style={[text.faint, active && { color: statusColor[s] }]}>{statusLabel[s]}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            {/* desktop `.cmsg`: the modal speaks here, and holds the line so
                the buttons never move under a thumb already reaching for them */}
            <StatusLine kind={add.isError ? "error" : add.isPending ? "busy" : "idle"}>
              {add.isError ? "Couldn't save — check your connection and try again." : add.isPending ? "Adding…" : null}
            </StatusLine>
            {/* desktop `.actions`: cancel first, then the primary, equal widths */}
            <ModalActions>
              <Button title="Cancel" kind="ghost" onPress={() => router.back()} style={{ flex: 1 }} />
              <Button
                title="Add position"
                onPress={submit}
                disabled={add.isPending || !company.trim() || !role.trim()}
                style={{ flex: 1 }}
              />
            </ModalActions>
          </Panel>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
