import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { compareDates, dateImpact, formatDate } from "../../lib/domain";

export type ThreadRole = "Client" | "Builder";
export type ScopeRevision = {
  id: number; baseline_id: number | null; source_event: number | null;
  proposed_by: string; resolved_by: string | null;
  summary: string; deliverable: string; brief: string;
  launch_on: string | null; dependency_on: string | null;
  status: "pending" | "approved" | "changes_requested" | "withdrawn";
  resolved_at: string | null; review_note: string | null;
};

type Props = {
  db: SupabaseClient; topic: string; user: string; closed: boolean; owner: string; ownerRole: ThreadRole;
  waiting: ThreadRole | null; reason: string | null;
  versions: ScopeRevision[]; loading: boolean; handoff: string; source: {id: number; body: string} | null;
  refresh: () => void; viewMessage: (id: number) => void;
};

const resultLabels = { pending: "Awaiting review", approved: "Approved", changes_requested: "Changes requested", withdrawn: "Withdrawn" };

function RevisionDetails({ revision }: { revision: ScopeRevision }) {
  return <div className="scope-details">
    <p className="scope-text">{revision.brief}</p>
    <dl>
      <div><dt>Deliverable</dt><dd>{revision.deliverable}</dd></div>
      <div><dt>Launch deadline</dt><dd>{formatDate(revision.launch_on ?? "", true)}</dd></div>
      <div><dt>Dependency expected</dt><dd>{formatDate(revision.dependency_on ?? "", true)}</dd></div>
    </dl>
    <p className="scope-impact" data-status={compareDates(revision.launch_on ?? "", revision.dependency_on ?? "").status}>
      <i aria-hidden="true" />{dateImpact(revision.launch_on ?? "", revision.dependency_on ?? "")}
    </p>
  </div>;
}

export default function Coordination(props: Props) {
  const { db, topic, user, closed, waiting, reason, versions, loading, handoff, source, refresh, viewMessage } = props;
  const latest = versions.find(version => version.status === "approved");
  const pending = versions.find(version => version.status === "pending");
  const baseline = pending && versions.find(version => version.id === pending.baseline_id);
  const [editing, setEditing] = useState(Boolean(source && !pending && !closed));
  const [waitEditing, setWaitEditing] = useState(false);
  const [role, setRole] = useState<ThreadRole>(waiting ?? "Client");
  const [next, setNext] = useState(reason ?? "");
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  function roleOf(actor: string) {
    return actor === props.owner ? props.ownerRole : props.ownerRole === "Client" ? "Builder" : "Client";
  }

  async function run(command: string, payload: Record<string, unknown>, done?: () => void) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await db.rpc("coordinate_topic", { topic, command, payload });
      if (error) throw new Error(error.message);
      refresh();
      done?.();
      setMessage("Saved to this topic.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Couldn’t update this topic.");
      refresh();
    } finally {
      setBusy(false);
    }
  }

  return <section className="coordination" aria-label="Scope and next step">
    <div className="scope-next" data-waiting={Boolean(waiting && !closed)} data-yours={Boolean(waiting && !closed && roleOf(user) === waiting)}>
      <div><h3>{closed ? "Topic closed" : waiting ? "Waiting on " + (roleOf(user) === waiting ? "you" : waiting.toLowerCase()) : "No next step assigned"}</h3>
        {waiting && !closed && <p>{reason}</p>}</div>
      {!closed && !pending && !loading && <button type="button" aria-expanded={waitEditing} onClick={() => {
        setRole(waiting ?? "Client"); setNext(reason ?? ""); setWaitEditing(!waitEditing);
      }}>{waiting ? "Edit next step" : "Assign next step"}</button>}
    </div>
    {waitEditing && !pending && !closed && <form className="scope-form" onSubmit={event => {
      event.preventDefault(); if (next.trim()) void run("waiting", { role, note: next }, () => setWaitEditing(false));
    }}>
      <label>Who needs to act?<select value={role} onChange={event => setRole(event.target.value as ThreadRole)}>
        <option>Client</option><option>Builder</option>
      </select></label>
      <label>What do they need to do?<input required maxLength={240} value={next} onChange={event => setNext(event.target.value)} /></label>
      <div className="row wrap">
        <button className="primary" disabled={busy || !next.trim()}>Save next step</button>
        {waiting && <button type="button" disabled={busy} onClick={() => void run("waiting", { role: null }, () => setWaitEditing(false))}>Clear next step</button>}
      </div>
    </form>}

    <div className="scope-heading"><h3>Scope review</h3>
      {!loading && !closed && !pending && !editing && <button type="button" onClick={() => setEditing(true)}>{latest ? "Propose a change" : "Propose first brief"}</button>}
    </div>
    {loading && <p role="status">Loading scope history…</p>}
    {!loading && !pending && !latest && !editing && <p className="soft-note">Share an initial brief for the other participant to review.</p>}
    {editing && !pending && !closed && !loading && <ProposalForm key={latest?.id ?? "first"} latest={latest} source={source} handoff={handoff}
      busy={busy} cancel={() => setEditing(false)} submit={payload => void run("propose", payload, () => setEditing(false))} />}
    {pending && <div className="scope-review">
      <div className="scope-review-title"><span className="status-chip" data-status="pending">{resultLabels.pending}</span><h4>{pending.summary}</h4></div>
      <p className="soft-note">Proposed by {roleOf(pending.proposed_by).toLowerCase()}{closed ? " · Unresolved when closed" : ""}</p>
      {pending.source_event !== null && <button type="button" className="quiet" onClick={() => viewMessage(pending.source_event!)}>View source message</button>}
      <div className="scope-comparison">
        <section className="scope-card" data-variant="baseline"><h4>Previously agreed</h4>{baseline ? <RevisionDetails revision={baseline} /> : <p className="soft-note">No brief has been approved yet.</p>}</section>
        <section className="scope-card" data-variant="proposed"><h4>Proposed revision</h4><RevisionDetails revision={pending} /></section>
      </div>
      {!closed && (pending.proposed_by === user
        ? <button type="button" disabled={busy} onClick={() => void run("withdraw", { revision: pending.id })}>Withdraw proposal</button>
        : <div className="scope-review-actions">
          <div className="row wrap">
            <button className="primary" type="button" disabled={busy} onClick={() => void run("approve", { revision: pending.id })}>Approve this revision</button>
            <button type="button" aria-expanded={asking} onClick={() => setAsking(!asking)}>Request changes</button>
          </div>
          {asking && <form className="scope-form" onSubmit={event => {
            event.preventDefault();
            if (note.trim()) void run("request_changes", { revision: pending.id, note }, () => { setNote(""); setAsking(false); });
          }}>
            <label>What needs to change?<textarea required maxLength={2000} rows={3} value={note} onChange={event => setNote(event.target.value)} /></label>
            <button className="primary" disabled={busy || !note.trim()}>Send change request</button>
          </form>}
        </div>)}
    </div>}
    {!pending && latest && !editing && <section className="scope-current"><h4><span className="status-chip" data-status="approved">Agreed brief</span></h4><RevisionDetails revision={latest} /></section>}
    {versions.some(version => version.status !== "pending") && <details className="scope-history">
      <summary>Revision history <span className="history-count">{versions.filter(version => version.status !== "pending").length}</span></summary>
      {versions.filter(version => version.status !== "pending").map(version => <details key={version.id}>
        <summary><span>{version.summary}</span><span className="status-chip" data-status={version.status}>{resultLabels[version.status]}</span></summary>
        <p>Proposed by {roleOf(version.proposed_by).toLowerCase()}{version.resolved_by && version.resolved_at && <> · Reviewed by {roleOf(version.resolved_by).toLowerCase()} on {formatDate(version.resolved_at.slice(0,10), true)}</>}</p>
        {version.review_note && <p>{version.review_note}</p>}
        <RevisionDetails revision={version} />
        {version.source_event !== null && <button type="button" className="quiet" onClick={() => viewMessage(version.source_event!)}>View source message</button>}
      </details>)}
    </details>}
    <p className="scope-message" role="status">{message}</p>
  </section>;
}

function ProposalForm({ latest, source, handoff, busy, submit, cancel }: {
  latest?: ScopeRevision; source: Props["source"]; handoff: string; busy: boolean;
  submit: (payload: Record<string, unknown>) => void; cancel: () => void;
}) {
  const [brief, setBrief] = useState(latest?.brief ?? handoff.slice(0,12000));
  const [launch, setLaunch] = useState(latest?.launch_on ?? "");
  const [dependency, setDependency] = useState(latest?.dependency_on ?? "");
  return <form className="scope-form" onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    submit({ summary: data.get("summary"), deliverable: data.get("deliverable"), brief, launch, dependency,
      baseline: latest?.id ?? null, source: source?.id ?? null });
  }}>
    {source && <blockquote>{source.body || "Source message contains attachments."}</blockquote>}
    <label>What’s changing?<input required maxLength={240} name="summary" autoComplete="off" placeholder="e.g. Collect a deposit at booking…" /></label>
    <label>Affected deliverable<input required maxLength={240} name="deliverable" autoComplete="off" defaultValue={latest?.deliverable ?? ""} /></label>
    <label>Proposed brief<textarea required rows={6} maxLength={12000} value={brief} onChange={event => setBrief(event.target.value)} /></label>
    <div className="date-row">
      <label>Launch deadline<input type="date" max="9999-12-31" value={launch} onChange={event => setLaunch(event.target.value)} /></label>
      <label>Dependency expected<input type="date" max="9999-12-31" value={dependency} onChange={event => setDependency(event.target.value)} /></label>
    </div>
    {(launch || dependency) && <p className="scope-impact" data-status={compareDates(launch, dependency).status}><i aria-hidden="true" />{dateImpact(launch,dependency)}</p>}
    <div className="row wrap"><button className="primary" disabled={busy}>Send for review</button><button type="button" disabled={busy} onClick={cancel}>Cancel</button></div>
  </form>;
}
