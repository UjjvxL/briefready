"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import type { PointerEvent } from "react";

const source =
  "Online booking must be live on December 11. We already use a booking service, but we can only send the approved booking URL on December 14.";

const rows = [
  {
    status: "Confirmed",
    tone: "ok",
    text: "Online booking must be live on December 11.",
    quote: "Online booking must be live on December 11.",
  },
  {
    status: "Unclear",
    tone: "warn",
    text: "The client hasn’t chosen how visitors should book.",
    quote: "We already use a booking service",
  },
  {
    status: "Missing",
    tone: "risk",
    text: "The approved booking URL is still needed for the external option.",
    quote: "we can only send the approved booking URL on December 14.",
  },
] as const;

function Source({ quote }: { quote: string }) {
  const start = source.indexOf(quote);
  return (
    <blockquote className="ev-source">
      {source.slice(0, start)}
      <mark key={quote}>{quote}</mark>
      {source.slice(start + quote.length)}
    </blockquote>
  );
}

export function EvidenceDemo() {
  const [active, setActive] = useState(0);
  return (
    <section id="evidence" className="lp-section lp-evidence" aria-labelledby="evidence-title">
      <div className="lp-wrap">
        <header className="lp-head">
          <h2 id="evidence-title">
            Every line keeps <em>its source.</em>
          </h2>
          <p>
            Point at a requirement to find the client’s exact words. Nothing counts as confirmed until someone has
            checked the quote.
          </p>
        </header>
        <div className="app-frame" role="group" aria-label="Brief review example">
          <div className="app-frame-bar">
            <span className="app-frame-brand">
              <Image src="/briefready.svg" alt="" width={22} height={22} />
              Review the brief
            </span>
            <span className="app-frame-step">Step 2 of 4</span>
          </div>
          <div className="app-frame-body">
            <div className="ev-list">
              <div className="ev-list-head">
                <strong>Requirements</strong>
                <span>3 of 3 reviewed</span>
              </div>
              {rows.map((row, index) => (
                <button
                  key={row.status}
                  type="button"
                  className="ev-row"
                  aria-pressed={active === index}
                  onPointerEnter={() => setActive(index)}
                  onFocus={() => setActive(index)}
                  onClick={() => setActive(index)}
                >
                  <span className={"chip chip-" + row.tone}>{row.status}</span>
                  <span className="ev-row-text">{row.text}</span>
                  <span className="ev-row-link" aria-hidden="true">
                    Source
                  </span>
                </button>
              ))}
            </div>
            <aside className="ev-side">
              <div className="ev-card">
                <span className="ev-label">Original message</span>
                <Source quote={rows[active].quote} />
              </div>
              <div className="ev-card ev-questions">
                <span className="ev-label">Ask first</span>
                <p>Should Book now open your existing booking page or let visitors choose a time on the new site?</p>
                <span className="chip chip-risk">Affects launch</span>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </section>
  );
}

function spotlight(event: PointerEvent<HTMLElement>) {
  const card = (event.target as HTMLElement).closest<HTMLElement>(".bento-card");
  if (!card) return;
  const box = card.getBoundingClientRect();
  card.style.setProperty("--mx", event.clientX - box.left + "px");
  card.style.setProperty("--my", event.clientY - box.top + "px");
}

export function ThreadsBento() {
  const [verdict, setVerdict] = useState<"pending" | "approved" | "changes">("pending");
  return (
    <section id="threads" className="lp-section lp-threads" aria-labelledby="threads-title">
      <div className="lp-wrap">
        <header className="lp-head lp-head-split">
          <h2 id="threads-title">
            One record <em>for both sides.</em>
          </h2>
          <div>
            <p>
              Invite the client to a private topic. Requests, replies, files and scope changes stay together, and the
              thread always says who acts next.
            </p>
            <Link className="lp-link" href="/threads">
              Open shared threads <span aria-hidden="true">→</span>
            </Link>
          </div>
        </header>
        <div className="bento" onPointerMove={spotlight}>
          <article className="bento-card bento-chat">
            <div className="bento-title">
              <h3>Booking launch</h3>
              <span className="chip chip-ok">Open topic</span>
            </div>
            <ol className="mini-thread" aria-label="Example conversation">
              <li>
                <span className="mini-avatar">C</span>
                <div>
                  <small>Client · Request</small>
                  <p>Can we open bookings on December 11?</p>
                </div>
              </li>
              <li data-mine="true">
                <span className="mini-avatar">B</span>
                <div>
                  <small>You · Reply</small>
                  <p>Yes, if the approved booking link reaches us before launch.</p>
                </div>
              </li>
              <li>
                <span className="mini-avatar">C</span>
                <div>
                  <small>Client · Update</small>
                  <p>We can send the approved link on December 10.</p>
                </div>
              </li>
            </ol>
            <div className="mini-compose" aria-hidden="true">
              <span>Write a reply…</span>
              <i />
            </div>
          </article>

          <article className="bento-card bento-scope" data-verdict={verdict}>
            <div className="bento-title">
              <h3>Scope change review</h3>
              <span className={"chip " + (verdict === "approved" ? "chip-ok" : verdict === "changes" ? "chip-warn" : "chip-neutral")}>
                {verdict === "approved" ? "Approved" : verdict === "changes" ? "Changes requested" : "Awaiting review"}
              </span>
            </div>
            <div className="scope-pair">
              <div>
                <small>Previously agreed</small>
                <p>Link the approved booking page.</p>
                <span className="chip chip-ok">Before the deadline</span>
              </div>
              <div className="is-proposed">
                <small>Proposed</small>
                <p>Collect a refundable deposit at booking.</p>
                <span className="chip chip-risk">3 days after the deadline</span>
              </div>
            </div>
            <div className="scope-actions" role="group" aria-label="Review the proposed scope">
              <button type="button" aria-pressed={verdict === "approved"} onClick={() => setVerdict(verdict === "approved" ? "pending" : "approved")}>
                Approve
              </button>
              <button type="button" aria-pressed={verdict === "changes"} onClick={() => setVerdict(verdict === "changes" ? "pending" : "changes")}>
                Request changes
              </button>
            </div>
            <p className="scope-note" role="status">
              {verdict === "approved"
                ? "Saved as the agreed brief. The old version stays in revision history."
                : verdict === "changes"
                  ? "The next step passes back to the builder."
                  : "The client reviews the change before it becomes the brief."}
            </p>
          </article>

          <article className="bento-card bento-turn">
            <small>Waiting on</small>
            <strong>Your turn</strong>
            <p>Review the proposed scope. Ordinary replies leave the assignment in place.</p>
            <div className="turn-switch" aria-hidden="true">
              <span>Client</span>
              <span data-on="true">Builder</span>
            </div>
          </article>

          <article className="bento-card bento-tools">
            <h3>Help while you work</h3>
            <ul>
              <li>
                <b>Dictate</b>
                <span>
                  English or <span lang="hi">हिन्दी</span>, edited before it’s sent
                </span>
              </li>
              <li>
                <b>Capture</b>
                <span>Selected text from any tab, through the Chrome extension</span>
              </li>
              <li>
                <b>Calculate</b>
                <span className="mono">12.5% of ₹4,800 = ₹600</span>
              </li>
            </ul>
          </article>
        </div>
      </div>
    </section>
  );
}
