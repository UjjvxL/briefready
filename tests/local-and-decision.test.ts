import assert from "node:assert/strict";
import test from "node:test";
import { decisionCard, exportBrief, readyToCompare, startDecision } from "../lib/domain.ts";
import type { Draft } from "../lib/domain.ts";
import { draftLocally } from "../lib/local-draft.ts";

test("a pasted request yields reviewable commitments, tentative items, and missing decisions without a provider", () => {
  const source = "Build a contact page. Maybe add a chatbot. No payments for now.";
  const items = draftLocally(source);
  assert.deepEqual(items.map((item) => item.status), ["confirmed", "unclear", "confirmed", "missing"]);
  assert(items.every((item) => !item.reviewed && (item.quote === null || source.includes(item.quote))));
  const draft: Draft = { source, items, booking: null, reply: null };
  assert.match(exportBrief(draft), /No confirmed deliverables yet/);
  items[0].reviewed = true;
  items[2].reviewed = true;
  assert.match(exportBrief(draft), /- \[ \] Build a contact page\./);
  assert.doesNotMatch(exportBrief(draft), /\[ \] No payments/);
  assert.match(exportBrief(draft), /## Original client request\n> Build a contact page/);
});

test("a new project's decision card compares both dependencies without inventing dates or recording a choice", () => {
  const decision = startDecision("Where should contact requests go?");
  assert.equal(readyToCompare(decision), false);
  decision.launch = "2026-12-11";
  decision.options[0] = { title: "Shared inbox", work: "Email each message.", dependency: "Inbox address",
    expected: "2026-12-09", check: "Submit the form and open the email in the shared inbox." };
  decision.options[1] = { title: "CRM", work: "Create a lead from each message.", dependency: "CRM access",
    expected: "", check: "Submit the form and find the lead in the CRM." };
  assert.equal(readyToCompare(decision), true);
  assert.match(decisionCard(decision), /CRM access[\s\S]*Timing still needs confirmation/);
  const draft: Draft = { source: "Build a contact page.", items: [], booking: null, reply: null, decision };
  assert.doesNotMatch(exportBrief(draft), /Recorded decision/);
  const approved = { ...decision, approved: { option: 0 as const, reply: "Use the shared inbox." } };
  const exported = exportBrief({ ...draft, decision: approved });
  assert.match(exported, /Recorded decision: Shared inbox/);
  assert.match(exported, /Handoff check \(pending\)\nSubmit the form/);
  assert.match(exported, /Reviewed client reply\nUse the shared inbox/);
});
