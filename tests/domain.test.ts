import assert from "node:assert/strict";
import test from "node:test";
import { deadlineResult, exportBrief, openQuestions, prepareReply } from "../lib/domain.ts";
import { reviewCandidates } from "../lib/extraction.ts";
import { sampleDraft, sampleReply } from "../lib/sample.ts";
import { restoreWorkspace } from "../lib/session.ts";

test("each booking path uses its own dependency and the existing link can miss launch", () => {
  const booking = sampleDraft.booking!;
  assert.deepEqual(deadlineResult(booking, "external"), { status: "blocked", expected: "2026-12-14", days: 3 });
  assert.deepEqual(deadlineResult(booking, "onsite"), { status: "unknown", expected: "", days: null });
  assert.equal(deadlineResult({ ...booking, linkExpected: booking.launch }, "external").status, "fits");
  assert.equal(deadlineResult({ ...booking, linkExpected: "2026-02-30" }, "external").status, "unknown");
  assert.equal(deadlineResult({ ...booking, launch: "2026-12-31", linkExpected: "2027-01-01" }, "external").days, 1);
});

test("the reply preview leaves the original untouched and applying it leaves the handoff pending", () => {
  const booking = sampleDraft.booking!;
  const next = prepareReply(booking, sampleReply);
  assert.equal(booking.linkExpected, "2026-12-14");
  assert.equal(booking.path, null);
  assert.equal(next.linkExpected, "2026-12-10");
  assert.equal(deadlineResult(next, "external").status, "fits");
  const brief = exportBrief({ ...sampleDraft, booking: next, reply: sampleReply });
  assert.match(brief, /Handoff check \(pending\)/);
  assert.match(brief, /actual approved booking URL is still needed/);
  assert.doesNotMatch(brief, /Should Book now open your existing booking page/);
  assert.equal(prepareReply(booking, { ...sampleReply, linkExpected: "" }).linkExpected, booking.linkExpected);
  assert.equal(prepareReply(booking, { ...sampleReply, path: "onsite" }).linkExpected, booking.linkExpected);
});

test("drafts with unsupported quotes or missing approval keep items out of confirmed scope", () => {
  const source = "Online booking is required.";
  const items = reviewCandidates(source, { items: [
    { text: "Booking is required.", quote: source, question: null, status: "confirmed", kind: "deliverable", priority: "launch" },
    { text: "Payments are required.", quote: "Payments are required.", question: null, status: "confirmed", kind: "deliverable", priority: "scope" },
  ] });
  assert.equal(items[0].reviewed, false);
  assert.equal(items[1].status, "unclear");
  assert.equal(items[1].quote, null);
  assert.match(exportBrief({ source, items, booking: null, reply: null }), /## Confirmed\nNo reviewed items yet/);
});

test("questions keep the highest priority for duplicate text and put launch first", () => {
  const item = sampleDraft.items[2];
  const questions = openQuestions([
    { ...item, question: "Can you share the logo?", priority: "detail" },
    { ...item, question: "Which booking flow is required?", priority: "scope" },
    { ...item, question: "Which booking flow is required?", priority: "launch" },
  ]);
  assert.deepEqual(questions, [
    { text: "Which booking flow is required?", priority: "launch" },
    { text: "Can you share the logo?", priority: "detail" },
  ]);
});

test("the current session restores unsent input and old drafts still open", () => {
  const current = { draft: sampleDraft, source: "Unsent client update", stage: 1, preview: "onsite" };
  assert.deepEqual(restoreWorkspace(JSON.stringify(current)), current);
  assert.deepEqual(restoreWorkspace(JSON.stringify(sampleDraft))?.draft, sampleDraft);
  assert.equal(restoreWorkspace(JSON.stringify({ ...current, draft: { ...sampleDraft, items: [null] } })), null);
});
