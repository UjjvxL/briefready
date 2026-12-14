"use client";

import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Glyph } from "../workbench";
import { issueDraft, parseGitHubRef, parseRepo, refLabel } from "../../lib/github";
import { decisionLink } from "../../lib/share";
import type { AcceptanceCheck, ScopeRevision, ThreadRole } from "../../lib/delivery";

export type GitHubStatus = { configured: boolean; connected: boolean; login?: string; privateRepos?: boolean };

export function useGitHubStatus() {
  const [status, setStatus] = useState<GitHubStatus | null>(null);
  const reload = useCallback(async () => {
    try {
      const response = await fetch("/api/github/session", { cache: "no-store" });
      setStatus(response.ok ? await response.json() : { configured: false, connected: false });
    } catch {
      setStatus((old) => old ?? { configured: false, connected: false });
    }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  return [status, reload] as const;
}

/** A link to the topic page that GitHub sends the builder back to, opened on the GitHub tab. */
function returnPath(topic: string, tab: "github" | "scope") {
  return "/threads?" + new URLSearchParams({ topic, panel: tab }).toString();
}

export function connectHref(topic: string, includePrivate: boolean, tab: "github" | "scope" = "github") {
  return "/api/github/connect?" + new URLSearchParams({ return: returnPath(topic, tab), ...(includePrivate ? { private: "1" } : {}) }).toString();
}

export function GitHubRef({ url }: { url: string | null }) {
  const ref = url ? parseGitHubRef(url) : null;
  if (!ref) return null;
  return <a className="github-ref" href={ref.url} target="_blank" rel="noopener noreferrer">
    <Glyph name="git" size={14} />
    <span>{ref.kind === "pull" ? "Pull request" : "Issue"} · {refLabel(ref)}</span>
    <Glyph name="external" size={12} />
  </a>;
}

export function GitHubPanel({ topic, repo, role, closed, status, reloadStatus, busy, link }: {
  topic: string; repo: string | null; role: ThreadRole; closed: boolean; busy: boolean;
  status: GitHubStatus | null; reloadStatus: () => Promise<void>;
  link: (repo: string | null) => Promise<boolean>;
}) {
  const [includePrivate, setIncludePrivate] = useState(false);
  const [repos, setRepos] = useState<{ name: string; private: boolean }[] | null>(null);
  const [choice, setChoice] = useState("");
  const [typed, setTyped] = useState("");
  const [editing, setEditing] = useState(!repo);
  const [note, setNote] = useState("");
  const builder = role === "Builder";
  const connected = Boolean(status?.connected);

  useEffect(() => {
    if (!builder || !connected || !editing) return;
    let live = true;
    void fetch("/api/github/repos", { cache: "no-store" }).then(async (response) => {
      const data = await response.json();
      if (!live) return;
      if (!response.ok) {
        setNote(data.error ?? "Couldn’t load your repositories.");
        if (data.reconnect) void reloadStatus();
        return;
      }
      setRepos(data.repositories);
    }).catch(() => live && setNote("Couldn’t load your repositories. You can type one instead."));
    return () => { live = false; };
  }, [builder, connected, editing, reloadStatus]);

  async function disconnect() {
    await fetch("/api/github/session", { method: "DELETE" }).catch(() => {});
    setRepos(null);
    await reloadStatus();
    setNote("GitHub disconnected from this browser.");
  }

  async function save(value: string | null) {
    const parsed = value === null ? null : parseRepo(value);
    if (value !== null && !parsed) {
      setNote("Enter a repository as owner/name, or paste its GitHub link.");
      return;
    }
    if (await link(parsed)) {
      setEditing(parsed === null);
      setTyped("");
      setChoice("");
      setNote(parsed ? "Linked " + parsed + "." : "Repository unlinked.");
    }
  }

  return <section className="github-panel" aria-label="GitHub">
    <div className="delivery-intro">
      <h3>GitHub</h3>
      <p>Approved scope becomes a GitHub issue in the builder’s repository, with the acceptance check as its checklist.</p>
    </div>

    <div className="github-row">
      <span className="github-row-label">Repository</span>
      {repo ? <a className="github-ref" href={"https://github.com/" + repo} target="_blank" rel="noopener noreferrer">
        <Glyph name="git" size={14} /><span>{repo}</span><Glyph name="external" size={12} />
      </a> : <span className="soft-note">{builder ? "Not linked yet" : "The builder hasn’t linked a repository yet."}</span>}
      {builder && repo && !closed && !editing && <button type="button" className="quiet" disabled={busy} onClick={() => setEditing(true)}>Change</button>}
    </div>

    {builder && !closed && status && !status.configured && <p className="soft-note">
      GitHub isn’t set up on this deployment. Add a GitHub OAuth app’s credentials to enable it (see the README).
    </p>}

    {builder && !closed && status?.configured && <>
      <div className="github-row">
        <span className="github-row-label">Account</span>
        {connected ? <>
          <span className="github-account"><Glyph name="user" size={14} />@{status.login}{status.privateRepos ? " · private repositories allowed" : " · public repositories"}</span>
          <button type="button" className="quiet" onClick={() => void disconnect()}>Disconnect</button>
        </> : <span className="soft-note">Not connected in this browser</span>}
      </div>
      {!connected && <div className="github-connect">
        <a className="link-button primary-link" href={connectHref(topic, includePrivate)}>
          <Glyph name="git" size={16} />Connect GitHub
        </a>
        <label className="checkbox"><input type="checkbox" checked={includePrivate} onChange={(event) => setIncludePrivate(event.target.checked)} />
          Include private repositories</label>
        <small className="soft-note">BriefReady asks only to create issues. Your token stays in an encrypted, browser-only cookie.</small>
      </div>}
      {connected && editing && <form className="github-pick" onSubmit={(event) => { event.preventDefault(); void save(choice || typed); }}>
        {repos && repos.length > 0 && <label>Choose a repository
          <select value={choice} onChange={(event) => { setChoice(event.target.value); setTyped(""); }}>
            <option value="">Select…</option>
            {repos.map((item) => <option key={item.name} value={item.name}>{item.name}{item.private ? " (private)" : ""}</option>)}
          </select>
        </label>}
        {repos && repos.length === 0 && <p className="soft-note">No repositories with issues turned on were found. Type one instead.</p>}
        <label>{repos?.length ? "Or type owner/name" : "Repository (owner/name)"}
          <input value={typed} placeholder="acme/booking-site" autoComplete="off" spellCheck={false}
            onChange={(event) => { setTyped(event.target.value); setChoice(""); }} />
        </label>
        <div className="row wrap">
          <button className="primary" disabled={busy || !(choice || typed.trim())}>Link repository</button>
          {repo && <button type="button" disabled={busy} onClick={() => setEditing(false)}>Cancel</button>}
          {repo && <button type="button" className="quiet" disabled={busy} onClick={() => void save(null)}>Unlink</button>}
        </div>
      </form>}
    </>}
    <p className="scope-message" role="status">{note}</p>
  </section>;
}

export function IssueAction({ db, topic, title, revision, check, repo, role, closed, status, asRole, onDone, openGitHub }: {
  db: SupabaseClient; topic: string; title: string; revision: ScopeRevision; check?: AcceptanceCheck;
  repo: string | null; role: ThreadRole; closed: boolean; status: GitHubStatus | null; asRole: ThreadRole;
  onDone: () => void; openGitHub: () => void;
}) {
  const [previewing, setPreviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ url: string; number: number; note?: string } | null>(null);
  const [error, setError] = useState("");
  const [reconnect, setReconnect] = useState(false);
  const saved = revision.issue_url ? { url: revision.issue_url, number: revision.issue_number ?? 0 } : result;

  if (saved) {
    return <div className="issue-action">
      <a className="github-ref issue-link" href={saved.url} target="_blank" rel="noopener noreferrer">
        <Glyph name="git" size={14} /><span>GitHub issue #{saved.number}{revision.issue_repo ? " · " + revision.issue_repo : ""}</span><Glyph name="external" size={12} />
      </a>
      {result?.note && <p className="soft-note" role="status">{result.note}</p>}
    </div>;
  }
  if (role !== "Builder" || closed) return null;

  const draft = issueDraft({
    title, revision: revision.id, summary: revision.summary, deliverable: revision.deliverable, brief: revision.brief,
    acceptance: revision.acceptance_check ?? check?.criteria ?? null, launch: revision.launch_on, dependency: revision.dependency_on,
    github_ref: revision.github_ref, preview: check?.preview_url ?? null, approved_at: revision.resolved_at,
  }, decisionLink(typeof location === "undefined" ? "https://briefready.app" : location.origin, topic, revision.id));

  async function create() {
    if (busy) return;
    setBusy(true);
    setError("");
    setReconnect(false);
    try {
      const token = (await db.auth.getSession()).data.session?.access_token;
      if (!token) throw new Error("Your sign-in expired. Refresh the page and sign in again.");
      const response = await fetch("/api/github/issue", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ revision: revision.id, as: asRole }),
      });
      const data = await response.json();
      if (!response.ok) {
        setReconnect(Boolean(data.reconnect));
        throw new Error(data.error ?? "GitHub couldn’t create the issue.");
      }
      setResult({ url: data.url, number: data.number,
        note: data.warning ?? (data.existing ? "This revision already had an issue, so BriefReady reused it." : undefined) });
      setPreviewing(false);
      onDone();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "GitHub couldn’t create the issue.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="issue-action">
    {!previewing && <button type="button" className="button-icon" onClick={() => setPreviewing(true)}>
      <Glyph name="git" size={15} />Create GitHub issue
    </button>}
    {previewing && <div className="issue-preview">
      <div className="issue-preview-head">
        <h5>Preview the GitHub issue</h5>
        <span className="soft-note">{repo ? "Goes to " + repo : "No repository linked"}</span>
      </div>
      <p className="issue-title">{draft.title}</p>
      <pre className="issue-body" tabIndex={0} aria-label="Issue description">{draft.body}</pre>
      {repo && <p className="soft-note">Anyone who can see {repo} will see this text.</p>}
      {!repo ? <div className="row wrap">
        <button type="button" className="primary" onClick={openGitHub}>Link a repository</button>
        <button type="button" onClick={() => setPreviewing(false)}>Cancel</button>
      </div> : status?.configured === false ? <p className="soft-note">GitHub isn’t set up on this deployment.</p>
        : !status?.connected || reconnect ? <div className="row wrap">
          <a className="link-button primary-link" href={connectHref(topic, false, "scope")}><Glyph name="git" size={16} />Connect GitHub</a>
          <button type="button" onClick={() => setPreviewing(false)}>Cancel</button>
        </div> : <div className="row wrap">
          <button type="button" className="primary" disabled={busy} onClick={() => void create()}>
            {busy ? "Creating issue…" : "Create issue in " + repo}
          </button>
          <button type="button" disabled={busy} onClick={() => setPreviewing(false)}>Cancel</button>
        </div>}
      {error && <p className="material-error" role="alert">{error}</p>}
    </div>}
  </div>;
}
