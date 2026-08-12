// Password reset (Clerk build): request the emailed code, then set a new
// password. Clerk sends the email — no mail service of our own involved.
import { useState } from "react";
import { Redirect, useRouter } from "expo-router";
import { useSignIn } from "@clerk/clerk-expo";
import { AUTH_MODE } from "../../src/auth/mode";
import { Button } from "../../src/ui/components";
import { AuthLink, AuthShell } from "../../src/ui/authshell";
import { Field, StatusLine } from "../../src/ui/desktop";
import { color, text } from "../../src/ui/theme";

function ClerkForgotPassword() {
  const { signIn, setActive, isLoaded } = useSignIn();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [stage, setStage] = useState<"request" | "reset">("request");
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

  const requestCode = () =>
    run(async () => {
      await signIn!.create({ strategy: "reset_password_email_code", identifier: email.trim() });
      setStage("reset");
    });

  const reset = () =>
    run(async () => {
      const attempt = await signIn!.attemptFirstFactor({ strategy: "reset_password_email_code", code: code.trim(), password });
      if (attempt.status === "complete") {
        await setActive!({ session: attempt.createdSessionId });
        router.replace("/(app)/(tabs)");
      } else {
        setError("Couldn't reset with that code — request a fresh one and retry.");
      }
    });

  if (stage === "reset") {
    return (
      <AuthShell
        title="Choose a new password"
        subtitle={`Enter the code we emailed to ${email.trim()}, and the password you'd like instead.`}
      >
        <Field label="Reset code" placeholder="123456" keyboardType="number-pad" value={code} onChangeText={setCode} />
        <Field
          label="New password"
          placeholder="At least 8 characters"
          secureTextEntry
          autoComplete="new-password"
          value={password}
          onChangeText={setPassword}
        />
        <StatusLine kind={error ? "error" : busy ? "busy" : "idle"}>{error ?? (busy ? "Resetting…" : null)}</StatusLine>
        <Button title="Set new password" onPress={reset} disabled={busy || !code || !password} />
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="We'll email you a code. Nothing on your board changes."
      footer={
        <AuthLink href="/(auth)/sign-in">Back to sign in</AuthLink>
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
      <StatusLine kind={error ? "error" : busy ? "busy" : "idle"}>{error ?? (busy ? "Sending…" : null)}</StatusLine>
      <Button title="Email me a reset code" onPress={requestCode} disabled={busy || !email} />
    </AuthShell>
  );
}

export default function ForgotPasswordScreen() {
  if (AUTH_MODE !== "clerk") return <Redirect href="/(auth)/sign-in" />;
  return <ClerkForgotPassword />;
}
