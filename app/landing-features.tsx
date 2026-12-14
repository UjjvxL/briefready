"use client";

// The rest of the workflow, one tab per feature. Each tab is either a real control (it opens the real page
// or tool) or a simulation that says so. Simulations reuse the product's own wording and message builders,
// and never call GitHub, WhatsApp, Instagram or the database.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { saveCapture } from "../lib/capture";
import { checkLabels, outcomeHelp, revisionLabels } from "../lib/delivery";
import type { CheckOutcome } from "../lib/delivery";
import { issueDraft } from "../lib/github";
import { decisionLink, shareMessage } from "../lib/share";
import { helpEvent } from "./product-help/assistant";
import { features, threadStory } from "./landing-copy";
import type { FeatureKey } from "./landing-copy";

function Kind({ live }: { live: boolean }) {
  return <span className="kind" data-live={live}>{live ? "Live control" : "Simulation. Nothing is sent."}</span>;
}

function Panel({ title, live, text, children }: { title: string; live: boolean; text: ReactNode; children: ReactNode }) {
  return (
    <>
      <div className="fx-head">
        <h3>{title}</h3>
        <Kind live={live} />
      </div>
      <p className="fx-text">{text}</p>
      <div className="fx-body">{children}</div>
    </>
  );
}

const chatLines = [
  "Hi! Can the homepage show our three best stays?",
  "Guests must see photos and the price of each stay.",
  "And can it be live by next Friday? 🙏",
];

function ExtensionPanel() {
  const router = useRouter();
  const [picked, setPicked] = useState<number | null>(null);
  const [error, setError] = useState("");
  return (
    <Panel live={false} title="Send a client’s message from any page" text={<>The extension adds <b>Send selection to BriefReady</b> to Chrome’s right-click menu. Pick a message below to try its menu. Sending opens the real capture page in this tab.</>}>
      <div className="fx-browser">
        <div className="fx-browser-bar"><i /><i /><i /><span>Client chat</span></div>
        <div className="fx-browser-page">
          {chatLines.map((line, index) => (
            <button type="button" key={line} className="fx-bubble" aria-pressed={picked === index} onClick={() => setPicked(index)}>{line}</button>
          ))}
          {picked !== null && (
            <div className="fx-menu" role="group" aria-label="Right-click menu">
              <span>Copy</span>
              <button type="button" onClick={() => {
                try {
                  saveCapture(chatLines[picked]);
                  router.push("/capture");
                } catch {
                  setError("This browser blocks storage for the page, so the selection can’t travel.");
                }
              }}>Send selection to BriefReady</button>
              <span>Search Google for this</span>
            </div>
          )}
        </div>
      </div>
      {error && <p className="fx-note" role="alert">{error}</p>}
      <a className="text-link" href="https://github.com/UjjvxL/briefready/tree/main/extension" target="_blank" rel="noopener noreferrer">How to install the extension (GitHub)</a>
    </Panel>
  );
}

function SharePanel() {
  const [app, setApp] = useState<"whatsapp" | "instagram">("whatsapp");
  const [origin, setOrigin] = useState("https://briefready-eta.vercel.app");
  const [copied, setCopied] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const message = shareMessage("Meera Stays website", {
    id: 2, summary: "Launch without online payments", deliverable: threadStory.scope,
    launch_on: null, dependency_on: null, status: "pending",
  }, decisionLink(origin, "sample-topic", 2));
  return (
    <Panel live={false} title="Review where the client already talks" text="Share for review sends one exact revision. WhatsApp opens with the message filled in. Instagram can’t prefill a direct message, so BriefReady copies it and opens the inbox.">
      <div className="fx-seg" role="group" aria-label="Preview in">
        <button type="button" aria-pressed={app === "whatsapp"} onClick={() => setApp("whatsapp")}>WhatsApp</button>
        <button type="button" aria-pressed={app === "instagram"} onClick={() => setApp("instagram")}>Instagram</button>
      </div>
      <div className="fx-phone" data-app={app}>
        <span className="fx-phone-top">{app === "whatsapp" ? "Meera" : "meera.stays"}</span>
        <p className="fx-phone-msg">{message}</p>
      </div>
      <div className="fx-actions">
        <button type="button" className="btn btn-small btn-line" onClick={async () => {
          try {
            await navigator.clipboard.writeText(message);
            setCopied("Message copied.");
          } catch {
            setCopied("Copying isn’t allowed here.");
          }
        }}>Copy message</button>
        <span className="fx-note" role="status">{copied}</span>
      </div>
    </Panel>
  );
}

const revisions = [
  { n: 1, status: "changes_requested" as const, change: "Online payments at launch", note: "Meera: “Payments can wait. Launch with enquiries.”", brief: ["Listings with photos and prices", "Online payments and checkout", "Logo and brand colours"] },
  { n: 2, status: "approved" as const, change: "Launch without online payments", note: "Approved by Meera from her phone.", brief: ["Listings with photos and prices", "Enquiry form", "Logo and brand colours"] },
  { n: 3, status: "pending" as const, change: "Add Hindi descriptions to listings", note: "Waiting on Meera.", brief: ["Listings with photos and prices", "Enquiry form", "Logo and brand colours", "Hindi descriptions on listings"] },
];

function HistoryPanel() {
  const [at, setAt] = useState(3);
  const current = revisions[at - 1];
  const previous = at > 1 ? revisions[at - 2].brief : [];
  return (
    <Panel live={false} title="Every proposal and its outcome" text="Revision history keeps each proposal, who resolved it and what the brief said at that point. Move through the revisions of this sample topic.">
      <label className="fx-range">
        <span>Revision {at} of {revisions.length}</span>
        <input type="range" min={1} max={revisions.length} step={1} value={at} onChange={(event) => setAt(Number(event.target.value))} />
      </label>
      <ol className="fx-history">
        {revisions.map((revision) => (
          <li key={revision.n} data-current={revision.n === at} data-later={revision.n > at}>
            <b>Revision {revision.n}</b> {revision.change}
            <span className="st" data-tone={revision.status === "approved" ? "ok" : revision.status === "pending" ? "warn" : "risk"}>{revisionLabels[revision.status]}</span>
          </li>
        ))}
      </ol>
      <div className="fx-brief">
        <p className="fx-small">{current.note}</p>
        <ul>
          {current.brief.map((line) => <li key={line} data-added={at > 1 && !previous.includes(line)}>{line}</li>)}
          {previous.filter((line) => !current.brief.includes(line)).map((line) => <li key={line} data-removed="true">{line}</li>)}
        </ul>
      </div>
    </Panel>
  );
}

function PracticePanel() {
  const [role, setRole] = useState<"Builder" | "Client">("Builder");
  const [stage, setStage] = useState<"draft" | "proposed" | "approved">("draft");
  return (
    <Panel live={false} title="Try both sides before a real client sees it" text={<>A practice topic lets one account act as client and builder, with an <b>Acting as</b> switch. The role that proposed a change still can’t approve it.</>}>
      <div className="fx-seg" role="group" aria-label="Acting as">
        <button type="button" aria-pressed={role === "Builder"} onClick={() => setRole("Builder")}>Builder</button>
        <button type="button" aria-pressed={role === "Client"} onClick={() => setRole("Client")}>Client</button>
      </div>
      <div className="fx-practice">
        <p><b>Revision 2:</b> Launch without online payments</p>
        {stage === "draft" && (role === "Builder"
          ? <button type="button" className="btn btn-small btn-copper" onClick={() => setStage("proposed")}>Propose for approval</button>
          : <p className="fx-small">Nothing to review yet. Switch to Builder and propose it.</p>)}
        {stage === "proposed" && (role === "Client"
          ? <div className="fx-actions">
            <button type="button" className="btn btn-small btn-copper" onClick={() => setStage("approved")}>Approve</button>
            <button type="button" className="btn btn-small btn-line" onClick={() => setStage("draft")}>Request changes</button>
          </div>
          : <p className="fx-small">Waiting on the client. You proposed this, so you can’t approve it. Switch to Client.</p>)}
        {stage === "approved" && <p className="fx-done">Approved. Both sides see it in the thread. <button type="button" className="text-button" onClick={() => setStage("draft")}>Start over</button></p>}
      </div>
      <Link className="text-link" href="/threads">Start a practice topic in Shared Threads (Google sign-in)</Link>
    </Panel>
  );
}

function AssistantPanel() {
  return (
    <Panel live title="Help, wherever you are" text="BriefReady Help answers questions about the product, works out percentages and prices, and looks things up on Wikipedia when you ask. Where Chrome offers on-device AI, it answers with it and drafts replies to clients.">
      <div className="fx-actions">
        <button type="button" className="btn btn-small btn-copper" onClick={() => window.dispatchEvent(new Event(helpEvent))}>Ask BriefReady Help</button>
      </div>
      <p className="fx-small">In Draft Studio, <b>Draft with AI</b> appears when the server has an OpenAI key. It sends your text to OpenAI and checks every item against the original quote.</p>
    </Panel>
  );
}

function GitHubPanel() {
  const [stage, setStage] = useState<"preview" | "created">("preview");
  const [origin, setOrigin] = useState("https://briefready-eta.vercel.app");
  useEffect(() => setOrigin(window.location.origin), []);
  const issue = issueDraft({
    title: "Meera Stays website", revision: 2, summary: "Launch without online payments", deliverable: threadStory.scope,
    brief: "Listings with photos and prices, an enquiry form, and the client's logo and colours.",
    acceptance: threadStory.check, launch: null, dependency: null, github_ref: null, preview: null, approved_at: null,
  }, decisionLink(origin, "sample-topic", 2));
  return (
    <Panel live={false} title="Approved scope becomes an issue" text="The builder links a repository to the topic. Create GitHub issue previews the exact title and body first, and the issue link is saved on the revision so it is never created twice.">
      <div className="fx-issue">
        <p className="fx-issue-title">{issue.title}</p>
        <pre>{issue.body.replace(/<\/?sub>/g, "")}</pre>
      </div>
      <div className="fx-actions">
        {stage === "preview"
          ? <button type="button" className="btn btn-small btn-copper" onClick={() => setStage("created")}>Create issue</button>
          : <><span className="st" data-tone="ok">Issue #24 linked to revision 2</span><button type="button" className="text-button" onClick={() => setStage("preview")}>Reset</button></>}
        <span className="fx-note" role="status">{stage === "created" ? "Simulated. Nothing was sent to GitHub." : ""}</span>
      </div>
    </Panel>
  );
}

function VerifyPanel() {
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null);
  return (
    <Panel live={false} title="The client checks the preview" text="The builder links a preview to each check. The client records Passed, Failed or Blocked, with a note, a screenshot or a link, and the next step goes to whoever is up.">
      <div className="fx-check">
        <p className="fx-small">Acceptance check for “{threadStory.scope}”</p>
        <p><b>{threadStory.check}</b></p>
        <div className="fx-seg" role="group" aria-label="Result">
          {(["passed", "failed", "blocked"] as const).map((value) => (
            <button type="button" key={value} aria-pressed={outcome === value} onClick={() => setOutcome(value)}>{checkLabels[value]}</button>
          ))}
        </div>
        <p className="fx-small">{outcome ? outcomeHelp[outcome] : "Choose a result to see what happens next."}</p>
        {outcome && (
          <p className="fx-done" data-tone={outcome === "passed" ? "ok" : "risk"}>
            {outcome === "passed" ? "All checks passed. The client’s step is clear." : "The builder is up next: fix “" + threadStory.scope + "” so it passes its check."}
          </p>
        )}
      </div>
    </Panel>
  );
}

function AcceptancePanel() {
  const [changed, setChanged] = useState(false);
  return (
    <Panel live={false} title="One check per deliverable, kept honest" text="Approving a revision creates a check for each deliverable. When a later change touches a deliverable, its check goes back to Needs retest and says which change caused it.">
      <ul className="fx-checks">
        <li>
          <span><b>Listings</b> Each stay shows its photos and price.</span>
          <span className="st" data-tone={changed ? "warn" : "ok"}>{changed ? checkLabels.needs_retest : checkLabels.passed}</span>
          {changed && <small>Revision 3 changed this deliverable. The earlier pass is kept, labelled Earlier scope.</small>}
        </li>
        <li>
          <span><b>Enquiry form</b> An enquiry reaches the owner’s inbox.</span>
          <span className="st" data-tone="ok">{checkLabels.passed}</span>
        </li>
      </ul>
      <div className="fx-actions">
        {changed
          ? <button type="button" className="text-button" onClick={() => setChanged(false)}>Reset</button>
          : <button type="button" className="btn btn-small btn-line" onClick={() => setChanged(true)}>Approve revision 3 (Hindi descriptions on listings)</button>}
      </div>
    </Panel>
  );
}

const panels: Record<FeatureKey, () => ReactNode> = {
  extension: () => <ExtensionPanel />,
  share: () => <SharePanel />,
  history: () => <HistoryPanel />,
  practice: () => <PracticePanel />,
  assistant: () => <AssistantPanel />,
  github: () => <GitHubPanel />,
  verify: () => <VerifyPanel />,
  acceptance: () => <AcceptancePanel />,
};

export default function Features() {
  const [active, setActive] = useState<FeatureKey>("extension");
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    const index = features.findIndex((feature) => feature.key === active);
    const last = features.length - 1;
    const next = event.key === "ArrowDown" || event.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : event.key === "ArrowUp" || event.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
        : event.key === "Home" ? 0 : event.key === "End" ? last : -1;
    if (next < 0) return;
    event.preventDefault();
    setActive(features[next].key);
    tabs.current[next]?.focus();
  }

  return (
    <div className="lp-wrap fx">
      <div className="fx-intro">
        <h2 id="features-title">The rest of the workflow, ready to try.</h2>
        <p>Every tab is either the real thing or a simulation that says so. Nothing here creates a record anywhere.</p>
      </div>
      <div className="fx-grid">
        <div className="fx-tabs" role="tablist" aria-label="Features" aria-orientation="vertical" onKeyDown={onKey}>
          {features.map((feature, index) => (
            <button
              key={feature.key}
              ref={(element) => { tabs.current[index] = element; }}
              type="button"
              role="tab"
              id={"fx-tab-" + feature.key}
              aria-selected={active === feature.key}
              aria-controls={"fx-panel-" + feature.key}
              tabIndex={active === feature.key ? 0 : -1}
              onClick={() => setActive(feature.key)}
            >
              <strong>{feature.name}</strong>
              <span>{feature.summary}</span>
            </button>
          ))}
        </div>
        {features.map((feature) => (
          <div
            key={feature.key}
            className="fx-panel"
            role="tabpanel"
            id={"fx-panel-" + feature.key}
            aria-labelledby={"fx-tab-" + feature.key}
            hidden={active !== feature.key}
            tabIndex={0}
          >
            {active === feature.key && panels[feature.key]()}
          </div>
        ))}
      </div>
    </div>
  );
}
