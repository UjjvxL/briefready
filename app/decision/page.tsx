"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { Glyph, Workbar } from "../workbench";
import { RevisionDetails } from "../threads/coordination";
import { GitHubRef } from "../threads/github";
import ShareRevision from "../threads/share-revision";
import { formatDate } from "../../lib/domain";
import { checkLabels, deliverableKey, otherRole, participantRole, revisionLabels } from "../../lib/delivery";
import type { AcceptanceCheck, ScopeRevision, ThreadRole } from "../../lib/delivery";
import { browserClient, signInWithGoogle, threadsConfigured } from "../../lib/supabase-browser";
import "../threads/threads.css";
import "../threads/coordination.css";
import "../threads/delivery.css";
import "./decision.css";

type Topic = { id: string; title: string; owner_id: string; owner_role: ThreadRole; practice?: boolean; closed_at: string | null };
type Loaded = {
  topic: Topic; revision: ScopeRevision; baseline: ScopeRevision | null; check: AcceptanceCheck | null;
  source: string | null; newerApproved: boolean;
};
type Target = { topic: string; revision: string };

function readTarget(): Target | null {
  const query = new URLSearchParams(location.search);
  const topic = query.get("topic") ?? "";
  const revision = query.get("revision") ?? "";
  return /^[0-9a-f-]{36}$/i.test(topic) && /^[0-9]{1,18}$/.test(revision) ? { topic, revision } : null;
}

export default function DecisionPage() {
  const [db, setDb] = useState<SupabaseClient | null>(null);
  const [target, setTarget] = useState<Target | null | undefined>(undefined);
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<Loaded | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "offline">("loading");
  const [acting, setActing] = useState<ThreadRole | null>(null);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setTarget(readTarget());
    const client = browserClient();
    if (!client) { setReady(true); return; }
    setDb(client);
    let active = true;
    const { data: listener } = client.auth.onAuthStateChange((_event, value) => setSession(value));
    void client.auth.getSession().then(({ data: { session: value } }) => {
      if (!active) return;
      setSession(value);
      setReady(true);
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  const load = useCallback(async (quiet = false) => {
    if (!db || !target || !session) return;
    if (!quiet) setState("loading");
    try {
      const topic = await db.from("topics").select("id,title,owner_id,owner_role,practice,closed_at").eq("id", target.topic).maybeSingle();
      const revision = await db.from("scope_revisions").select("*").eq("id", target.revision).eq("topic_id", target.topic).maybeSingle();
      if (topic.error || revision.error) throw new Error("offline");
      if (!topic.data || !revision.data) { setState("missing"); return; }
      const current = revision.data as ScopeRevision;
      const [baseline, check, source, approved] = await Promise.all([
        current.baseline_id ? db.from("scope_revisions").select("*").eq("id", current.baseline_id).maybeSingle() : null,
        db.from("acceptance_checks").select("*").eq("topic_id", target.topic).eq("deliverable_key", deliverableKey(current.deliverable)).maybeSingle(),
        current.source_event ? db.from("topic_events").select("body").eq("id", current.source_event).maybeSingle() : null,
        db.from("scope_revisions").select("id").eq("topic_id", target.topic).eq("status", "approved").order("id", { ascending: false }).limit(1),
      ]);
      setData({
        topic: topic.data as Topic, revision: current, baseline: (baseline?.data as ScopeRevision | null) ?? null,
        check: (check.data as AcceptanceCheck | null) ?? null, source: (source?.data as { body: string } | null)?.body ?? null,
        newerApproved: current.status === "approved" && Boolean(approved.data?.length) && approved.data![0].id !== current.id,
      });
      setState("ready");
    } catch {
      if (!quiet) setState("offline");
    }
  }, [db, session, target]);

  useEffect(() => {
    if (!target) return;
    try {
      const saved = sessionStorage.getItem("briefready-acting-" + target.topic);
      if (saved === "Client" || saved === "Builder") setActing(saved);
    } catch { /* Defaults to the topic owner's role. */ }
  }, [target]);

  useEffect(() => {
    void load();
  }, [load]);

  // Keep the page current if the other person acts while it is open.
  useEffect(() => {
    if (data?.revision.status !== "pending") return;
    const timer = setInterval(() => { if (!document.hidden) void load(true); }, 6000);
    return () => clearInterval(timer);
  }, [data?.revision.status, load]);

  async function signIn() {
    if (!db || !target) return;
    setBusy(true);
    setError("");
    try {
      await signInWithGoogle(db, { next: "decision", topic: target.topic, revision: target.revision });
    } catch {
      setError("Couldn’t open Google sign-in. Please try again.");
      setBusy(false);
    }
  }

  async function switchAccount() {
    await db?.auth.signOut({ scope: "local" });
    await signIn();
  }

  const role = data && session ? participantRole(data.topic, session.user.id, acting ?? undefined) : null;

  async function decide(command: "approve" | "request_changes" | "withdraw") {
    if (!db || !data || busy || !role) return;
    setBusy(true);
    setError("");
    try {
      const { error: failure } = await db.rpc("coordinate_topic", {
        topic: data.topic.id, command, payload: { revision: data.revision.id, note: command === "request_changes" ? note : undefined, as: role },
      });
      if (failure) throw new Error(failure.message);
      setMessage(command === "approve" ? "Approved. The other participant will see it in the thread."
        : command === "request_changes" ? "Change request sent." : "Proposal withdrawn.");
      setAsking(false);
      setNote("");
      await load(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Couldn’t save your decision. Try again.");
      await load(true);
    } finally {
      setBusy(false);
    }
  }

  const threadLink = target ? "/threads?topic=" + target.topic : "/threads";
  const revision = data?.revision;
  const proposer = revision && data ? (revision.proposed_role ?? (revision.proposed_by === data.topic.owner_id ? data.topic.owner_role : otherRole(data.topic.owner_role))) : null;
  const canDecide = Boolean(revision && revision.status === "pending" && !data?.topic.closed_at && role && proposer !== role);
  const canWithdraw = Boolean(revision && revision.status === "pending" && !data?.topic.closed_at && role && proposer === role);

  return <div className="workbench correspondence decision-page">
    <Workbar area="threads" account={session && <button type="button" onClick={() => void db?.auth.signOut({ scope: "local" })}>Sign out</button>} />
    <main id="work-content" className="decision-main">
      {target === null && <section className="decision-sheet decision-empty">
        <h1>This link is incomplete</h1>
        <p>Ask the sender for the full scope link, or open your Shared Threads inbox.</p>
        <Link className="link-button primary-link" href="/threads">Open Shared Threads</Link>
      </section>}

      {target && !threadsConfigured && <section className="decision-sheet decision-empty">
        <h1>Shared Threads isn’t configured</h1>
        <p>This deployment has no Supabase project connected, so scope decisions can’t be opened here.</p>
      </section>}

      {target && threadsConfigured && ready && !session && <section className="decision-sheet decision-gate">
        <span className="meta-label gateway-chip"><Glyph name="lock" size={15} /> Private scope decision</span>
        <h1>Review a scope change</h1>
        <p>Someone shared a BriefReady scope revision with you. Sign in with the Google account they invited to see what’s changing and respond.</p>
        <button type="button" className="primary button-icon signin-button" disabled={busy} onClick={() => void signIn()}>
          {busy ? "Opening Google…" : "Continue with Google"}<Glyph name="next" />
        </button>
        <small className="soft-note">Only the two people in this topic can open it.</small>
        {error && <p className="material-error" role="alert">{error}</p>}
      </section>}

      {target && session && state === "loading" && <section className="decision-sheet decision-empty" aria-busy="true">
        <p role="status">Opening the scope change…</p>
      </section>}

      {target && session && state === "offline" && <section className="decision-sheet decision-empty">
        <h1>Couldn’t load this scope change</h1>
        <p>Check your connection and try again.</p>
        <button type="button" className="primary" onClick={() => void load()}>Try again</button>
      </section>}

      {target && session && state === "missing" && <section className="decision-sheet decision-empty">
        <h1>This scope change isn’t available</h1>
        <p>You’re signed in as <b>{session.user.email}</b>. Only the two people in the topic can open it. If you were invited with another Google account, switch to it.</p>
        <div className="row wrap">
          <button type="button" className="primary" disabled={busy} onClick={() => void switchAccount()}>Switch Google account</button>
          <Link className="link-button" href="/threads">Open my threads</Link>
        </div>
      </section>}

      {target && session && state === "ready" && data && revision && role && <article className="decision-sheet">
        <p className="decision-kicker"><Glyph name="threads" size={15} />{data.topic.title}{data.topic.practice ? " · Practice" : ""}</p>
        <div className="decision-status">
          <span className="status-chip" data-status={revision.status}>
            {revision.status === "pending" ? (canDecide ? "Waiting for your decision" : "Waiting for the " + otherRole(proposer ?? role).toLowerCase()) : revisionLabels[revision.status]}
          </span>
          {data.topic.closed_at && <span className="status-chip" data-status="withdrawn">Topic closed</span>}
        </div>
        <h1>{revision.summary}</h1>
        <p className="decision-byline">
          Proposed by the {(proposer ?? "Builder").toLowerCase()} on {formatDate(revision.created_at.slice(0, 10), true)}
          {revision.resolved_at && revision.status !== "pending" && <> · {revisionLabels[revision.status]} on {formatDate(revision.resolved_at.slice(0, 10), true)}</>}
        </p>

        {data.topic.practice && !data.topic.closed_at && <div className="acting-as">
          <span id="decision-acting">Acting as</span>
          <div className="segmented" role="group" aria-labelledby="decision-acting"
            style={{ "--count": 2, "--index": role === "Client" ? 0 : 1 } as CSSProperties}>
            {(["Client", "Builder"] as const).map((value) => <button key={value} type="button" aria-pressed={role === value} onClick={() => {
              setActing(value);
              try { sessionStorage.setItem("briefready-acting-" + data.topic.id, value); } catch { /* View-only preference. */ }
            }}>{value}</button>)}
          </div>
          <small>Practice topic: switch roles to respond as the other participant.</small>
        </div>}

        {revision.status === "changes_requested" && revision.review_note && <p className="decision-note"><b>Requested changes:</b> {revision.review_note}</p>}
        {data.newerApproved && <p className="decision-note">A newer scope revision was approved after this one. <Link href={threadLink}>Open the thread</Link> for the current agreement.</p>}

        <section className="decision-block" aria-labelledby="proposed-heading">
          <h2 id="proposed-heading">{revision.status === "pending" ? "Proposed scope" : "This revision"}</h2>
          <RevisionDetails revision={revision} />
        </section>

        {data.baseline ? <details className="decision-block decision-baseline">
          <summary><h2>Previously agreed</h2><span className="decision-toggle-hint">Compare</span></summary>
          <RevisionDetails revision={data.baseline} />
        </details> : <p className="soft-note decision-first">This is the first brief for this topic, so there’s nothing earlier to compare.</p>}

        {data.source && <section className="decision-block">
          <h2>From the conversation</h2>
          <blockquote className="decision-quote">{data.source}</blockquote>
        </section>}

        {revision.status === "approved" && <section className="decision-block decision-delivery">
          <h2>Delivery</h2>
          {revision.issue_url ? <GitHubRef url={revision.issue_url} /> : <p className="soft-note">No GitHub issue yet. The builder can create one from the thread.</p>}
          {data.check && <p className="decision-check">
            <span className="check-chip" data-status={data.check.status}><i aria-hidden="true" />{checkLabels[data.check.status]}</span>
            Acceptance check for {data.check.deliverable}
          </p>}
        </section>}

        {message && <p className="decision-done" role="status"><Glyph name="check" size={16} />{message}</p>}
        {error && <p className="material-error" role="alert">{error}</p>}

        {canDecide && <div className="decision-actions">
          {!asking ? <>
            <button type="button" className="primary" disabled={busy} onClick={() => void decide("approve")}>
              {busy ? "Saving…" : "Approve this revision"}
            </button>
            <button type="button" disabled={busy} onClick={() => setAsking(true)}>Request changes</button>
          </> : <form className="scope-form" onSubmit={(event) => { event.preventDefault(); if (note.trim()) void decide("request_changes"); }}>
            <label>What needs to change?
              <textarea required autoFocus rows={3} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} />
            </label>
            <div className="row wrap">
              <button className="primary" disabled={busy || !note.trim()}>Send change request</button>
              <button type="button" disabled={busy} onClick={() => setAsking(false)}>Cancel</button>
            </div>
          </form>}
        </div>}

        {canWithdraw && <div className="decision-waiting">
          <p>Waiting for the {otherRole(role).toLowerCase()} to respond. Send them this page:</p>
          <div className="row wrap">
            <ShareRevision topic={data.topic.id} title={data.topic.title} revision={revision} label="Share again" />
            <button type="button" className="quiet" disabled={busy} onClick={() => void decide("withdraw")}>Withdraw proposal</button>
          </div>
        </div>}

        <footer className="decision-foot">
          <Link className="link-button" href={threadLink}><Glyph name="threads" size={15} />Open the full conversation</Link>
          <span className="soft-note">Signed in as {session.user.email}</span>
        </footer>
      </article>}
    </main>
  </div>;
}
