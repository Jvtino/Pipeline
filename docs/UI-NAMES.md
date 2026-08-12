# What everything on the phone app is called

A shared vocabulary so a change request can be one sentence. Say the name and
the change — "make the tiles smaller", "the age on a role row should show the
date instead" — and there's no guessing about which thing is meant.

Names are plain English on purpose. The right-hand column is only there so the
builder can jump straight to the file.

---

## The main screen (Applications tab)

Top to bottom, exactly as it appears.

| Name | What it is | Where it lives |
|---|---|---|
| **the header** | The whole top block: logo, "Pipeline", the tagline, and the grey chip on the right | `BrandHeader` — `src/ui/desktop.tsx` |
| **the logo** | The blue mark to the left of the word Pipeline | `BrandHeader` |
| **the tagline** | "Your job applications, tracked automatically" | `BrandHeader` |
| **the source chip** | The small grey pill that says "Demo data" or your email address — where the board's information came from | `BrandHeader` `chipLabel` |
| **the tiles** | The six boxes: Total, Applied, Interview, Offer, Rejected, Cancelled. Tapping one filters the board; tapping it again clears the filter | `StatGrid` — `src/ui/desktop.tsx` |
| **a tile** | One of those six | `StatGrid` |
| **the search box** | "Search company or role" | `SearchField` — `src/ui/desktop.tsx` |
| **the board** | The grid of company squares below the search box. Hold any square to pick it up and drag it somewhere else | `DragBoard` — `src/ui/dragboard.tsx` |

### Inside one square

A card is the **company** and nothing else. The jobs live one tap in, in the
company island.

| Name | What it is | Where it lives |
|---|---|---|
| **a company card** | One square on the board. Tap it to open that company's positions | `CompanyCard` — `app/(app)/(tabs)/index.tsx` |
| **the emblem** | The round company mark at the top-left of a card — the company's real logo when we can get one, its initials when we can't. Its coloured ring shows the company's best status | `Avatar` — `src/ui/components.tsx` |
| **the company name** | The bold line under the emblem | `CompanyCard` |
| **the position count** | "1 position" / "3 positions" under the name | `CompanyCard` |
| **the summary dots** | The little coloured dots at the top-right of a card — one per status that company has | `StatusDot` |

### Floating over everything

| Name | What it is | Where it lives |
|---|---|---|
| **the add button** | The blue circle with the + in the bottom-right corner. Opens the add sheet | `app/(app)/(tabs)/index.tsx` |
| **the tab bar** | The four tabs across the bottom: Applications, Calendar, Alerts, Settings | `app/(app)/(tabs)/_layout.tsx` |
| **the alerts badge** | The blue number on the Alerts tab — how many things need a look | `_layout.tsx` `tabBarBadge` |
| **the offline banner** | The blue strip that appears at the very top when the server can't be reached | `app/(app)/(tabs)/index.tsx` |

---

## The company island

What opens when a company card is tapped — a floating panel over a dimmed board,
listing that company's jobs.

| Name | What it is | Where it lives |
|---|---|---|
| **the company island** | The whole floating panel | `CompanyIsland` — `app/(app)/(tabs)/index.tsx` |
| **a position row** | One job. Its title, then the stage and the age beneath. Tapping it opens the position island | `PositionRow` — `src/ui/desktop.tsx` |
| **the status dot** | The coloured dot at the left of a position row | `PositionRow` |
| **the age** | "2mo" — how long since anything happened on that job | `relativeAge` — `src/lib/format.ts` |
| **the arrow** | The small chevron at the right of a position row | `Chevron` |

Positions are listed most-advanced-first (an offer above an interview above a
rejection), not newest-first — the question a company card answers is "where do
I stand here".

---

## The position island

What opens when a position row is tapped.

| Name | What it is | Where it lives |
|---|---|---|
| **the position island** | The whole floating panel | `RoleIsland` — `src/ui/desktop.tsx` |
| **the dim** | The darkened board behind it. Tapping it closes the island | `RoleIsland` scrim |
| **the back arrow** | The `‹` at the top-left — goes back up to the company island | `RoleIsland` `onBack` |
| **the island header** | Company, job title, and the coloured status word at the top of the island | `RoleIsland` |
| **the close X** | Top-right of the island | `RoleIsland` |
| **the facts** | The "FROM YOUR EMAIL" block — interview time, join link, pay, location, recruiter. Only shows what the email actually contained | `FactRow` |
| **a fact row** | One line of that block | `FactRow` |
| **the excerpt** | The "LATEST MESSAGE" block — the last email in its own words | `Excerpt` |
| **the timeline** | The "TIMELINE" block — the recessed well listing what happened and when | `TimelineWell` + `TimelineRows` |
| **the island footer** | "First seen … · last activity …" at the bottom | `RoleIsland` `footer` |
| **the full details button** | "Open full details" — goes to the details screen. A company island has none, because there is no company page | `RoleIsland` `onOpenDetail` |

---

## The details screen

The full page for one job, reached from the position island.

| Name | What it is | Where it lives |
|---|---|---|
| **the details screen** | The whole page | `app/(app)/application/[threadId].tsx` |
| **the back arrow** | The way out, top-left | `HeaderBack` — `src/ui/desktop.tsx` |
| **the status button** | The tappable status pill — the way to move a job to a different stage | `StatusPillButton` — `src/ui/statusmenu.tsx` |
| **the stage sheet** | The "MOVE STAGE" list that slides up from the status button | `StatusMenu` |
| **the messages** | The list of individual emails on the job | `TimelineRail` + `TimelineNote` |
| **the remove button** | Deletes a job that was added by hand. Needs two taps | `RemoveManual` — `[threadId].tsx` |

The **facts** and the **timeline** appear here too and keep the same names.

---

## The other tabs

| Name | What it is | Where it lives |
|---|---|---|
| **the calendar** | Upcoming interviews, by date | `app/(app)/(tabs)/calendar.tsx` |
| **the alerts list** | Things that need a decision | `app/(app)/(tabs)/alerts.tsx` |
| **a review card** | One uncertain item on the alerts list — the guess, why it was guessed, and the buttons to confirm or correct it | `ReviewHead` / `ReviewTag` / `ReasonRow` |
| **the settings screen** | Profile, mailboxes, notifications, legal, sign out, delete account | `app/(app)/(tabs)/settings.tsx` |
| **a mailbox row** | One email account, connected or not | `ProviderRow` — `src/ui/desktop.tsx` |
| **an account row** | One already-connected mailbox, with its disconnect control | `AcctRow` |
| **the numbers screen** | The stats page reached from settings | `app/(app)/stats.tsx` |

---

## Things that appear anywhere

| Name | What it is | Where it lives |
|---|---|---|
| **the add sheet** | The "Add position" form that slides up from the add button | `app/(app)/add-position.tsx` |
| **the toast** | The short message that slides in after something is saved | `src/ui/toast.tsx` |
| **the status line** | Inline red or green text under a form when something fails or succeeds | `StatusLine` — `src/ui/desktop.tsx` |
| **the empty board** | What shows when there's nothing tracked yet | `EmptyState` — `src/ui/components.tsx` |
| **the loading board** | The grey placeholder shapes while the board is still arriving | `BoardSkeleton` |
| **the welcome screens** | The three promises shown once on a fresh install | `src/ui/welcome.tsx` |
| **the sign-in screens** | Sign in, sign up, forgot password | `app/(auth)/` |

---

## Also worth naming

**Arranging** — holding a company card picks it up; drag it and the other
squares move out of the way, and where you drop it is where it stays. The
arrangement lives on the phone only, not on the server, and it replaced pinning
(dragging a card to the top *is* pinning it). Holding is switched off while a
search or a tile filter is narrowing the board, because the cards you can't see
still have positions.

**Compact cards** — when the board fits two or more squares per row, the cards
restack: the mark moves above the name, the dots go top-right, the age drops
under the job title. Same parts, different arrangement. Saying "compact cards"
means that narrow arrangement specifically.

**The stage** — a job's status: applied, interview, offer, rejected, cancelled.
The word *stage* is what the app shows the user; *status* is the same thing in
the code.
