import { useState } from "react";
import { compareDates, dateImpact, decisionCard, formatDate, readyToCompare } from "../lib/domain";
import type { Decision, DecisionIndex, DecisionOption } from "../lib/domain";
import DateTimeline from "./studio-timeline";

const optionSlots = [0, 1] as const;

export function DecisionRehearsal({ decision, onChange, onCopy, onReview }: {
  decision: Decision; onChange: (next: Decision) => void;
  onCopy: (card: string) => void; onReview: () => void;
}) {
  const isReady = readyToCompare(decision);
  const locked = Boolean(decision.approved);

  function updateOption(index: DecisionIndex, field: keyof DecisionOption, value: string) {
    const options: Decision["options"] = [...decision.options];
    options[index] = { ...options[index], [field]: value };
    onChange({ ...decision, options });
  }

  return <section className="panel decision-panel">
    <div className="stage-intro">
      <h2>Compare two ways to build it</h2>
      <p>Choose one open question. Describe what changes and what each option needs.</p>
    </div>
    <div className="decision-header">
      <label>Question for the client
        <input value={decision.question} disabled={locked} maxLength={320} placeholder="Where should contact form submissions go?"
          onChange={(event) => onChange({ ...decision, question: event.target.value })} />
      </label>
      <label>Target launch
        <input type="date" max="9999-12-31" value={decision.launch} disabled={locked}
          onChange={(event) => onChange({ ...decision, launch: event.target.value })} />
      </label>
    </div>
    <div className="option-grid">
      {optionSlots.map((index) => {
        const option = decision.options[index];
        const impact = compareDates(decision.launch, option.expected);
        return <fieldset key={index} className="decision-option" disabled={locked}>
          <legend>{index === 0 ? "Option A" : "Option B"}</legend>
          <label>Option name
            <input value={option.title} maxLength={160} placeholder={index === 0 ? "Send to an inbox" : "Send to the CRM"}
              onChange={(event) => updateOption(index, "title", event.target.value)} />
          </label>
          <label>What we’d build
            <textarea rows={2} value={option.work} maxLength={500} onChange={(event) => updateOption(index, "work", event.target.value)} />
          </label>
          <label>What we’d need
            <input value={option.dependency} maxLength={240} onChange={(event) => updateOption(index, "dependency", event.target.value)} />
          </label>
          <label>Dependency expected
            <input type="date" max="9999-12-31" value={option.expected} onChange={(event) => updateOption(index, "expected", event.target.value)} />
          </label>
          <p className={"signal " + impact.status}>{dateImpact(decision.launch, option.expected)}</p>
          {(decision.launch || option.expected) && <DateTimeline tone="light" launch={decision.launch} expected={option.expected}
            launchLabel="Launch" expectedLabel="Dependency" />}
          <label>How we’d check it
            <input value={option.check} maxLength={300} onChange={(event) => updateOption(index, "check", event.target.value)} />
          </label>
        </fieldset>;
      })}
    </div>
    {locked && <div className="notice">
      <strong>Recorded choice · {decision.options[decision.approved!.option].title}</strong>
      <p>Reopen the decision if the options or dates need to change.</p>
      <button type="button" onClick={() => onChange({ ...decision, approved: null })}>Reopen decision</button>
    </div>}
    <div className="row wrap">
      <button type="button" disabled={!isReady} onClick={() => onCopy(decisionCard(decision))}>Copy decision card</button>
      <button type="button" className="primary" disabled={!isReady} onClick={onReview}>Review a client reply</button>
    </div>
    {!isReady && <p className="field-note">Enter a question and two distinct option names to create the decision card.</p>}
  </section>;
}

export function DecisionReplyReview({ decision, onChange, onRehearse }: {
  decision: Decision; onChange: (next: Decision) => void; onRehearse: () => void;
}) {
  const [reply, setReply] = useState("");
  const [selected, setSelected] = useState<DecisionIndex | null>(null);
  const [preview, setPreview] = useState(false);
  const current = decision.approved && decision.options[decision.approved.option];
  const option = selected === null ? null : decision.options[selected];
  if (!readyToCompare(decision)) {
    return <section className="panel">
      <h2>Review a client reply</h2>
      <p>Finish the two options before recording the client’s choice.</p>
      <button type="button" onClick={onRehearse}>Go to rehearsal</button>
    </section>;
  }
  return <section className="panel">
    <h2>Review a client reply</h2>
    <p>{decision.question}</p>
    {decision.approved && <div className="notice"><strong>Applied client reply</strong><blockquote>{decision.approved.reply}</blockquote></div>}
    <label>Client reply
      <textarea rows={3} value={reply} maxLength={12000} onChange={(event) => { setReply(event.target.value); setPreview(false); }} />
    </label>
    <label>Client’s choice
      <select value={selected ?? ""} onChange={(event) => {
        setSelected(event.target.value === "" ? null : event.target.value === "0" ? 0 : 1);
        setPreview(false);
      }}>
        <option value="">Choose the option the reply supports</option>
        {optionSlots.map((index) => <option value={index} key={index}>{decision.options[index].title}</option>)}
      </select>
    </label>
    <button type="button" disabled={selected === null || !reply.trim()} onClick={() => setPreview(true)}>Preview changes</button>
    {preview && option && selected !== null && <section className="reply-diff" aria-label="Proposed changes">
      <h3>Review before applying</h3>
      <div className="diff-grid">
        <div><h4>Current choice</h4><p>{current?.title ?? "Undecided"}</p></div>
        <div><h4>After approval</h4><p>{option.title}</p></div>
      </div>
      {option.dependency.trim() && <p>{option.dependency} · {formatDate(option.expected, true)}</p>}
      <p>{dateImpact(decision.launch, option.expected)}. The handoff check stays pending.</p>
      <button type="button" className="primary" onClick={() => {
        onChange({ ...decision, approved: { option: selected, reply: reply.trim() } });
        setReply("");
        setSelected(null);
        setPreview(false);
      }}>Approve and apply</button>
    </section>}
  </section>;
}
