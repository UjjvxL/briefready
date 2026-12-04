"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import gsap from "gsap";
import {
  activeItems, blankBooking, bookingLabels, briefSections, canConfirm, deadlineResult, deliverables, exportBrief,
  formatDate, hasEvidence, openQuestions, openStatus, prepareReply, priorityLabels, questionPriorities, requirementKinds, startDecision, statuses,
} from "../lib/domain";
import type { Booking, BookingPath, Draft, QuestionPriority, Reply, Requirement, RequirementKind, RequirementStatus } from "../lib/domain";
import { draftLocally } from "../lib/local-draft";
import { sampleDraft, sampleReply, sampleRequest } from "../lib/sample";
import { restoreWorkspace } from "../lib/session";
import BookingRehearsal, { deadlineTitle } from "./booking-rehearsal";
import { DecisionRehearsal, DecisionReplyReview } from "./decision-rehearsal";

const stages = ["Draft the brief", "Rehearse launch", "Review & hand off"] as const;
const stageTitles = ["Shape the brief.", "Test the launch.", "Close the loop."] as const;
const stageHints = [
  "Paste what the client said. Check the draft against their exact words.",
  "Compare the options and see what each one needs to go live.",
  "See what the client’s reply changes and copy the handoff.",
] as const;
const sessionKey = "briefready-draft-v1";

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="panel studio-glint" onPointerMove={(event) => {
    if (event.pointerType !== "mouse") return;
    const panel = event.currentTarget;
    const bounds = panel.getBoundingClientRect();
    panel.style.setProperty("--glint-x", event.clientX - bounds.left + "px");
    panel.style.setProperty("--glint-y", event.clientY - bounds.top + "px");
  }}><h2>{title}</h2>{children}</section>;
}

function Evidence({ source, quote }: { source: string; quote: string | null }) {
  if (!quote || !hasEvidence(source, quote)) return <blockquote>{source}</blockquote>;
  const start = source.indexOf(quote);
  return <blockquote>{source.slice(0, start)}<mark>{quote}</mark>{source.slice(start + quote.length)}</blockquote>;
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
    <article className="requirement">
      <div className="row between">
        <span className={"pill " + openStatus(item)}>{openStatus(item)}</span>
        <button type="button" className="text-button" aria-expanded={editing}
          onClick={() => setEditing(!editing)}>{editing ? "Close editor" : "Edit & review"}</button>
      </div>
      {!editing && item.text && <p className="item-text">{item.text}</p>}
      {item.quote && hasEvidence(source, item.quote) &&
        <button type="button" className="text-button evidence-link" onClick={onQuote}>Highlight quote in original</button>}
      {editing && <>
      <label>Requirement
        <textarea aria-label="Requirement" rows={2} value={item.text} onChange={(event) => onChange({ ...item, text: event.target.value, reviewed: false })} />
      </label>
      <label>Type
        <select aria-label="Type" value={item.kind ?? "decision"}
          onChange={(event) => onChange({ ...item, kind: event.target.value as RequirementKind })}>
          {requirementKinds.map((kind) => <option key={kind} value={kind}>{kind}</option>)}
        </select>
      </label>
      <label>Requirement status
        <select value={item.status} onChange={(event) => onChange({ ...item, status: event.target.value as RequirementStatus, reviewed: false })}>
          {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
        </select>
      </label>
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
      <p>Paste their reply and record the change it supports.</p>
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
          }}>
            Approve and apply
          </button>
        </section>
      )}
      {reply && <div className="notice" role="status">
        <strong>Applied client reply</strong><blockquote>{reply.source}</blockquote>
      </div>}
    </Panel>
  );
}

function Handoff({ draft, onCopy }: { draft: Draft; onCopy: (text: string) => void }) {
  const { confirmed, outstanding, questions, check } = briefSections(draft);
  const checklist = deliverables(draft);
  const plainText = exportBrief(draft);
  return (
    <Panel title="Handoff brief">
      <div className="handoff-sections">
        <section>
          <h3>Confirmed</h3>
          {confirmed.length ? <ul>{confirmed.map((item) => <li key={item.id}>{item.text}</li>)}</ul> :
            <p>No reviewed confirmations yet.</p>}
        </section>
        <section>
          <h3>Open details</h3>
          {outstanding.length ? <ul>{outstanding.map((item) =>
            <li key={item.id}>{item.text} <span className={"pill " + openStatus(item)}>{openStatus(item)}</span></li>)}</ul> :
            <p>No open details recorded.</p>}
        </section>
        {questions.length > 0 && <section>
          <h3>Questions for the client</h3>
          <ol>{questions.map(({ text }) => <li key={text}>{text}</li>)}</ol>
        </section>}
        {draft.booking?.path && <section>
          <h3>Booking decision</h3>
          <p>{bookingLabels[draft.booking.path]}</p>
          <p>{deadlineTitle[deadlineResult(draft.booking, draft.booking.path).status]}</p>
        </section>}
        {draft.decision?.approved && <section>
          <h3>Recorded decision</h3><p>{draft.decision.options[draft.decision.approved.option].title}</p>
        </section>}
        <section>
          <h3>Deliverables checklist</h3>
          {checklist.length ? <ul className="deliverable-list">{checklist.map((item) =>
            <li key={item.id}><span aria-hidden="true">□</span> {item.text}</li>)}</ul> :
            <p>Review a deliverable against the original request to add it here.</p>}
        </section>
      </div>
      {check && <div className="notice">
        <strong>Handoff check pending</strong><p>{check}</p>
      </div>}
      <button type="button" className="primary" onClick={() => onCopy(plainText)}>Copy brief</button>
      <details>
        <summary>View copyable text</summary>
        <label>Brief preview<textarea readOnly rows={12} value={plainText} /></label>
      </details>
    </Panel>
  );
}

export default function Workspace() {
  const [source, setSource] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [restored, setRestored] = useState(false);
  const [stage, setStage] = useState(0);
  const [preview, setPreview] = useState<BookingPath>("external");
  const [quote, setQuote] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [filter, setFilter] = useState<"all" | RequirementStatus>("all");
  const original = useRef<HTMLDivElement>(null);
  const activePanel = useRef<HTMLDivElement>(null);
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get("example") === "booking") {
        setSource(sampleDraft.source);
        setDraft(sampleDraft);
        setStage(1);
        url.searchParams.delete("example");
        window.history.replaceState(window.history.state, "", url);
      } else {
        const saved = sessionStorage.getItem(sessionKey);
        const data = saved ? restoreWorkspace(saved) : null;
        if (data) {
          setSource(data.source);
          setDraft(data.draft);
          setStage(data.draft ? data.stage : 0);
          setPreview(data.preview);
        }
      }
    } catch { /* Keep the workspace available if storage is blocked. */ }
    setRestored(true);
    fetch("/api/extract", { cache: "no-store" }).then(async (response) => {
      if (response.ok) setLive(Boolean((await response.json()).enabled));
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!restored) return;
    try {
      if (draft || source.trim()) sessionStorage.setItem(sessionKey, JSON.stringify({ source, draft, stage, preview }));
      else sessionStorage.removeItem(sessionKey);
    } catch { /* Draft remains available in memory. */ }
  }, [draft, preview, restored, source, stage]);

  useEffect(() => {
    if (!activePanel.current || !matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    const motion = gsap.fromTo(activePanel.current,
      { y: 10, opacity: 0.76 },
      { y: 0, opacity: 1, duration: 0.31, ease: "power2.out", clearProps: "opacity,transform" });
    return () => { motion.revert(); };
  }, [stage]);

  function goToStage(next: number) {
    setStage(next);
    setFeedback("");
    if (next !== stage) requestAnimationFrame(() => activePanel.current?.focus());
  }

  function loadDraft(next: Draft) {
    setDraft(next);
    setSource(next.source);
    setStage(0);
    setPreview(next.booking?.path ?? "external");
    setQuote(null);
    setFilter("all");
    setFeedback("");
    setError("");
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
      if (name === "Brief") setFeedback("In Review & hand off, open View copyable text to copy the brief manually.");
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

  return (
    <div className="studio">
      <header className="topbar">
        <div className="shell row between">
          <Link href="/" className="brand" aria-label="BriefReady home"><Image src="/briefready.svg" width={38} height={38} alt="" /><strong>Brief<span>Ready</span></strong></Link>
          <span className="team">Launch Rehearsal Studio</span>
        </div>
      </header>
      <main className="shell studio-main">
        <section className="studio-heading">
          <div>
            <p className="eyebrow">{isSample ? "Booking example" : "Your project brief"}</p>
            <h1>{stageTitles[stage]}</h1>
            <p>{stageHints[stage]}</p>
          </div>
          <div className="studio-heading-actions">
            <button type="button" disabled={working} onClick={() => loadDraft(sampleDraft)}>Try the booking example</button>
            <span>{isSample ? "Synthetic example" : "Drafts are saved in this tab"}</span>
          </div>
        </section>

        <nav className="stage-nav" aria-label="Launch Rehearsal steps" style={{ "--active-step": stage } as CSSProperties}>
          {stages.map((label, index) => (
            <button type="button" key={label} aria-current={stage === index ? "step" : undefined}
              disabled={index > 0 && !draft} onClick={() => goToStage(index)}>
              <span aria-hidden="true">0{index + 1}</span>
              {label}
            </button>
          ))}
        </nav>

        <div ref={activePanel} role="region" className="active-panel" tabIndex={-1} aria-label={stages[stage]}>
        {stage === 0 && <div className="workspace-grid">
          <div className="stack">
            <Panel title="Start with a client message">
              <label>Paste a message or email<textarea rows={5} maxLength={12000} value={source} disabled={working}
                placeholder="We need the new booking page live by December 11…"
                onChange={(event) => setSource(event.target.value)} /></label>
              <div className="row wrap">
                <button type="button" className="primary" disabled={!source.trim() || working}
                  onClick={() => loadDraft({ source, items: draftLocally(source), booking: null, reply: null })}>Build draft</button>
                {live && <button type="button" disabled={!source.trim() || working} onClick={extract}>{working ? "Drafting…" : "Draft with AI"}</button>}
                <button type="button" className="text-button" disabled={!source.trim() || working}
                  onClick={() => loadDraft({ source, items: [], booking: null, reply: null })}>Start a manual draft</button>
              </div>
              <p className="field-note">{live ? "Drafting with AI sends this message to OpenAI. Remove private client details before drafting." :
                "Build draft runs in this browser. Review its suggestions before sharing."}</p>
              {draft && source !== draft.source && <p className="field-note">The open brief still uses the original below. Starting a draft replaces it.</p>}
              {error && <p className="notice blocked" role="alert">{error}</p>}
            </Panel>
            {draft && <div ref={original} role="region" aria-label="Original message" tabIndex={-1}>
              <Panel title="Original message"><Evidence source={draft.source} quote={quote} /></Panel>
            </div>}
            {questions.length > 0 && <Panel title="Questions to ask">
              <ol className="question-list">{questions.map(({ text, priority }) =>
                <li key={text}>{text} <span className={"pill " + priority}>{priorityLabels[priority]}</span></li>)}</ol>
              <button type="button" onClick={() => copy(questions.map(({ text }) => text).join("\n"), "Questions")}>Copy questions</button>
            </Panel>}
          </div>
          <Panel title="Editable brief">
            {!draft ? <div className="empty-brief">
              <p>See what’s clear, what needs a decision, and which question to ask first.</p>
              <ul><li>Requirements linked to the original message</li><li>Questions sorted by launch impact</li><li>A checklist of reviewed deliverables</li></ul>
            </div> : (
              <>
                <div className="brief-actions row wrap">
                  <button type="button" onClick={() => copy(exportBrief(draft), "Brief")}>Copy brief</button>
                  <button type="button" className="primary" onClick={() => goToStage(1)}>Rehearse launch</button>
                </div>
                <div className="filter-row" role="group" aria-label="Filter brief items">
                  {(["all", ...statuses] as const).map((status) => (
                    <button type="button" key={status} aria-pressed={filter === status} onClick={() => setFilter(status)}>
                      {status === "confirmed" ? "Commitments" : status === "all" ? "All" : status}
                      <span>{status === "all" ? items.length : items.filter((item) => item.status === status).length}</span>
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
              </>
            )}
          </Panel>
        </div>}

        {draft && stage === 1 && (
          booking ? <BookingRehearsal booking={booking} preview={preview} onPreview={setPreview}
            onChange={(value) => setDraft({ ...draft, booking: value })} onNext={() => goToStage(2)}
            onCopy={(value) => copy(value, "Decision card")} /> :
          decision ? <DecisionRehearsal decision={decision}
            onChange={(value) => setDraft({ ...draft, decision: value })}
            onCopy={(value) => copy(value, "Decision card")} onReview={() => goToStage(2)} /> :
            <Panel title="What decision could change what you build?">
              <p>Compare two options, what each one needs, and how they affect launch.</p>
              <div className="row wrap">
                <button type="button" className="primary"
                  onClick={() => setDraft({ ...draft, decision: startDecision(questions.find((question) => question.priority === "scope")?.text ?? "") })}>Compare two options</button>
                <button type="button" onClick={() => setDraft({ ...draft, booking: blankBooking })}>Use the booking template</button>
              </div>
            </Panel>
        )}

        {draft && stage === 2 && <div className="workspace-grid">
          {booking ? <ReplyReview booking={booking} reply={draft.reply}
            isSample={isSample} onApply={(reply) => {
              setDraft({ ...draft, booking: prepareReply(booking, reply), reply });
              setPreview(reply.path);
              setFeedback("Client reply applied.");
            }} /> : decision ? <DecisionReplyReview decision={decision}
              onChange={(value) => { setDraft({ ...draft, decision: value }); setFeedback("Client reply applied."); }}
              onRehearse={() => goToStage(1)} /> : <Panel title="Review a client reply">
              <p>Compare two options in rehearsal to record a client’s decision here.</p>
              <button type="button" onClick={() => goToStage(1)}>Go to rehearsal</button>
            </Panel>}
          <Handoff draft={draft} onCopy={(value) => copy(value, "Brief")} />
        </div>}
        </div>
        <p className="feedback" role="status">{feedback}</p>
      </main>
      <footer className="shell footer row between wrap"><span>BriefReady · CodeAstra India 2026</span><span>Built by Ujjval Dubey · Team Single Thread</span></footer>
    </div>
  );
}
