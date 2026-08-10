// Account creation (Clerk build): email + password, then the emailed
// verification code. Dev builds have no separate sign-up — dev login creates
// the account — so they bounce back to sign-in.
import { useState } from "react";
import { Text } from "react-native";
import { Redirect, useRouter } from "expo-router";
import { useSignUp } from "@clerk/clerk-expo";
import { AUTH_MODE } from "../../src/auth/mode";
import { Button } from "../../src/ui/components";
import { AuthLink, AuthShell } from "../../src/ui/authshell";
import { Field, StatusLine } from "../../src/ui/desktop";
import { color, text } from "../../src/ui/theme";

function ClerkSignUp() {
  const { signUp, setActive, isLoaded } = useSignUp();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [stage, setStage] = useState<"form" | "verify">("form");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    if (!isLoaded || busy) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong — try again.");
    } finally {
      setBusy(false);
    }
  };

  const create = () =>
    run(async () => {
      await signUp!.create({ emailAddress: email.trim(), password });
      await signUp!.prepareEmailAddressVerification({ strategy: "email_code" });
      setStage("verify");
    });

  const verify = () =>
    run(async () => {
      const attempt = await signUp!.attemptEmailAddressVerification({ code: code.trim() });
      if (attempt.status === "complete") {
        await setActive!({ session: attempt.createdSessionId });
        router.replace("/(app)/(tabs)");
      } else {
        setError("That code didn't verify — check it and try again.");
      }
    });

  if (stage === "verify") {
    return (
      <AuthShell title="Check your email" subtitle={`We sent a verification code to ${email.trim()}.`}>
        <Field label="Verification code" placeholder="123456" keyboardType="number-pad" value={code} onChangeText={setCode} />
        <StatusLine kind={error ? "error" : busy ? "busy" : "idle"}>{error ?? (busy ? "Verifying…" : null)}</StatusLine>
        <Button title="Verify" onPress={verify} disabled={busy || code.length < 4} />
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Connect a mailbox afterwards and your board fills itself — or start by hand."
      footer={
        <AuthLink href="/(auth)/sign-in">Already have an account? Sign in</AuthLink>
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
      <Field label="Password" placeholder="At least 8 characters" secureTextEntry autoComplete="new-password" value={password} onChangeText={setPassword} />
      <StatusLine kind={error ? "error" : busy ? "busy" : "idle"}>{error ?? (busy ? "Creating…" : null)}</StatusLine>
      <Button title="Create account" onPress={create} disabled={busy || !email || !password} />
    </AuthShell>
  );
}

export default function SignUpScreen() {
  if (AUTH_MODE !== "clerk") return <Redirect href="/(auth)/sign-in" />;
  return <ClerkSignUp />;
}
