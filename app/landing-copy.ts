// Words used by the landing page's hero scene and its static fallback. Kept apart from the scene so the
// page can show the brief without loading the 3D code.

/** Fragments of a client's messages. They drift as paper slips before settling into the brief. */
export const phrases = [
  "add online booking",
  "by 11 December",
  "same as our old site?",
  "deposit ₹500",
  "Razorpay is fine",
  "mobile first",
  "can we launch Friday?",
  "link or a form?",
  "also confirmation emails",
  "maybe payments later",
  "keep it simple",
  "send me a preview",
  "logo in the header",
  "one more thing…",
  "what about Hindi?",
  "a Book now button",
  "no extra cost, right?",
  "open slots only",
  "call me after 6",
  "WhatsApp me the link",
  "by end of month?",
  "approved!",
];

/** The brief those words become. */
export const brief = {
  label: "Project brief",
  title: "Booking page launch",
  agreed: "Agreed with the client on 4 December",
  rows: [
    ["Deliverable", "Booking page with a Book now button"],
    ["Deadline", "11 December"],
    ["Open question", "Link to the old booking page, or book on the new site?"],
    ["Acceptance check", "On a phone, book a test slot and see the ₹500 deposit charged"],
  ] as const,
  stamp: "Approved by the client",
};
