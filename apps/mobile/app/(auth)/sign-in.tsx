// Sign-in. Two builds, one screen file:
//  - Clerk build: email + password against the Clerk instance. The Google /
//    Microsoft / Apple buttons are NOT here yet — they need the Clerk app's
//    connections configured first, which is owner-side setup, not code.
//  - Dev build (no publishable key): email-only sign-in against the API's dev
//    login — clearly labeled, only works on non-production servers. The demo
//    build is this one, so the walkthrough only ever drives this path.
import { useState } from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useSignIn } from "@clerk/clerk-expo";
import { AUTH_MODE, DEMO } from "../../src/auth/mode";
import { useDevSession } from "../../src/auth/dev";
import { Button } from "../../src/ui/components";
import { AuthLink, AuthShell } from "../../src/ui/authshell";
import { Field, StatusLine } from "../../src/ui/desktop";
import { space, text } from "../../src/ui/theme";

function ClerkSignIn() {
  const { signIn, setActive, isLoaded } = useSignIn();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!isLoaded || busy) return;
    setBusy(true);
    setError(null);
    try {
      const attempt = await signIn.create({ identifier: email.trim(), password });
      if (attempt.status === "complete") {
        await setActive({ session: attempt.createdSessionId });
        router.replace("/(app)/(tabs)");
      } else {
        setError("Additional verification is required — finish signing in on the web for now.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't sign in. Check your email and password.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Sign in"
      subtitle="Your board, your mailboxes, and everything Pipeline has read for you."
      footer={
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <AuthLink href="/(auth)/sign-up" align="auto">
            Create account
          </AuthLink>
          <AuthLink href="/(auth)/forgot-password" align="auto">
            Forgot password?
          </AuthLink>
        </View>
      }
    >
      <Field
        label="Email"
        placeholder="you@example.com"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <Field
        label="Password"
        placeholder="Your password"
        secureTextEntry
        autoComplete="current-password"
        value={password}
        onChangeText={setPassword}
      />
      {/* desktop `.cmsg`: the form's own voice, holding its line */}
      <StatusLine kind={error ? "error" : busy ? "busy" : "idle"}>{error ?? (busy ? "Signing in…" : null)}</StatusLine>
      <Button title="Sign in" onPress={submit} disabled={busy || !email || !password} />
    </AuthShell>
  );
}

function DevSignIn() {
  const { signIn } = useDevSession();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await signIn(email);
      router.replace("/(app)/(tabs)");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  };

  if (DEMO) {
    return (
      <AuthShell
        title="Try the demo"
        subtitle="A sample inbox with a hundred fictional applications, ready to explore. Nothing here touches real email."
        footer={
          <Text style={[text.faint, { textAlign: "center" }]}>
            In the real app this screen offers email and password, plus Google, Microsoft and Apple sign-in.
          </Text>
        }
      >
        <StatusLine kind={busy ? "busy" : "idle"}>{busy ? "Opening…" : null}</StatusLine>
        <Button title="Try the demo" onPress={submit} disabled={busy} />
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Sign in"
      subtitle="Development build — this signs in through the API's development login."
      footer={
        <Text style={[text.faint, { textAlign: "center" }]}>
          Real sign-in (email and password, Google, Microsoft, Apple) activates once
          EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY is set.
        </Text>
      }
    >
      <Field
        label="Email"
        placeholder="you@example.com"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <StatusLine kind={error ? "error" : busy ? "busy" : "idle"}>{error ?? (busy ? "Signing in…" : null)}</StatusLine>
      <Button title="Sign in (dev)" onPress={submit} disabled={busy || !email.includes("@")} />
    </AuthShell>
  );
}

export default function SignInScreen() {
  return AUTH_MODE === "clerk" ? <ClerkSignIn /> : <DevSignIn />;
}
