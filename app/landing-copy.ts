// Words used on the landing page, kept apart from the layout.

/** Things clients actually say. They run across the page in the marquee. */
export const phrases = [
  "can we launch Friday?",
  "same as our old site?",
  "deposit ₹500",
  "one more thing…",
  "Razorpay is fine",
  "what about Hindi?",
  "no extra cost, right?",
  "WhatsApp me the link",
  "keep it simple",
  "by end of month?",
  "mobile first",
  "approved!",
];

/** The three steps, told from the client's side as the phone shows them. */
export const steps = [
  {
    title: "Brief",
    text: "Your client writes the way they always do. You paste the messages in and send back one clear brief.",
  },
  {
    title: "Approve",
    text: "They open it on their phone and approve the scope, or ask for changes. No app and no account.",
  },
  {
    title: "Verify",
    text: "Every deliverable has a check they can run. When the scope changes, its result goes back to Needs retest.",
  },
];

export type FeatureKey = "share" | "github" | "hindi" | "studio" | "private" | "practice";

export const features: { key: FeatureKey; title: string; text: string }[] = [
  { key: "share", title: "WhatsApp and Instagram", text: "Send a brief or a scope change as a message. It opens on any phone." },
  { key: "github", title: "GitHub issues", text: "Approved scope becomes an issue in your repository, with its acceptance check." },
  { key: "hindi", title: "English and हिन्दी", text: "Dictate the client’s message in either language and draft from it." },
  { key: "studio", title: "No sign-up to draft", text: "The studio needs no account. Drafts stay in your browser tab." },
  { key: "private", title: "Private threads", text: "A shared thread is visible only to the people in it." },
  { key: "practice", title: "Practice first", text: "Walk through the finished booking example before you send anything real." },
];
