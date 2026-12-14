"use client";

// Small pieces of the landing page's motion: split headings, rolling button labels, the cursor,
// magnetic buttons and the previews that follow the pointer over the feature list.
import { Fragment, useEffect, useRef } from "react";
import type { RefObject } from "react";
import gsap from "gsap";

import type { FeatureKey } from "./landing-copy";

/** Text split into masked words of single letters, for letter-by-letter reveals. Hidden from screen readers. */
export function Chars({ text, className }: { text: string; className?: string }) {
  const words = text.split(" ");
  return (
    <span className={className} aria-hidden="true">
      {words.map((word, index) => (
        // The space stays outside the mask: inside it, it would be trimmed as trailing white space.
        <Fragment key={index}>
          <span className="w">
            {Array.from(word).map((letter, position) => <span className="ch" key={position}>{letter}</span>)}
          </span>
          {index < words.length - 1 ? " " : null}
        </Fragment>
      ))}
    </span>
  );
}

/** A label that rolls up to a copy of itself on hover. */
export function Roll({ children }: { children: string }) {
  return (
    <span className="roll">
      <span className="roll-a">{children}</span>
      <span className="roll-b" aria-hidden="true">{children}</span>
    </span>
  );
}

/** A dot that follows the pointer exactly and a ring that trails it. Mouse only. */
export function Cursor({ enabled }: { enabled: boolean }) {
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const d = dot.current;
    const r = ring.current;
    if (!enabled || !d || !r || !matchMedia("(pointer: fine)").matches) return;
    document.documentElement.classList.add("has-cursor");
    const ringX = gsap.quickTo(r, "x", { duration: 0.5, ease: "power3" });
    const ringY = gsap.quickTo(r, "y", { duration: 0.5, ease: "power3" });
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      gsap.set(d, { x: event.clientX, y: event.clientY });
      ringX(event.clientX);
      ringY(event.clientY);
      const target = event.target instanceof Element ? event.target : null;
      const inside = Boolean(target?.closest(".landing"));
      const hot = target?.closest("a, button, [data-cursor]");
      const mode = hot?.getAttribute("data-cursor") ?? (hot ? "link" : "");
      r.dataset.state = !inside || mode === "hide" ? "hidden" : mode;
      d.dataset.state = inside ? "" : "hidden";
    };
    const leave = () => {
      r.dataset.state = "hidden";
      d.dataset.state = "hidden";
    };
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      document.documentElement.classList.remove("has-cursor");
    };
  }, [enabled]);
  return (
    <>
      <div className="cursor-dot" ref={dot} data-state="hidden" aria-hidden="true" />
      <div className="cursor-ring" ref={ring} data-state="hidden" aria-hidden="true" />
    </>
  );
}

/** Pulls an element a little toward the pointer while it is over it. */
export function useMagnetic(target: RefObject<HTMLElement | null>, enabled: boolean, strength = 0.32) {
  useEffect(() => {
    const element = target.current;
    if (!enabled || !element || !matchMedia("(pointer: fine)").matches) return;
    const xTo = gsap.quickTo(element, "x", { duration: 0.6, ease: "power3" });
    const yTo = gsap.quickTo(element, "y", { duration: 0.6, ease: "power3" });
    const move = (event: PointerEvent) => {
      const bounds = element.getBoundingClientRect();
      xTo((event.clientX - (bounds.left + bounds.width / 2)) * strength);
      yTo((event.clientY - (bounds.top + bounds.height / 2)) * strength);
    };
    const leave = () => {
      xTo(0);
      yTo(0);
    };
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerleave", leave);
    return () => {
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerleave", leave);
      gsap.set(element, { x: 0, y: 0 });
    };
  }, [target, enabled, strength]);
}

function Bubble({ children, out }: { children: string; out?: boolean }) {
  return <p className={"fp-bubble" + (out ? " is-out" : "")}>{children}</p>;
}

/** The small picture shown beside the pointer for each feature. */
export function FeaturePreview({ kind }: { kind: FeatureKey | null }) {
  switch (kind) {
    case "share":
      return (
        <div className="fp fp-chat">
          <Bubble>Here’s the brief. Can you approve it?</Bubble>
          <div className="fp-link"><strong>Booking page launch</strong><span>briefready-eta.vercel.app</span></div>
          <Bubble out>Approved!</Bubble>
        </div>
      );
    case "github":
      return (
        <div className="fp fp-issue">
          <span className="fp-issue-state">Open</span>
          <strong>Collect a ₹500 deposit at booking</strong>
          <span className="fp-muted">#14 opened from BriefReady</span>
          <p><b>Acceptance check</b> On a phone, book a test slot and see the ₹500 deposit charged.</p>
        </div>
      );
    case "hindi":
      return (
        <div className="fp fp-voice">
          <div className="fp-wave" aria-hidden="true">{Array.from({ length: 18 }, (_, index) => <i key={index} style={{ animationDelay: index * 60 + "ms" }} />)}</div>
          <p lang="hi">बुकिंग 11 दिसंबर तक चालू होनी चाहिए</p>
          <span className="fp-muted">Dictated in हिन्दी</span>
        </div>
      );
    case "studio":
      return (
        <div className="fp fp-studio">
          <div className="fp-dots" aria-hidden="true"><i /><i /><i /></div>
          <span className="fp-muted">Client message</span>
          <p>Online booking must be live on December 11…</p>
          <span className="fp-pill">Draft the brief</span>
        </div>
      );
    case "private":
      return (
        <div className="fp fp-private">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3M6 10h12v10H6z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
          <strong>Booking page launch</strong>
          <div className="fp-people" aria-hidden="true"><i>A</i><i>R</i></div>
          <span className="fp-muted">Only you and your client</span>
        </div>
      );
    case "practice":
      return (
        <div className="fp fp-practice">
          <span className="fp-muted">Example thread</span>
          <strong>Booking page launch</strong>
          <ul>
            <li>Brief approved</li>
            <li>Deposit change approved</li>
            <li className="is-retest">Check needs retest</li>
          </ul>
        </div>
      );
    default:
      return null;
  }
}
