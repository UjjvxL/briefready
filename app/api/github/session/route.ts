import { cookie, githubConfig, json, readSession, sessionCookie } from "../../../../lib/github-server.ts";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const config = githubConfig();
  if (!config) return json({ configured: false, connected: false });
  const session = await readSession(request, config);
  if (!session) return json({ configured: true, connected: false });
  return json({
    configured: true, connected: true, login: session.login,
    privateRepos: session.scope.split(/[\s,]+/).includes("repo"),
  });
}

// Disconnect: revoke the token at GitHub (best effort) and clear the cookie.
export async function DELETE(request: Request) {
  const config = githubConfig();
  const headers = { "Set-Cookie": cookie(request, sessionCookie, "", 0) };
  if (!config) return json({ connected: false }, 200, headers);
  const session = await readSession(request, config);
  if (session) {
    await fetch(config.api + "/applications/" + config.clientId + "/token", {
      method: "DELETE",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: "Basic " + Buffer.from(config.clientId + ":" + config.clientSecret).toString("base64"),
        "Content-Type": "application/json",
        "User-Agent": "BriefReady",
      },
      body: JSON.stringify({ access_token: session.token }),
      signal: AbortSignal.timeout(10000),
    }).catch(() => {});
  }
  return json({ connected: false }, 200, headers);
}
