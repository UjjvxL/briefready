// Words for the landing page. The story's client request is real input: run through draftLocally it
// gives exactly the confirmed items, unclear items and questions the case sorts on screen.

export const hero = {
  title: "From a messy message to a project you both agree on.",
  text: "Turn client conversations into clear requirements, test decisions before building, and verify what gets delivered.",
};

/** What the drafting engine returns for the story's request, in the groups the case sorts it into. */
export const sorted = {
  evidence: [
    { text: "Guests must see photos and the price of each stay.", from: "Voice note" },
    { text: "Use our logo and colours.", from: "Brand guide.pdf" },
  ],
  unclear: [
    { text: "Need a website like Airbnb, something simple, preferably by next Friday.", from: "Chat message" },
    { text: "Maybe online payments too?", from: "Voice note" },
  ],
  questions: [
    "What calendar date should we use, and what must be ready by then?",
    "Can you confirm whether this should be part of the first delivery?",
  ],
};

export const launchOptions = [
  { name: "Option A", title: "Launch without payments", work: "Listings with photos and prices, and an enquiry form.", needs: "Nothing to wait for", result: "Fits the launch", fits: true },
  { name: "Option B", title: "Online payments at launch", work: "Listings, dates and checkout for each stay.", needs: "Payment account approval, in 3 weeks", result: "12 days late", fits: false },
] as const;

export const threadStory = {
  client: "Let’s launch without payments. We can add them after.",
  builder: "Revision 2 is ready for you to approve.",
  scope: "Listings and an enquiry form",
  check: "Each stay shows its photos and price.",
  issue: "Listings and enquiry form: launch without online payments",
};

export type Chapter = {
  id: string;
  name: string;
  /** The share of the story's scroll this chapter owns. */
  range: [number, number];
  tone: "dark" | "light";
  title: string;
  text: string;
};

export const chapters: Chapter[] = [
  {
    id: "collect", name: "Collect", range: [0.15, 0.3], tone: "dark",
    title: "Clients don’t send specs. They send this.",
    text: "A chat message, a voice note, a photo of a sketch and a PDF. Send the text from Chrome, dictate what you heard, and attach the rest to the thread.",
  },
  {
    id: "open", name: "Open", range: [0.3, 0.45], tone: "dark",
    title: "Every line keeps its source.",
    text: "Each item holds on to the exact words it came from, so the brief never drifts into guesswork. Nothing counts as confirmed until you review it.",
  },
  {
    id: "sort", name: "Sort", range: [0.45, 0.6], tone: "dark",
    title: "Evidence, uncertainties and questions.",
    text: "Firm requests become confirmed requirements. Hedged or vague wording is marked unclear, missing essentials are flagged, and each gap becomes a question for the client.",
  },
  {
    id: "rehearse", name: "Rehearse", range: [0.6, 0.75], tone: "light",
    title: "Rehearse the launch before you build.",
    text: "Put two ways of doing the work side by side. BriefReady checks each dependency date against the launch and shows which one fits. It never invents dates.",
  },
  {
    id: "agree", name: "Agree", range: [0.75, 0.9], tone: "light",
    title: "Approve, build and verify in one thread.",
    text: "The client approves the revision from their phone. You create a GitHub issue from it, and they check the preview against the acceptance check.",
  },
  {
    id: "signoff", name: "Sign off", range: [0.9, 1], tone: "dark",
    title: "Signed off, and kept that way.",
    text: "The approved brief goes back in the case. If a later change touches a deliverable, its check returns to Needs retest.",
  },
];

export const demoExamples = [
  { label: "Airbnb-style site", text: "Need a website like Airbnb, something simple, preferably by next Friday." },
  { label: "Café ordering", text: "We need a menu website for our café. Customers must be able to order for pickup. Maybe delivery too? Launch by March 3." },
  { label: "Hindi request", text: "हमें होटल के लिए नई वेबसाइट चाहिए। कमरों की फोटो और कीमत दिखनी चाहिए। शायद ऑनलाइन पेमेंट भी। 20 जनवरी तक लाइव करना है।" },
];

export type FeatureKey = "extension" | "share" | "history" | "practice" | "assistant" | "github" | "verify" | "acceptance";

export const features: { key: FeatureKey; name: string; summary: string }[] = [
  { key: "extension", name: "Chrome extension", summary: "Select a client’s message on any page and send it to BriefReady." },
  { key: "share", name: "WhatsApp and Instagram", summary: "Send one exact revision for review where the client already talks." },
  { key: "history", name: "Revision history", summary: "Every proposal and its outcome, in order." },
  { key: "practice", name: "Practice mode", summary: "Play client and builder from one account." },
  { key: "assistant", name: "AI assistance", summary: "Answers about the product, and reply drafts where Chrome supports it." },
  { key: "github", name: "GitHub issues", summary: "Turn an approved revision into an issue, previewed first." },
  { key: "verify", name: "Client verification", summary: "The client checks the preview and records the result." },
  { key: "acceptance", name: "Acceptance testing", summary: "One check per deliverable, reopened when scope changes." },
];
