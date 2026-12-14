export type ThreadRole = "Client" | "Builder";
export const otherRole = (role: ThreadRole): ThreadRole => (role === "Client" ? "Builder" : "Client");

export type RevisionStatus = "pending" | "approved" | "changes_requested" | "withdrawn";

export type ScopeRevision = {
  id: number;
  baseline_id: number | null;
  source_event: number | null;
  proposed_by: string;
  proposed_role: ThreadRole | null;
  resolved_by: string | null;
  resolved_role: ThreadRole | null;
  summary: string;
  deliverable: string;
  brief: string;
  acceptance_check: string | null;
  github_ref: string | null;
  launch_on: string | null;
  dependency_on: string | null;
  status: RevisionStatus;
  created_at: string;
  resolved_at: string | null;
  review_note: string | null;
  issue_url: string | null;
  issue_number: number | null;
  issue_repo: string | null;
};

export type CheckStatus = "untested" | "passed" | "failed" | "blocked" | "needs_retest";
export type CheckOutcome = "passed" | "failed" | "blocked";

export type AcceptanceCheck = {
  id: number;
  deliverable: string;
  deliverable_key: string;
  criteria: string;
  revision_id: number;
  status: CheckStatus;
  preview_url: string | null;
  preview_set_at: string | null;
  retest_revision_id: number | null;
  updated_at: string;
};

export type CheckResult = {
  id: number;
  check_id: number;
  revision_id: number;
  event_id: number | null;
  outcome: CheckOutcome;
  evidence: string;
  evidence_url: string | null;
  preview_url: string | null;
  recorded_by: string;
  recorded_role: ThreadRole;
  created_at: string;
};

export const revisionLabels: Record<RevisionStatus, string> = {
  pending: "Awaiting review",
  approved: "Approved",
  changes_requested: "Changes requested",
  withdrawn: "Withdrawn",
};

export const checkLabels: Record<CheckStatus, string> = {
  untested: "Not tested yet",
  passed: "Passed",
  failed: "Failed",
  blocked: "Blocked",
  needs_retest: "Needs retest",
};

export const outcomeHelp: Record<CheckOutcome, string> = {
  passed: "It works as the acceptance check describes.",
  failed: "I tried it and it doesn’t work as agreed.",
  blocked: "I couldn’t run the check (no access, broken preview, missing data).",
};

/** The same normalization the database uses to match a deliverable across revisions. */
export function deliverableKey(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

/** The role this person acts in: their real role, or the chosen role in a practice topic. */
export function participantRole(topic: { owner_id: string; owner_role: ThreadRole; practice?: boolean }, user: string, acting?: ThreadRole): ThreadRole {
  if (topic.practice) return acting ?? topic.owner_role;
  return topic.owner_id === user ? topic.owner_role : otherRole(topic.owner_role);
}

export function authorRole(topic: { owner_id: string; owner_role: ThreadRole }, entry: { author_id: string; author_role?: ThreadRole | null }): ThreadRole {
  if (entry.author_role) return entry.author_role;
  return entry.author_id === topic.owner_id ? topic.owner_role : otherRole(topic.owner_role);
}

export function checkSummary(checks: AcceptanceCheck[]) {
  const retest = checks.filter((check) => check.status === "needs_retest").length;
  const failing = checks.filter((check) => check.status === "failed" || check.status === "blocked").length;
  const passed = checks.filter((check) => check.status === "passed").length;
  return { retest, failing, passed, total: checks.length };
}
