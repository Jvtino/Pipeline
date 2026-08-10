// Add a position by hand (modal). Server-persisted (threadId manual:<uuid>),
// so it shows up on every device — unlike the web app's local-only overlay.
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { STATUSES, type Status } from "@pipeline/contracts";
import { useAddPosition } from "../../src/api/mutations";
import { hapticSelect } from "../../src/ui/feedback";
import { toast } from "../../src/ui/toast";
import { Button, Label, Panel, Screen } from "../../src/ui/components";
import { Field, ModalActions, ModalHead, StatusChip, StatusLine } from "../../src/ui/desktop";
import { space, statusLabel } from "../../src/ui/theme";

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
                {STATUSES.map((s) => (
                  <StatusChip
                    key={s}
                    status={s}
                    label={statusLabel[s]}
                    selected={status === s}
                    accessibilityLabel={`Status ${statusLabel[s]}`}
                    onPress={() => {
                      hapticSelect();
                      setStatus(s);
                    }}
                  />
                ))}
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
