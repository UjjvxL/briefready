"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

import { brief } from "./landing-copy";
import { ApproveFrame, BriefFrame, CheckFrame } from "./landing-steps";
import type { PaperScene } from "./paper-scene";

const steps = [
  { title: "Brief", note: "From the client’s message." },
  { title: "Approve", note: "On the client’s phone." },
  { title: "Verify", note: "Against the agreed check." },
];

const facts = [
  ["WhatsApp and Instagram", "Share a brief or a scope change as a message. The client opens it on their phone, with no app and no account."],
  ["GitHub issues", "Approved scope becomes an issue in your repository, with the acceptance check written into it."],
  ["English and हिन्दी", "Dictate the client’s message in either language and draft from it."],
  ["No sign-up to draft", "The studio needs no account. Drafts stay in your browser tab until you share them."],
  ["Private threads", "A shared thread is visible only to the people in it."],
  ["Practice first", "The booking example is a finished thread you can walk through before sending anything real."],
];

// True when this browser already holds a Shared Threads session. supabase-js keeps it in localStorage
// under sb-<project>-auth-token; reading the key avoids loading Supabase on the landing page.
function hasThreadsSession() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return false;
  try {
    return Boolean(localStorage.getItem("sb-" + new URL(url).hostname.split(".")[0] + "-auth-token"));
  } catch {
    return false;
  }
}

function supportsWebGL() {
  try {
    const probe = document.createElement("canvas");
    return Boolean(probe.getContext("webgl2") || probe.getContext("webgl"));
  } catch {
    return false;
  }
}

const motionKey = "briefready:motion";

function BriefCard() {
  return (
    <article className="brief-card" aria-label="Example brief">
      <div className="brief-card-head"><small>{brief.label}</small><small>{brief.agreed}</small></div>
      <p className="brief-card-title">{brief.title}</p>
      <dl>
        {brief.rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <p className="brief-card-stamp">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        {brief.stamp}
      </p>
    </article>
  );
}

export default function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLElement>(null);
  const stepsBlock = useRef<HTMLElement>(null);
  const thread = useRef<SVGPathElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const closing = useRef<HTMLElement>(null);
  const scene = useRef<PaperScene | null>(null);
  const progress = useRef(0);
  const introDone = useRef(false);

  const [signedIn, setSignedIn] = useState(false);
  const [motion, setMotion] = useState<boolean | null>(null);
  const [stage, setStage] = useState<"loading" | "live" | "static">("loading");
  const [intro, setIntro] = useState<"pending" | "done">("pending");
  const [settled, setSettled] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [dark, setDark] = useState(false);
  const [active, setActive] = useState(-1);

  // Motion follows the system setting unless the visitor chose otherwise in the footer.
  useEffect(() => {
    setSignedIn(hasThreadsSession());
    const system = matchMedia("(prefers-reduced-motion: reduce)");
    const choice = () => {
      try { return localStorage.getItem(motionKey); } catch { return null; }
    };
    const apply = () => {
      const stored = choice();
      setMotion(stored ? stored === "on" : !system.matches);
    };
    apply();
    system.addEventListener("change", apply);
    return () => system.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    if (motion === false) setIntro("done");
  }, [motion]);

  // The frosted top bar appears once the page has scrolled, and turns dark over the closing block.
  useEffect(() => {
    if (!sentinel.current || !closing.current) return;
    const top = new IntersectionObserver(([entry]) => setScrolled(!entry.isIntersecting));
    top.observe(sentinel.current);
    const over = new IntersectionObserver(([entry]) => setDark(entry.isIntersecting), { rootMargin: "0px 0px -92% 0px" });
    over.observe(closing.current);
    return () => {
      top.disconnect();
      over.disconnect();
    };
  }, []);

  // The hero scene: loaded on demand, only when motion is on and WebGL is available.
  useEffect(() => {
    const element = canvas.current;
    if (!motion || !element) return;
    if (!supportsWebGL()) {
      setStage("static");
      return;
    }
    let alive = true;
    import("./paper-scene")
      .then(({ createPaperScene }) => createPaperScene(element, { compact: matchMedia("(max-width: 900px)").matches, progress: progress.current }))
      .then((created) => {
        if (!alive) {
          created.destroy();
          return;
        }
        scene.current = created;
        setStage("live");
      })
      .catch(() => {
        if (alive) setStage("static");
      });
    return () => {
      alive = false;
      scene.current?.destroy();
      scene.current = null;
    };
  }, [motion]);

  // Smooth scrolling, the load sequence, and the scroll-driven parts of the page.
  useEffect(() => {
    if (!motion || !root.current) return;
    gsap.registerPlugin(ScrollTrigger);
    const lenis = new Lenis();
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const context = gsap.context(() => {
      if (!introDone.current) {
        const sequence = gsap.timeline({ onComplete: () => { introDone.current = true; setIntro("done"); } });
        // y: 0 discards the translate the stylesheet applied before hydration, so the lines end at rest.
        sequence.fromTo("[data-line]", { yPercent: 110, y: 0 }, { yPercent: 0, y: 0, duration: 1.15, stagger: 0.1, ease: "expo.out" }, 0.15);
        sequence.fromTo("[data-rise]", { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.9, stagger: 0.09, ease: "power3.out" }, 0.55);
      }
      if (hero.current) {
        ScrollTrigger.create({
          trigger: hero.current,
          start: "top top",
          end: "bottom bottom",
          onUpdate: (self) => {
            progress.current = self.progress;
            scene.current?.setProgress(self.progress);
            setSettled(self.progress > 0.86);
          },
        });
      }
      if (stepsBlock.current && thread.current) {
        gsap.fromTo(thread.current, { strokeDashoffset: 100 }, {
          strokeDashoffset: 0,
          ease: "none",
          scrollTrigger: { trigger: stepsBlock.current, start: "top 60%", end: "bottom 85%", scrub: 0.4 },
        });
        gsap.utils.toArray<HTMLElement>(".lp-frame").forEach((frame, index) => {
          ScrollTrigger.create({
            trigger: frame,
            start: "top 62%",
            end: "bottom 38%",
            onToggle: (self) => { if (self.isActive) setActive(index); },
          });
        });
      }
    }, root.current);

    return () => {
      context.revert();
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, [motion]);

  function aim(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === "touch" || !scene.current) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    scene.current.setPointer(((event.clientX - bounds.left) / bounds.width) * 2 - 1, 1 - ((event.clientY - bounds.top) / bounds.height) * 2);
  }

  function chooseMotion(on: boolean) {
    try { localStorage.setItem(motionKey, on ? "on" : "off"); } catch { /* Private mode: the choice lasts for this visit. */ }
    setMotion(on);
    if (!on) setStage("loading");
  }

  const showCanvas = motion !== false && stage !== "static";
  const showCard = motion === false || stage === "static";

  return (
    <div className="landing" ref={root} data-motion={motion === null ? "pending" : String(motion)} data-intro={intro} data-settled={settled}>
      <a className="lp-skip" href="#main-content">Skip to content</a>
      <div ref={sentinel} aria-hidden="true" />
      <header className="lp-top" data-scrolled={scrolled} data-dark={dark}>
        <div className="lp-wrap lp-top-inner">
          <Link className="lp-brand" href="/" aria-label="BriefReady home">
            <Image src="/briefready.svg" alt="" width={30} height={30} />
            <span>Brief<span>Ready</span></span>
          </Link>
          <nav className="lp-top-nav" aria-label="Site">
            <Link href="/threads">{signedIn ? "Your threads" : "Sign in"}</Link>
            <Link className="btn btn-outline btn-small" href="/app">Open studio</Link>
          </nav>
        </div>
      </header>

      <main id="main-content">
        <section className="lp-hero" ref={hero} aria-labelledby="hero-title">
          <div className="lp-hero-pin">
            <div className="lp-hero-copy">
              <h1 className="lp-title" id="hero-title">
                <span className="lp-line"><span data-line>Agree on the work</span></span>
                <span className="lp-line"><span data-line>before you build it.</span></span>
              </h1>
              <p className="lp-sub" data-rise>
                BriefReady turns a client’s message into a brief, gets every scope change approved on their phone, and checks each deliverable against what was agreed.
              </p>
              <div className="lp-actions" data-rise>
                <Link className="btn btn-primary" href="/app">Start a brief</Link>
                <Link className="btn btn-quiet" href="/app?example=booking">Try the booking example</Link>
              </div>
            </div>
            <div className="lp-stage" onPointerMove={aim} onPointerLeave={() => scene.current?.releasePointer()}>
              {showCanvas && (
                <canvas ref={canvas} className="lp-canvas" role="img" aria-label="Fragments of a client’s messages settle onto one agreed brief as the page scrolls." />
              )}
              {showCard && <BriefCard />}
              {motion && <p className="lp-caption" aria-hidden={!settled}>The brief, ready to send on WhatsApp.</p>}
            </div>
          </div>
        </section>

        <section className="lp-steps" ref={stepsBlock} aria-labelledby="steps-title">
          <div className="lp-wrap lp-steps-grid">
            <div className="lp-steps-side">
              <h2 id="steps-title">How it works</h2>
              <p>One thread runs from the first message to the last check, so nothing agreed gets lost on the way.</p>
              <ol className="lp-steps-list">
                <svg className="lp-thread" viewBox="0 0 2 100" preserveAspectRatio="none" aria-hidden="true">
                  <path className="lp-thread-track" d="M1 0V100" />
                  <path className="lp-thread-draw" d="M1 0V100" pathLength={100} ref={thread} />
                </svg>
                {steps.map((step, index) => (
                  <li className="lp-step" key={step.title} data-active={active === index}>
                    <strong>{step.title}</strong>
                    <span>{step.note}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="lp-frames">
              <figure className="lp-frame">
                <span className="lp-frame-tag">Brief</span>
                <BriefFrame />
                <figcaption>Paste the message. BriefReady drafts the deliverables, marks what is confirmed, unclear or missing, and writes the question to ask before any work starts.</figcaption>
              </figure>
              <figure className="lp-frame">
                <span className="lp-frame-tag">Approve</span>
                <ApproveFrame />
                <figcaption>Send a brief or a scope change as a WhatsApp or Instagram message. The client reads it on their phone and approves it, or asks for changes, with no account.</figcaption>
              </figure>
              <figure className="lp-frame">
                <span className="lp-frame-tag">Verify</span>
                <CheckFrame animate={motion === true} />
                <figcaption>Every deliverable carries an acceptance check with evidence. When the scope changes, the earlier result is marked for a retest instead of quietly staying green.</figcaption>
              </figure>
            </div>
          </div>
        </section>

        <section className="lp-facts" aria-labelledby="facts-title">
          <div className="lp-wrap">
            <h2 id="facts-title">Made for how clients actually talk.</h2>
            <ul className="lp-fact-list">
              {facts.map(([title, text]) => (
                <li key={title}>
                  <strong>{title === "English and हिन्दी" ? <>English and <span lang="hi">हिन्दी</span></> : title}</strong>
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="lp-close" ref={closing} aria-labelledby="close-title">
          <div className="lp-wrap">
            <h2 id="close-title">Start with the message you already have.</h2>
            <p className="lp-close-copy">Paste it into the studio and send the brief from there. The booking example is a finished thread, if you want to see one first.</p>
            <div className="lp-actions">
              <Link className="btn btn-light" href="/app">Start a brief</Link>
              <Link className="btn btn-ghost" href="/app?example=booking">Try the booking example</Link>
            </div>
          </div>
          <footer className="lp-footer">
            <div className="lp-wrap lp-footer-grid">
              <div className="lp-footer-brand">
                <Link className="lp-brand" href="/" aria-label="BriefReady home">
                  <Image src="/briefready.svg" alt="" width={28} height={28} />
                  <span>Brief<span>Ready</span></span>
                </Link>
                <p>From a client’s message to work you both agreed on.</p>
              </div>
              <nav aria-label="Product">
                <h3>Product</h3>
                <Link href="/app">Draft studio</Link>
                <Link href="/app?example=booking">Booking rehearsal</Link>
                <Link href="/threads">Shared threads</Link>
              </nav>
              <nav aria-label="Project">
                <h3>Project</h3>
                <a href="https://github.com/UjjvxL/briefready" target="_blank" rel="noopener noreferrer">Source on GitHub</a>
                <Link href="/privacy">Privacy</Link>
              </nav>
            </div>
            <div className="lp-wrap lp-footer-base">
              <span><span>Built by Ujjval Dubey, Team Single Thread</span><span>CodeAstra India 2026</span></span>
              {motion !== null && (
                <button type="button" className="lp-motion" aria-pressed={motion} onClick={() => chooseMotion(!motion)}>
                  {motion ? "Turn motion off" : "Turn motion on"}
                </button>
              )}
            </div>
          </footer>
        </section>
      </main>
    </div>
  );
}
