import { useState } from "react";
import { Glyph } from "../workbench";
import { sampleReply } from "../../lib/sample";

const exchange = [
  {
    role: "Client",
    kind: "Request",
    text: "Online booking must be live on December 11. We can send the approved link on December 14.",
    note: "The link arrives three days after launch.",
  },
  {
    role: "Builder",
    kind: "Reply",
    text: "Should we use your existing booking page? If so, can we get the link before December 11?",
    note: "One question settles the scope and the date.",
  },
  {
    role: "Client",
    kind: "Update",
    text: sampleReply.source,
    note: "The agreed link date now fits the launch.",
  },
];
export default function ThreadPreview() {
  const [index, setIndex] = useState(0);
  const entry = exchange[index];
  return (
    <section className="thread-preview" aria-label="Interactive sample thread">
      <header>
        <span>
          <Glyph name="threads" />
          Sample thread
        </span>
      </header>
      <div className="preview-file">
        <div className="file-tab">Booking launch</div>
        <div className="preview-paper">
          <div className="paper-meta">
            <span>{entry.role}</span>
            <span>{String(index + 1).padStart(2, "0")} / 03</span>
          </div>
          <div key={index} className="sample-message" aria-live="polite">
            <p>“{entry.text}”</p>
            <small>{entry.note}</small>
          </div>
        </div>
      </div>
      <div
        className="exchange-controls"
        role="group"
        aria-label="Explore sample messages"
      >
        {exchange.map((message, i) => (
          <button
            type="button"
            key={message.kind}
            aria-pressed={i === index}
            onClick={() => setIndex(i)}
          >
            {message.kind}
          </button>
        ))}
      </div>
    </section>
  );
}
