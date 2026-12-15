import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import WalkthroughPlayer from "./player";
import { video } from "./chapters";
import "./walkthrough.css";

export const metadata: Metadata = {
  title: "Walkthrough | BriefReady",
  description: "A narrated tour of BriefReady: draft a brief from a client’s message, rehearse the launch, agree on scope with the client, then build and verify.",
};

export default function WalkthroughPage() {
  return (
    <div className="walkthrough">
      <header className="wt-nav">
        <Link className="wt-brand" href="/" aria-label="BriefReady home">
          <Image src="/briefready.svg" alt="" width={28} height={28} />
          <span>BriefReady</span>
        </Link>
        <Link className="wt-btn wt-btn-small" href="/app">Start a brief</Link>
      </header>

      <main className="wt-main">
        <div className="wt-intro">
          <h1>BriefReady, from the first message to sign-off</h1>
          <p>Follow one salon website through the whole product in {video.minutes} minutes: the brief, the launch rehearsal, the client’s approval, the GitHub issue and the final check. Captions are on, and each chapter can be opened on its own.</p>
        </div>

        <WalkthroughPlayer />

        <section className="wt-next" aria-labelledby="wt-next-title">
          <h2 id="wt-next-title">Try it with your own client’s message</h2>
          <p>Draft Studio and Launch Rehearsal need no account. Shared Threads use Google sign-in, and a practice topic lets you play both roles.</p>
          <div className="wt-actions">
            <Link className="wt-btn" href="/app">Start a brief</Link>
            <Link className="wt-btn wt-btn-line" href="/app?example=booking">Open the booking example</Link>
            <Link className="wt-btn wt-btn-line" href="/threads">Open Shared Threads</Link>
          </div>
        </section>
      </main>
    </div>
  );
}
