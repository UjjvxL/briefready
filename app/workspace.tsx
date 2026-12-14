"use client";

import ScopeDeck from "./scope-deck";
import StudioDock from "./studio-dock";
import type { DockSummary } from "./studio-dock";
import { Workbar, Glyph } from "./workbench";
import Dictate from "./threads/dictate";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import gsap from "gsap";
import {
  activeItems, blankBooking, bookingLabels, briefSections, canConfirm, deadlineResult, deliverables, exportBrief,
  formatDate, hasEvidence, openQuestions, openStatus, prepareReply, priorityLabels, questionPriorities, requirementKinds, startDecision, statuses,
} from "../lib/domain";
import type { Booking, BookingPath, Draft, QuestionPriority, Reply, Requirement, RequirementKind, RequirementStatus } from "../lib/domain";
import { draftLocally } from "../lib/local-draft";
import { sampleDraft, sampleReply, sampleRequest } from "../lib/sample";
import { parseDraft, restoreWorkspace } from "../lib/session";
import { readCapture, removeCapture } from "../lib/capture";
import { readHandoff, removeHandoff } from "../lib/handoff";
import BookingRehearsal, { deadlineTitle } from "./booking-rehearsal";
import { DecisionRehearsal, DecisionReplyReview } from "./decision-rehearsal";

const studioSteps = [
  { path: "/app", label: "Request", title: "Capture the request", hint: "Start with the client’s own words. Paste a message or dictate your notes." },
  { path: "/app/brief", label: "Brief", title: "Review the brief", hint: "Compare each requirement with the original message before marking it reviewed." },
  { path: "/app/rehearsal", label: "Rehearsal", title: "Launch rehearsal", hint: "Try each option and check what it means for delivery." },
  { path: "/app/handoff", label: "Handoff", title: "Prepare the handoff", hint: "Share the decisions, deliverables, and questions that still need an answer." },
] as const;
const sessionKey = "briefready-draft-v1";

function sentence(text: string) {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="panel"><h2>{title}</h2>{children}</section>;
}

function Evidence({ source, quote }: { source: string; quote: string | null }) {
  if (!quote || !hasEvidence(source, quote)) return <blockquote>{source}</blockquote>;
  const start = source.indexOf(quote);
  return <blockquote>{source.slice(0, start)}<mark key={quote}>{quote}</mark>{source.slice(start + quote.length)}</blockquote>;
}

function RequirementCard({ item, source, onChange, onQuote, onRemove }: {
  item: Requirement;
  source: string;
  onChange: (next: Requirement) => void;
  onQuote: () => void;
  onRemove: () => void;
}) {
  const [editing, setEditing] = useState(!item.text.trim());
  const invalidConfirmation = item.status === "confirmed" && !canConfirm(source, item);
  return (
    <article className="requirement" data-editing={editing} data-status={item.status}>
      <div className="requirement-summary">
        <div>
          <span className={"pill " + openStatus(item)}>{sentence(openStatus(item))}</span>
          {!editing && item.text && <p className="item-text">{item.text}</p>}
        </div>
        <div className="requirement-actions">
          {item.quote && hasEvidence(source, item.quote) &&
            <button type="button" className="text-button" aria-label="Highlight quote in original" onClick={onQuote}>Source</button>}
          <button type="button" className="text-button" aria-expanded={editing}
            onClick={() => setEditing(!editing)}>{editing ? "Done" : "Edit & review"}</button>
        </div>
      </div>
      {editing && <>
      <label>Requirement
        <textarea aria-label="Requirement" rows={2} value={item.text} onChange={(event) => onChange({ ...item, text: event.target.value, reviewed: false })} />
      </label>
      <div className="date-row"><label>Type
        <select aria-label="Type" value={item.kind ?? "decision"}
          onChange={(event) => onChange({ ...item, kind: event.target.value as RequirementKind })}>
          {requirementKinds.map((kind) => <option key={kind} value={kind}>{kind}</option>)}
        </select>
      </label>
      <label>Requirement status
        <select value={item.status} onChange={(event) => onChange({ ...item, status: event.target.value as RequirementStatus, reviewed: false })}>
          {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
        </select>
      </label></div>
      <label>Exact quote from client
        <textarea rows={2} value={item.quote ?? ""} onChange={(event) => onChange({ ...item, quote: event.target.value || null, reviewed: false })} />
      </label>
      {invalidConfirmation && <p className="field-note">A confirmed item needs a requirement and an exact quote from the original message.</p>}
      <label>Follow-up question
        <input value={item.question ?? ""} onChange={(event) => onChange({ ...item, question: event.target.value || null })} />
      </label>
      {item.question?.trim() && <label>Question priority
        <select value={item.priority ?? "detail"} onChange={(event) => onChange({ ...item, priority: event.target.value as QuestionPriority })}>
          {questionPriorities.map((priority) => <option key={priority} value={priority}>{priorityLabels[priority]}</option>)}
        </select>
      </label>}
      <label className="checkbox">
        <input type="checkbox" checked={item.reviewed} disabled={!item.text.trim() || invalidConfirmation}
          onChange={(event) => onChange({ ...item, reviewed: event.target.checked })} />
        I’ve reviewed this item
      </label>
      <button type="button" className="text-button" onClick={onRemove}>Remove item</button>
      </>}
    </article>
  );
}

function ReplyReview({ booking, reply, isSample, onApply }: {
  booking: Booking; reply: Reply | null; isSample: boolean;
  onApply: (next: Reply) => void;
}) {
  const [text, setText] = useState("");
  const [path, setPath] = useState<BookingPath | "">(booking.path ?? "");
  const [date, setDate] = useState("");
  const [proposal, setProposal] = useState<Reply | null>(null);
  const appliedNotice = useRef<HTMLDivElement>(null);
  const before = proposal && deadlineResult(booking, booking.path ?? proposal.path);
  const proposedBooking = proposal && prepareReply(booking, proposal);
  const after = proposal && proposedBooking && deadlineResult(proposedBooking, proposal.path);

  function useSampleReply() {
    setText(sampleReply.source);
    setPath(sampleReply.path);
    setDate(sampleReply.linkExpected);
    setProposal(null);
  }

  return (
    <Panel title="Review a client reply">
      {isSample && <button type="button" onClick={useSampleReply}>Use sample reply</button>}
      <label>Client reply<textarea rows={3} maxLength={12000} value={text} onChange={(event) => { setText(event.target.value); setProposal(null); }} /></label>
      <div className="date-row">
        <label>Booking choice
          <select value={path} onChange={(event) => { setPath(event.target.value as BookingPath | ""); setProposal(null); }}>
            <option value="">Choose the client’s option</option>
            <option value="external">Existing booking page</option>
            <option value="onsite">Booking on the new site</option>
          </select>
        </label>
        {path === "external" && <label>Revised approved-link date
          <input type="date" max="9999-12-31" value={date} onChange={(event) => { setDate(event.target.value); setProposal(null); }} />
        </label>}
      </div>
      <button type="button" disabled={!text.trim() || !path} onClick={() => path && setProposal({
        source: text.trim(), path, linkExpected: path === "external" ? date : "",
      })}>Preview changes</button>
      {proposal && before && after && (
        <section className="reply-diff" aria-label="Proposed changes">
          <h3>Review before applying</h3>
          <div className="diff-grid">
            <div><h4>Current brief</h4>
              <dl>
                <dt>Booking choice</dt><dd>{booking.path ? bookingLabels[booking.path] : "Undecided"}</dd>
                {proposal.path === "external" && <><dt>Approved link expected</dt><dd>{formatDate(booking.linkExpected, true)}</dd></>}
                <dt>Launch impact</dt><dd>{deadlineTitle[before.status]}</dd>
              </dl>
            </div>
            <div><h4>After approval</h4>
              <dl>
                <dt>Booking choice</dt><dd>{bookingLabels[proposal.path]}</dd>
                {proposal.path === "external" && proposedBooking &&
                  <><dt>Approved link expected</dt><dd>{formatDate(proposedBooking.linkExpected, true)}</dd></>}
                <dt>Launch impact</dt><dd>{deadlineTitle[after.status]}</dd>
              </dl>
            </div>
          </div>
          {before.status === "blocked" && after.status === "fits" && <p>The expected date clears the launch conflict.</p>}
          <p>The handoff check stays pending.</p>
          <button type="button" className="primary" onClick={() => {
            onApply(proposal);
            setProposal(null);
            setText("");
            setDate("");
            // This button unmounts with the preview; keep focus on the result instead of dropping it to the page.
            requestAnimationFrame(() => appliedNotice.current?.focus());
          }}>
            Approve and apply
          </button>
        </section>
      )}
      {reply && <div className="notice" role="status" tabIndex={-1} ref={appliedNotice}>
        <strong>Applied client reply</strong><blockquote>{reply.source}</blockquote>
      </div>}
    </Panel>
  );
}

function Handoff({ draft }: { draft: Draft }) {
  const { confirmed, outstanding, questions, check } = briefSections(draft);
  const checklist = deliverables(draft);
  const plainText = exportBrief(draft);
  const [view, setView] = useState<"brief" | "text">("brief");
  return (
    <article className="dispatch">
      <header className="dispatch-head"><div><span className="dispatch-kicker">Project brief</span><h2>Handoff brief</h2></div>
        <div role="group" aria-label="Brief format" className="segmented" data-view={view}>{(["brief","text"] as const).map(mode =>
          <button key={mode} type="button" aria-pressed={mode===view} onClick={()=>setView(mode)}>{mode==="brief"?"Reader":"Plain text"}</button>)}</div>
      </header>
      {view==="text" ? <label className="dispatch-export">Brief preview<textarea readOnly rows={14} value={plainText} /></label> :
      <div className="dispatch-body">
        <section className="dispatch-band settled"><div><span aria-hidden="true"><Glyph name="check" size={14} /></span><h3>Confirmed</h3><small>{confirmed.length}</small></div>
          {confirmed.length ? <ul>{confirmed.map(item=><li key={item.id}>{item.text}</li>)}</ul> : <p>No reviewed confirmations yet.</p>}
        </section>
        <section className="dispatch-band unresolved"><div><span aria-hidden="true">…</span><h3>Open details</h3><small>{outstanding.length}</small></div>
          {outstanding.length ? <ul>{outstanding.map(item=><li key={item.id}>{item.text} <span className={"pill "+openStatus(item)}>{sentence(openStatus(item))}</span></li>)}</ul> : <p>No open details recorded.</p>}
        </section>
        {questions.length>0 && <section className="dispatch-band ask"><div><span aria-hidden="true">?</span><h3>Questions for the client</h3><small>{questions.length}</small></div>
          <ol>{questions.map(({text})=><li key={text}>{text}</li>)}</ol></section>}
        {draft.booking?.path && <section className="dispatch-band decided">
          <h3>Booking decision</h3>
          <p>{bookingLabels[draft.booking.path]}</p>
          <p>{deadlineTitle[deadlineResult(draft.booking, draft.booking.path).status]}</p>
        </section>}
        {draft.decision?.approved && <section className="dispatch-band decided">
          <h3>Recorded decision</h3><p>{draft.decision.options[draft.decision.approved.option].title}</p>
        </section>}
        <section className="dispatch-band checklist">
          <h3>Deliverables checklist</h3>
          {checklist.length ? <ul className="deliverable-list">{checklist.map((item) =>
            <li key={item.id}><span className="check-box" aria-hidden="true" /> {item.text}</li>)}</ul> :
            <p>Review a deliverable against the original request to add it here.</p>}
        </section>
      </div>}
      {check && <div className="notice handoff-check"><strong>Handoff check pending</strong><p>{check}</p></div>}
    </article>
  );
}

export default function Workspace() {
  const router = useRouter();
  const pathname = usePathname();
  const stage = Math.max(0, studioSteps.findIndex(({ path }) => path === pathname));
  const step = studioSteps[stage];
  const [source, setSource] = useState("");
  const [capture, setCapture] = useState("");
  // A draft opened from the landing page or the booking example while this tab already holds a brief.
  const [incoming, setIncoming] = useState<{ draft: Draft; label: string; stage: number } | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [restored, setRestored] = useState(false);
  const [preview, setPreview] = useState<BookingPath>("external");
  const [quote, setQuote] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [filter, setFilter] = useState<"all" | RequirementStatus>("all");
  const [replyOpen, setReplyOpen] = useState(false);
  const original = useRef<HTMLDivElement>(null);
  const activePanel = useRef<HTMLDivElement>(null);
  const initialized = useRef(false);
  const focusOnRoute = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get("from") === "capture") setCapture(readCapture());
      const fromDemo = url.searchParams.get("from") === "demo" ? parseDraft(readHandoff()) : null;
      const arriving = fromDemo
        ? { draft: fromDemo, label: "The draft from the home page", stage: 1 }
        : url.searchParams.get("example") === "booking" ? { draft: sampleDraft, label: "The booking example", stage: 2 } : null;
      const saved = sessionStorage.getItem(sessionKey);
      const data = saved ? restoreWorkspace(saved) : null;
      const hasWork = Boolean(data && (data.draft || data.source.trim()));
      if (arriving && !hasWork) {
        setSource(arriving.draft.source);
        setDraft(arriving.draft);
        if (fromDemo) removeHandoff();
        router.replace(studioSteps[arriving.stage].path);
      } else {
        if (data) {
          setSource(data.source);
          setDraft(data.draft);
          setPreview(data.preview);
        }
        // Never replace a brief without asking: offer the arriving draft instead.
        if (arriving) setIncoming(arriving);
      }
    } catch { /* Keep the workspace available if storage is blocked. */ }
    setRestored(true);
    fetch("/api/extract", { cache: "no-store" }).then(async (response) => {
      if (response.ok) setLive(Boolean((await response.json()).enabled));
    }).catch(() => {});
  }, [router]);

  useEffect(() => {
    if (!restored) return;
    try {
      if (draft || source.trim()) {
        sessionStorage.setItem(sessionKey, JSON.stringify({ source, draft, stage: Math.max(0, stage - 1), preview }));
      }
      else sessionStorage.removeItem(sessionKey);
    } catch { /* Draft remains available in memory. */ }
  }, [draft, preview, restored, source, stage]);

  useEffect(() => {
    if (focusOnRoute.current) {
      focusOnRoute.current = false;
      window.scrollTo(0, 0);
      activePanel.current?.focus({ preventScroll: true });
    }
    if (!activePanel.current || !matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    const motion = gsap.fromTo(activePanel.current,
      { y: 12, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.46, ease: "expo.out", clearProps: "opacity,transform" });
    return () => { motion.revert(); };
  }, [stage]);

  useEffect(() => {
    // Only confirmations fade out; fallback instructions stay until the next action.
    if (!feedback.endsWith(" copied.") && feedback !== "Client reply applied.") return;
    const timer = setTimeout(() => setFeedback(""), 4600);
    return () => clearTimeout(timer);
  }, [feedback]);

  function goToStage(next: number) {
    setFeedback("");
    if (next === stage) return;
    focusOnRoute.current = true;
    router.push(studioSteps[next].path, { scroll: false });
  }

  function loadDraft(next: Draft, stageAfter = 1) {
    setDraft(next);
    setSource(next.source);
    setPreview(next.booking?.path ?? "external");
    setQuote(null);
    setFilter("all");
    setFeedback("");
    setError("");
    setReplyOpen(false);
    goToStage(stageAfter);
  }

  async function extract() {
    setWorking(true);
    setError("");
    try {
      const response = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      loadDraft({ source, items: result.items, booking: null, reply: null });
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : "Drafting failed. You can create a manual draft.");
    } finally {
      setWorking(false);
    }
  }

  async function copy(text: string, name: string) {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback(name + " copied.");
    } catch {
      if (name === "Brief") setFeedback("Open Plain text to copy the brief manually.");
      else if (name === "Questions") setFeedback("Select the questions and copy them manually.");
      else setFeedback("Clipboard access failed. Select and copy the decision details manually.");
    }
  }

  function addItem() {
    if (!draft) return;
    setFilter("all");
    setDraft({ ...draft, items: [...draft.items, {
      id: crypto.randomUUID(), status: "missing", text: "", quote: null, question: null, reviewed: false,
    }] });
  }

  const items = draft ? activeItems(draft) : [];
  const shownItems = filter === "all" ? items : items.filter((item) => item.status === filter);
  const questions = openQuestions(items, draft?.decision?.approved ? draft.decision.question : undefined);
  const booking = draft?.booking;
  const decision = draft?.decision;
  const isSample = Boolean(draft?.source === sampleRequest && draft.items.some((item) => item.bookingTopic));
  const canReviewReply = Boolean(booking || decision);
  function reviewReply() {
    setReplyOpen(true);
    goToStage(3);
  }
  const reviewedCount = items.filter((item) => item.reviewed).length;
  const decisionValue = booking
    ? (booking.path ? bookingLabels[booking.path] : "Booking still open")
    : decision
      ? (decision.approved ? decision.options[decision.approved.option].title || "Recorded" : "Comparison open")
      : "Not set up";
  const dockSummary: DockSummary = draft ? [
    { label: "Reviewed", value: reviewedCount + " of " + items.length, tone: items.length && reviewedCount === items.length ? "ok" : "warn" },
    { label: "Questions open", value: String(questions.length), tone: questions.length ? "warn" : "ok" },
    { label: "Decision", value: decisionValue, tone: booking?.path || decision?.approved ? "ok" : booking || decision ? "risk" : undefined },
  ] : [{ label: "Draft", value: "No draft yet" }];

  return (
    <div className="workbench studio">
      <Workbar area="studio"/>
      <div className="studio-layout">
          <StudioDock steps={studioSteps} stage={stage} hasDraft={Boolean(draft)} summary={dockSummary}
            project={isSample ? "Sample project" : draft ? "Private draft in this tab" : "No draft yet"}
            enabled={(index) => stage === index || Boolean(draft && !working) || index === 0} onGo={goToStage} />
        <main className="studio-main" id="work-content">
        <header className="studio-heading">
          <div>
            <p className="stage-location"><span className="stage-meter" aria-hidden="true">{studioSteps.map((_, index) => <i key={index} data-done={index <= stage} />)}</span>Step {stage+1} of 4 <span className="stage-project"><i aria-hidden="true">/</i>{isSample?"Sample project":"Private draft in this tab"}</span></p><h1>{step.title}</h1>
            <p>{step.hint}</p>
          </div>
          <div className="studio-heading-actions">
            {draft && stage === 1 && <button type="button" className="primary" onClick={() => goToStage(2)}>Rehearse launch <Glyph name="next" size={16} /></button>}
            {draft && stage === 3 && <Link className="thread-share" href="/threads?from=handoff"><Glyph name="threads" size={16} />Discuss in a thread</Link>}
            {draft && stage === 3 && <button type="button" className="primary" onClick={() => copy(exportBrief(draft), "Brief")}>Copy brief</button>}
          </div>
        </header>

        <div ref={activePanel} role="region" className="active-panel" tabIndex={-1} aria-label={step.label}>
        {stage === 0 && <section className="intake-surface">
          <div className="intake-editor">
              {incoming && <div className="notice" role="region" aria-label="Draft waiting">
                <p>{incoming.label} is ready. This tab already holds a brief, so nothing was replaced.</p>
                <div className="row wrap">
                  <button type="button" className="primary" onClick={() => {
                    const next = incoming;
                    setIncoming(null);
                    removeHandoff();
                    loadDraft(next.draft, next.stage);
                  }}>Open it instead</button>
                  <button type="button" onClick={() => { setIncoming(null); removeHandoff(); router.replace("/app"); }}>Keep my brief</button>
                </div>
                <small>Opening it replaces the brief in this tab.</small>
              </div>}
              {capture && <div className="notice" role="region" aria-label="Captured text">
                <p>Your browser selection is ready to add to the request.</p>
                <div className="row wrap">
                  <button type="button" disabled={working || (source ? source.length + capture.length + 2 : capture.length) > 12000} onClick={()=>{
                    setSource(source ? source + "\n\n" + capture : capture); setCapture(""); removeCapture();
                  }}>Insert captured text</button>
                  <button type="button" onClick={()=>{setCapture(""); removeCapture();}}>Discard capture</button>
                </div>
              </div>}
              <div className="editor-label"><Glyph name="quote"/><strong>Client request</strong></div>
              <label><textarea aria-label="Client request" rows={7} maxLength={12000} value={source} disabled={working}
                placeholder="We need the new booking page live by December 11…"
                onChange={(event) => setSource(event.target.value)} /></label>
              <div className="intake-tools"><Dictate append={words=>setSource(value=>(value+" "+words).trim().slice(0,12000))}/><small>{source.length.toLocaleString()} / 12,000</small></div>
              <div className="intake-actions">
                <details className="intake-options">
                  <summary>Draft options</summary>
                  <div className="stack">
                    {live && <button type="button" disabled={!source.trim() || working} onClick={extract}>{working ? "Drafting…" : "Draft with AI"}</button>}
                    <button type="button" disabled={!source.trim() || working}
                      onClick={() => loadDraft({ source, items: [], booking: null, reply: null })}>Start a manual draft</button>
                    {live && <small>Drafting with AI sends your text to OpenAI.</small>}
                  </div>
                </details>
                <button type="button" className="primary" disabled={!source.trim() || working}
                  onClick={() => loadDraft({ source, items: draftLocally(source), booking: null, reply: null })}>Build draft <Glyph name="next" size={16}/></button>
              </div>
              {draft && <p className="field-note">Building a draft replaces the brief open in this tab.</p>}
              {error && <p className="notice blocked" role="alert">{error}</p>}
          </div>
          <ScopeDeck source={source} disabled={working} onSample={() => loadDraft(sampleDraft)} />
        </section>}

        {stage > 0 && !draft && restored && <Panel title="Start a brief first">
          <button type="button" className="primary" onClick={() => goToStage(0)}>Add a client request</button>
        </Panel>}

        {draft && stage === 1 && <div className="workspace-grid brief-grid">
          <Panel title="Requirements">
                <p className="review-count">{items.filter(item=>item.reviewed).length} of {items.length} reviewed</p>
                <div className="filter-row" role="group" aria-label="Filter brief items">
                  {(["all", ...statuses] as const).map((status) => (
                    <button type="button" key={status} aria-pressed={filter === status} onClick={() => setFilter(status)}>
                      {status === "confirmed" ? "Commitments" : status === "all" ? "All" : status[0].toUpperCase() + status.slice(1)}
                    </button>
                  ))}
                </div>
                {!shownItems.length && <p>No items here yet.</p>}
                {shownItems.map((item) => <RequirementCard key={item.id} item={item} source={draft.source}
                  onQuote={() => { setQuote(item.quote); original.current?.focus(); }}
                  onChange={(next) => setDraft({ ...draft, items: draft.items.map((entry) => entry.id === next.id ? next : entry) })}
                  onRemove={() => { setDraft({ ...draft, items: draft.items.filter((entry) => entry.id !== item.id) }); setQuote(null); }} />)}
                <div className="row wrap">
                  <button type="button" onClick={addItem}>Add requirement</button>
                </div>
          </Panel>
          <aside className="stack source-stack">
            <div ref={original} role="region" aria-label="Original message" tabIndex={-1}>
              <Panel title="Original message"><Evidence source={draft.source} quote={quote} /></Panel>
            </div>
            {questions.length > 0 && <section className="panel questions-disclosure">
              <h2>Questions to ask</h2>
              <ol className="question-list">{questions.map(({ text, priority }) =>
                <li key={text}>{text} <span className={"pill " + priority}>{priorityLabels[priority]}</span></li>)}</ol>
              <button type="button" onClick={() => copy(questions.map(({ text }) => text).join("\n"), "Questions")}>Copy questions</button>
            </section>}
          </aside>
        </div>}

        {draft && stage === 2 && (
          booking ? <BookingRehearsal booking={booking} preview={preview} onPreview={setPreview}
            onChange={(value) => setDraft({ ...draft, booking: value })} onNext={reviewReply}
            onCopy={(value) => copy(value, "Decision card")} /> :
          decision ? <DecisionRehearsal decision={decision}
            onChange={(value) => setDraft({ ...draft, decision: value })}
            onCopy={(value) => copy(value, "Decision card")} onReview={reviewReply} /> :
            <Panel title="Choose a decision to rehearse">
              <div className="row wrap">
                <button type="button" className="primary"
                  onClick={() => setDraft({ ...draft, decision: startDecision(questions.find((question) => question.priority === "scope")?.text ?? "") })}>Compare two options</button>
                <button type="button" onClick={() => setDraft({ ...draft, booking: blankBooking })}>Use the booking template</button>
              </div>
            </Panel>
        )}

        {draft && stage === 3 && <div className="workspace-grid handoff-grid">
          <Handoff draft={draft} />
          <aside className="stack">
          {canReviewReply && replyOpen ? booking ? <ReplyReview booking={booking} reply={draft.reply}
            isSample={isSample} onApply={(reply) => {
              setDraft({ ...draft, booking: prepareReply(booking, reply), reply });
              setPreview(reply.path);
              setFeedback("Client reply applied.");
            }} /> : decision && <DecisionReplyReview decision={decision}
              onChange={(value) => { setDraft({ ...draft, decision: value }); setFeedback("Client reply applied."); }}
              onRehearse={() => goToStage(2)} /> : <Panel title="Client reply">
              <p>{canReviewReply ? "Review a reply before it changes the brief." : "Set up a comparison to review a reply."}</p>
              {canReviewReply ? <button type="button" onClick={() => setReplyOpen(true)}>Add client reply</button> :
                <button type="button" onClick={() => goToStage(2)}>Go to rehearsal</button>}
            </Panel>}
          </aside>
        </div>}
        </div>
        <div className="studio-feedback" role="status">{feedback}</div>
      </main>
      </div>
    </div>
  );
}
