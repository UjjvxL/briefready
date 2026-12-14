import { cookie, github, githubConfig, json, readSession, sessionCookie } from "../../../../lib/github-server.ts";

export const runtime = "nodejs";

type Repository = { full_name: string; private: boolean; has_issues: boolean; archived: boolean; permissions?: { push?: boolean; triage?: boolean } };

// Repositories the connected account can open issues in, most recently pushed first.
export async function GET(request: Request) {
  const config = githubConfig();
  if (!config) return json({ error: "GitHub isn’t set up on this deployment." }, 503);
  const session = await readSession(request, config);
  if (!session) return json({ error: "Connect GitHub to choose a repository.", reconnect: true }, 401);
  try {
    const response = await github(config, session.token,
      "/user/repos?per_page=100&sort=pushed&affiliation=owner,collaborator,organization_member");
    if (response.status === 401) {
      return json({ error: "GitHub access expired. Connect GitHub again.", reconnect: true }, 401,
        { "Set-Cookie": cookie(request, sessionCookie, "", 0) });
    }
    if (!response.ok) return json({ error: "GitHub didn’t return your repositories. Try again." }, 502);
    const repositories = (await response.json() as Repository[])
      .filter((repo) => repo.has_issues && !repo.archived && (repo.permissions?.push || repo.permissions?.triage))
      .map((repo) => ({ name: repo.full_name, private: repo.private }));
    return json({ repositories });
  } catch {
    return json({ error: "GitHub couldn’t be reached. Try again." }, 502);
  }
}
