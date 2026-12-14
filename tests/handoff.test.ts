import assert from "node:assert/strict";
import test from "node:test";
import type { Draft } from "../lib/domain.ts";
import { handoffKey, readHandoff, removeHandoff, saveHandoff } from "../lib/handoff.ts";
import { draftLocally } from "../lib/local-draft.ts";
import { parseDraft } from "../lib/session.ts";

// The hand-off lives in the tab's sessionStorage; Node has none, so the tests use a small stand-in.
const store = new Map<string, string>();
Object.assign(globalThis, {
  sessionStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  },
});

const source = "Need a website like Airbnb, something simple, preferably by next Friday.";
const demo: Draft = { source, items: draftLocally(source), booking: null, reply: null };

test("the landing page's draft reaches Draft Studio intact, once", () => {
  store.clear();
  saveHandoff(demo, 1_000);
  const arrived = parseDraft(readHandoff(2_000));
  assert.deepEqual(arrived, demo);
  removeHandoff();
  assert.equal(readHandoff(2_000), null);
});

test("a hand-off older than half an hour is dropped instead of opened", () => {
  store.clear();
  saveHandoff(demo, 0);
  assert.equal(readHandoff(31 * 60 * 1000), null);
  assert.equal(store.has(handoffKey), false);
});

test("anything in the hand-off slot that is not a draft is refused", () => {
  store.clear();
  store.set(handoffKey, "{not json");
  assert.equal(readHandoff(), null);
  store.set(handoffKey, JSON.stringify({ expires: Date.now() + 60_000, draft: { source: 42, items: "none" } }));
  assert.equal(parseDraft(readHandoff()), null);
  assert.equal(parseDraft(null), null);
});
