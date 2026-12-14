import { dateImpact, formatDate } from "./domain.ts";

export type ShareableRevision = {
  id: number;
  summary: string;
  deliverable: string;
  launch_on: string | null;
  dependency_on: string | null;
  status: "pending" | "approved" | "changes_requested" | "withdrawn";
};

export const instagramInbox = "https://www.instagram.com/direct/inbox/";

export function decisionLink(origin: string, topic: string, revision: number) {
  const link = new URL("/decision", origin);
  link.searchParams.set("topic", topic);
  link.searchParams.set("revision", String(revision));
  return link.href;
}

/** A plain-text message that reads well in WhatsApp, Instagram DMs, SMS or email. */
export function shareMessage(topicTitle: string, revision: ShareableRevision, link: string) {
  const opening = revision.status === "pending"
    ? "Please review this scope change for “" + topicTitle.trim() + "”."
    : revision.status === "approved"
      ? "Here is the approved scope for “" + topicTitle.trim() + "”."
      : "Here is a scope revision for “" + topicTitle.trim() + "”.";
  const timing = revision.launch_on || revision.dependency_on
    ? "Launch " + formatDate(revision.launch_on ?? "", true) + " · " + dateImpact(revision.launch_on ?? "", revision.dependency_on ?? "")
    : null;
  return [
    opening,
    "",
    "Change: " + revision.summary.trim(),
    "Deliverable: " + revision.deliverable.trim(),
    timing,
    "",
    (revision.status === "pending" ? "Approve or request changes here: " : "Open it here: ") + link,
    "Sign in with the Google account this topic was shared with.",
  ].filter((part) => part !== null).join("\n");
}

export function whatsappLink(message: string) {
  return "https://wa.me/?text=" + encodeURIComponent(message);
}
