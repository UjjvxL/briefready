import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateHelp } from "../lib/help-math.ts";
import { matchHelp } from "../lib/product-help.ts";

test("the assistant calculates arithmetic and handles pricing without a model", () => {
  assert.match(calculateHelp("What is 12.5% of ₹4,800?")!, /^₹600\n/);
  assert.match(calculateHelp("10% discount on ₹2,500")!, /₹2,250/);
  assert.match(calculateHelp("2 + 3 × (4 + 1)")!, /^17\n/);
  assert.match(calculateHelp("2^3^2")!, /^512\n/);
  assert.match(calculateHelp("-2^2")!, /^-4\n/);
  assert.match(calculateHelp("0.1 + 0.2")!, /^0.3\n/);
  assert.equal(calculateHelp("10/0"), "Division by zero is undefined.");
  assert.equal(calculateHelp("2026-12-07"), undefined);
  assert.equal(calculateHelp("4 + fetch('/secret')"), undefined);
});

test("product examples get specific help while general questions can reach the model", () => {
  assert.equal(matchHelp("why should i use this ?")?.id,"benefit");
  assert.equal(matchHelp("definition of breif?")?.id,"definition");
  assert.equal(matchHelp("Where do I upload a PDF?")?.id,"attachments");
  assert.equal(matchHelp("What is scope creep?"),undefined);
  assert.equal(matchHelp("What does a database index do?"),undefined);
});
