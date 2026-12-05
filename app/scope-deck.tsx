import { useDeferredValue, useMemo, useState } from "react";
import { draftLocally } from "../lib/local-draft";
import { sampleDraft } from "../lib/sample";

export default function ScopeDeck({ source, onSample, disabled }: { source: string; onSample: () => void; disabled: boolean }) {
  const text = useDeferredValue(source.trim());
  const items = useMemo(() => text ? draftLocally(text) : sampleDraft.items, [text]);
  const [selected, setSelected] = useState(0);
  const index = Math.min(selected, Math.max(0, items.length - 1));
  const item = items[index];
  return <aside className="scope-deck">
    <div className="deck-heading"><h2>{text ? "Draft preview" : "Booking example"}</h2><span>{items.length ? index + 1 : 0} / {items.length}</span></div>
    <div className="deck-stack"><div className="deck-page" key={index}>
      {item ? <><b>{item.status}</b><p>{item.text}</p></> : <p>Add a sentence to preview a requirement.</p>}
    </div></div>
    <div className="deck-actions"><div role="group" aria-label="Preview cards">
      <button type="button" aria-label="Previous card" disabled={!index} onClick={() => setSelected(index - 1)}>←</button>
      <button type="button" aria-label="Next card" disabled={index >= items.length - 1} onClick={() => setSelected(index + 1)}>→</button>
    </div>{!text && <button type="button" disabled={disabled} onClick={onSample}>Try the booking example</button>}</div>
  </aside>;
}
