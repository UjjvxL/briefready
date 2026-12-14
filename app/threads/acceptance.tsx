"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Glyph } from "../workbench";
import { AttachmentPicker, PostedAttachments } from "./attachments";
import { formatDate } from "../../lib/domain";
import { checkLabels, outcomeHelp } from "../../lib/delivery";
import type { AcceptanceCheck, CheckOutcome, CheckResult, ScopeRevision, ThreadRole } from "../../lib/delivery";
import { fileMaterial, maxAttachments, webLink, withUploads } from "../../lib/thread-attachments";
import type { PendingMaterial, PostedMaterial } from "../../lib/thread-attachments";

type Entry = { id: number; attachments?: PostedMaterial[] };

const outcomes: CheckOutcome[] = ["passed", "failed", "blocked"];

function day(value: string) {
  return formatDate(value.slice(0, 10), true);
}

function PreviewForm({ check, busy, save, cancel }: {
  check: AcceptanceCheck; busy: boolean; save: (url: string | null) => Promise<boolean>; cancel: () => void;
}) {
  const [url, setUrl] = useState(check.preview_url ?? "");
  const [error, setError] = useState("");
  return <form className="scope-form" onSubmit={async (event) => {
    event.preventDefault();
    const parsed = webLink(url);
    if (!parsed) return setError("Enter a full link beginning with https:// or http://.");
    if (await save(parsed.href)) cancel();
  }}>
    <label>Preview link for {check.deliverable}
      <input type="url" required value={url} placeholder="https://booking-preview.vercel.app" autoComplete="url" spellCheck={false}
        aria-invalid={Boolean(error)} onChange={(event) => { setUrl(event.target.value); setError(""); }} />
    </label>
    {error && <small className="material-error" role="alert">{error}</small>}
    <div className="row wrap">
      <button className="primary" disabled={busy || !url.trim()}>Save preview link</button>
      <button type="button" disabled={busy} onClick={cancel}>Cancel</button>
      {check.preview_url && <button type="button" className="quiet" disabled={busy}
        onClick={async () => { if (await save(null)) cancel(); }}>Remove link</button>}
    </div>
  </form>;
}

function ResultForm({ db, topic, user, check, asRole, done, cancel }: {
  db: SupabaseClient; topic: string; user: string; check: AcceptanceCheck; asRole: ThreadRole;
  done: () => void; cancel: () => void;
}) {
  const [outcome, setOutcome] = useState<CheckOutcome | "">("");
  const [evidence, setEvidence] = useState("");
  const [materials, setMaterials] = useState<PendingMaterial[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ready = Boolean(outcome && (evidence.trim() || materials.length));

  function addFiles(files: FileList) {
    const next = [...materials];
    const issues: string[] = [];
    for (const file of Array.from(files)) {
      if (next.length >= maxAttachments) { issues.push("Attach up to five files and links."); break; }
      try { next.push(fileMaterial(file)); } catch (cause) { if (cause instanceof Error) issues.push(cause.message); }
    }
    setMaterials(next);
    setError(issues.join(" "));
  }

  async function submit() {
    if (!outcome || busy) return;
    setBusy(true);
    setError("");
    try {
      await withUploads(db, topic, user, materials, (posted) => db.rpc("record_check_result", {
        topic, acceptance: check.id, outcome, evidence: evidence.trim(), evidence_url: null, materials: posted, as_role: asRole,
      }));
      done();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Couldn’t save the result. Try again.");
      setBusy(false);
    }
  }

  return <form className="scope-form result-form" onSubmit={(event) => { event.preventDefault(); void submit(); }}
    onPaste={(event) => { if (event.clipboardData.files.length) addFiles(event.clipboardData.files); }}>
    <fieldset className="outcome-picker">
      <legend>What happened when you ran the check?</legend>
      {outcomes.map((value) => <label key={value} data-outcome={value}>
        <input type="radio" name={"outcome-" + check.id} value={value} checked={outcome === value} onChange={() => setOutcome(value)} />
        <span><b>{checkLabels[value]}</b><small>{outcomeHelp[value]}</small></span>
      </label>)}
    </fieldset>
    <label>Evidence
      <textarea rows={3} maxLength={2000} value={evidence} onChange={(event) => setEvidence(event.target.value)}
        placeholder={outcome === "passed" ? "e.g. Booked a test slot on iPhone; the confirmation email arrived." : "What did you see? Which device and step?"} />
    </label>
    <AttachmentPicker items={materials} busy={busy} onFiles={addFiles} onChange={(items) => { setMaterials(items); setError(""); }} />
    <small className="soft-note">Add a note, a screenshot or a link. Paste a screenshot straight into this form.</small>
    {error && <p className="material-error" role="alert">{error}</p>}
    <div className="row wrap">
      <button className="primary" disabled={busy || !ready}>{busy ? "Saving…" : "Save result"}</button>
      <button type="button" disabled={busy} onClick={cancel}>Cancel</button>
    </div>
  </form>;
}

function ResultItem({ db, result, check, entries, viewMessage }: {
  db: SupabaseClient; result: CheckResult; check: AcceptanceCheck; entries: Entry[]; viewMessage: (id: number) => void;
}) {
  const attachments = entries.find((entry) => entry.id === result.event_id)?.attachments ?? [];
  return <li>
    <div className="result-meta">
      <span className="check-chip" data-status={result.outcome}><i aria-hidden="true" />{checkLabels[result.outcome]}</span>
      <time dateTime={result.created_at}>{new Date(result.created_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</time>
      {result.revision_id !== check.revision_id && <span className="earlier-scope">Earlier scope</span>}
    </div>
    {result.evidence && <p>{result.evidence}</p>}
    {result.evidence_url && <a className="result-link" href={result.evidence_url} target="_blank" rel="noopener noreferrer">{result.evidence_url}</a>}
    {attachments.length > 0 && <PostedAttachments db={db} items={attachments} />}
    {result.event_id !== null && <button type="button" className="text-button" onClick={() => viewMessage(result.event_id!)}>View in conversation</button>}
  </li>;
}

function CheckCard({ db, topic, user, check, results, revisions, entries, role, asRole, closed, busy, linkPreview, refresh, viewMessage }: {
  db: SupabaseClient; topic: string; user: string; check: AcceptanceCheck; results: CheckResult[];
  revisions: ScopeRevision[]; entries: Entry[]; role: ThreadRole; asRole: ThreadRole; closed: boolean; busy: boolean;
  linkPreview: (check: number, url: string | null) => Promise<boolean>; refresh: () => void; viewMessage: (id: number) => void;
}) {
  const [mode, setMode] = useState<"idle" | "preview" | "result">("idle");
  const [saved, setSaved] = useState("");
  const retest = check.status === "needs_retest" ? revisions.find((revision) => revision.id === check.retest_revision_id) : undefined;
  const current = revisions.find((revision) => revision.id === check.revision_id);
  const yourTurn = !closed && role === "Client" && ["untested", "needs_retest", "failed", "blocked"].includes(check.status);
  const preview = check.preview_url ? webLink(check.preview_url) : null;

  return <article className="check-card" data-status={check.status} aria-labelledby={"check-" + check.id}>
    <header className="check-head">
      <h4 id={"check-" + check.id}>{check.deliverable}</h4>
      <span className="check-chip" data-status={check.status}><i aria-hidden="true" />{checkLabels[check.status]}</span>
    </header>
    {retest && <p className="retest-note" role="note">
      <b>Scope changed.</b> “{retest.summary}” was approved{retest.resolved_at ? " on " + day(retest.resolved_at) : ""}, so the last result no longer counts. Run the check again.
    </p>}
    <div className="check-criteria">
      <span>Acceptance check</span>
      <p>{check.criteria}</p>
      {current && <small className="soft-note">From approved revision: {current.summary}</small>}
    </div>
    <div className="check-preview">
      <Glyph name="eye" size={15} />
      {preview ? <a href={preview.href} target="_blank" rel="noopener noreferrer">{preview.hostname}{preview.pathname === "/" ? "" : preview.pathname}<Glyph name="external" size={12} /></a>
        : <span className="soft-note">{role === "Builder" ? "No preview linked yet. Link one so the client can test it." : "Waiting for the builder to link a preview."}</span>}
    </div>
    {!closed && mode === "idle" && <div className="row wrap check-actions">
      {role === "Builder" && <button type="button" className={check.preview_url ? "" : "primary"} disabled={busy}
        onClick={() => { setMode("preview"); setSaved(""); }}>{check.preview_url ? "Change preview link" : "Link a preview"}</button>}
      {role === "Client" && <button type="button" className={yourTurn ? "primary" : ""} disabled={busy}
        onClick={() => { setMode("result"); setSaved(""); }}>{check.status === "needs_retest" ? "Record retest result" : "Record a result"}</button>}
      {role === "Builder" && <span className="soft-note">The client records the result.</span>}
    </div>}
    {mode === "preview" && <PreviewForm check={check} busy={busy} cancel={() => setMode("idle")}
      save={async (url) => { const ok = await linkPreview(check.id, url); if (ok) setSaved(url ? "Preview linked. The client is up next." : "Preview link removed."); return ok; }} />}
    {mode === "result" && <ResultForm db={db} topic={topic} user={user} check={check} asRole={asRole} cancel={() => setMode("idle")}
      done={() => { setMode("idle"); setSaved("Result saved to this topic."); refresh(); }} />}
    {saved && <p className="scope-message" role="status">{saved}</p>}
    {results.length > 0 && <div className="check-history">
      <h5>Latest result</h5>
      <ol><ResultItem db={db} result={results[0]} check={check} entries={entries} viewMessage={viewMessage} /></ol>
      {results.length > 1 && <details>
        <summary>Earlier results <span className="history-count">{results.length - 1}</span></summary>
        <ol>{results.slice(1).map((result) =>
          <ResultItem key={result.id} db={db} result={result} check={check} entries={entries} viewMessage={viewMessage} />)}</ol>
      </details>}
    </div>}
  </article>;
}

export default function AcceptanceChecks(props: {
  db: SupabaseClient; topic: string; user: string; checks: AcceptanceCheck[]; results: CheckResult[];
  revisions: ScopeRevision[]; entries: Entry[]; role: ThreadRole; asRole: ThreadRole; closed: boolean; busy: boolean;
  linkPreview: (check: number, url: string | null) => Promise<boolean>; refresh: () => void; viewMessage: (id: number) => void;
}) {
  const { checks, results } = props;
  return <section className="acceptance" aria-label="Acceptance checks">
    <div className="delivery-intro">
      <h3>Acceptance checks</h3>
      <p>{props.role === "Builder"
        ? "Link a preview for each approved deliverable. The client runs its check and records what happened."
        : "Open the preview, run the check, and record whether it passed. Add a note, screenshot or link as evidence."}</p>
    </div>
    {checks.length === 0 && <div className="delivery-empty">
      <p><b>No checks yet.</b> Each approved scope revision adds an acceptance check for its deliverable.</p>
      <p className="soft-note">Propose a brief on the Scope tab and have the other participant approve it.</p>
    </div>}
    {checks.map((check) => <CheckCard key={check.id} {...props} check={check}
      results={results.filter((result) => result.check_id === check.id)} />)}
  </section>;
}
