import type { SupabaseClient } from "@supabase/supabase-js";
import { useRef, useState, type ReactNode } from "react";
import { Glyph } from "../workbench";
import { attachmentAccept, downloadMaterial, formatFileSize, maxAttachments, webLink, type PendingMaterial, type PostedMaterial } from "../../lib/thread-attachments";

export function AttachmentPicker({ items, busy, onFiles, onChange, children }: {
  items: PendingMaterial[];
  busy: boolean;
  onFiles: (files: FileList) => void;
  onChange: (items: PendingMaterial[]) => void;
  /** Composer controls to show beside the file and link buttons. With them, the buttons form a toolbar under the link field. */
  children?: ReactNode;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const linkButton = useRef<HTMLButtonElement>(null);
  const [addingLink, setAddingLink] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const full = items.length >= maxAttachments;

  function addLink() {
    if (busy || full) return;
    const parsed = webLink(url);
    if (!parsed) {
      setError("Enter a full link beginning with https:// or http://.");
      return;
    }
    if (items.some((item) => item.kind === "link" && item.url === parsed.href)) {
      setError("This link is already attached.");
      return;
    }
    onChange([...items, { kind: "link", url: parsed.href }]);
    setUrl("");
    setError("");
    setAddingLink(false);
    linkButton.current?.focus();
  }

  const toolbar = children !== undefined;
  const list = !!items.length && <ul className="pending-materials" aria-label="Attachments ready to send">
      {items.map((item, index) => {
        const name = item.kind === "file" ? item.file.name : item.url;
        return <li key={index}>
          <Glyph name={item.kind === "file" ? "file" : "link"} size={16} />
          <span>{name}</span>
          <button type="button" disabled={busy} aria-label={"Remove " + name}
            onClick={() => onChange(items.filter((_, position) => position !== index))}>×</button>
        </li>;
      })}
    </ul>;
  const actions = <div className="material-actions">
      <input ref={picker} type="file" hidden aria-label="Choose attachment files" accept={attachmentAccept}
        multiple disabled={busy || full} onChange={event => {
          if (event.currentTarget.files) onFiles(event.currentTarget.files);
          event.currentTarget.value = "";
        }} />
      <button type="button" disabled={busy || full} className="button-icon" onClick={() => picker.current?.click()}>
        <Glyph name="clip" size={16}/> <span>Add files</span>
      </button>
      <button type="button" ref={linkButton} disabled={busy || full} className="button-icon" aria-expanded={addingLink}
        onClick={() => { setAddingLink(!addingLink); setError(""); }}>
        <Glyph name="link" size={16}/> <span>Add link</span>
      </button>
      {(!toolbar || !!items.length) && <small>{items.length} / {maxAttachments} · up to 6 MB per file</small>}
      {children}
    </div>;
  const linkRow = addingLink && !full && <div className="material-link">
      <label>Link address<input type="url" autoComplete="url" spellCheck={false} name="attachment-url"
        placeholder="https://…" value={url} disabled={busy} aria-invalid={Boolean(error)}
        onChange={event => { setUrl(event.target.value); setError(""); }}
        onKeyDown={event => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          addLink();
        }} /></label>
      <button type="button" disabled={busy} onClick={addLink}>Attach link</button>
      {error && <small role="alert">{error}</small>}
    </div>;

  return <div className="thread-materials" data-toolbar={toolbar}>
    {list}
    {toolbar ? <>{linkRow}{actions}</> : <>{actions}{linkRow}</>}
  </div>;
}

function FileTile({ db, item }: { db: SupabaseClient; item: Extract<PostedMaterial, { kind: "file" }> }) {
  const [state, setState] = useState("");
  const [busy, setBusy] = useState(false);
  return <div>
    <button type="button" className="button-icon" disabled={busy} onClick={async () => {
      setBusy(true);
      setState("");
      try { await downloadMaterial(db, item); }
      catch (error) { setState(error instanceof Error ? error.message : "Download failed."); }
      finally { setBusy(false); }
    }}>
      <Glyph name="file" size={16}/><span>{item.name}</span>
      <small>{busy ? "Downloading…" : typeof item.bytes === "number" ? formatFileSize(item.bytes) : "Download"}</small>
    </button>
    {state && <small role="alert">{state}</small>}
  </div>;
}

export function PostedAttachments({ db, items }: { db: SupabaseClient; items: PostedMaterial[] }) {
  return <div className="posted-materials" role="group" aria-label="Shared attachments">
    {items.map((item, index) => {
      if (item.kind === "file") return <FileTile key={item.path} db={db} item={item} />;
      const url = webLink(item.url);
      if (!url) return null;
      return <a key={index} className="button-icon" href={url.href} target="_blank" rel="noopener noreferrer" title={url.href}>
        <Glyph name="link" size={16}/><span>{url.hostname}{url.pathname === "/" ? "" : url.pathname}</span>
        <small>New tab</small>
      </a>;
    })}
  </div>;
}
