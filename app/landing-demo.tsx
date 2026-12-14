"use client";

// "Experience the workflow": the visitor's own request goes into the case and comes out as a real draft,
// made by the same in-browser engine Draft Studio uses. Nothing is sent anywhere; continuing hands the
// draft to the studio in this tab, which asks before replacing a brief that is already open there.
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { Requirement } from "../lib/domain";
import { openQuestions } from "../lib/domain";
import { saveHandoff } from "../lib/handoff";
import { draftLocally } from "../lib/local-draft";
import CaseSketch from "./case-sketch";
import { demoExamples } from "./landing-copy";

const limit = 12000;

type Result = { source: string; items: Requirement[] };

export default function Demo({ cinema, motion, ingest }: {
  /** True when the 3D case is behind the demo and can take the message in. */
  cinema: boolean;
  motion: boolean;
  ingest: (text: string, from: DOMRect | null) => Promise<void>;
}) {
  const router = useRouter();
  const field = useRef<HTMLTextAreaElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const [text, setText] = useState(demoExamples[0].text);
  const [result, setResult] = useState<Result | null>(null);
  const [working, setWorking] = useState(false);
  const [sketchOpen, setSketchOpen] = useState(false);
  const [note, setNote] = useState("");

  const stale = Boolean(result && result.source !== text.trim());

  async function draft() {
    const source = text.trim();
    if (!source || working) return;
    setWorking(true);
    setNote("");
    const items = draftLocally(source);
    try {
      if (cinema && motion) await ingest(source, field.current?.getBoundingClientRect() ?? null);
      else if (motion) {
        setSketchOpen(true);
        await new Promise((resolve) => setTimeout(resolve, 650));
        setSketchOpen(false);
      }
    } catch {
      /* The draft never depends on the animation. */
    }
    setResult({ source, items });
    setWorking(false);
    requestAnimationFrame(() => resultHeading.current?.focus({ preventScroll: !motion }));
  }

  function continueInStudio() {
    if (!result) return;
    try {
      saveHandoff({ source: result.source, items: result.items, booking: null, reply: null });
      router.push("/app?from=demo");
    } catch {
      setNote("This browser blocks storage for the page, so the draft can’t travel. Copy the request and paste it into Draft Studio.");
    }
  }

  async function copyQuestions(questions: string[]) {
    try {
      await navigator.clipboard.writeText(questions.map((question, index) => index + 1 + ". " + question).join("\n"));
      setNote("Questions copied.");
    } catch {
      setNote("Copying isn’t allowed here. Select the questions and copy them yourself.");
    }
  }

  const confirmed = result?.items.filter((item) => item.status === "confirmed") ?? [];
  const unclear = result?.items.filter((item) => item.status === "unclear") ?? [];
  const missing = result?.items.filter((item) => item.status === "missing") ?? [];
  const questions = result ? openQuestions(result.items).map((question) => question.text) : [];

  return (
    <div className="demo-inner lp-wrap">
      <div className="demo-intro">
        <h2 id="workflow-title">Try it with a real message.</h2>
        <p>Paste what a client sent you, or edit the example. The draft is made here in your browser by the engine Draft Studio uses. Nothing is sent or saved.</p>
      </div>
      {!cinema && (
        <div className="demo-sketch" aria-hidden="true" data-busy={sketchOpen}>
          <CaseSketch open={sketchOpen} glow={!sketchOpen} papers={1} />
          <span className="demo-sketch-paper" />
        </div>
      )}
      <form
        className="demo-card"
        onSubmit={(event) => {
          event.preventDefault();
          void draft();
        }}
      >
        <label className="demo-label" htmlFor="demo-request">Client message</label>
        <textarea
          id="demo-request"
          ref={field}
          rows={4}
          maxLength={limit}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              void draft();
            }
          }}
          placeholder="Paste a client’s message…"
        />
        <div className="demo-row">
          <div className="demo-examples" role="group" aria-label="Examples">
            {demoExamples.map((example) => (
              <button type="button" key={example.label} className="chip-button" aria-pressed={text === example.text}
                onClick={() => setText(example.text)}>{example.label}</button>
            ))}
          </div>
          <button type="submit" className="btn btn-copper" disabled={!text.trim() || working}>
            {working ? "Drafting…" : result && !stale ? "Draft again" : "Draft the brief"}
          </button>
        </div>
        <p className="demo-small">Runs in this tab. Press ⌘ or Ctrl + Enter to draft.</p>
      </form>

      <section className="demo-result" aria-labelledby="demo-result-title" data-empty={!result} data-stale={stale}>
        {result ? (
          <>
            <div className="demo-result-head">
              <h3 id="demo-result-title" ref={resultHeading} tabIndex={-1}>Your draft</h3>
              <p>
                {confirmed.length} confirmed, {unclear.length} unclear and {missing.length} missing.
                {stale && " The message has changed since this draft."}
              </p>
            </div>
            <div className="demo-columns">
              <div className="demo-col">
                <h4 className="demo-col-title">Evidence</h4>
                <div className="demo-group" data-tone="ok">
                  <h5>Confirmed requirements</h5>
                  {confirmed.length ? (
                    <ul>{confirmed.map((item) => <li key={item.id}><q>{item.quote ?? item.text}</q></li>)}</ul>
                  ) : (
                    <p className="demo-empty">Nothing is stated firmly enough to confirm yet. That is normal for a first message: answer the questions and it changes.</p>
                  )}
                </div>
              </div>
              <div className="demo-col">
                <h4 className="demo-col-title">Open decisions</h4>
                <div className="demo-group" data-tone="warn">
                  <h5>Ambiguous expectations</h5>
                  {unclear.length ? (
                    <ul>{unclear.map((item) => <li key={item.id}><q>{item.quote ?? item.text}</q></li>)}</ul>
                  ) : <p className="demo-empty">No hedged or vague wording found.</p>}
                </div>
                <div className="demo-group" data-tone="risk">
                  <h5>Missing decisions</h5>
                  {missing.length ? (
                    <ul>{missing.map((item) => <li key={item.id}>{item.text}</li>)}</ul>
                  ) : <p className="demo-empty">The essentials are all mentioned.</p>}
                </div>
                <div className="demo-group" data-tone="copper">
                  <h5>Suggested client questions</h5>
                  {questions.length ? (
                    <>
                      <ol>{questions.map((question) => <li key={question}>{question}</li>)}</ol>
                      <button type="button" className="text-button" onClick={() => copyQuestions(questions)}>Copy questions</button>
                    </>
                  ) : <p className="demo-empty">No questions to ask yet.</p>}
                </div>
              </div>
            </div>
            <div className="demo-next">
              <button type="button" className="btn btn-copper" onClick={continueInStudio}>Continue in Draft Studio</button>
              <p>Opens this draft in the studio, in this tab, where you review every item before anything counts as confirmed. If the studio already holds a brief, it asks before replacing it.</p>
            </div>
          </>
        ) : (
          <p className="demo-placeholder" id="demo-result-title">Your draft appears here, grouped into evidence and open decisions.</p>
        )}
        <p className="demo-note" role="status">{note}</p>
      </section>
    </div>
  );
}
