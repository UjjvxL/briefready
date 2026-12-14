import assert from "node:assert/strict";
import test from "node:test";
import { findGitHubRef, issueDraft, parseGitHubRef, parseRepo, refLabel } from "../lib/github.ts";
import { readCookie, safeReturn, seal, siteOrigin, unseal } from "../lib/github-server.ts";
import { decisionLink, shareMessage, whatsappLink } from "../lib/share.ts";
import { GET as connect } from "../app/api/github/connect/route.ts";
import { GET as callback } from "../app/api/github/callback/route.ts";
import { POST as createIssue } from "../app/api/github/issue/route.ts";

const env = {
  GITHUB_CLIENT_ID: "client-id", GITHUB_CLIENT_SECRET: "client-secret",
  NEXT_PUBLIC_SUPABASE_URL: "https://db.example.supabase.co", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "publishable",
};

function withEnv(values: Record<string, string>) {
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  Object.assign(process.env, values);
  return () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
}

function cookiesFrom(response: Response) {
  return response.headers.getSetCookie().map((line) => line.split(";")[0]).join("; ");
}

test("GitHub issue and pull request links are recognised and normalised", () => {
  const pr = parseGitHubRef("https://github.com/UjjvxL/briefready/pull/12/files#diff-1");
  assert.deepEqual(pr, { owner: "UjjvxL", repo: "briefready", kind: "pull", number: 12, url: "https://github.com/UjjvxL/briefready/pull/12" });
  assert.equal(refLabel(pr!), "UjjvxL/briefready#12");
  assert.equal(parseGitHubRef("https://github.com/acme/site/issues/7?x=1")?.url, "https://github.com/acme/site/issues/7");
  for (const bad of ["http://github.com/a/b/issues/1", "https://github.com.evil.dev/a/b/issues/1", "https://github.com/a/b/issues/0",
    "https://github.com/a/b/commit/1", "https://user:pw@github.com/a/b/issues/1", "not a url"]) {
    assert.equal(parseGitHubRef(bad), null, bad);
  }
  assert.equal(findGitHubRef("See https://github.com/acme/site/issues/7. Thanks!")?.number, 7);
  assert.equal(parseRepo("https://github.com/acme/site.git"), "acme/site");
  assert.equal(parseRepo("git@github.com:acme/site.git"), "acme/site");
  assert.equal(parseRepo(" acme/site "), "acme/site");
  assert.equal(parseRepo("acme"), null);
  assert.equal(parseRepo("acme/.."), null);
});

test("the issue draft carries the approved scope, its acceptance check and a link back to the decision", () => {
  const { title, body } = issueDraft({
    title: "Booking launch", revision: 9, summary: "Collect a deposit at booking", deliverable: "Booking page",
    brief: "Visitors pay a refundable deposit.", acceptance: "Book a test slot and confirm the deposit is charged.",
    launch: "2026-12-11", dependency: "2026-12-14", github_ref: "https://github.com/acme/site/pull/3",
    preview: "https://preview.example.com", approved_at: "2026-12-09T10:00:00Z",
  }, "https://briefready.example/decision?topic=t&revision=9");
  assert.equal(title, "Booking page: Collect a deposit at booking");
  assert.match(body, /- \[ \] Book a test slot and confirm the deposit is charged\./);
  assert.match(body, /Dependency expected: 14 Dec 2026 \(3 days after the deadline\)/);
  assert.match(body, /Related pull request: https:\/\/github.com\/acme\/site\/pull\/3/);
  assert.match(body, /Preview: https:\/\/preview.example.com/);
  assert.match(body, /Decision record: https:\/\/briefready.example\/decision\?topic=t&revision=9/);
});

test("a shared revision becomes a WhatsApp-ready message with the decision link", () => {
  const link = decisionLink("https://briefready.example", "00000000-0000-4000-8000-000000000001", 4);
  assert.equal(link, "https://briefready.example/decision?topic=00000000-0000-4000-8000-000000000001&revision=4");
  const message = shareMessage("Booking launch", {
    id: 4, summary: "Collect a deposit", deliverable: "Booking page", launch_on: "2026-12-11", dependency_on: "2026-12-14", status: "pending",
  }, link);
  assert.match(message, /^Please review this scope change for “Booking launch”\./);
  assert.match(message, /Launch 11 Dec 2026 · 3 days after the deadline/);
  assert.match(message, /Approve or request changes here: https:\/\/briefready.example\/decision/);
  assert.equal(decodeURIComponent(whatsappLink(message).replace("https://wa.me/?text=", "")), message);
});

test("GitHub cookies are encrypted, tamper-evident, and return paths stay on this site", async () => {
  const sealed = await seal({ token: "gho_secret", login: "builder" }, "s3cret");
  assert.doesNotMatch(sealed, /gho_secret/);
  assert.deepEqual(await unseal(sealed, "s3cret"), { token: "gho_secret", login: "builder" });
  assert.equal(await unseal(sealed, "other"), null);
  assert.equal(await unseal(sealed.slice(0, -2) + "xx", "s3cret"), null);
  assert.equal(readCookie(new Request("https://x.dev", { headers: { cookie: "a=1; br_github=abc%3D" } }), "br_github"), "abc=");
  assert.equal(safeReturn("/threads?topic=1&panel=github"), "/threads?topic=1&panel=github");
  for (const bad of ["https://evil.dev", "//evil.dev/x", "/\\evil.dev", null]) assert.equal(safeReturn(bad), "/threads");
  const behind = (headers: Record<string, string>) => siteOrigin(new Request("http://localhost:3000/api/github/connect", { headers }));
  assert.equal(behind({ host: "127.0.0.1:3000" }), "http://127.0.0.1:3000", "The browser's host wins over the bind address");
  assert.equal(behind({ host: "internal", "x-forwarded-host": "briefready.example", "x-forwarded-proto": "https" }), "https://briefready.example");
  assert.equal(behind({ host: "evil.dev/path" }), "http://localhost:3000", "Malformed hosts fall back to the request URL");
});

test("connecting GitHub checks OAuth state and stores the token only in an httpOnly cookie", async (context) => {
  const restore = withEnv(env);
  try {
    const start = await connect(new Request("https://briefready.example/api/github/connect?return=%2Fthreads%3Ftopic%3Dabc&private=1"));
    assert.equal(start.status, 302);
    const authorize = new URL(start.headers.get("location")!);
    assert.equal(authorize.origin + authorize.pathname, "https://github.com/login/oauth/authorize");
    assert.equal(authorize.searchParams.get("scope"), "repo");
    assert.equal(authorize.searchParams.get("redirect_uri"), "https://briefready.example/api/github/callback");
    const state = authorize.searchParams.get("state")!;
    const stateCookie = cookiesFrom(start);
    assert.match(start.headers.getSetCookie()[0], /HttpOnly; SameSite=Lax; Secure/);

    const forged = await callback(new Request("https://briefready.example/api/github/callback?code=c&state=wrong", { headers: { cookie: stateCookie } }));
    assert.equal(forged.headers.get("location"), "https://briefready.example/threads?topic=abc&github=expired");

    context.mock.method(globalThis, "fetch", async (url: string) => String(url).endsWith("/login/oauth/access_token")
      ? Response.json({ access_token: "gho_token", scope: "repo" })
      : Response.json({ login: "builder" }));
    const done = await callback(new Request("https://briefready.example/api/github/callback?code=c&state=" + state, { headers: { cookie: stateCookie } }));
    assert.equal(done.headers.get("location"), "https://briefready.example/threads?topic=abc&github=connected");
    const session = done.headers.getSetCookie().find((line) => line.startsWith("br_github="))!;
    assert.match(session, /Path=\/api\/github; Max-Age=604800; HttpOnly; SameSite=Lax; Secure/);
    assert.doesNotMatch(session, /gho_token/);
  } finally {
    restore();
  }
});

test("creating an issue claims the revision, calls GitHub once, records the link and reuses it", async (context) => {
  const restore = withEnv(env);
  try {
    const sessionCookie = "br_github=" + encodeURIComponent(await seal({ token: "gho_token", login: "builder", scope: "public_repo" }, "client-secret"));
    const calls: { url: string; body: Record<string, unknown> | null; auth: string | null }[] = [];
    let saved: string | null = null;
    context.mock.method(globalThis, "fetch", async (input: string, init: RequestInit = {}) => {
      const url = String(input);
      const body = init.body ? JSON.parse(String(init.body)) : null;
      calls.push({ url, body, auth: new Headers(init.headers).get("authorization") });
      if (url.endsWith("/rpc/claim_revision_issue")) {
        return Response.json(saved ? { status: "existing", url: saved, number: 42, repo: "acme/site" } : {
          status: "claimed", repo: "acme/site", topic: "00000000-0000-4000-8000-000000000001", title: "Booking launch", revision: 7,
          summary: "Link the booking page", deliverable: "Booking page", brief: "Book now opens the provider.",
          acceptance: "Tap Book now on mobile.", launch: "2026-12-11", dependency: "2026-12-10", github_ref: null, preview: null,
          approved_at: "2026-12-09T10:00:00Z",
        });
      }
      if (url === "https://api.github.com/repos/acme/site/issues") return Response.json({ html_url: "https://github.com/acme/site/issues/42", number: 42 }, { status: 201 });
      if (url.endsWith("/rpc/record_revision_issue")) { saved = body!.url as string; return new Response(null, { status: 204 }); }
      throw new Error("Unexpected request " + url);
    });
    const request = () => new Request("https://briefready.example/api/github/issue", {
      method: "POST", body: JSON.stringify({ revision: 7, as: "Builder" }),
      headers: { "Content-Type": "application/json", Authorization: "Bearer user-jwt", cookie: sessionCookie },
    });

    const first = await createIssue(request());
    assert.equal(first.status, 200);
    assert.deepEqual(await first.json(), { url: "https://github.com/acme/site/issues/42", number: 42, existing: false });
    const githubCall = calls.find((call) => call.url.includes("api.github.com"))!;
    assert.equal(githubCall.auth, "Bearer gho_token");
    assert.match(String(githubCall.body!.body), /- \[ \] Tap Book now on mobile\./);
    assert.equal(calls.find((call) => call.url.endsWith("claim_revision_issue"))!.auth, "Bearer user-jwt");

    const second = await createIssue(request());
    assert.deepEqual(await second.json(), { url: "https://github.com/acme/site/issues/42", number: 42, existing: true });
    assert.equal(calls.filter((call) => call.url.includes("api.github.com")).length, 1);
  } finally {
    restore();
  }
});

test("a GitHub refusal releases the claim and explains what to fix", async (context) => {
  const restore = withEnv(env);
  try {
    const sessionCookie = "br_github=" + encodeURIComponent(await seal({ token: "gho_token", login: "builder", scope: "public_repo" }, "client-secret"));
    const released: string[] = [];
    context.mock.method(globalThis, "fetch", async (input: string) => {
      const url = String(input);
      if (url.endsWith("/rpc/claim_revision_issue")) return Response.json({ status: "claimed", repo: "acme/private", topic: "t", title: "T",
        revision: 7, summary: "S", deliverable: "D", brief: "B", acceptance: "A", launch: null, dependency: null, github_ref: null, preview: null, approved_at: null });
      if (url.endsWith("/rpc/release_revision_issue")) { released.push(url); return new Response(null, { status: 204 }); }
      return Response.json({ message: "Not Found" }, { status: 404 });
    });
    const response = await createIssue(new Request("https://briefready.example/api/github/issue", {
      method: "POST", body: JSON.stringify({ revision: 7 }),
      headers: { "Content-Type": "application/json", Authorization: "Bearer user-jwt", cookie: sessionCookie },
    }));
    assert.equal(response.status, 502);
    assert.match((await response.json()).error, /private repository, reconnect with private repositories/);
    assert.equal(released.length, 1);

    const unsigned = await createIssue(new Request("https://briefready.example/api/github/issue", {
      method: "POST", body: JSON.stringify({ revision: 7 }), headers: { "Content-Type": "application/json" },
    }));
    assert.equal(unsigned.status, 401);
  } finally {
    restore();
  }
});
