// Recognise the updates the database writes into a thread (scope decisions, GitHub, previews, check results)
// so the conversation can show them as short activity lines instead of full chat bubbles.
// The texts mirror supabase/delivery.sql; anything else stays an ordinary message.

export type ActivityTone = "neutral" | "ok" | "warn" | "risk";
export type ActivityIcon = "stack" | "git" | "eye" | "check" | "close" | "next" | "lock";
export type Activity = {
  /** What happened, written to follow the person's name ("approved the scope"). */
  action: string;
  /** The scope summary, deliverable, repository or note the update is about. */
  detail?: string;
  /** True when the action is a whole sentence that needs no name in front of it. */
  standalone?: boolean;
  /** A web address to open, when the detail is one. */
  href?: string;
  tone: ActivityTone;
  icon: ActivityIcon;
};

type Rule = [RegExp, (match: RegExpMatchArray) => Activity];

const rules: Rule[] = [
  [/^Proposed a scope revision: ([\s\S]+)$/, (m) => ({ action: "proposed a scope change", detail: m[1], tone: "warn", icon: "stack" })],
  [/^Approved scope: ([\s\S]+)$/, (m) => ({ action: "approved the scope", detail: m[1], tone: "ok", icon: "stack" })],
  [/^Requested changes: ([\s\S]+)$/, (m) => ({ action: "asked for changes to the scope", detail: m[1], tone: "warn", icon: "stack" })],
  [/^Withdrew scope proposal: ([\s\S]+)$/, (m) => ({ action: "withdrew a scope proposal", detail: m[1], tone: "neutral", icon: "stack" })],
  [/^Created GitHub issue #(\d+) for approved scope: ([\s\S]+)$/,
    (m) => ({ action: "created GitHub issue #" + m[1], detail: m[2], tone: "ok", icon: "git" })],
  [/^Linked GitHub repository (\S+)\.$/, (m) => ({ action: "linked a GitHub repository", detail: m[1], tone: "neutral", icon: "git" })],
  [/^Unlinked the GitHub repository\.$/, () => ({ action: "unlinked the GitHub repository", tone: "neutral", icon: "git" })],
  [/^Linked a preview for (.+?): (\S+)$/, (m) => ({
    action: "linked a preview for " + m[1], detail: m[2], href: /^https?:\/\//i.test(m[2]) ? m[2] : undefined, tone: "neutral", icon: "eye",
  })],
  [/^Removed the preview link for (.+)\.$/, (m) => ({ action: "removed the preview link for " + m[1], tone: "neutral", icon: "eye" })],
  [/^Acceptance check (passed|failed|blocked) for (.+?)(?:: ([\s\S]+)|\.)$/, (m) => ({
    action: (m[1] === "passed" ? "passed the check for " : m[1] === "failed" ? "failed the check for " : "couldn’t test ") + m[2],
    detail: m[3],
    tone: m[1] === "passed" ? "ok" : m[1] === "failed" ? "risk" : "warn",
    icon: m[1] === "passed" ? "check" : "close",
  })],
  [/^(.+) needs a retest because the approved scope changed\.$/,
    (m) => ({ action: m[1] + " needs a retest because the scope changed", standalone: true, tone: "warn", icon: "eye" })],
  [/^Waiting on (client|builder): ([\s\S]+)$/, (m) => ({ action: "set the next step for the " + m[1], detail: m[2], tone: "neutral", icon: "next" })],
  [/^Cleared the next step\.$/, () => ({ action: "cleared the next step", tone: "neutral", icon: "next" })],
  [/^Closed this topic\.$/, () => ({ action: "closed this topic", tone: "neutral", icon: "lock" })],
];

/** Returns how to show an automatic update, or null for a message a person wrote. */
export function activityFor(kind: string, body: string): Activity | null {
  if (kind !== "Update") return null;
  for (const [pattern, describe] of rules) {
    const match = body.match(pattern);
    if (match) return describe(match);
  }
  return null;
}
