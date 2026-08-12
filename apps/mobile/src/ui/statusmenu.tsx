// The desktop's status control: the status PILL is the button (a caret hints
// it), and tapping it drops the `.statmenu` — one row per stage, each with its
// dot, its label, and a check on the one in force. Ported from index.html's
// `.pill.statbtn` / `.statmenu` / `.statopt`, with the popup rendered as a
// bottom sheet because a phone has no cursor to anchor a floating menu to.
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { STATUSES, type Status } from "@pipeline/contracts";
import { StatusDot } from "./components";
import { color, radius, space, statusColor, statusLabel, text } from "./theme";

/** Desktop `.pill.statbtn` — the status pill, wearing a caret to say it opens. */
export function StatusPillButton({
  status,
  overridden,
  onPress,
  disabled,
}: {
  status: Status;
  overridden?: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`Stage: ${statusLabel[status]}. Change it.`}
      accessibilityState={{ disabled: disabled === true }}
      hitSlop={8}
      style={({ pressed }) => [
        styles.pill,
        {
          borderColor: `${statusColor[status]}4d`,
          backgroundColor: `${statusColor[status]}1f`,
        },
        // desktop marks a hand-set status with an extra ring
        overridden && { borderColor: color.border2 },
        pressed && { opacity: 0.75 },
      ]}
    >
      <StatusDot status={status} size={9} />
      <Text style={[styles.pillText, { color: statusColor[status] }]}>{statusLabel[status]}</Text>
      <Text style={[styles.caret, { color: statusColor[status] }]}>▾</Text>
    </Pressable>
  );
}

/** Desktop `.statmenu` — the stage list, as a sheet. */
export function StatusMenu({
  visible,
  current,
  onPick,
  onClose,
  busy,
}: {
  visible: boolean;
  current: Status;
  onPick: (s: Status) => void;
  onClose: () => void;
  busy?: boolean;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {/* desktop's overlay: near-black scrim over the whole surface */}
      <Pressable style={styles.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close stage menu">
        <Pressable style={styles.menu} onPress={() => {}}>
          <Text style={styles.menuTitle}>Move stage</Text>
          {STATUSES.map((s) => (
            <Pressable
              key={s}
              onPress={() => onPick(s)}
              disabled={busy}
              accessibilityRole="menuitem"
              accessibilityLabel={statusLabel[s]}
              accessibilityState={{ selected: s === current, disabled: busy === true }}
              style={({ pressed }) => [styles.opt, pressed && { backgroundColor: "rgba(255,255,255,0.05)" }]}
            >
              <StatusDot status={s} size={9} />
              <Text style={styles.optLabel}>{statusLabel[s]}</Text>
              {s === current ? <Text style={styles.check}>✓</Text> : null}
            </Pressable>
          ))}
          <Text style={styles.foot}>Your choice sticks — future email syncs can't change it back.</Text>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // desktop .pill: 999px radius, 11.5px/700 label, tinted by its status
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    paddingLeft: 8,
    paddingRight: 6,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  pillText: { fontSize: 11.5, fontWeight: "700" },
  caret: { fontSize: 10, opacity: 0.65 },

  scrim: { flex: 1, backgroundColor: "rgba(3,5,9,0.72)", justifyContent: "flex-end" },
  // desktop .statmenu: elevated surface, 12px radius, 6px padding
  menu: {
    backgroundColor: color.elev,
    borderTopWidth: 1,
    borderTopColor: color.border2,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: space.md,
    paddingBottom: space.xxl,
    gap: 2,
  },
  menuTitle: {
    color: color.textDim,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
    paddingHorizontal: 10,
    paddingBottom: space.sm,
  },
  // desktop .statopt: 8/10 padding, 8px radius, 13px/600
  opt: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, paddingVertical: 12, borderRadius: 8 },
  optLabel: { flex: 1, color: color.text, fontSize: 13, fontWeight: "600" },
  check: { color: color.blue2, fontSize: 13, fontWeight: "800" },
  foot: { ...text.faint, paddingHorizontal: 10, paddingTop: space.sm },
});
