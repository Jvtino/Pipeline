// What the board says it was built from. The mobile app prints this verbatim in
// its header chip, beside a glowing "live" dot, so it is user-facing copy — not
// an internal tag. It used to be pinned to the literal "demo", which told every
// user with a real connected mailbox that their own mail was demo data.
export function boardSourceLabel(mailboxes: { email: string; provider: string }[]): string {
  // Nothing connected: the board genuinely is the seeded demo one.
  if (mailboxes.length === 0) return "demo";
  // One mailbox is the honest, specific answer — the address itself.
  if (mailboxes.length === 1) return mailboxes[0]!.email || mailboxes[0]!.provider;
  // With several, no single address is the truth, so count them instead.
  return `${mailboxes.length} mailboxes`;
}
