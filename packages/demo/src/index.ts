// @pipeline/demo — the demo inbox.
//
// Fictional threads in the unified contract shape, so every surface (the hosted
// API's seed, the mobile demo build, the desktop's mock provider story) shows
// the SAME board. It used to live twice — once in apps/api, once copied into
// apps/mobile — which was survivable at nine threads and is not at a hundred.
//
// Nothing here is generated at runtime from the clock: dates are fixed offsets
// from a fixed epoch, so the derived board is byte-identical on every machine
// and tests can assert against it.
import type { Message, Thread } from "@pipeline/contracts";

/* ---------------------------------------------------------------------------
   The nine original threads, verbatim.

   These are the ones the API's tests and the demo store name directly
   (`demo:acme` carries the upcoming interview, `demo:umbrella` the hesitant
   classification). They stay exactly as they were; the generated set below
   grows around them — including extra roles at these same companies, which is
   the point: a real job hunt applies to a company more than once.
   ------------------------------------------------------------------------- */
const ANCHOR_THREADS: Thread[] = [
  {
    threadId: "demo:stripe",
    domain: "stripe.com",
    subject: "Your application for Senior Backend Engineer at Stripe",
    messages: [
      { date: "2026-05-02", from: "Stripe <jobs@stripe.com>", body: "Thank you for applying to the Senior Backend Engineer role. We've received your application." },
      { date: "2026-05-14", from: "Stripe Recruiting <recruiting@stripe.com>", body: "We'd like to schedule a phone screen — please share your availability this week." },
      { date: "2026-06-01", from: "Stripe Recruiting <recruiting@stripe.com>", body: "We are pleased to offer you the position. Your offer letter is attached — welcome to the team!" },
    ],
  },
  {
    threadId: "demo:acme",
    domain: "greenhouse.io",
    subject: "Application for Product Designer at Acme Robotics",
    messages: [
      { date: "2026-05-20", from: "Acme Robotics via Greenhouse <no-reply@greenhouse.io>", body: "Thanks for applying to Acme Robotics. Your application is under review." },
      { date: "2026-06-08", from: "Acme Robotics via Greenhouse <no-reply@greenhouse.io>", body: "Good news — we'd love to invite you for a first interview next week. Please book a time via Calendly." },
    ],
  },
  {
    threadId: "demo:globex",
    domain: "hire.lever.co",
    subject: "Application confirmation — Data Analyst",
    messages: [
      { date: "2026-06-18", from: "Globex Careers <postings@hire.lever.co>", body: "We have received your application for the Data Analyst position and will be in touch." },
    ],
  },
  {
    threadId: "demo:initech",
    domain: "myworkday.com",
    subject: "Thank you for your interest in Initech",
    messages: [
      { date: "2026-04-10", from: "Workday Recruiting <noreply@myworkday.com>", body: "Thank you for applying to Initech. Your application has been received." },
      { date: "2026-05-05", from: "Workday Recruiting <noreply@myworkday.com>", body: "Unfortunately, after careful consideration we've decided to move forward with other candidates." },
    ],
  },
  {
    threadId: "demo:umbrella",
    domain: "linkedin.com",
    subject: "Your application was sent to Umbrella Corp",
    messages: [
      { date: "2026-06-21", from: "LinkedIn <jobs-noreply@linkedin.com>", body: "Your application was sent to Umbrella Corp for the Platform Engineer role." },
    ],
  },
  {
    threadId: "demo:hooli",
    domain: "indeed.com",
    subject: "Indeed Application: Machine Learning Engineer",
    messages: [
      { date: "2026-06-09", from: "Indeed Apply <donotreply@indeed.com>", body: "You applied to Hooli has been submitted via Indeed for the Machine Learning Engineer role." },
      { date: "2026-06-22", from: "Hooli Talent <talent@hooli.com>", body: "We'd like to set up a technical interview — what is your availability next week?" },
    ],
  },
  {
    threadId: "demo:notion",
    domain: "mail.notion.so",
    subject: "Your application to Notion",
    messages: [
      { date: "2026-03-30", from: "Notion <careers@mail.notion.so>", body: "Thank you for applying. Unfortunately the role has been filled. We wish you the best." },
    ],
  },
  {
    threadId: "demo:figma",
    domain: "figma.com",
    subject: "Application for Frontend Engineer at Figma",
    messages: [
      { date: "2026-06-24", from: "Figma <jobs@figma.com>", body: "We appreciate your interest and will review your application shortly." },
    ],
  },
  {
    threadId: "demo:vercel",
    domain: "greenhouse.io",
    subject: "Application for Developer Advocate at Vercel",
    messages: [
      { date: "2026-05-28", from: "Vercel via Greenhouse <no-reply@greenhouse.io>", body: "Thanks for applying to Vercel." },
      { date: "2026-06-19", from: "Vercel via Greenhouse <no-reply@greenhouse.io>", body: "Congratulations! We'd like to extend an offer of employment. Your start date is flexible." },
    ],
  },
];

/* ---------------------------------------------------------------------------
   The generated set.

   A job hunt is mostly the same six letters over and over, so the threads are
   described as (role, how it went, when it started) and expanded through
   wordings the classifier already reads correctly. Writing a hundred of them
   by hand would be a hundred chances to typo a phrase into the wrong status.
   ------------------------------------------------------------------------- */

/** How an application actually went — the shape of its thread. */
type Arc =
  /** applied and heard nothing back */
  | "applied"
  /** applied, invited to interview, still live */
  | "interview"
  /** interviewed once, invited back — still live, further along */
  | "onsite"
  /** went all the way */
  | "offer"
  /** turned down without an interview */
  | "rejected"
  /** interviewed, then turned down */
  | "rejectedLate"
  /** the employer pulled the role */
  | "cancelled";

interface RoleSpec {
  role: string;
  arc: Arc;
  /** days after EPOCH that the first message landed */
  start: number;
}

interface CompanySpec {
  /** threadId prefix — `demo:<key>-<n>` */
  key: string;
  name: string;
  /** the employer's own domain; also what the emblem lookup keys off */
  domain: string;
  /** sender local part on the employer's own mail (default "careers") */
  mailbox?: string;
  /** routed through an applicant-tracking system instead of the employer's own mail */
  via?: keyof typeof VIA;
  roles: RoleSpec[];
}

/** Oldest activity on the demo board. Fixed, never `Date.now()` — a fixture
 *  that moves with the clock is a fixture that fails on a slow test run. */
const EPOCH = Date.UTC(2026, 0, 5);
const day = (n: number): string => new Date(EPOCH + n * 86_400_000).toISOString().slice(0, 10);

/** The ATS relays, in the exact envelope shape each one really sends. */
const VIA = {
  greenhouse: {
    domain: "greenhouse.io",
    from: (name: string) => `${name} via Greenhouse <no-reply@greenhouse.io>`,
  },
  lever: {
    domain: "hire.lever.co",
    from: (name: string) => `${name} Careers <postings@hire.lever.co>`,
  },
  workday: {
    domain: "myworkday.com",
    from: () => "Workday Recruiting <noreply@myworkday.com>",
  },
  ashby: {
    domain: "ashbyhq.com",
    from: (name: string) => `${name} <no-reply@ashbyhq.com>`,
  },
} as const;

// Wordings the classifier already resolves correctly (they are the anchors'
// own sentences, plus close variants covered by its tests). Rotated by thread
// so the board doesn't read like one letter photocopied a hundred times.
const APPLIED = [
  (role: string, company: string) => `Thank you for applying to the ${role} role at ${company}. We've received your application and the team is reviewing it.`,
  (role: string) => `We have received your application for the ${role} position and will be in touch.`,
  (role: string, company: string) => `Thanks for applying to ${company}. Your application for the ${role} position is under review.`,
];

const INTERVIEW = [
  () => "We'd like to schedule a phone screen — please share your availability this week.",
  () => "Good news — we'd love to invite you for a first interview next week. Please book a time that suits you.",
  () => "We'd like to set up a technical interview — what is your availability next week?",
];

const ONSITE = [
  () => "Thanks for the great conversation. We'd like to invite you to a final interview with the wider team.",
  () => "The team enjoyed meeting you — we'd like to schedule a final round interview.",
];

const OFFER = [
  () => "We are pleased to offer you the position. Your offer letter is attached — welcome to the team!",
  () => "Congratulations! We'd like to extend an offer of employment. Your start date is flexible.",
];

const REJECTED = [
  () => "Unfortunately, after careful consideration we've decided to move forward with other candidates.",
  () => "Thank you for your time. Unfortunately the role has been filled — we wish you the best in your search.",
  () => "After careful consideration we've decided to move forward with other candidates for this position.",
];

const CANCELLED = [
  () => "Unfortunately this position has been cancelled due to changed business needs. We're sorry for the inconvenience.",
  () => "Hiring for this role has been paused while we reassess headcount. We'll reach out if it reopens.",
];

const OFFER_ATTACHMENT = [{ name: "offer-letter.pdf", contentType: "application/pdf", size: 184_320 }];

/** The whole demo hunt: who, for what, and how it went. */
const COMPANIES: CompanySpec[] = [
  // --- extra roles at the companies the anchors already introduced ---------
  { key: "stripe", name: "Stripe", domain: "stripe.com", mailbox: "jobs", roles: [
    { role: "Staff Security Engineer", arc: "rejectedLate", start: 96 },
    { role: "Engineering Manager, Payments", arc: "applied", start: 201 },
  ] },
  { key: "figma", name: "Figma", domain: "figma.com", mailbox: "jobs", roles: [
    { role: "Design Systems Engineer", arc: "rejected", start: 74 },
    { role: "Product Manager, Editor", arc: "interview", start: 188 },
  ] },
  { key: "notion", name: "Notion", domain: "mail.notion.so", roles: [
    { role: "Backend Engineer, Sync", arc: "rejected", start: 52 },
    { role: "Technical Writer", arc: "applied", start: 195 },
  ] },
  { key: "vercel", name: "Vercel", domain: "vercel.com", mailbox: "jobs", roles: [
    { role: "Solutions Engineer", arc: "rejected", start: 61 },
    { role: "Infrastructure Engineer", arc: "applied", start: 184 },
  ] },
  { key: "acme", name: "Acme Robotics", domain: "acmerobotics.example", via: "greenhouse", roles: [
    { role: "Firmware Engineer", arc: "rejectedLate", start: 40 },
    { role: "Mechanical Design Lead", arc: "applied", start: 176 },
  ] },
  { key: "globex", name: "Globex", domain: "globex.example", roles: [
    { role: "Business Intelligence Lead", arc: "rejected", start: 88 },
    { role: "Finance Systems Analyst", arc: "applied", start: 199 },
  ] },
  { key: "initech", name: "Initech", domain: "initech.example", roles: [
    { role: "Systems Administrator", arc: "cancelled", start: 66 },
    { role: "QA Engineer", arc: "applied", start: 172 },
  ] },
  { key: "hooli", name: "Hooli", domain: "hooli.com", mailbox: "talent", roles: [
    { role: "Research Scientist", arc: "rejected", start: 45 },
    { role: "Data Engineer", arc: "applied", start: 191 },
  ] },

  // --- the rest of the hunt ------------------------------------------------
  { key: "linear", name: "Linear", domain: "linear.app", roles: [
    { role: "Product Engineer", arc: "interview", start: 179 },
    { role: "Design Engineer", arc: "rejected", start: 83 },
    { role: "Support Engineer", arc: "applied", start: 143 },
  ] },
  { key: "datadog", name: "Datadog", domain: "datadoghq.com", roles: [
    { role: "Site Reliability Engineer", arc: "rejectedLate", start: 34 },
    { role: "Software Engineer, Metrics", arc: "applied", start: 166 },
    { role: "Technical Account Manager", arc: "rejected", start: 108 },
  ] },
  { key: "cloudflare", name: "Cloudflare", domain: "cloudflare.com", roles: [
    { role: "Systems Engineer, Edge", arc: "onsite", start: 170 },
    { role: "Security Analyst", arc: "rejected", start: 71 },
    { role: "Developer Relations Engineer", arc: "applied", start: 155 },
  ] },
  { key: "shopify", name: "Shopify", domain: "shopify.com", via: "greenhouse", roles: [
    { role: "Senior Ruby Developer", arc: "rejected", start: 58 },
    { role: "Data Scientist, Merchant", arc: "applied", start: 161 },
    { role: "Staff Product Designer", arc: "cancelled", start: 112 },
  ] },
  { key: "airbnb", name: "Airbnb", domain: "airbnb.com", roles: [
    { role: "iOS Engineer", arc: "rejected", start: 37 },
    { role: "Trust & Safety Analyst", arc: "applied", start: 149 },
    { role: "Product Manager, Payments", arc: "rejected", start: 98 },
  ] },
  { key: "spotify", name: "Spotify", domain: "spotify.com", via: "greenhouse", roles: [
    { role: "Backend Engineer, Playback", arc: "interview", start: 174 },
    { role: "Machine Learning Engineer", arc: "rejectedLate", start: 49 },
    { role: "Engineering Manager, Ads", arc: "rejected", start: 91 },
  ] },
  { key: "duolingo", name: "Duolingo", domain: "duolingo.com", roles: [
    { role: "Learning Scientist", arc: "rejected", start: 63 },
    { role: "Android Engineer", arc: "applied", start: 152 },
  ] },
  { key: "monzo", name: "Monzo", domain: "monzo.com", roles: [
    { role: "Backend Engineer, Payments", arc: "onsite", start: 165 },
    { role: "Financial Crime Analyst", arc: "rejected", start: 55 },
    { role: "Product Designer", arc: "applied", start: 138 },
  ] },
  { key: "revolut", name: "Revolut", domain: "revolut.com", roles: [
    { role: "Risk Data Scientist", arc: "rejected", start: 42 },
    { role: "Mobile Engineer, Android", arc: "rejected", start: 105 },
  ] },
  { key: "wise", name: "Wise", domain: "wise.com", roles: [
    { role: "Platform Engineer", arc: "interview", start: 182 },
    { role: "Analytics Engineer", arc: "applied", start: 131 },
  ] },
  { key: "adyen", name: "Adyen", domain: "adyen.com", roles: [
    { role: "Java Engineer", arc: "rejectedLate", start: 28 },
    { role: "Implementation Consultant", arc: "applied", start: 128 },
    { role: "Site Reliability Engineer", arc: "rejected", start: 79 },
  ] },
  { key: "booking", name: "Booking", domain: "booking.com", roles: [
    { role: "Full Stack Developer", arc: "rejected", start: 31 },
    { role: "Product Owner, Search", arc: "applied", start: 124 },
    { role: "Data Engineer, Pricing", arc: "cancelled", start: 86 },
  ] },
  { key: "miro", name: "Miro", domain: "miro.com", roles: [
    { role: "Frontend Engineer, Canvas", arc: "interview", start: 177 },
    { role: "Customer Success Manager", arc: "applied", start: 120 },
  ] },
  { key: "zalando", name: "Zalando", domain: "zalando.de", via: "workday", roles: [
    { role: "Applied Scientist", arc: "rejected", start: 25 },
    { role: "Software Engineer, Checkout", arc: "applied", start: 117 },
    { role: "Engineering Manager", arc: "rejected", start: 101 },
  ] },
  { key: "klarna", name: "Klarna", domain: "klarna.com", roles: [
    { role: "Backend Engineer, Ledger", arc: "rejectedLate", start: 22 },
    { role: "Fraud Analyst", arc: "applied", start: 114 },
    { role: "Product Manager, Checkout", arc: "rejected", start: 76 },
  ] },
  // Personio is deliberately NOT here: it is an HR platform the classifier
  // knows as a relay, so mail *from* it can never resolve as the employer.
  { key: "celonis", name: "Celonis", domain: "celonis.com", roles: [
    { role: "Senior Frontend Engineer", arc: "interview", start: 169 },
    { role: "Solutions Consultant", arc: "applied", start: 111 },
  ] },
  { key: "gitlab", name: "GitLab", domain: "gitlab.com", via: "greenhouse", roles: [
    { role: "Backend Engineer, CI", arc: "rejected", start: 19 },
    { role: "Support Engineer", arc: "applied", start: 134 },
    { role: "Technical Writer", arc: "rejected", start: 94 },
  ] },
  { key: "elastic", name: "Elastic", domain: "elastic.co", roles: [
    { role: "Search Engineer", arc: "onsite", start: 163 },
    { role: "Developer Advocate", arc: "applied", start: 107 },
  ] },
  { key: "grafana", name: "Grafana Labs", domain: "grafana.com", via: "greenhouse", roles: [
    { role: "Observability Engineer", arc: "rejected", start: 16 },
    { role: "Frontend Engineer, Dashboards", arc: "applied", start: 104 },
  ] },
  { key: "supabase", name: "Supabase", domain: "supabase.com", via: "ashby", roles: [
    { role: "Postgres Engineer", arc: "interview", start: 186 },
    { role: "Developer Experience Engineer", arc: "applied", start: 100 },
  ] },
  { key: "posthog", name: "PostHog", domain: "posthog.com", via: "ashby", roles: [
    { role: "Full Stack Engineer", arc: "rejected", start: 13 },
    { role: "Product Analyst", arc: "applied", start: 97 },
  ] },
  { key: "sentry", name: "Sentry", domain: "sentry.io", roles: [
    { role: "Backend Engineer, Ingest", arc: "rejectedLate", start: 10 },
    { role: "Solutions Engineer", arc: "applied", start: 93 },
  ] },
  { key: "contentful", name: "Contentful", domain: "contentful.com", roles: [
    { role: "Platform Engineer", arc: "rejected", start: 7 },
    { role: "Partner Manager", arc: "applied", start: 90 },
  ] },
  { key: "n26", name: "N26", domain: "n26.com", roles: [
    { role: "Backend Engineer, Cards", arc: "cancelled", start: 46 },
    { role: "Data Protection Officer", arc: "applied", start: 87 },
  ] },
  { key: "soundcloud", name: "SoundCloud", domain: "soundcloud.com", via: "lever", roles: [
    { role: "Senior Android Engineer", arc: "rejected", start: 4 },
    { role: "Creator Support Lead", arc: "applied", start: 84 },
  ] },
  { key: "deliveryhero", name: "Delivery Hero", domain: "deliveryhero.com", via: "workday", roles: [
    { role: "Data Engineer, Logistics", arc: "offer", start: 141 },
    { role: "Product Manager, Rider App", arc: "rejected", start: 68 },
    { role: "Software Engineer, Vendor", arc: "applied", start: 81 },
  ] },
  { key: "traderepublic", name: "Trade Republic", domain: "traderepublic.com", via: "lever", roles: [
    { role: "Kotlin Engineer", arc: "interview", start: 172 },
    { role: "Quantitative Analyst", arc: "applied", start: 78 },
  ] },
  { key: "piedpiper", name: "Pied Piper", domain: "piedpiper.example", via: "ashby", roles: [
    { role: "Compression Engineer", arc: "offer", start: 136 },
    { role: "Head of Platform", arc: "rejected", start: 1 },
  ] },
  { key: "massivedynamic", name: "Massive Dynamic", domain: "massivedynamic.example", via: "greenhouse", roles: [
    { role: "Research Engineer", arc: "cancelled", start: 122 },
    { role: "Lab Operations Manager", arc: "applied", start: 65 },
  ] },
  { key: "cyberdyne", name: "Cyberdyne Systems", domain: "cyberdyne.example", via: "lever", roles: [
    { role: "Robotics Software Engineer", arc: "interview", start: 159 },
    { role: "Embedded Systems Engineer", arc: "applied", start: 60 },
  ] },
  { key: "soylent", name: "Soylent Corp", domain: "soylent.example", via: "workday", roles: [
    { role: "Supply Chain Analyst", arc: "rejected", start: 57 },
    { role: "Food Safety Specialist", arc: "applied", start: 54 },
  ] },
];

/** Message counts per arc, so `expand` and the tests agree on thread shape. */
const ARC_STEPS: Record<Arc, number> = {
  applied: 1,
  interview: 2,
  onsite: 3,
  offer: 3,
  rejected: 2,
  rejectedLate: 3,
  cancelled: 2,
};

function expand(c: CompanySpec, r: RoleSpec, seq: number): Thread {
  const relay = c.via ? VIA[c.via] : null;
  const from = relay ? relay.from(c.name) : `${c.name} <${c.mailbox ?? "careers"}@${c.domain}>`;
  const pick = <T,>(list: readonly T[]): T => list[seq % list.length]!;
  const messages: Message[] = [
    { date: day(r.start), from, body: pick(APPLIED)(r.role, c.name) },
  ];
  const step = (offset: number, body: string, attachments?: Message["attachments"]) =>
    messages.push({ date: day(r.start + offset), from, body, ...(attachments ? { attachments } : {}) });

  switch (r.arc) {
    case "applied":
      break;
    case "interview":
      step(12, pick(INTERVIEW)());
      break;
    case "onsite":
      step(11, pick(INTERVIEW)());
      step(24, pick(ONSITE)());
      break;
    case "offer":
      step(13, pick(INTERVIEW)());
      step(30, pick(OFFER)(), OFFER_ATTACHMENT);
      break;
    case "rejected":
      step(17, pick(REJECTED)());
      break;
    case "rejectedLate":
      step(12, pick(INTERVIEW)());
      step(33, pick(REJECTED)());
      break;
    case "cancelled":
      step(21, pick(CANCELLED)());
      break;
  }

  return {
    threadId: `demo:${c.key}-${seq}`,
    domain: relay ? relay.domain : c.domain,
    // the subject line carries role AND employer — the shape the classifier
    // reads when an ATS envelope hides both
    subject: `Your application for ${r.role} at ${c.name}`,
    messages,
  };
}

const GENERATED: Thread[] = COMPANIES.flatMap((c, ci) => c.roles.map((r, ri) => expand(c, r, ci * 7 + ri)));

/** The demo inbox: the nine originals plus the rest of the hunt. */
export const DEMO_THREADS: Thread[] = [...ANCHOR_THREADS, ...GENERATED];

/** What the fixture INTENDS each generated thread to say — the test asserts the
 *  classifier agrees, so a reworded template can never silently change the
 *  board's shape. Exported for the test only. */
export const DEMO_EXPECTATIONS = COMPANIES.flatMap((c, ci) =>
  c.roles.map((r, ri) => ({
    threadId: `demo:${c.key}-${ci * 7 + ri}`,
    company: c.name,
    role: r.role,
    status: r.arc === "onsite" ? "interview" : r.arc === "rejectedLate" ? "rejected" : r.arc,
    messages: ARC_STEPS[r.arc],
  })),
);
