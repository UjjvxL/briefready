import { cookie, githubConfig, safeReturn, seal, siteOrigin, stateCookie, withParam } from "../../../../lib/github-server.ts";

export const runtime = "nodejs";

// Start GitHub's OAuth flow. Public repositories need only public_repo; private ones need repo.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = siteOrigin(request);
  const back = safeReturn(url.searchParams.get("return"));
  const config = githubConfig();
  if (!config) return Response.redirect(new URL(withParam(back, "github", "unavailable"), origin), 303);

  const state = crypto.randomUUID();
  const authorize = new URL(config.web + "/login/oauth/authorize");
  authorize.searchParams.set("client_id", config.clientId);
  authorize.searchParams.set("redirect_uri", new URL("/api/github/callback", origin).href);
  authorize.searchParams.set("scope", url.searchParams.get("private") === "1" ? "repo" : "public_repo");
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("allow_signup", "true");

  const headers = new Headers({ Location: authorize.href, "Cache-Control": "no-store" });
  headers.append("Set-Cookie", cookie(request, stateCookie, await seal({ state, back }, config.secret), 600));
  return new Response(null, { status: 302, headers });
}
