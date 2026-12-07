"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Workbar, Glyph } from "../workbench";
import { captureLimit, readCapture, removeCapture, saveCapture } from "../../lib/capture";
import "./capture.css";

export default function CapturePage() {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();
  useEffect(() => {
    setText(readCapture());
    function received() { setText(readCapture()); }
    window.addEventListener("briefready-capture-ready", received);
    return () => window.removeEventListener("briefready-capture-ready", received);
  }, []);

  function continueTo(path: string) {
    try {
      saveCapture(text.trim());
      router.push(path + "?from=capture");
    } catch {
      setError("Browser storage is unavailable. Copy the selection and paste it in the destination.");
    }
  }

  return <div className="workbench">
    <Workbar area="studio" />
    <main className="capture-main" id="work-content">
      <header><span className="meta-label"><Glyph name="quote" /> Browser capture</span>
        <h1>Review your selection</h1>
        <p>Keep just the context you want to bring into BriefReady.</p>
      </header>
      <section>
        <label>Captured text<textarea rows={9} maxLength={captureLimit} value={text} onChange={event=>setText(event.target.value)} placeholder="Select text in Chrome or paste it here…" /></label>
        <p className="soft-note">Your selection stays in this tab until you use it. Thread messages still need to be sent.</p>
        <div className="row wrap">
          <button type="button" className="primary button-icon" disabled={!text.trim()} onClick={() => continueTo("/app")}><Glyph name="studio" />Use in draft studio</button>
          <button type="button" className="button-icon" disabled={!text.trim()} onClick={() => continueTo("/threads")}><Glyph name="threads" />Choose a shared thread</button>
          <button type="button" disabled={!text} onClick={() => { removeCapture(); setText(""); }}>Clear selection</button>
        </div>
        {error && <p role="alert">{error}</p>}
      </section>
    </main>
  </div>;
}
