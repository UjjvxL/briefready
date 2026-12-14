// End-to-end journeys in real Chrome against a running app, a local Supabase stack and the mock GitHub.
// See docs/TESTING.md for setup. Usage: node tests/e2e/journeys.mjs
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { startMockGitHub } from "./mock-github.mjs";

const APP = process.env.E2E_APP_URL ?? "http://127.0.0.1:3100";
const SUPABASE = process.env.E2E_SUPABASE_URL ?? "http://127.0.0.1:54321";
const PUBLISHABLE = process.env.E2E_SUPABASE_KEY;
const SERVICE = process.env.E2E_SUPABASE_SERVICE_KEY;
const SHOTS = process.env.E2E_SCREENSHOTS ?? "test-results/e2e";
const ONLY = process.env.E2E_ONLY;
if (!PUBLISHABLE || !SERVICE) throw new Error("Set E2E_SUPABASE_KEY and E2E_SUPABASE_SERVICE_KEY (see docs/TESTING.md).");
mkdirSync(SHOTS, { recursive: true });

const run = Date.now().toString(36);
const storageKey = "sb-" + new URL(SUPABASE).hostname.split(".")[0] + "-auth-token";
const desktop = { width: 1280, height: 900 };
const phone = { width: 390, height: 844 };
const results = [];

async function account(name) {
  const email = name + "+" + run + "@e2e.test";
  const password = "E2e-password-" + run;
  const created = await fetch(SUPABASE + "/auth/v1/admin/users", {
    method: "POST",
    headers: { apikey: SERVICE, Authorization: "Bearer " + SERVICE, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  if (!created.ok) throw new Error("Couldn't create " + email + ": " + await created.text());
  const signedIn = await fetch(SUPABASE + "/auth/v1/token?grant_type=password", {
    method: "POST", headers: { apikey: PUBLISHABLE, "Content-Type": "application/json" }, body: JSON.stringify({ email, password }),
  });
  const session = await signedIn.json();
  if (!session.access_token) throw new Error("Couldn't sign in " + email + ": " + JSON.stringify(session));
  return { email, session };
}

async function browse(browser, who, viewport = desktop) {
  const context = await browser.newContext({ viewport, baseURL: APP, permissions: ["clipboard-read", "clipboard-write"] });
  if (who) {
    await context.addInitScript(([key, value]) => {
      if (!localStorage.getItem(key) && !sessionStorage.getItem("e2e-signed-out")) localStorage.setItem(key, value);
    }, [storageKey, JSON.stringify(who.session)]);
  }
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) => console.log("    [page error] " + error.message));
  return page;
}

async function step(name, action) {
  if (ONLY && !name.toLowerCase().includes(ONLY.toLowerCase())) return;
  const started = Date.now();
  try {
    await action();
    results.push({ name, ok: true });
    console.log("  ✔ " + name + " (" + (Date.now() - started) + " ms)");
  } catch (error) {
    results.push({ name, ok: false, error });
    let index = 0;
    for (const context of browser.contexts()) for (const page of context.pages()) {
      index += 1;
      console.log("    page " + index + ": " + page.url());
      await page.screenshot({ path: SHOTS + "/failure-" + index + ".png", fullPage: true }).catch(() => {});
    }
    console.log("  ✖ " + name + "\n    " + String(error?.message ?? error).split("\n").slice(0, 6).join("\n    "));
    throw error;
  }
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

async function shot(page, name) {
  await page.screenshot({ path: SHOTS + "/" + name + ".png", fullPage: true });
}

async function openPanel(page, tab) {
  const toggle = page.getByRole("button", { name: /Scope & delivery/ });
  if (await toggle.getAttribute("aria-expanded") !== "true") await toggle.click();
  if (tab) await page.getByRole("tab", { name: new RegExp("^" + tab) }).click();
}

async function waitText(page, text, timeout = 15000) {
  await page.getByText(text).first().waitFor({ timeout });
}

const browser = await chromium.launch({ channel: "chrome", headless: process.env.E2E_HEADED !== "1" });
const github = await startMockGitHub(4010);
let failed = false;

try {
  console.log("\nLanding page");
  await step("landing: the headline and buttons render first, a deep link opens its chapter, and the demo drafts the visitor's own request into Draft Studio", async () => {
    const page = await browse(browser, null);
    await page.goto("/");
    await page.getByRole("heading", { name: "From a messy message to a project you both agree on." }).waitFor();
    await page.getByRole("link", { name: "Start a brief" }).first().waitFor();
    await page.getByRole("link", { name: "Experience the workflow" }).waitFor();
    // Scrolling back to a chapter rebuilds it, so a link straight to one shows that chapter's words.
    await page.goto("/#rehearse");
    await page.getByRole("heading", { name: "Rehearse the launch before you build." }).waitFor();
    await page.goto("/");
    await page.getByRole("link", { name: "Experience the workflow" }).click();
    await page.locator("#demo-request").waitFor();
    // The demo runs in the tab: drafting sends nothing anywhere.
    const sent = [];
    page.on("request", (request) => {
      if (request.method() !== "GET" && !request.url().includes("/_next/")) sent.push(request.method() + " " + request.url());
    });
    await page.locator("#demo-request").fill("We run a bakery in Pune. Customers must see the menu with prices and photos. Maybe cake orders for pickup too? Launch before Diwali.");
    await page.getByRole("button", { name: "Draft the brief" }).click();
    await page.getByRole("heading", { name: "Your draft" }).waitFor();
    const result = await page.locator(".demo-result").innerText();
    expect(/Confirmed requirements/.test(result) && /Ambiguous expectations/.test(result), "The draft should group evidence and open decisions");
    expect(/Customers must see the menu with prices and photos/.test(result), "The draft should quote the visitor's own words");
    expect(sent.length === 0, "The demo should not send anything: " + sent.join(", "));
    await shot(page, "landing-desktop");
    await page.getByRole("button", { name: "Continue in Draft Studio" }).click();
    await page.waitForURL(/\/app\/brief$/);
    await waitText(page, "We run a bakery in Pune.");
    // The tab now holds that brief: a second demo draft waits for a decision instead of replacing it.
    await page.goto("/#workflow");
    await page.locator("#demo-request").fill("Need a portfolio site for my wedding photography. Clients should book a call.");
    await page.getByRole("button", { name: "Draft the brief" }).click();
    await page.getByRole("button", { name: "Continue in Draft Studio" }).click();
    await waitText(page, "This tab already holds a brief, so nothing was replaced.");
    await page.getByRole("button", { name: "Keep my brief" }).click();
    await page.waitForURL(/\/app$/);
    await waitText(page, "We run a bakery in Pune.");
    expect(!(await page.getByText("This tab already holds a brief").count()), "The offer should close");
    await page.context().close();
  });

  await step("landing: with reduced motion a phone gets the story as plain frames, no scene, and working feature controls", async () => {
    const context = await browser.newContext({ viewport: phone, baseURL: APP, reducedMotion: "reduce" });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto("/");
    await page.getByRole("heading", { name: "From a messy message to a project you both agree on." }).waitFor();
    await page.waitForSelector(".landing[data-mode='static']");
    await page.getByRole("heading", { name: "Rehearse the launch before you build." }).scrollIntoViewIfNeeded();
    await waitText(page, "12 days late");
    await page.getByRole("heading", { name: "Signed off, and kept that way." }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    expect(await page.locator(".landing").getAttribute("data-ready") !== "true", "No scene should load under reduced motion");
    await page.getByRole("tab", { name: /^GitHub issues/ }).click();
    await page.getByRole("button", { name: "Create issue" }).click();
    await waitText(page, "Simulated. Nothing was sent to GitHub.");
    await page.getByRole("tab", { name: /^Practice mode/ }).click();
    await waitText(page, "Acting as");
    await shot(page, "landing-phone-static");
    await context.close();
  });

  console.log("\nDraft studio (no account)");
  await step("judge demo: booking rehearsal, reply review and pending handoff check", async () => {
    const page = await browse(browser, null);
    await page.goto("/app?example=booking");
    await page.waitForURL(/\/app\/rehearsal$/);
    await waitText(page, "3 days late");
    await page.getByRole("button", { name: "Review a client reply" }).click();
    await page.waitForURL(/\/app\/handoff$/);
    await page.getByRole("button", { name: "Use sample reply" }).click();
    await page.getByRole("button", { name: "Preview changes" }).click();
    await waitText(page, "The expected date clears the launch conflict.");
    await page.getByRole("button", { name: "Approve and apply" }).click();
    await waitText(page, "Applied client reply");
    await page.getByRole("button", { name: "Plain text" }).click();
    const text = await page.getByLabel("Brief preview").inputValue();
    expect(/Handoff check \(pending\)/.test(text), "Handoff check should stay pending");
    expect(/approved booking URL is still needed/.test(text), "Missing URL should stay open");
    await shot(page, "studio-handoff");
    await page.context().close();
  });

  await step("fresh request: empty input is blocked, a draft survives reload, a deep link without a draft explains itself", async () => {
    const page = await browse(browser, null);
    await page.goto("/app/handoff");
    await waitText(page, "Start a brief first");
    await page.goto("/app");
    const build = page.getByRole("button", { name: /Build draft/ });
    expect(await build.isDisabled(), "Build draft should be disabled for an empty request");
    await page.getByLabel("Client request").fill("   ");
    expect(await build.isDisabled(), "Whitespace-only request should stay blocked");
    await page.getByLabel("Client request").fill("Build a contact page for the studio. Maybe add WhatsApp chat later. No payments for now.");
    await build.click();
    await page.waitForURL(/\/app\/brief$/);
    await waitText(page, "Build a contact page for the studio.");
    await page.reload();
    await waitText(page, "Maybe add WhatsApp chat later.");
    await page.getByRole("button", { name: /Rehearse launch/ }).click();
    await page.getByRole("button", { name: "Compare two options" }).click();
    await waitText(page, "Compare two ways to build it");
    await page.context().close();
  });

  console.log("\nShared threads: two people, three commitments");
  const builder = await account("builder");
  const client = await account("client");
  const outsider = await account("outsider");
  const solo = await account("solo");
  const title = "Booking launch " + run;
  let topicUrl = "";
  let decisionUrl = "";
  let pendingDecision = "";
  const builderPage = await browse(browser, builder);
  const clientPage = await browse(browser, client, phone);

  await step("builder creates a topic and invites the client; the client sees it", async () => {
    await builderPage.goto("/threads");
    await builderPage.getByRole("button", { name: "New topic" }).click();
    await builderPage.getByLabel("Topic", { exact: true }).fill(title);
    await builderPage.getByLabel("Other participant’s email").fill(client.email);
    await builderPage.getByRole("button", { name: "Create topic" }).click();
    await builderPage.getByRole("heading", { level: 2, name: title }).waitFor();
    topicUrl = builderPage.url();
    expect(/topic=[0-9a-f-]{36}/.test(topicUrl), "Topic link should carry the topic id");
    await builderPage.getByLabel("Your message").fill("The client wants deposits. Context: https://github.com/demo-builder/booking-site/issues/3");
    await builderPage.getByRole("button", { name: /Send message/ }).click();
    await waitText(builderPage, "The client wants deposits.");
    await clientPage.goto(topicUrl.replace(APP, ""));
    await clientPage.getByRole("heading", { level: 2, name: title }).waitFor();
    await waitText(clientPage, "The client wants deposits.");
  });

  await step("commitment 1: propose from a message (GitHub reference prefilled) and share to WhatsApp", async () => {
    await builderPage.getByRole("button", { name: "Use in scope review" }).first().click();
    const form = builderPage.locator(".coordination form.scope-form");
    expect(await form.getByLabel(/GitHub issue or pull request/).inputValue() === "https://github.com/demo-builder/booking-site/issues/3",
      "GitHub reference should be prefilled from the source message");
    await form.getByLabel(/What.s changing/).fill("Link the approved booking page");
    await form.getByLabel("Affected deliverable").fill("Booking page");
    await form.getByLabel("Proposed brief").fill("Book now opens the client’s existing booking page.");
    await form.getByLabel(/Acceptance check/).fill("On mobile, tap Book now and confirm the approved booking page opens.");
    await form.getByLabel("Launch deadline").fill("2026-12-11");
    await form.getByLabel("Dependency expected").fill("2026-12-10");
    await form.getByRole("button", { name: "Send for review" }).click();
    await waitText(builderPage, "Awaiting review");
    await builderPage.getByRole("button", { name: "Share for review" }).click();
    const whatsapp = await builderPage.getByRole("link", { name: /WhatsApp/ }).getAttribute("href");
    expect(whatsapp.startsWith("https://wa.me/?text="), "WhatsApp link should use wa.me");
    const message = decodeURIComponent(whatsapp.slice("https://wa.me/?text=".length));
    expect(message.includes("Change: Link the approved booking page"), "Message should name the change");
    decisionUrl = message.match(/https?:\/\/\S+\/decision\?\S+/)?.[0] ?? "";
    expect(decisionUrl, "Message should contain the decision link");
    await builderPage.getByRole("link", { name: /Instagram DM/ }).evaluate((link) => link.removeAttribute("target"));
    await builderPage.getByRole("link", { name: /Instagram DM/ }).evaluate((link) => link.addEventListener("click", (event) => event.preventDefault()));
    await builderPage.getByRole("link", { name: /Instagram DM/ }).click();
    expect((await builderPage.evaluate(() => navigator.clipboard.readText())).includes(decisionUrl), "Instagram should copy the message");
    await shot(builderPage, "share-sheet");
  });

  await step("commitment 1: the invited client opens the mobile decision page, sees the GitHub reference and approves", async () => {
    await clientPage.goto(decisionUrl.replace(/^https?:\/\/[^/]+/, ""));
    await waitText(clientPage, "Waiting for your decision");
    await clientPage.getByRole("heading", { level: 1, name: "Link the approved booking page" }).waitFor();
    await clientPage.getByRole("link", { name: /demo-builder\/booking-site#3/ }).waitFor();
    await shot(clientPage, "decision-mobile");
    await clientPage.getByRole("button", { name: "Approve this revision" }).dblclick();
    await waitText(clientPage, "Approved. The other participant will see it in the thread.");
    const alerts = (await clientPage.locator(".decision-sheet [role=alert], main [role=alert]").allTextContents()).filter((text) => text.trim());
    expect(!alerts.length, "A double tap should not surface an error: " + alerts.join(" | "));
    await clientPage.reload();
    await waitText(clientPage, "No GitHub issue yet.");
  });

  await step("decision links refuse outsiders, explain incomplete links and ask signed-out visitors to sign in", async () => {
    const intruder = await browse(browser, outsider, phone);
    await intruder.goto(decisionUrl.replace(/^https?:\/\/[^/]+/, ""));
    await waitText(intruder, "This scope change isn’t available");
    await intruder.goto("/decision?topic=nope");
    await waitText(intruder, "This link is incomplete");
    await intruder.context().close();
    const visitor = await browse(browser, null, phone);
    await visitor.goto(decisionUrl.replace(/^https?:\/\/[^/]+/, ""));
    await visitor.getByRole("button", { name: /Continue with Google/ }).waitFor();
    await visitor.context().close();
  });

  await step("commitment 2: builder connects GitHub, links one repository and previews the issue", async () => {
    await builderPage.reload();
    await openPanel(builderPage, "Scope");
    await builderPage.getByRole("button", { name: "Create GitHub issue" }).click();
    await waitText(builderPage, "No repository linked");
    await builderPage.getByRole("button", { name: "Link a repository" }).click();
    await builderPage.getByRole("link", { name: "Connect GitHub" }).click();
    await waitText(builderPage, "GitHub connected. Choose the repository for this topic.");
    await waitText(builderPage, "@demo-builder");
    const picker = builderPage.getByLabel("Choose a repository");
    const options = await picker.locator("option").allTextContents();
    expect(!options.some((option) => option.includes("old-site")), "Archived repositories should be hidden");
    await picker.selectOption("demo-builder/booking-site");
    await builderPage.getByRole("button", { name: "Link repository" }).click();
    await waitText(builderPage, "Linked demo-builder/booking-site.");
  });

  await step("commitment 2: create the issue once, then reuse the saved link after reload and repeat requests", async () => {
    await builderPage.getByRole("tab", { name: /^Scope/ }).click();
    await builderPage.getByRole("button", { name: "Create GitHub issue" }).click();
    await waitText(builderPage, "Booking page: Link the approved booking page");
    expect((await builderPage.locator(".issue-body").textContent()).includes("- [ ] On mobile, tap Book now"), "Preview should include the acceptance checklist");
    await builderPage.getByRole("button", { name: "Create issue in demo-builder/booking-site" }).dblclick();
    await builderPage.getByRole("link", { name: /GitHub issue #1/ }).waitFor();
    expect(github.issues.length === 1, "Exactly one issue should be created, got " + github.issues.length);
    await builderPage.reload();
    await openPanel(builderPage, "Scope");
    await builderPage.getByRole("link", { name: /GitHub issue #1/ }).waitFor();
    const token = await builderPage.evaluate((key) => JSON.parse(localStorage.getItem(key)).access_token, storageKey);
    const revisions = await (await fetch(SUPABASE + "/rest/v1/scope_revisions?select=id&status=eq.approved", {
      headers: { apikey: PUBLISHABLE, Authorization: "Bearer " + token },
    })).json();
    const again = await builderPage.evaluate(async ([revision, jwt]) => (await fetch("/api/github/issue", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + jwt }, body: JSON.stringify({ revision }),
    })).json(), [revisions[0].id, token]);
    expect(again.existing === true && again.number === 1, "A repeat request should return the saved issue");
    expect(github.issues.length === 1, "Repeat requests must not create more issues");
    await waitText(clientPage, "Approved"); // the client page is still open
    await shot(builderPage, "issue-created");
  });

  await step("commitment 3: builder links a preview; client records a passing result with evidence", async () => {
    await openPanel(builderPage, "Checks");
    await waitText(builderPage, "Not tested yet");
    await builderPage.getByRole("button", { name: "Link a preview" }).click();
    await builderPage.getByLabel(/Preview link for Booking page/).fill("https://booking-preview.example.com/book");
    await builderPage.getByRole("button", { name: "Save preview link" }).click();
    await waitText(builderPage, "Preview linked. The client is up next.");
    await clientPage.goto(topicUrl.replace(APP, ""));
    await openPanel(clientPage, "Checks");
    await clientPage.getByRole("link", { name: /booking-preview\.example\.com/ }).waitFor();
    await clientPage.getByRole("button", { name: "Record a result" }).click();
    await clientPage.getByText("It works as the acceptance check describes.").click();
    await clientPage.getByLabel("Evidence", { exact: true }).fill("Tapped Book now on iPhone; the booking page opened.");
    await clientPage.getByRole("button", { name: "Save result" }).click();
    await waitText(clientPage, "Result saved to this topic.");
    await clientPage.locator(".check-card .check-chip", { hasText: "Passed" }).first().waitFor();
  });

  await step("commitment 3: an approved change to the same deliverable sends its check back to Needs retest", async () => {
    await openPanel(clientPage, "Scope");
    await clientPage.getByRole("button", { name: "Propose a change" }).click();
    const form = clientPage.locator(".coordination form.scope-form");
    await form.getByLabel(/What.s changing/).fill("Collect a deposit at booking");
    await form.getByLabel("Affected deliverable").fill("booking page");
    await waitText(clientPage, "returns to “Needs retest”");
    await form.getByLabel(/Acceptance check/).fill("Book a test slot and confirm the deposit is charged.");
    await form.getByRole("button", { name: "Send for review" }).click();
    await waitText(clientPage, "Awaiting review");
    await builderPage.reload();
    await openPanel(builderPage, "Scope");
    await builderPage.getByRole("button", { name: "Approve this revision" }).click();
    await builderPage.getByText("1 check needs retest").waitFor();
    await openPanel(builderPage, "Checks");
    await builderPage.locator(".check-card .check-chip", { hasText: "Needs retest" }).waitFor();
    await waitText(builderPage, "Scope changed.");
    await waitText(builderPage, "Earlier scope");
    await shot(builderPage, "needs-retest");
  });

  await step("a failed retest with a screenshot puts the builder up next; the builder can open the evidence", async () => {
    await clientPage.reload();
    await openPanel(clientPage, "Checks");
    await clientPage.getByRole("button", { name: "Record retest result" }).click();
    await clientPage.getByText("I tried it and it doesn’t work as agreed.").click();
    const save = clientPage.getByRole("button", { name: "Save result" });
    expect(await save.isDisabled(), "A result without evidence should not be saveable");
    await clientPage.locator(".check-card").getByLabel("Choose attachment files").setInputFiles({
      name: "no-deposit.png", mimeType: "image/png",
      buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64"),
    });
    await clientPage.locator(".check-card").getByText("no-deposit.png").first().waitFor();
    await clientPage.getByLabel("Evidence", { exact: true }).fill("No deposit was charged on the test booking.");
    await save.click();
    await waitText(clientPage, "Result saved to this topic.");
    await builderPage.reload();
    await waitText(builderPage, "Fix Booking page so it passes its check");
    await openPanel(builderPage, "Checks");
    await builderPage.locator(".check-card").getByText("no-deposit.png").first().waitFor();
  });

  console.log("\nReliability: repeats, bad input and failures");
  await step("an inaccessible repository explains itself, releases the claim and a retry succeeds", async () => {
    await openPanel(builderPage, "GitHub");
    await builderPage.getByRole("button", { name: "Change", exact: true }).click();
    await builderPage.getByLabel("Or type owner/name").fill("demo-builder/no-access");
    await builderPage.getByRole("button", { name: "Link repository" }).click();
    await waitText(builderPage, "Linked demo-builder/no-access.");
    await builderPage.getByRole("tab", { name: /^Scope/ }).click();
    await builderPage.getByRole("button", { name: "Create GitHub issue" }).click();
    await builderPage.getByRole("button", { name: "Create issue in demo-builder/no-access" }).click();
    await waitText(builderPage, "GitHub couldn’t find this repository with your access.");
    expect(github.issues.length === 1, "A failed create must not record an issue");
    await builderPage.getByRole("tab", { name: /^GitHub/ }).click();
    await builderPage.getByRole("button", { name: "Change", exact: true }).click();
    await builderPage.getByLabel("Choose a repository").selectOption("demo-builder/booking-site");
    await builderPage.getByRole("button", { name: "Link repository" }).click();
    await waitText(builderPage, "Linked demo-builder/booking-site.");
    await builderPage.getByRole("tab", { name: /^Scope/ }).click();
    await builderPage.getByRole("button", { name: "Create GitHub issue" }).click();
    await builderPage.getByRole("button", { name: "Create issue in demo-builder/booking-site" }).click();
    await builderPage.getByRole("link", { name: /GitHub issue #2/ }).waitFor();
    expect(github.issues.length === 2, "The retry should create exactly one more issue");
  });

  await step("a double-clicked create or send makes one topic and one message; bad links are refused before sending", async () => {
    const repeat = "Double click " + run;
    await builderPage.goto("/threads");
    await builderPage.getByRole("button", { name: "New topic" }).click();
    await builderPage.getByLabel("Topic", { exact: true }).fill(repeat);
    await builderPage.getByLabel("Other participant’s email").fill(client.email);
    await builderPage.getByRole("button", { name: "Create topic" }).dblclick();
    await builderPage.getByRole("heading", { level: 2, name: repeat }).waitFor();
    await builderPage.getByLabel("Your message").fill("Only once, please.");
    await builderPage.getByRole("button", { name: /Send message/ }).dblclick();
    await waitText(builderPage, "Only once, please.");
    await builderPage.reload();
    await waitText(builderPage, "Only once, please.");
    expect(await builderPage.getByText("Only once, please.").count() === 1, "The message should be sent once");
    expect(await builderPage.locator("nav[aria-label=Topics]").getByText(repeat).count() === 1, "The topic should be created once");

    await openPanel(builderPage, "Scope");
    await builderPage.getByRole("button", { name: "Propose first brief" }).click();
    const form = builderPage.locator(".coordination form.scope-form");
    await form.getByLabel(/What.s changing/).fill("First brief");
    await form.getByLabel("Affected deliverable").fill("Landing page");
    await form.getByLabel("Proposed brief").fill("A one-page site.");
    await form.getByLabel(/Acceptance check/).fill("Open the page on mobile.");
    await form.getByLabel(/GitHub issue or pull request/).fill("https://gitlab.com/acme/site/issues/1");
    await form.getByRole("button", { name: "Send for review" }).click();
    await waitText(builderPage, "Use a GitHub issue or pull request link");
    expect(!(await builderPage.getByText("Awaiting review").count()), "An invalid link must not send the proposal");
    await form.getByLabel("Launch deadline").fill("2026-12-20");
    await form.getByLabel("Dependency expected").fill("2026-12-28");
    await form.getByLabel(/GitHub issue or pull request/).fill("");
    await form.getByRole("button", { name: "Send for review" }).dblclick();
    await waitText(builderPage, "Awaiting review");
    const token = await builderPage.evaluate((key) => JSON.parse(localStorage.getItem(key)).access_token, storageKey);
    const topicId = new URL(builderPage.url()).searchParams.get("topic");
    const pending = await (await fetch(SUPABASE + "/rest/v1/scope_revisions?select=id,status&topic_id=eq." + topicId, {
      headers: { apikey: PUBLISHABLE, Authorization: "Bearer " + token },
    })).json();
    expect(pending.length === 1, "A double-clicked proposal should create one revision, got " + pending.length);
    pendingDecision = "/decision?topic=" + topicId + "&revision=" + pending[0].id;
  });

  await step("losing the connection says so and recovers without a reload", async () => {
    await builderPage.context().setOffline(true);
    await waitText(builderPage, "Connection lost. Retrying…", 20000);
    await builderPage.context().setOffline(false);
    await builderPage.getByText("Connection lost. Retrying…").waitFor({ state: "detached", timeout: 20000 });
  });

  await step("the decision page keeps its buttons clear of the help button on a phone", async () => {
    await clientPage.goto(pendingDecision);
    await clientPage.getByRole("button", { name: "Request changes" }).waitFor();
    const button = await clientPage.getByRole("button", { name: "Request changes" }).boundingBox();
    const help = await clientPage.locator(".help-launcher").boundingBox();
    const overlap = button && help && help.x < button.x + button.width && help.x + help.width > button.x
      && help.y < button.y + button.height && help.y + help.height > button.y;
    expect(!overlap, "The help button should not cover Request changes");
    await clientPage.screenshot({ path: SHOTS + "/decision-viewport.png" });
  });
  await builderPage.context().close();
  await clientPage.context().close();

  console.log("\nPractice topic: one account, both roles");
  await step("a solo judge creates a practice topic, proposes as builder and approves as client", async () => {
    const page = await browse(browser, solo);
    await page.goto("/threads");
    await page.getByRole("button", { name: "Try a practice topic" }).click();
    await page.getByLabel("Topic", { exact: true }).fill("Practice " + run);
    await page.getByRole("button", { name: "Create practice topic" }).click();
    await page.getByText("Practice", { exact: true }).first().waitFor();
    await page.getByRole("button", { name: "Builder", pressed: true }).waitFor();
    await openPanel(page, "Scope");
    await page.getByRole("button", { name: "Propose first brief" }).click();
    const form = page.locator(".coordination form.scope-form");
    await form.getByLabel(/What.s changing/).fill("First brief");
    await form.getByLabel("Affected deliverable").fill("Landing page");
    await form.getByLabel("Proposed brief").fill("A one-page site with a contact form.");
    await form.getByLabel(/Acceptance check/).fill("Submit the form and see the message arrive.");
    await form.getByRole("button", { name: "Send for review" }).click();
    await waitText(page, "switch to client above to approve");
    await page.locator(".acting-as").getByRole("button", { name: "Client" }).click();
    await page.getByRole("button", { name: "Approve this revision" }).click();
    await waitText(page, "Agreed brief");
    await openPanel(page, "Checks");
    await page.getByRole("button", { name: "Record a result" }).waitFor();
    await page.locator(".acting-as").getByRole("button", { name: "Builder" }).click();
    await page.getByRole("button", { name: "Link a preview" }).waitFor();
    await shot(page, "practice-topic");
    await page.context().close();
  });
} catch {
  failed = true;
} finally {
  await browser.close();
  github.server.close();
  const passed = results.filter((result) => result.ok).length;
  console.log("\n" + passed + " of " + results.length + " journeys passed" + (failed ? " (stopped at the first failure)" : ""));
  process.exitCode = failed ? 1 : 0;
}
