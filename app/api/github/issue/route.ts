import { z } from "zod";
import { issueDraft } from "../../../../lib/github.ts";
import type { IssueSource } from "../../../../lib/github.ts";
import {
  RpcError, bearer, cookie, github, githubConfig, json, readSession, rpc, sessionCookie, siteOrigin, supabaseConfig,
} from "../../../../lib/github-server.ts";
import { decisionLink } from "../../../../lib/share.ts";

export const runtime = "nodejs";

const input = z.object({ revision: z.number().int().positive(), as: z.enum(["Client", "Builder"]).optional() });

type Claim =
  | { status: "existing"; url: string; number: number; repo: string }
  | (IssueSource & { status: "claimed"; repo: string; topic: string });

const refusal: Record<number, string> = {
  401: "GitHub access expired. Connect GitHub again.",
  403: "GitHub refused to create the issue. Check that your account can open issues in this repository.",
  404: "GitHub couldn’t find this repository with your access. For a private repository, reconnect with private repositories included.",
  410: "Issues are turned off for this repository. Turn them on in its GitHub settings.",
  422: "GitHub rejected the issue text. Try again or create the issue manually.",
};

/**
 * Create a GitHub issue from an approved scope revision.
 * The database claims the revision first, so repeated clicks or a second tab return the same issue.
 */
export async function POST(request: Request) {
  const config = githubConfig();
  if (!config) return json({ error: "GitHub isn’t set up on this deployment." }, 503);
  if (!supabaseConfig()) return json({ error: "Shared Threads isn’t configured on this deployment." }, 503);
  const accessToken = bearer(request);
  if (!accessToken) return json({ error: "Sign in again to create the issue." }, 401);
  const body = input.safeParse(await request.json().catch(() => null));
  if (!body.success) return json({ error: "Choose an approved scope revision." }, 400);
  const { revision, as } = body.data;
  const session = await readSession(request, config);

  let claim: Claim;
  try {
    // A saved issue is returned even when GitHub isn't connected in this browser.
    claim = await rpc<Claim>("claim_revision_issue", { revision, as_role: as ?? null }, accessToken);
  } catch (error) {
    const status = error instanceof RpcError ? error.status : 502;
    return json({ error: error instanceof Error ? error.message : "Couldn’t start creating the issue." }, status);
  }
  if (claim.status === "existing") return json({ url: claim.url, number: claim.number, existing: true });

  const release = () => rpc("release_revision_issue", { revision }, accessToken).catch(() => null);
  if (!session) {
    await release();
    return json({ error: "Connect GitHub to create the issue.", reconnect: true }, 401);
  }

  const draft = issueDraft(claim, decisionLink(siteOrigin(request), claim.topic, claim.revision));
  let created: { html_url: string; number: number };
  try {
    const response = await github(config, session.token, "/repos/" + claim.repo + "/issues", {
      method: "POST", body: JSON.stringify(draft),
    });
    if (!response.ok) {
      await release();
      const headers = response.status === 401 ? { "Set-Cookie": cookie(request, sessionCookie, "", 0) } : undefined;
      return json({ error: refusal[response.status] ?? "GitHub couldn’t create the issue. Try again.", reconnect: response.status === 401 },
        response.status === 401 ? 401 : 502, headers);
    }
    created = await response.json() as { html_url: string; number: number };
  } catch {
    await release();
    return json({ error: "GitHub couldn’t be reached. Try again." }, 502);
  }

  try {
    await rpc("record_revision_issue", { revision, url: created.html_url, issue: created.number, as_role: as ?? null }, accessToken);
  } catch {
    // The issue exists. Keep the claim so a retry within two minutes can't create a duplicate.
    return json({ url: created.html_url, number: created.number, existing: false,
      warning: "The issue was created, but BriefReady couldn’t save its link. Copy the link before leaving." });
  }
  return json({ url: created.html_url, number: created.number, existing: false });
}
