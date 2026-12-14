// Try Shared Threads locally without setting up Google sign-in.
// Starts the app against the local Supabase stack with a stand-in GitHub, creates a demo builder and client,
// and opens two signed-in Chrome windows: the builder (desktop) and the client (phone size).
// To use real GitHub instead of the stand-in, put GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in .env.local
// and add http://127.0.0.1:3000/api/github/callback as a redirect URL in the GitHub OAuth App.
// Requires Docker, Google Chrome and `npx supabase@3 start`. Usage: npm run demo:local
import { spawn, spawnSync } from "node:child_process";
import { chromium } from "playwright-core";
import { startMockGitHub } from "../tests/e2e/mock-github.mjs";
import { applyMigrations, localStatus } from "./local-supabase.mjs";

try { process.loadEnvFile(".env.local"); } catch {}
const port = process.env.DEMO_PORT ?? "3000";
const origin = "http://127.0.0.1:" + port;
const status = localStatus();
applyMigrations();
const realGitHub = Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET);
const github = realGitHub ? null : await startMockGitHub(4010);

const appEnv = {
  ...process.env,
  // Always the local database, even if .env.local points at production.
  NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY,
  ...(github ? { GITHUB_CLIENT_ID: "demo-client", GITHUB_CLIENT_SECRET: "demo-secret", GITHUB_API_URL: github.url, GITHUB_WEB_URL: github.url } : {}),
};
if (process.env.DEMO_SKIP_BUILD !== "1") {
  console.log("Building the app against the local stack (about a minute)…");
  const build = spawnSync("npx", ["next", "build"], { env: appEnv, stdio: ["ignore", "ignore", "inherit"] });
  if (build.status !== 0) process.exit(build.status ?? 1);
}
const server = spawn("npx", ["next", "start", "-p", port, "-H", "127.0.0.1"], { env: appEnv, stdio: ["ignore", "ignore", "inherit"], detached: true });
const stop = () => { try { process.kill(-server.pid, "SIGTERM"); } catch {} github?.server.close(); };
process.on("exit", stop);
process.on("SIGINT", () => process.exit(0));
process.on("SIGTERM", () => process.exit(0));
for (let attempt = 0; ; attempt += 1) {
  try { if ((await fetch(origin)).ok) break; } catch {}
  if (attempt > 120) { console.error("The app didn't start on " + origin); process.exit(1); }
  await new Promise((resolve) => setTimeout(resolve, 500));
}

const admin = { apikey: status.SECRET_KEY, Authorization: "Bearer " + status.SECRET_KEY, "Content-Type": "application/json" };
async function person(email) {
  const password = "demo-password-123";
  // Creating an existing user fails harmlessly; either way we then sign in.
  await fetch(status.API_URL + "/auth/v1/admin/users", { method: "POST", headers: admin, body: JSON.stringify({ email, password, email_confirm: true }) });
  const response = await fetch(status.API_URL + "/auth/v1/token?grant_type=password", {
    method: "POST", headers: { apikey: status.PUBLISHABLE_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email, password }),
  });
  const session = await response.json();
  if (!session.access_token) throw new Error("Couldn't sign in " + email + ": " + JSON.stringify(session));
  return { email, session };
}
const builder = await person("builder@demo.local");
const client = await person("client@demo.local");

// Give the builder one topic with the client so there is something to open straight away.
const asBuilder = { apikey: status.PUBLISHABLE_KEY, Authorization: "Bearer " + builder.session.access_token, "Content-Type": "application/json" };
const existing = await (await fetch(status.API_URL + "/rest/v1/topics?select=id&limit=1", { headers: asBuilder })).json();
if (!existing.length) {
  const [topic] = await (await fetch(status.API_URL + "/rest/v1/topics", {
    method: "POST", headers: { ...asBuilder, Prefer: "return=representation" },
    body: JSON.stringify({ title: "Booking page launch", owner_role: "Builder", peer_email: client.email }),
  })).json();
  await fetch(status.API_URL + "/rest/v1/rpc/record_topic_event", {
    method: "POST", headers: asBuilder,
    body: JSON.stringify({ topic: topic.id, action: "Request", message: "The client wants Book now to open their existing booking page. Context: https://github.com/demo-builder/booking-site/issues/3" }),
  });
}

const storageKey = "sb-" + new URL(status.API_URL).hostname.split(".")[0] + "-auth-token";
const browser = await chromium.launch({ channel: "chrome", headless: false });
// Pages follow their window's real size (no fixed viewport), so nothing is cut off or greyed out.
// The builder gets most of the screen; the client gets a narrow, phone-shaped window beside it.
async function open(who, place) {
  const context = await browser.newContext({ viewport: null, permissions: ["clipboard-read", "clipboard-write"] });
  await context.addInitScript(([key, value]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, [storageKey, JSON.stringify(who.session)]);
  const page = await context.newPage();
  const screen = await page.evaluate(() => ({ left: window.screen.availLeft ?? 0, top: window.screen.availTop ?? 0, width: window.screen.availWidth, height: window.screen.availHeight }));
  const cdp = await context.newCDPSession(page);
  const { windowId } = await cdp.send("Browser.getWindowForTarget");
  const wanted = place(screen);
  await cdp.send("Browser.setWindowBounds", { windowId, bounds: { windowState: "normal", ...wanted } }).catch(() => {});
  // Chrome has a minimum window width; if it made the window wider, keep its right edge on screen.
  const { bounds } = await cdp.send("Browser.getWindowBounds", { windowId }).catch(() => ({ bounds: wanted }));
  const overflow = bounds.left + bounds.width - (screen.left + screen.width);
  if (overflow > 0) await cdp.send("Browser.setWindowBounds", { windowId, bounds: { left: bounds.left - overflow } }).catch(() => {});
  await page.goto(origin + "/threads");
  return page;
}
const phoneWidth = 430;
await open(builder, (screen) => ({ left: screen.left, top: screen.top, width: Math.max(900, screen.width - phoneWidth - 10), height: screen.height }));
await open(client, (screen) => ({ left: screen.left + screen.width - phoneWidth, top: screen.top, width: phoneWidth, height: screen.height }));

console.log(`
BriefReady is running at ${origin}

Two Chrome windows are open:
  • Large window (left)          = the BUILDER (${builder.email})
  • Narrow phone window (right)  = the CLIENT  (${client.email})

${realGitHub
    ? "GitHub is REAL: \"Connect GitHub\" opens github.com and issues are created in the repository you pick."
    : "GitHub here is a stand-in: \"Connect GitHub\" signs in as @demo-builder and issues are created locally, not on github.com."}
Draft Studio needs no sign-in: ${origin}/app

Press Ctrl+C here to stop everything.`);
browser.on("disconnected", () => process.exit(0));
