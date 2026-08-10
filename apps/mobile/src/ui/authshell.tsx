// The chrome every signed-out screen wears.
//
// These were the last screens that didn't look like Pipeline: a 72px logo
// floating over a centred hero, then a generic panel. Nothing about that says
// which app you're opening. The desktop introduces itself the same way on every
// surface — the brand row (mark, "Pipeline" at 19px/700/-0.2, its 12.5px dim
// line) — and then does its work in a `.modal`: an 18px heading, the line that
// says what it's for, and the form. That's what this is.
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Link, type Href } from "expo-router";
import { FadeIn, Screen } from "./components";
import { ModalHead } from "./desktop";
import { LogoMark } from "./logo";
import { color, space } from "./theme";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  /** Desktop `.modal h2` — what this screen is for. */
  title: string;
  /** Desktop `.modal p` — the one line under it. */
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        {/* scrolls rather than centres: at large Dynamic Type, or with a
            keyboard up on a short phone, a hard-centred column clips its own
            buttons off the bottom with no way to reach them */}
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: space.xl, gap: space.lg }}
          keyboardShouldPersistTaps="handled"
        >
          <FadeIn>
            {/* the desktop's own brand row, not a hero — same mark, same
                19px/700/-0.2 wordmark, same 12.5px dim line */}
            <View style={styles.brandRow}>
              <View style={styles.logoShadow}>
                <LogoMark size={44} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.brandTitle}>Pipeline</Text>
                <Text style={styles.brandTagline}>Job applications from your inbox</Text>
              </View>
            </View>
          </FadeIn>
          <FadeIn delay={120}>
            {/* desktop `.modal`: elevated surface, 18px radius, border-2 */}
            <View style={styles.modal}>
              <ModalHead title={title}>{subtitle}</ModalHead>
              <View style={{ gap: space.md, marginTop: space.lg }}>{children}</View>
            </View>
          </FadeIn>
          {footer ? <FadeIn delay={200}>{footer}</FadeIn> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

/** A footer link with a real tap target. A bare `<Link>` renders one Text whose
 *  line box is ~22pt — half the 44pt iOS minimum, and these are the only way out
 *  of a screen someone is stuck on. The padding is the fix; `hitSlop` alone
 *  wouldn't show a pressed state. */
export function AuthLink({ href, children, align = "center" }: { href: Href; children: string; align?: "center" | "auto" }) {
  return (
    <Link href={href} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={children} style={styles.linkHit}>
        <Text style={[styles.linkText, { textAlign: align }]}>{children}</Text>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  linkHit: { minHeight: 44, justifyContent: "center", paddingHorizontal: space.sm },
  linkText: { color: color.blue2, fontSize: 14, fontWeight: "600" },
  brandRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  logoShadow: {
    borderRadius: 12,
    shadowColor: color.blue,
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  brandTitle: { color: color.text, fontSize: 19, fontWeight: "700", letterSpacing: -0.2 },
  brandTagline: { color: color.textDim, fontSize: 12.5, marginTop: 1 },
  // desktop .modal: --elev, border-2, 18px radius, 22px padding
  modal: {
    backgroundColor: color.elev,
    borderWidth: 1,
    borderColor: color.border2,
    borderRadius: 18,
    padding: 22,
    shadowColor: "#000",
    shadowOpacity: 0.45,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
  },
});
