import { dateImpact, formatDate } from "./domain.ts";

const owner = "[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})";
const name = "[A-Za-z0-9._-]{1,100}";
const repoPattern = new RegExp("^" + owner + "/" + name + "$");

export type GitHubRef = { owner: string; repo: string; kind: "issue" | "pull"; number: number; url: string };

/** Accept a GitHub issue or pull request link, including tab or comment suffixes, and return its canonical form. */
export function parseGitHubRef(value: string): GitHubRef | null {
  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || !/^(www\.)?github\.com$/i.test(parsed.hostname) || parsed.username || parsed.password) return null;
  const match = parsed.pathname.match(new RegExp("^/(" + owner + ")/(" + name + ")/(issues|pull)/([1-9][0-9]{0,9})(?:/[A-Za-z0-9/_-]*)?/?$"));
  if (!match || match[2] === "." || match[2] === "..") return null;
  const [, user, repo, section, number] = match;
  return {
    owner: user, repo, kind: section === "pull" ? "pull" : "issue", number: Number(number),
    url: "https://github.com/" + user + "/" + repo + "/" + section + "/" + number,
  };
}

export function refLabel(ref: GitHubRef) {
  return ref.owner + "/" + ref.repo + "#" + ref.number;
}

/** Find the first GitHub issue or pull request link in some text. */
export function findGitHubRef(text: string) {
  for (const candidate of text.match(/https:\/\/(?:www\.)?github\.com\/[^\s<>"')\]]+/gi) ?? []) {
    const ref = parseGitHubRef(candidate.replace(/[.,;:!?]+$/, ""));
    if (ref) return ref;
  }
  return null;
}

/** Accept "owner/name", a repository URL, or a clone URL. */
export function parseRepo(value: string) {
  let text = value.trim();
  const fromUrl = text.match(/^(?:https:\/\/(?:www\.)?github\.com\/|git@github\.com:)([^/\s]+\/[^/\s?#]+?)(?:\.git)?\/?(?:[?#].*)?$/i);
  if (fromUrl) text = fromUrl[1];
  if (!repoPattern.test(text) || /\/\.{1,2}$/.test(text)) return null;
  return text;
}

export type IssueSource = {
  title: string;
  revision: number;
  summary: string;
  deliverable: string;
  brief: string;
  acceptance: string | null;
  launch: string | null;
  dependency: string | null;
  github_ref: string | null;
  preview: string | null;
  approved_at: string | null;
};

function line(text: string) {
  return text.replace(/\r\n?/g, "\n").trim();
}

/** The GitHub issue a builder previews and then creates from an approved scope revision. */
export function issueDraft(source: IssueSource, decisionUrl: string) {
  const ref = source.github_ref ? parseGitHubRef(source.github_ref) : null;
  const launch = source.launch ?? "";
  const dependency = source.dependency ?? "";
  const context = [
    source.preview && "- Preview: " + source.preview,
    ref && "- Related " + (ref.kind === "pull" ? "pull request" : "issue") + ": " + ref.url,
    "- Approved in BriefReady" + (source.approved_at ? " on " + formatDate(source.approved_at.slice(0, 10), true) : "")
      + " · Topic: " + line(source.title),
    "- Decision record: " + decisionUrl,
  ].filter(Boolean);
  const body = [
    "## Approved scope",
    "**What changed:** " + line(source.summary),
    "**Deliverable:** " + line(source.deliverable),
    "### Brief",
    line(source.brief),
    "### Acceptance check",
    "- [ ] " + line(source.acceptance || "Agree on a check that shows this deliverable works."),
    "### Dates",
    "- Launch deadline: " + formatDate(launch, true),
    "- Dependency expected: " + formatDate(dependency, true) + (launch || dependency ? " (" + dateImpact(launch, dependency) + ")" : ""),
    "### Context",
    context.join("\n"),
    "<sub>Created from BriefReady scope revision #" + source.revision + ".</sub>",
  ].join("\n\n");
  const title = (line(source.deliverable) + ": " + line(source.summary)).replace(/\s+/g, " ");
  return { title: title.length > 240 ? title.slice(0, 239) + "…" : title, body: body.slice(0, 60000) };
}
