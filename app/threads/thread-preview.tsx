import { useState } from "react";
import type { CSSProperties } from "react";
import { Glyph } from "../workbench";
import { sampleReply } from "../../lib/sample";

const exchange = [
  {
    role: "Client",
    kind: "Request",
    text: "Online booking must be live on December 11. We can send the approved link on December 14.",
    note: "The link arrives three days after launch.",
    tone: "risk",
  },
  {
    role: "Builder",
    kind: "Reply",
    text: "Should we use your existing booking page? If so, can we get the link before December 11?",
    note: "One question settles the scope and the date.",
    tone: "open",
  },
  {
    role: "Client",
    kind: "Update",
    text: sampleReply.source,
    note: "The agreed link date now fits the launch.",
    tone: "ok",
  },
] as const;

export default function ThreadPreview() {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const entry = exchange[index];
  return (
    <section className="thread-preview" aria-label="Interactive sample thread">
      <header>
        <span>
          <Glyph name="threads" />
          Sample thread
        </span>
        <span className="preview-count">{String(index + 1).padStart(2, "0")} / 03</span>
      </header>
      <div className="preview-file">
        <div className="file-tab">Booking launch</div>
        <div className="preview-paper" data-role={entry.role}>
          <div className="paper-meta">
            <span className="paper-author">
              <span className="paper-mark" aria-hidden="true">{entry.role[0]}</span>
              {entry.role}
            </span>
            <span className="paper-kind">{entry.kind}</span>
          </div>
          <div
            key={index}
            className="sample-message"
            aria-live="polite"
            style={{ "--from": direction * 18 + "px" } as CSSProperties}
          >
            <p>“{entry.text}”</p>
            <small className="sample-note" data-tone={entry.tone}>
              <i aria-hidden="true" />
              {entry.note}
            </small>
          </div>
        </div>
      </div>
      <div
        className="exchange-controls"
        role="group"
        aria-label="Explore sample messages"
        style={{ "--index": index } as CSSProperties}
      >
        {exchange.map((message, i) => (
          <button
            type="button"
            key={message.kind}
            aria-pressed={i === index}
            onClick={() => {
              setDirection(i >= index ? 1 : -1);
              setIndex(i);
            }}
          >
            {message.kind}
          </button>
        ))}
      </div>
    </section>
  );
}
