"use client";

import { useEffect, useState } from "react";
import { Glyph } from "../workbench";
import { decisionLink, instagramInbox, shareMessage, whatsappLink } from "../../lib/share";
import type { ShareableRevision } from "../../lib/share";

/** Share one exact scope revision through WhatsApp, an Instagram DM, a copied link or the device share sheet. */
export default function ShareRevision({ topic, title, revision, label = "Share for review" }: {
  topic: string; title: string; revision: ShareableRevision; label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [origin, setOrigin] = useState("");
  const [native, setNative] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    setOrigin(location.origin);
    setNative(typeof navigator.share === "function");
  }, []);
  const link = origin ? decisionLink(origin, topic, revision.id) : "";
  const message = shareMessage(title, revision, link);

  async function copy(text: string, done: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNote(done);
    } catch {
      setNote("Copying was blocked. Open the message preview below and copy it yourself.");
    }
  }

  return <div className="share-revision">
    <button type="button" className="button-icon" aria-expanded={open} onClick={() => { setOpen(!open); setNote(""); }}>
      <Glyph name="send" size={15} />{label}
    </button>
    {open && link && <div className="share-sheet" role="group" aria-label={"Share revision: " + revision.summary}>
      <p className="share-lede">Send this exact revision. The other person opens it, signs in with the invited Google account and responds.</p>
      <div className="share-options">
        <a className="share-option" data-app="whatsapp" href={whatsappLink(message)} target="_blank" rel="noopener noreferrer"
          onClick={() => setNote("WhatsApp opened with the message ready to send.")}>
          <Glyph name="chat" size={17} /><span><b>WhatsApp</b><small>Opens a chat with the message filled in</small></span>
        </a>
        <a className="share-option" data-app="instagram" href={instagramInbox} target="_blank" rel="noopener noreferrer"
          onClick={() => void copy(message, "Message copied. Paste it into the Instagram chat that just opened.")}>
          <Glyph name="camera" size={17} /><span><b>Instagram DM</b><small>Copies the message and opens your inbox</small></span>
        </a>
        <button type="button" className="share-option" onClick={() => void copy(link, "Decision link copied.")}>
          <Glyph name="link" size={17} /><span><b>Copy link</b><small>For email, Slack or SMS</small></span>
        </button>
        {native && <button type="button" className="share-option" onClick={() => {
          navigator.share({ title: "Scope change: " + revision.summary, text: message }).catch(() => {});
        }}>
          <Glyph name="external" size={17} /><span><b>More apps</b><small>Your device’s share sheet</small></span>
        </button>}
      </div>
      <details className="share-preview">
        <summary>Preview message</summary>
        <pre>{message}</pre>
      </details>
      <p className="share-note" role="status">{note}</p>
    </div>}
  </div>;
}
