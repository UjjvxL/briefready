import assert from "node:assert/strict";
import test from "node:test";
import { activityFor } from "../lib/thread-events.ts";

test("scope, GitHub, preview and check updates become short activity lines", () => {
  assert.deepEqual(activityFor("Update", "Proposed a scope revision: Collect a deposit"),
    { action: "proposed a scope change", detail: "Collect a deposit", tone: "warn", icon: "stack" });
  assert.equal(activityFor("Update", "Approved scope: Collect a deposit")?.action, "approved the scope");
  assert.equal(activityFor("Update", "Requested changes: Keep the old price")?.detail, "Keep the old price");
  assert.equal(activityFor("Update", "Created GitHub issue #12 for approved scope: Collect a deposit")?.action, "created GitHub issue #12");
  assert.equal(activityFor("Update", "Linked GitHub repository acme/site.")?.detail, "acme/site");
  const preview = activityFor("Update", "Linked a preview for Booking page: v2: https://preview.example.com/book");
  assert.equal(preview?.action, "linked a preview for Booking page: v2");
  assert.equal(preview?.href, "https://preview.example.com/book");
  const failed = activityFor("Update", "Acceptance check failed for Booking page: No deposit was charged.");
  assert.deepEqual([failed?.action, failed?.detail, failed?.tone], ["failed the check for Booking page", "No deposit was charged.", "risk"]);
  assert.equal(activityFor("Update", "Acceptance check passed for Booking page.")?.detail, undefined);
  assert.equal(activityFor("Update", "Booking page needs a retest because the approved scope changed.")?.standalone, true);
  assert.equal(activityFor("Update", "Closed this topic.")?.icon, "lock");
});

test("messages people write stay ordinary messages", () => {
  assert.equal(activityFor("Reply", "Approved scope: looks good"), null);
  assert.equal(activityFor("Update", "Preview will be ready tomorrow evening."), null);
  assert.equal(activityFor("Request", "Closed this topic."), null);
});
