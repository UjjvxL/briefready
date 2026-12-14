"use client";

import { useState } from "react";
import type { CSSProperties } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { compareDates, dateImpact, formatDate } from "../../lib/domain";
import { checkSummary, deliverableKey, otherRole, revisionLabels } from "../../lib/delivery";
import type { AcceptanceCheck, CheckResult, ScopeRevision, ThreadRole } from "../../lib/delivery";
import { findGitHubRef, parseGitHubRef } from "../../lib/github";
import type { PostedMaterial } from "../../lib/thread-attachments";
import AcceptanceChecks from "./acceptance";
import ShareRevision from "./share-revision";
import { GitHubPanel, GitHubRef, IssueAction } from "./github";
import type { GitHubStatus } from "./github";

export type { ScopeRevision, ThreadRole } from "../../lib/delivery";
export type DeliveryTab = "scope" | "checks" | "github";
type Entry = { id: number; body: string; attachments?: PostedMaterial[] };

type Props = {
  db: SupabaseClient; topic: string; title: string; user: string; owner: string; ownerRole: ThreadRole;
  role: ThreadRole; practice: boolean; closed: boolean; waiting: ThreadRole | null; reason: string | null;
  githubRepo: string | null; versions: ScopeRevision[]; checks: AcceptanceCheck[]; results: CheckResult[]; entries: Entry[];
  loading: boolean; handoff: string; handoffCheck: string; source: Entry | null;
  tab: DeliveryTab; setTab: (tab: DeliveryTab) => void; github: GitHubStatus | null; reloadGitHub: () => Promise<void>;
  refresh: () => void; viewMessage: (id: number) => void;
};

export function RevisionDetails({ revision }: { revision: ScopeRevision }) {
  const impact = compareDates(revision.launch_on ?? "", revision.dependency_on ?? "");
  return <div className="scope-details">
    <p className="scope-text">{revision.brief}</p>
    <dl>
      <div><dt>Deliverable</dt><dd>{revision.deliverable}</dd></div>
      <div><dt>Launch deadline</dt><dd>{formatDate(revision.launch_on ?? "", true)}</dd></div>
      <div><dt>Dependency expected</dt><dd>{formatDate(revision.dependency_on ?? "", true)}</dd></div>
    </dl>
    <p className="scope-impact" data-status={impact.status}>
      <i aria-hidden="true" />{dateImpact(revision.launch_on ?? "", revision.dependency_on ?? "")}
    </p>
    {revision.acceptance_check && <div className="scope-acceptance"><span>Acceptance check</span><p>{revision.acceptance_check}</p></div>}
    {revision.github_ref && <div className="scope-context"><span>GitHub context</span><GitHubRef url={revision.github_ref} /></div>}
  </div>;
}

export default function Coordination(props: Props) {
  const { db, topic, title, user, role, practice, closed, waiting, reason, versions, checks, loading, handoff, source, refresh, viewMessage, tab, setTab } = props;
  const latest = versions.find((version) => version.status === "approved");
  const pending = versions.find((version) => version.status === "pending");
  const baseline = pending && versions.find((version) => version.id === pending.baseline_id);
  const [editing, setEditing] = useState(Boolean(source && !pending && !closed));
  const [waitEditing, setWaitEditing] = useState(false);
  const [nextRole, setNextRole] = useState<ThreadRole>(waiting ?? "Client");
  const [next, setNext] = useState(reason ?? "");
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const summary = checkSummary(checks);
  const attention = role === "Client" ? summary.retest + checks.filter((check) => check.status === "untested" && check.preview_url).length
    : summary.retest + summary.failing + checks.filter((check) => !check.preview_url).length;
  const tabs: { id: DeliveryTab; label: string; badge?: number }[] = [
    { id: "scope", label: "Scope" }, { id: "checks", label: "Checks", badge: attention || undefined }, { id: "github", label: "GitHub" },
  ];

  function roleOf(revision: ScopeRevision, field: "proposed" | "resolved"): ThreadRole {
    const stored = field === "proposed" ? revision.proposed_role : revision.resolved_role;
    if (stored) return stored;
    const actor = field === "proposed" ? revision.proposed_by : revision.resolved_by;
    return actor === props.owner ? props.ownerRole : otherRole(props.ownerRole);
  }

  async function run(command: string, payload: Record<string, unknown>, done?: () => void) {
    if (busy) return false;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await db.rpc("coordinate_topic", { topic, command, payload: { ...payload, as: role } });
      if (error) throw new Error(error.message);
      done?.();
      setMessage("Saved to this topic.");
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Couldn’t update this topic.");
      return false;
    } finally {
      refresh();
      setBusy(false);
    }
  }

  const share = (revision: ScopeRevision, label?: string) =>
    <ShareRevision topic={topic} title={title} revision={revision} label={label} />;

  return <section className="coordination" aria-label="Scope and delivery">
    <div className="scope-next" data-waiting={Boolean(waiting && !closed)} data-yours={Boolean(waiting && !closed && (practice || role === waiting))}>
      <div><h3>{closed ? "Topic closed" : waiting ? "Waiting on " + (!practice && role === waiting ? "you" : waiting.toLowerCase()) : "No next step assigned"}</h3>
        {waiting && !closed && <p>{reason}</p>}</div>
      {!closed && !pending && !loading && <button type="button" aria-expanded={waitEditing} onClick={() => {
        setNextRole(waiting ?? "Client"); setNext(reason ?? ""); setWaitEditing(!waitEditing);
      }}>{waiting ? "Edit next step" : "Assign next step"}</button>}
    </div>
    {waitEditing && !pending && !closed && <form className="scope-form" onSubmit={(event) => {
      event.preventDefault(); if (next.trim()) void run("waiting", { role: nextRole, note: next }, () => setWaitEditing(false));
    }}>
      <label>Who needs to act?<select value={nextRole} onChange={(event) => setNextRole(event.target.value as ThreadRole)}>
        <option>Client</option><option>Builder</option>
      </select></label>
      <label>What do they need to do?<input required maxLength={240} value={next} onChange={(event) => setNext(event.target.value)} /></label>
      <div className="row wrap">
        <button className="primary" disabled={busy || !next.trim()}>Save next step</button>
        {waiting && <button type="button" disabled={busy} onClick={() => void run("waiting", { role: null }, () => setWaitEditing(false))}>Clear next step</button>}
      </div>
    </form>}

    <div className="segmented delivery-tabs" role="tablist" aria-label="Topic tools"
      style={{ "--count": tabs.length, "--index": tabs.findIndex((item) => item.id === tab) } as CSSProperties}>
      {tabs.map((item) => <button key={item.id} type="button" role="tab" id={"delivery-tab-" + item.id}
        aria-selected={tab === item.id} aria-pressed={tab === item.id} aria-controls={"delivery-panel-" + item.id}
        onClick={() => { setTab(item.id); setMessage(""); }}>
        {item.label}{item.badge ? <span className="tab-badge" aria-label={item.badge + " need attention"}>{item.badge}</span> : null}
      </button>)}
    </div>

    <div role="tabpanel" id={"delivery-panel-" + tab} aria-labelledby={"delivery-tab-" + tab} className="delivery-panel">
      {tab === "scope" && <>
        <div className="scope-heading"><h3>Scope review</h3>
          {!loading && !closed && !pending && !editing && <button type="button" onClick={() => setEditing(true)}>{latest ? "Propose a change" : "Propose first brief"}</button>}
        </div>
        {loading && <p role="status">Loading scope history…</p>}
        {!loading && !pending && !latest && !editing && <p className="soft-note">Share an initial brief for the other participant to review. Each approved brief adds an acceptance check.</p>}
        {editing && !pending && !closed && !loading && <ProposalForm key={latest?.id ?? "first"} latest={latest} source={source} handoff={handoff}
          handoffCheck={props.handoffCheck} checks={checks} busy={busy} cancel={() => setEditing(false)}
          submit={(payload) => run("propose", payload, () => setEditing(false))} />}
        {pending && <div className="scope-review">
          <div className="scope-review-title"><span className="status-chip" data-status="pending">{revisionLabels.pending}</span><h4>{pending.summary}</h4></div>
          <p className="soft-note">Proposed by {roleOf(pending, "proposed").toLowerCase()}</p>
          <div className="row wrap">
            {share(pending)}
            {pending.source_event !== null && <button type="button" className="quiet" onClick={() => viewMessage(pending.source_event!)}>View source message</button>}
          </div>
          <div className="scope-comparison">
            <section className="scope-card" data-variant="baseline"><h4>Previously agreed</h4>{baseline ? <RevisionDetails revision={baseline} /> : <p className="soft-note">No brief has been approved yet.</p>}</section>
            <section className="scope-card" data-variant="proposed"><h4>Proposed revision</h4><RevisionDetails revision={pending} /></section>
          </div>
          {!closed && (roleOf(pending, "proposed") === role
            ? <div className="row wrap">
              <button type="button" disabled={busy} onClick={() => void run("withdraw", { revision: pending.id })}>Withdraw proposal</button>
              {practice && <p className="soft-note">Practice topic: switch to {otherRole(role).toLowerCase()} above to approve or request changes.</p>}
            </div>
            : <div className="scope-review-actions">
              <div className="row wrap">
                <button className="primary" type="button" disabled={busy} onClick={() => void run("approve", { revision: pending.id })}>Approve this revision</button>
                <button type="button" aria-expanded={asking} onClick={() => setAsking(!asking)}>Request changes</button>
              </div>
              {asking && <form className="scope-form" onSubmit={(event) => {
                event.preventDefault();
                if (note.trim()) void run("request_changes", { revision: pending.id, note }, () => { setNote(""); setAsking(false); });
              }}>
                <label>What needs to change?<textarea required maxLength={2000} rows={3} value={note} onChange={(event) => setNote(event.target.value)} /></label>
                <button className="primary" disabled={busy || !note.trim()}>Send change request</button>
              </form>}
            </div>)}
        </div>}
        {!pending && latest && !editing && <section className="scope-current">
          <div className="scope-current-head"><span className="status-chip" data-status="approved">Agreed brief</span><h4>{latest.summary}</h4></div>
          <RevisionDetails revision={latest} />
          <div className="row wrap agreed-actions">
            <IssueAction db={db} topic={topic} title={title} revision={latest} repo={props.githubRepo} role={role} asRole={role}
              closed={closed} status={props.github} onDone={refresh} openGitHub={() => setTab("github")}
              check={checks.find((check) => check.deliverable_key === deliverableKey(latest.deliverable))} />
            {share(latest, "Share")}
          </div>
        </section>}
        {versions.some((version) => version.status !== "pending") && <details className="scope-history">
          <summary>Revision history <span className="history-count">{versions.filter((version) => version.status !== "pending").length}</span></summary>
          {versions.filter((version) => version.status !== "pending").map((version) => <details key={version.id}>
            <summary><span>{version.summary}</span><span className="status-chip" data-status={version.status}>{revisionLabels[version.status]}</span></summary>
            <p>Proposed by {roleOf(version, "proposed").toLowerCase()}{version.resolved_at && <> · Reviewed by {roleOf(version, "resolved").toLowerCase()} on {formatDate(version.resolved_at.slice(0, 10), true)}</>}</p>
            {version.review_note && <p>{version.review_note}</p>}
            <RevisionDetails revision={version} />
            <div className="row wrap">
              {version.status === "approved" && version.id !== latest?.id && <IssueAction db={db} topic={topic} title={title} revision={version}
                repo={props.githubRepo} role={role} asRole={role} closed={closed} status={props.github} onDone={refresh} openGitHub={() => setTab("github")}
                check={checks.find((check) => check.deliverable_key === deliverableKey(version.deliverable))} />}
              {version.source_event !== null && <button type="button" className="quiet" onClick={() => viewMessage(version.source_event!)}>View source message</button>}
            </div>
          </details>)}
        </details>}
      </>}

      {tab === "checks" && <AcceptanceChecks db={db} topic={topic} user={user} checks={checks} results={props.results}
        revisions={versions} entries={props.entries} role={role} asRole={role} closed={closed} busy={busy} refresh={refresh}
        viewMessage={viewMessage} linkPreview={(check, url) => run("link_preview", { check, url })} />}

      {tab === "github" && <GitHubPanel topic={topic} repo={props.githubRepo} role={role} closed={closed} busy={busy}
        status={props.github} reloadStatus={props.reloadGitHub} link={(repo) => run("link_repo", { repo })} />}
    </div>
    <p className="scope-message" role="status">{message}</p>
  </section>;
}

function ProposalForm({ latest, source, handoff, handoffCheck, checks, busy, submit, cancel }: {
  latest?: ScopeRevision; source: Entry | null; handoff: string; handoffCheck: string; checks: AcceptanceCheck[]; busy: boolean;
  submit: (payload: Record<string, unknown>) => Promise<boolean>; cancel: () => void;
}) {
  const sourceRef = source ? findGitHubRef([source.body, ...(source.attachments ?? []).map((item) => item.kind === "link" ? item.url : "")].join("\n")) : null;
  const [deliverable, setDeliverable] = useState(latest?.deliverable ?? "");
  const [brief, setBrief] = useState(latest?.brief ?? handoff.slice(0, 12000));
  const [acceptance, setAcceptance] = useState(latest?.acceptance_check ?? handoffCheck.slice(0, 600));
  const [reference, setReference] = useState(sourceRef?.url ?? "");
  const [launch, setLaunch] = useState(latest?.launch_on ?? "");
  const [dependency, setDependency] = useState(latest?.dependency_on ?? "");
  const [problem, setProblem] = useState("");
  const parsedRef = reference.trim() ? parseGitHubRef(reference) : null;
  const existing = checks.find((check) => check.deliverable_key === deliverableKey(deliverable));

  return <form className="scope-form" onSubmit={(event) => {
    event.preventDefault();
    if (reference.trim() && !parsedRef) return setProblem("Use a GitHub issue or pull request link, like https://github.com/owner/repo/issues/12.");
    const data = new FormData(event.currentTarget);
    void submit({ summary: data.get("summary"), deliverable, brief, acceptance, github_ref: parsedRef?.url ?? null, launch, dependency,
      baseline: latest?.id ?? null, source: source?.id ?? null });
  }}>
    {source && <blockquote>{source.body || "Source message contains attachments."}</blockquote>}
    <label>What’s changing?<input required maxLength={240} name="summary" autoComplete="off" placeholder="e.g. Collect a deposit at booking…" /></label>
    <label>Affected deliverable<input required maxLength={240} name="deliverable" autoComplete="off" value={deliverable}
      placeholder="e.g. Booking page" onChange={(event) => setDeliverable(event.target.value)} /></label>
    {existing && existing.status !== "untested" && <p className="soft-note field-hint">
      If approved, the passed or recorded check for {existing.deliverable} returns to “Needs retest”.</p>}
    <label>Proposed brief<textarea required rows={6} maxLength={12000} value={brief} onChange={(event) => setBrief(event.target.value)} /></label>
    <label>Acceptance check
      <textarea required rows={2} maxLength={600} value={acceptance} onChange={(event) => setAcceptance(event.target.value)}
        placeholder="e.g. On mobile, book a test slot and confirm the deposit is charged." />
      <small className="soft-note">How the client will confirm this deliverable works. It becomes the GitHub issue checklist.</small>
    </label>
    <label>GitHub issue or pull request <span className="optional">(optional)</span>
      <input type="url" value={reference} autoComplete="off" spellCheck={false} placeholder="https://github.com/owner/repo/issues/12"
        aria-invalid={Boolean(problem)} onChange={(event) => { setReference(event.target.value); setProblem(""); }} />
      {parsedRef && <small className="soft-note">Links {parsedRef.kind === "pull" ? "pull request" : "issue"} {parsedRef.owner}/{parsedRef.repo}#{parsedRef.number} as context.</small>}
    </label>
    {problem && <small className="material-error" role="alert">{problem}</small>}
    <div className="date-row">
      <label>Launch deadline<input type="date" max="9999-12-31" value={launch} onChange={(event) => setLaunch(event.target.value)} /></label>
      <label>Dependency expected<input type="date" max="9999-12-31" value={dependency} onChange={(event) => setDependency(event.target.value)} /></label>
    </div>
    {(launch || dependency) && <p className="scope-impact" data-status={compareDates(launch, dependency).status}><i aria-hidden="true" />{dateImpact(launch, dependency)}</p>}
    <div className="row wrap"><button className="primary" disabled={busy}>{busy ? "Sending…" : "Send for review"}</button><button type="button" disabled={busy} onClick={cancel}>Cancel</button></div>
  </form>;
}
