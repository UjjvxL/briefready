import {
  cookie, github, githubConfig, readCookie, sessionSetCookie, siteOrigin, stateCookie, unseal, withParam,
} from "../../../../lib/github-server.ts";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = siteOrigin(request);
  const config = githubConfig();
  const saved = config ? await unseal<{ state: string; back: string }>(readCookie(request, stateCookie), config.secret) : null;
  const headers = new Headers({ "Cache-Control": "no-store" });
  headers.append("Set-Cookie", cookie(request, stateCookie, "", 0));
  const finish = (result: string) => {
    headers.set("Location", new URL(withParam(saved?.back ?? "/threads", "github", result), origin).href);
    return new Response(null, { status: 302, headers });
  };

  if (!config) return finish("unavailable");
  if (url.searchParams.get("error")) return finish("cancelled");
  const code = url.searchParams.get("code");
  if (!saved || !code || url.searchParams.get("state") !== saved.state) return finish("expired");

  try {
    const exchange = await fetch(config.web + "/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": "BriefReady" },
      body: JSON.stringify({
        client_id: config.clientId, client_secret: config.clientSecret, code,
        redirect_uri: new URL("/api/github/callback", origin).href,
      }),
      signal: AbortSignal.timeout(15000),
    });
    const grant = await exchange.json() as { access_token?: string; scope?: string };
    if (!exchange.ok || !grant.access_token) return finish("failed");
    const profile = await github(config, grant.access_token, "/user");
    if (!profile.ok) return finish("failed");
    const { login } = await profile.json() as { login: string };
    headers.append("Set-Cookie", await sessionSetCookie(request, { token: grant.access_token, login, scope: grant.scope ?? "" }, config));
    return finish("connected");
  } catch {
    return finish("failed");
  }
}
