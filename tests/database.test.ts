import assert from "node:assert/strict";
import test from "node:test";
import type { PGlite } from "@electric-sql/pglite";
import { as, createDatabase, person, rpc } from "./support/database.ts";
import type { Person } from "./support/database.ts";

const builder = person(1, "builder@example.com");
const client = person(2, "client@example.com");
const outsider = person(3, "outsider@example.com");
const people = [builder, client, outsider];

type Row = Record<string, unknown>;

async function openTopic(db: PGlite, owner = builder, peer = client.email, role = "Builder") {
  const [topic] = await as<{ id: string }>(db, owner,
    "insert into public.topics(title, owner_role, peer_email) values ('Booking launch', $1, $2) returning id", [role, peer]);
  return topic.id;
}

function propose(db: PGlite, who: Person, topic: string, fields: Row = {}) {
  return rpc(db, who, "coordinate_topic", { topic, command: "propose", payload: {
    summary: "Link the approved booking page", deliverable: "Booking page", brief: "Book now opens the approved booking page.",
    acceptance: "On mobile, tap Book now and confirm the approved booking page opens.",
    launch: "2026-12-11", dependency: "2026-12-10", baseline: null, ...fields,
  } });
}

async function latestRevision(db: PGlite, who: Person, topic: string) {
  const [revision] = await as<Row & { id: number }>(db, who,
    "select * from public.scope_revisions where topic_id = $1 order by id desc limit 1", [topic]);
  return revision;
}

async function checks(db: PGlite, who: Person, topic: string) {
  return as<Row & { id: number }>(db, who, "select * from public.acceptance_checks where topic_id = $1 order by id", [topic]);
}

async function approvedBaseline(db: PGlite, topic: string) {
  await propose(db, builder, topic);
  const revision = await latestRevision(db, builder, topic);
  await rpc(db, client, "coordinate_topic", { topic, command: "approve", payload: { revision: revision.id } });
  return revision;
}

test("only the two participants can read a topic and its delivery records", async () => {
  const db = await createDatabase(people);
  const topic = await openTopic(db);
  await approvedBaseline(db, topic);
  for (const table of ["topics", "topic_events", "scope_revisions", "acceptance_checks"]) {
    const column = table === "topics" ? "id" : "topic_id";
    const sql = "select count(*)::int as n from public." + table + " where " + column + " = $1";
    assert.ok((await as<{ n: number }>(db, client, sql, [topic]))[0].n > 0, table + " visible to the client");
    assert.equal((await as<{ n: number }>(db, outsider, sql, [topic]))[0].n, 0, table + " hidden from outsiders");
  }
  await assert.rejects(rpc(db, outsider, "record_topic_event", { topic, action: "Reply", message: "Hi" }), /unavailable/);
  await assert.rejects(as(db, client, "update public.acceptance_checks set status = 'passed'"), /permission denied/);
  await assert.rejects(as(db, client, "insert into public.check_results(check_id) values (1)"), /permission denied/);
});

test("signed-in users cannot call internal helpers or write delivery tables directly", async () => {
  const db = await createDatabase(people);
  const topic = await openTopic(db);
  await assert.rejects(as(db, builder, "select public.open_member_topic($1)", [topic]), /permission denied/);
  await assert.rejects(as(db, builder, "select public.clean_materials($1, $2, '[]')", [topic, builder.id]), /permission denied/);
  await assert.rejects(as(db, builder, "update public.topics set github_repo = 'a/b'"), /permission denied/);
  await assert.rejects(as(db, builder, "update public.scope_revisions set issue_url = null"), /permission denied/);
});

test("practice topics use your own address and let one account act as both roles", async () => {
  const db = await createDatabase(people);
  await assert.rejects(openTopic(db, builder, builder.email), /row-level security/);
  await assert.rejects(as(db, builder,
    "insert into public.topics(title, owner_role, peer_email, practice) values ('Try it', 'Builder', $1, true)", [client.email]),
  /row-level security/);
  const [practice] = await as<{ id: string }>(db, builder,
    "insert into public.topics(title, owner_role, peer_email, practice) values ('Try it', 'Builder', $1, true) returning id", [builder.email]);

  await propose(db, builder, practice.id, { as: "Builder" } as Row);
  const revision = await latestRevision(db, builder, practice.id);
  assert.equal(revision.proposed_role, "Builder");
  await assert.rejects(rpc(db, builder, "coordinate_topic", { topic: practice.id, command: "approve",
    payload: { revision: revision.id, as: "Builder" } }), /belongs to the other participant/);
  await rpc(db, builder, "coordinate_topic", { topic: practice.id, command: "approve", payload: { revision: revision.id, as: "Client" } });
  assert.equal((await latestRevision(db, builder, practice.id)).resolved_role, "Client");

  await rpc(db, builder, "record_topic_event", { topic: practice.id, action: "Request", message: "Can we add deposits?", as_role: "Client" });
  const [message] = await as<Row>(db, builder, "select * from public.topic_events where topic_id = $1 and kind = 'Request'", [practice.id]);
  assert.equal(message.author_role, "Client");

  // In a normal topic the requested role is ignored: the owner stays the builder.
  const topic = await openTopic(db);
  await rpc(db, builder, "record_topic_event", { topic, action: "Reply", message: "Hello", as_role: "Client" });
  const [reply] = await as<Row>(db, client, "select * from public.topic_events where topic_id = $1", [topic]);
  assert.equal(reply.author_role, "Builder");
});

test("a scope proposal needs an acceptance check and accepts only GitHub issue or pull request links", async () => {
  const db = await createDatabase(people);
  const topic = await openTopic(db);
  await assert.rejects(propose(db, builder, topic, { acceptance: "  " }), /acceptance check/);
  await assert.rejects(propose(db, builder, topic, { github_ref: "https://gitlab.com/a/b/issues/1" }), /GitHub issue or pull request/);
  await assert.rejects(propose(db, builder, topic, { github_ref: "https://github.com/a/b/commits/1" }), /GitHub issue or pull request/);
  await assert.rejects(propose(db, builder, topic, { launch: "2026-02-30" }), /valid calendar date/);
  await assert.rejects(propose(db, builder, topic, { summary: "x".repeat(241) }), /240 characters/);
  await propose(db, builder, topic, { github_ref: "https://github.com/UjjvxL/briefready/pull/7" });
  const revision = await latestRevision(db, client, topic);
  assert.equal(revision.github_ref, "https://github.com/UjjvxL/briefready/pull/7");
  assert.equal(revision.proposed_role, "Builder");
  const [state] = await as<Row>(db, client, "select waiting_role, waiting_reason from public.topics where id = $1", [topic]);
  assert.deepEqual(state, { waiting_role: "Client", waiting_reason: "Review the proposed scope" });
});

test("the proposer cannot approve their own revision and a resolved review cannot be approved twice", async () => {
  const db = await createDatabase(people);
  const topic = await openTopic(db);
  await propose(db, builder, topic);
  const revision = await latestRevision(db, builder, topic);
  await assert.rejects(rpc(db, builder, "coordinate_topic", { topic, command: "approve", payload: { revision: revision.id } }),
    /belongs to the other participant/);
  await rpc(db, client, "coordinate_topic", { topic, command: "approve", payload: { revision: revision.id } });
  await assert.rejects(rpc(db, client, "coordinate_topic", { topic, command: "approve", payload: { revision: revision.id } }),
    /already been resolved/);
  await assert.rejects(propose(db, client, topic, { baseline: null }), /agreed brief changed/);
});

test("approving scope creates an acceptance check and a later approved change sends it back for retest", async () => {
  const db = await createDatabase(people);
  const topic = await openTopic(db);
  const first = await approvedBaseline(db, topic);
  let [check] = await checks(db, client, topic);
  assert.equal(check.status, "untested");
  assert.equal(check.criteria, "On mobile, tap Book now and confirm the approved booking page opens.");

  await rpc(db, builder, "coordinate_topic", { topic, command: "link_preview", payload: { check: check.id, url: "https://preview.example.com/book" } });
  assert.deepEqual((await as<Row>(db, client, "select waiting_role from public.topics where id = $1", [topic]))[0], { waiting_role: "Client" });
  await rpc(db, client, "record_check_result", { topic, acceptance: check.id, outcome: "passed", evidence: "Opened on iPhone." });
  [check] = await checks(db, client, topic);
  assert.equal(check.status, "passed");

  // A different deliverable leaves the passed check alone.
  await propose(db, client, topic, { deliverable: "Contact form", summary: "Add a contact form", baseline: first.id,
    acceptance: "Submit the form and see the message in the shared inbox." });
  let next = await latestRevision(db, client, topic);
  await rpc(db, builder, "coordinate_topic", { topic, command: "approve", payload: { revision: next.id } });
  assert.deepEqual((await checks(db, client, topic)).map((item) => [item.deliverable, item.status]),
    [["Booking page", "passed"], ["Contact form", "untested"]]);

  // A change to the same deliverable (matched without case or spacing) needs a retest.
  await propose(db, client, topic, { deliverable: "  booking   PAGE ", summary: "Collect a deposit at booking", baseline: next.id,
    acceptance: "Book a test slot and confirm the deposit is charged." });
  next = await latestRevision(db, client, topic);
  await rpc(db, builder, "coordinate_topic", { topic, command: "approve", payload: { revision: next.id } });
  [check] = await checks(db, client, topic);
  assert.equal(check.status, "needs_retest");
  assert.equal(check.retest_revision_id, next.id);
  assert.equal(check.criteria, "Book a test slot and confirm the deposit is charged.");
  assert.equal(check.deliverable, "Booking page", "The card keeps its first spelling");
  const events = await as<{ body: string }>(db, client, "select body from public.topic_events where topic_id = $1 order by id", [topic]);
  assert.ok(events.some(({ body }) => body === "Booking page needs a retest because the approved scope changed."));

  const results = await as<Row>(db, client, "select * from public.check_results where topic_id = $1", [topic]);
  assert.equal(results.length, 1);
  assert.equal(results[0].revision_id, first.id);
  assert.equal(results[0].preview_url, "https://preview.example.com/book");
});

test("only the builder links previews and only the client records results, always with evidence", async () => {
  const db = await createDatabase(people);
  const topic = await openTopic(db);
  await approvedBaseline(db, topic);
  const [check] = await checks(db, builder, topic);
  await assert.rejects(rpc(db, client, "coordinate_topic", { topic, command: "link_preview", payload: { check: check.id, url: "https://x.dev" } }),
    /Only the builder/);
  await assert.rejects(rpc(db, builder, "coordinate_topic", { topic, command: "link_preview", payload: { check: check.id, url: "javascript:alert(1)" } }),
    /full preview link/);
  await assert.rejects(rpc(db, builder, "record_check_result", { topic, acceptance: check.id, outcome: "passed", evidence: "Looks good" }),
    /client records/);
  await assert.rejects(rpc(db, client, "record_check_result", { topic, acceptance: check.id, outcome: "failed", evidence: "  " }),
    /Describe what you saw/);
  await assert.rejects(rpc(db, client, "record_check_result", { topic, acceptance: check.id, outcome: "skipped", evidence: "x" }),
    /passed, failed or blocked/);
  await rpc(db, client, "record_check_result", { topic, acceptance: check.id, outcome: "failed", evidence: "",
    evidence_url: "https://loom.example.com/v/1" });
  const [state] = await as<Row>(db, builder, "select waiting_role, waiting_reason from public.topics where id = $1", [topic]);
  assert.deepEqual(state, { waiting_role: "Builder", waiting_reason: "Fix Booking page so it passes its check" });
  const [event] = await as<Row>(db, builder, "select * from public.topic_events where topic_id = $1 order by id desc limit 1", [topic]);
  assert.equal(event.body, "Acceptance check failed for Booking page.");
  assert.deepEqual(event.attachments, [{ kind: "link", url: "https://loom.example.com/v/1" }]);
});

test("evidence files must be the client's own uploads in this topic", async () => {
  const db = await createDatabase(people);
  const topic = await openTopic(db);
  await approvedBaseline(db, topic);
  const [check] = await checks(db, client, topic);
  const path = topic + "/" + client.id + "/" + "11111111-2222-4333-8444-555555555555";
  await as(db, client, "insert into storage.objects(bucket_id, name, owner_id, metadata) values ('thread-attachments', $1, $2, $3)",
    [path, client.id, JSON.stringify({ size: 2048, mimetype: "image/png" })]);
  const foreign = topic + "/" + builder.id + "/" + "11111111-2222-4333-8444-666666666666";
  await assert.rejects(rpc(db, client, "record_check_result", { topic, acceptance: check.id, outcome: "blocked",
    materials: [{ kind: "file", path: foreign, name: "shot.png" }] }), /Invalid file attachment/);
  await rpc(db, client, "record_check_result", { topic, acceptance: check.id, outcome: "blocked", evidence: "Preview asks for a password.",
    materials: [{ kind: "file", path, name: "shot.png" }] });
  const [event] = await as<Row>(db, builder, "select attachments from public.topic_events where topic_id = $1 order by id desc limit 1", [topic]);
  assert.deepEqual(event.attachments, [{ kind: "file", path, name: "shot.png", bytes: 2048, mime: "image/png" }]);
  // The builder can now read the evidence file through the existing storage policy.
  const visible = await as<Row>(db, builder, "select name from storage.objects where name = $1", [path]);
  assert.equal(visible.length, 1);
});

test("GitHub issues are builder-only, need approval and a linked repository, and reuse the saved link", async () => {
  const db = await createDatabase(people);
  const topic = await openTopic(db);
  await propose(db, builder, topic);
  const pending = await latestRevision(db, builder, topic);
  await assert.rejects(rpc(db, builder, "claim_revision_issue", { revision: pending.id }), /approved revision/);
  await rpc(db, client, "coordinate_topic", { topic, command: "approve", payload: { revision: pending.id } });
  await assert.rejects(rpc(db, builder, "claim_revision_issue", { revision: pending.id }), /Link a GitHub repository/);
  await assert.rejects(rpc(db, client, "coordinate_topic", { topic, command: "link_repo", payload: { repo: "acme/site" } }), /Only the builder/);
  await assert.rejects(rpc(db, builder, "coordinate_topic", { topic, command: "link_repo", payload: { repo: "not a repo" } }), /owner\/name/);
  await rpc(db, builder, "coordinate_topic", { topic, command: "link_repo", payload: { repo: "Acme/site" } });
  await assert.rejects(rpc(db, client, "claim_revision_issue", { revision: pending.id }), /Only the builder/);
  await assert.rejects(rpc(db, outsider, "claim_revision_issue", { revision: pending.id }), /unavailable/);

  const [{ result: claim }] = await rpc(db, builder, "claim_revision_issue", { revision: pending.id }) as { result: Row }[];
  assert.equal(claim.status, "claimed");
  assert.equal(claim.repo, "Acme/site");
  assert.equal(claim.acceptance, "On mobile, tap Book now and confirm the approved booking page opens.");
  await assert.rejects(rpc(db, builder, "claim_revision_issue", { revision: pending.id }), /already being created/);
  await assert.rejects(rpc(db, builder, "record_revision_issue", { revision: pending.id, url: "https://github.com/evil/repo/issues/4", issue: 4 }),
    /does not match/);
  await rpc(db, builder, "record_revision_issue", { revision: pending.id, url: "https://github.com/acme/Site/issues/4", issue: 4 });
  const [{ result: again }] = await rpc(db, builder, "claim_revision_issue", { revision: pending.id }) as { result: Row }[];
  assert.deepEqual(again, { status: "existing", url: "https://github.com/acme/Site/issues/4", number: 4, repo: "Acme/site" });
  const revision = await latestRevision(db, client, topic);
  assert.equal(revision.issue_url, "https://github.com/acme/Site/issues/4");

  // A failed GitHub request releases the claim so the builder can try again.
  await propose(db, client, topic, { summary: "Collect a deposit", baseline: pending.id });
  const second = await latestRevision(db, builder, topic);
  await rpc(db, builder, "coordinate_topic", { topic, command: "approve", payload: { revision: second.id } });
  await rpc(db, builder, "claim_revision_issue", { revision: second.id });
  await rpc(db, builder, "release_revision_issue", { revision: second.id });
  const [{ result: retry }] = await rpc(db, builder, "claim_revision_issue", { revision: second.id }) as { result: Row }[];
  assert.equal(retry.status, "claimed");
});

test("a closed topic rejects new messages, scope actions, results and issues", async () => {
  const db = await createDatabase(people);
  const topic = await openTopic(db);
  const revision = await approvedBaseline(db, topic);
  const [check] = await checks(db, client, topic);
  await rpc(db, client, "record_topic_event", { topic, action: "Close" });
  await assert.rejects(rpc(db, builder, "record_topic_event", { topic, action: "Reply", message: "One more thing" }), /closed/);
  await assert.rejects(propose(db, builder, topic, { baseline: revision.id }), /closed/);
  await assert.rejects(rpc(db, client, "record_check_result", { topic, acceptance: check.id, outcome: "passed", evidence: "ok" }), /closed/);
  await assert.rejects(rpc(db, builder, "claim_revision_issue", { revision: revision.id }), /closed/);
  await assert.rejects(rpc(db, builder, "record_topic_event", { topic, action: "Close" }), /closed/);
  // History stays readable after closing.
  const history = await as(db, builder, "select id from public.topic_events where topic_id = $1", [topic]);
  assert.ok(history.length >= 3);
});

test("the delivery migration can be applied again without losing data", async () => {
  const db = await createDatabase(people);
  const topic = await openTopic(db);
  await approvedBaseline(db, topic);
  const { readFileSync } = await import("node:fs");
  await db.exec(readFileSync(new URL("../supabase/delivery.sql", import.meta.url), "utf8"));
  assert.equal((await checks(db, client, topic)).length, 1);
  await rpc(db, client, "record_topic_event", { topic, action: "Reply", message: "Still works" });
});
