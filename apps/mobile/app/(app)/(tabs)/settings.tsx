// Settings: account, mailbox connect (the system-browser hand-off — the phone
// never sees a mail token), notification prefs (next phase), and the danger
// zone. Deleting the account is the App Store-required in-app erasure.
import { useState } from "react";
import { Platform, ScrollView, Switch, Text, View } from "react-native";
import { useRouter } from "expo-router";
import Constants from "expo-constants";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { useQueryClient } from "@tanstack/react-query";
import { useConnections, useDevices, useMeta } from "../../../src/api/queries";
import { useConnectToken, useDeleteAccount, useUpdateDevice } from "../../../src/api/mutations";
import { currentPushToken } from "../../../src/notifications";
import { hapticSuccess, hapticWarn } from "../../../src/ui/feedback";
import { shareApplicationsCsv } from "../../../src/lib/export";
import { API_URL, AuthError } from "../../../src/api/client";
import { AUTH_MODE } from "../../../src/auth/mode";
import { useSession } from "../../../src/auth/session";
import { Button, Label, Panel, Screen } from "../../../src/ui/components";
import { AcctRow, Field, ProviderRow, StatusLine } from "../../../src/ui/desktop";
import { color, space, statusColor, text } from "../../../src/ui/theme";

export default function SettingsScreen() {
  const session = useSession();
  const connections = useConnections();
  const meta = useMeta();
  const connectToken = useConnectToken();
  const deleteAccount = useDeleteAccount();
  const qc = useQueryClient();
  const router = useRouter();
  const version = (Constants.expoConfig?.version as string | undefined) ?? "0.0.0";

  const [connectError, setConnectError] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  // Fetch the server's CSV, write it to the app's own cache, open the share
  // sheet. Failure is shown in place — an export that quietly does nothing is
  // worse than one that says why.
  const exportData = async () => {
    setExportError(null);
    setExporting(true);
    try {
      await shareApplicationsCsv();
      hapticSuccess();
    } catch (e) {
      // an expired session is not a network problem — say which it is
      setExportError(
        e instanceof AuthError
          ? "Your session ended — sign in again to export."
          : "Couldn't build your export — check your connection and try again.",
      );
    } finally {
      setExporting(false);
    }
  };

  const signOut = async () => {
    await session.signOut();
    qc.clear(); // one account's cached board must never show for the next
  };

  // The mail-OAuth hand-off: trade our bearer auth for a one-time nonce, open
  // the SYSTEM browser on the server's start URL (it shows the confirmation
  // page naming this account), and refetch connections when the browser hands
  // back — or when the user closes it after finishing.
  const connect = async (provider: "google" | "microsoft") => {
    setConnectError(null);
    try {
      const { startPath } = await connectToken.mutateAsync(provider);
      await WebBrowser.openAuthSessionAsync(`${API_URL}${startPath}`, Linking.createURL("connect/done"));
      await connections.refetch();
    } catch (e) {
      setConnectError(e instanceof Error ? e.message : "Couldn't start the connection. Try again.");
    }
  };

  const erase = () => {
    deleteAccount.mutate(undefined, {
      onSuccess: async () => {
        await session.signOut().catch(() => {});
        router.replace("/(auth)/sign-in");
      },
    });
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: space.xxl }}>
        <Panel style={{ gap: space.sm }}>
          <Label>Account</Label>
          <Text style={text.base}>{session.email ?? "—"}</Text>
          {AUTH_MODE === "dev" ? <Text style={text.faint}>Development sign-in (no Clerk key configured)</Text> : null}
          <Button title="Sign out" kind="ghost" onPress={() => void signOut()} style={{ marginTop: space.sm }} />
        </Panel>

        <Panel style={{ gap: space.sm }}>
          <Label>Connected mailboxes</Label>
          {connections.data?.mailboxes.length ? (
            // desktop .acct-row: bordered line, address then a faint provider badge
            connections.data.mailboxes.map((m) => (
              <AcctRow key={m.id}>
                <Text style={{ flex: 1, minWidth: 0, color: color.text, fontSize: 13 }} numberOfLines={1}>
                  {m.email}
                </Text>
                <Text style={{ color: color.textFaint, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.5 }}>
                  {m.provider}
                </Text>
              </AcctRow>
            ))
          ) : (
            <Text style={text.dim}>No mailbox connected yet — connect one and the board fills itself.</Text>
          )}
          {/* desktop `.provbtn`: the provider picker is a row per mailbox kind,
              icon tile and subline included — not a stack of plain buttons */}
          {meta.data?.features.microsoftConnect ? (
            <ProviderRow
              icon="✉"
              name="Outlook / Hotmail"
              hint="Microsoft 365, Outlook.com, Live, Hotmail"
              onPress={() => void connect("microsoft")}
              disabled={connectToken.isPending}
            />
          ) : null}
          {meta.data?.features.gmailConnect ? (
            <ProviderRow
              icon="✉"
              name="Gmail"
              hint="Google Workspace and personal Gmail"
              onPress={() => void connect("google")}
              disabled={connectToken.isPending}
            />
          ) : (
            <ProviderRow icon="✉" name="Gmail" hint="Waiting on Google's approval process" tag="Soon" />
          )}
          <StatusLine kind={connectError ? "error" : connectToken.isPending ? "busy" : "idle"}>
            {connectError ?? (connectToken.isPending ? "Opening your browser…" : null)}
          </StatusLine>
          <Text style={text.faint}>
            Connecting happens in your browser. Pipeline's server does the reading; this phone never holds your email password
            or mail access.
          </Text>
        </Panel>

        <Panel style={{ gap: space.sm }}>
          <Label>Insights</Label>
          <Button title="Your numbers" kind="ghost" onPress={() => router.push("/(app)/stats")} />
        </Panel>

        <Panel style={{ gap: space.sm }}>
          <Label>Your data</Label>
          <Text style={text.dim}>
            A spreadsheet of every application Pipeline is tracking for you — company, role, stage, dates, and the facts it
            pulled from your email.
          </Text>
          <Button
            title={exporting ? "Preparing…" : "Export as a spreadsheet"}
            kind="ghost"
            onPress={() => void exportData()}
            disabled={exporting}
          />
          <StatusLine kind={exportError ? "error" : exporting ? "busy" : "idle"}>
            {exportError ?? (exporting ? "Building your spreadsheet…" : null)}
          </StatusLine>
          <Text style={text.faint}>Yours to keep — nothing leaves your phone unless you choose where to send it.</Text>
        </Panel>

        <NotificationsPanel />

        <Panel style={{ gap: space.xs }}>
          <Label>About</Label>
          <Row k="App version" v={version} />
          <Row k="Server" v={API_URL} />
          <Row k="Privacy" v="Only derived records — never your raw email" />
        </Panel>

        <Panel style={{ gap: space.sm, borderColor: `${statusColor.rejected}55` }}>
          <Label style={{ color: statusColor.rejected }}>Danger zone</Label>
          <Text style={text.dim}>
            Deleting your account erases everything on the server — applications, timelines, connected mailboxes — and cannot
            be undone. Type <Text style={{ fontWeight: "700", color: color.text }}>delete</Text> to arm the button.
          </Text>
          <Field
            placeholder="delete"
            accessibilityLabel="Type delete to confirm"
            autoCapitalize="none"
            value={confirmText}
            onChangeText={(v) => {
              // crossing into armed territory gets a physical warning
              if (v.trim().toLowerCase() === "delete" && confirmText.trim().toLowerCase() !== "delete") hapticWarn();
              setConfirmText(v);
            }}
          />
          <StatusLine kind={deleteAccount.isError ? "error" : deleteAccount.isPending ? "busy" : "idle"}>
            {deleteAccount.isError ? "Couldn't delete — check your connection and try again." : null}
          </StatusLine>
          {/* desktop `.btn.reject-review`: destructive actions are tinted, never
              a solid slab — the weight comes from the type-to-arm gate above */}
          <Button
            title={deleteAccount.isPending ? "Deleting…" : "Delete my account"}
            kind="danger"
            onPress={erase}
            disabled={confirmText.trim().toLowerCase() !== "delete" || deleteAccount.isPending}
            style={{ borderColor: `${statusColor.rejected}88` }}
          />
        </Panel>
      </ScrollView>
    </Screen>
  );
}

function NotificationsPanel() {
  // Only phones register for push; web/demo builds are pull-only by design.
  const canPush = Platform.OS !== "web";
  const devices = useDevices(canPush);
  const update = useUpdateDevice();
  const mine = devices.data?.devices.find((d) => d.expoPushToken === currentPushToken);

  return (
    <Panel style={{ gap: space.sm }}>
      <Label>Notifications</Label>
      {mine ? (
        <>
          <ToggleRow
            label="Application updates"
            hint="A ping when an application moves stage or a new one is detected"
            value={mine.notifyStatusChanges}
            busy={update.isPending}
            onChange={(v) => update.mutate({ id: mine.id, notifyStatusChanges: v })}
          />
          <ToggleRow
            label="Interview reminders"
            hint="The day before, and an hour before, an interview"
            value={mine.notifyReminders}
            busy={update.isPending}
            onChange={(v) => update.mutate({ id: mine.id, notifyReminders: v })}
          />
        </>
      ) : (
        <Text style={text.dim}>
          {canPush
            ? "Alerts switch on automatically once notifications are allowed for this device. The Alerts tab always shows everything either way."
            : "This preview build doesn't receive phone alerts — the Alerts tab shows everything instead."}
        </Text>
      )}
    </Panel>
  );
}

function ToggleRow({
  label,
  hint,
  value,
  busy,
  onChange,
}: {
  label: string;
  hint: string;
  value: boolean;
  busy: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
      <View style={{ flex: 1 }}>
        <Text style={text.base}>{label}</Text>
        <Text style={text.faint}>{hint}</Text>
      </View>
      <Switch
        value={value}
        disabled={busy}
        onValueChange={onChange}
        // the label/hint are sibling Texts — screen readers need it on the control itself
        accessibilityLabel={label}
        accessibilityHint={hint}
        trackColor={{ true: color.blue }}
        thumbColor={color.white}
      />
    </View>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space.md }}>
      <Text style={text.faint}>{k}</Text>
      <Text style={[text.faint, { color: color.textDim, flexShrink: 1, textAlign: "right" }]} numberOfLines={2}>
        {v}
      </Text>
    </View>
  );
}
