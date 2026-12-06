import { useDeferredValue, useMemo, useState } from "react";
import { draftLocally } from "../lib/local-draft";
import { sampleDraft } from "../lib/sample";
import { Glyph } from "./workbench";

export default function ScopeDeck({
  source,
  onSample,
  disabled,
}: {
  source: string;
  onSample: () => void;
  disabled: boolean;
}) {
  const text = useDeferredValue(source.trim());
  const items = useMemo(
    () => (text ? draftLocally(text) : sampleDraft.items),
    [text],
  );
  const [selected, setSelected] = useState(0);
  const index = Math.min(selected, Math.max(0, items.length - 1));
  const item = items[index];
  return (
    <aside className="scope-deck">
      <div className="deck-heading">
        <Glyph name="stack" />
        <h2>{text ? "Draft preview" : "Booking example"}</h2>
      </div>
      <div className="specimen">
        <span className="specimen-index" aria-hidden="true">
          {String(item ? index + 1 : 0).padStart(2, "0")}
        </span>
        <div className="specimen-caption">{item?.status ?? "Preview"}</div>
        <p key={index}>
          {item?.text ?? "Add a sentence to preview a requirement."}
        </p>
      </div>
      <div className="deck-controls">
        <span>
          {items.length ? index + 1 : 0} of {items.length}
        </span>
        <div role="group" aria-label="Preview cards">
          <button
            type="button"
            aria-label="Previous card"
            disabled={!index}
            onClick={() => setSelected(index - 1)}
          >
            <Glyph name="back" size={16} />
          </button>
          <button
            type="button"
            aria-label="Next card"
            disabled={index >= items.length - 1}
            onClick={() => setSelected(index + 1)}
          >
            <Glyph name="next" size={16} />
          </button>
        </div>
      </div>
      {!text && (
        <button
          className="example-link"
          type="button"
          disabled={disabled}
          onClick={onSample}
        >
          Try the booking example <Glyph name="next" size={16} />
        </button>
      )}
    </aside>
  );
}
