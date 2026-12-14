"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties, PointerEvent } from "react";
import gsap from "gsap";
import Lenis from "lenis";

import { Briefcase, ScrollField } from "./briefcase";
import WorkflowGallery from "./workflow-gallery";
import MorphNav from "./morph-nav";
import { EvidenceDemo, ThreadsBento } from "./landing-sections";

const shards = [
  ["0 0, 38% 0, 50% 45%, 0 34%", -88, -115, -16],
  ["38% 0, 75% 0, 50% 45%", -25, -145, 21],
  ["75% 0, 100% 0, 100% 41%, 50% 45%", 111, -90, 22],
  ["0 34%, 50% 45%, 22% 79%, 0 100%", -123, 37, -17],
  ["50% 45%, 72% 72%, 22% 79%", -47, 76, 15],
  ["50% 45%, 100% 41%, 100% 82%, 72% 72%", 131, 39, 11],
  ["0 100%, 22% 79%, 72% 72%, 50% 100%", -57, 119, -12],
  ["50% 100%, 72% 72%, 100% 82%, 100% 100%", 104, 103, 21],
] as const;

const sections = [
  { id: "overview", label: "Overview" },
  { id: "rehearsal", label: "Rehearsal" },
  { id: "workflow", label: "Workflow" },
  { id: "evidence", label: "Evidence" },
  { id: "threads", label: "Threads" },
];

function RequestPane() {
  return (
    <div className="glass-message">
      <span className="lp-kicker">Client request</span>
      <blockquote>“We need online booking by December 11.”</blockquote>
    </div>
  );
}

function GlassRehearsal({ moving }: { moving: boolean }) {
  const [split, setSplit] = useState(false);
  const [take, setTake] = useState(0);
  const host = useRef<HTMLDivElement>(null);
  const played = useRef(false);
  useEffect(() => {
    if (!host.current || !moving || played.current) return;
    let timer: ReturnType<typeof setTimeout>;
    const observer = new IntersectionObserver(([entry]) => {
      clearTimeout(timer);
      if (entry.isIntersecting) timer = setTimeout(() => {
        if (!played.current) { played.current = true; setSplit(true); }
        observer.disconnect();
      }, 700);
    }, { threshold: .55 });
    observer.observe(host.current);
    return () => { observer.disconnect(); clearTimeout(timer); };
  }, [moving]);
  function fracture() { played.current = true; setTake(value => value + 1); setSplit(true); }
  return <div className="glass-lab">
    <div ref={host} className="glass-stage" data-split={split}>
      <div key={take} className="glass-shards" aria-hidden="true">
        {shards.map(([clip, x, y, rotation], index) => <div className="glass-fragment" key={clip} style={{
          "--shape": "polygon(" + clip + ")", "--dx": (x * 1.8) + "px", "--dy": (y * 1.6) + "px",
          "--spin": rotation + "deg", "--delay": index * 18 + "ms",
        } as CSSProperties}><RequestPane /></div>)}
      </div>
      {!split && <RequestPane />}
      {split && <div className="glass-options" role="status">
        <div data-tone="risk">
          <span className="lp-kicker">Existing booking page</span>
          <strong>3 days late</strong>
          <p>The approved link arrives Dec 14, after the Dec 11 launch.</p>
          <div className="glass-line" aria-hidden="true"><i data-at="deadline" /><i data-at="late" /></div>
        </div>
        <div data-tone="open">
          <span className="lp-kicker">Booking on the new site</span>
          <strong>Date still open</strong>
          <p>Someone needs to set up availability and confirmations.</p>
          <div className="glass-line" aria-hidden="true"><i data-at="deadline" /><i data-at="open" /></div>
        </div>
      </div>}
    </div>
    <div className="lp-actions">
      <button type="button" className="lp-button lp-button-light" onClick={fracture}>{split ? "Replay the split" : "Split the request"}</button>
      <Link className="lp-button lp-button-ghost" href="/app?example=booking">Try the full rehearsal <span aria-hidden="true">→</span></Link>
    </div>
  </div>;
}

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

export default function Landing() {
  const scene = useRef<HTMLDivElement>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [lightOn, setLightOn] = useState(true);
  const [motionPreference, setMotionPreference] = useState<"system" | "on" | "off">("system");
  const [systemReduced, setSystemReduced] = useState<boolean | null>(null);
  const motionOn = motionPreference === "on" || (motionPreference === "system" && systemReduced === false);

  useEffect(() => { setSignedIn(hasThreadsSession()); }, []);

  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    function sync() { setSystemReduced(preference.matches); }
    sync();
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!scene.current || !motionOn) return;
    const motions = gsap.context(() => {
      gsap.from("[data-hero-line]", { yPercent: 105, duration: 1.05, stagger: 0.11, ease: "expo.out", delay: 0.35, clearProps: "transform" });
      gsap.from("[data-hero-rise]", { y: 18, opacity: 0, duration: 0.9, stagger: 0.08, ease: "power3.out", delay: 0.7, clearProps: "all" });
      gsap.from(".case-display", { y: 30, opacity: 0, scale: 0.96, duration: 1.3, ease: "expo.out", delay: 0.5, clearProps: "all" });
    }, scene.current);
    const lenis = new Lenis({ duration: 1.05, anchors: { offset: -24 }, stopInertiaOnNavigate: true });
    const tick = (seconds: number) => lenis.raf(seconds * 1000);
    gsap.ticker.add(tick);
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      motions.revert();
    };
  }, [motionOn]);

  function handleLight(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === "touch" || !lightOn) return;
    const hero = event.currentTarget;
    const bounds = hero.getBoundingClientRect();
    hero.style.setProperty("--beam-x", ((event.clientX - bounds.left) / bounds.width) * 100 + "%");
    hero.style.setProperty("--beam-y", ((event.clientY - bounds.top) / bounds.height) * 100 + "%");
  }

  return (
    <div className="cinema" id="top" data-motion={motionPreference} ref={scene}>
      <a className="cinema-skip" href="#main-content">Skip to content</a>
      <ScrollField moving={motionOn} />
      <header className="lp-top">
        <div className="lp-wrap lp-top-inner">
          <Link className="lp-brand" href="/" aria-label="BriefReady home">
            <Image src="/briefready.svg" alt="" width={34} height={34} priority />
            <span>Brief<span>Ready</span></span>
          </Link>
          <div className="lp-top-actions">
            <Link className="lp-top-link" href="/threads">{signedIn ? "Your threads" : "Sign in"}</Link>
            <Link className="lp-button lp-button-cream lp-button-small" href="/app">Open studio <span aria-hidden="true">↗</span></Link>
          </div>
        </div>
      </header>

      <main id="main-content">
        <section id="overview" className="case-scroll" data-moving={motionOn} aria-labelledby="hero-title">
          <div className="cinema-hero case-pin" data-flashlight={lightOn} onPointerMove={handleLight}>
            <div className="cinema-beam" aria-hidden="true" />
            <div className="clasp-reveal" aria-hidden="true">
              <div className="clasp-aperture"><span className="clasp-face"><Image src="/briefready.svg" alt="" width={34} height={34} /></span></div>
            </div>
            <div className="lp-wrap cinema-hero-grid">
              <div className="cinema-hero-content">
                <h1 id="hero-title">
                  <span className="cinema-headline-line"><span data-hero-line>From a request</span></span>
                  <span className="cinema-headline-line"><em data-hero-line>to a clear brief.</em></span>
                </h1>
                <p data-hero-rise>Turn a client’s words into deliverables, open questions, and a brief you can both agree on.</p>
                <div className="lp-actions" data-hero-rise>
                  <Link className="lp-button lp-button-light" href="/app">Start a brief <span aria-hidden="true">→</span></Link>
                  <Link className="lp-button lp-button-ghost" href="/app?example=booking">Try the booking example</Link>
                </div>
                <ul className="lp-facts" data-hero-rise aria-label="What you get">
                  <li><span>No account for the studio</span></li>
                  <li><span>Drafts stay in your browser tab</span></li>
                  <li><span>English and <span lang="hi">हिन्दी</span> dictation</span></li>
                </ul>
              </div>
              <Briefcase live={motionOn} flashlight={lightOn} />
            </div>
            {motionOn && <div className="lp-wrap lp-scroll-hint" aria-hidden="true"><span>Scroll to unpack</span><i /></div>}
          </div>
        </section>

        <section id="rehearsal" className="lp-section cinema-rehearsal" aria-labelledby="rehearsal-title">
          <div className="lp-wrap cinema-rehearsal-grid">
            <div className="lp-head">
              <span className="lp-kicker">Launch Rehearsal</span>
              <h2 id="rehearsal-title">One request.<br /><em>Two possible builds.</em></h2>
              <p>“Add booking” could be a link or an entire booking flow. See what each option needs, and whether it lands before launch, before you quote the work.</p>
            </div>
            <GlassRehearsal moving={motionOn} />
          </div>
        </section>

        <WorkflowGallery moving={motionOn} />
        <EvidenceDemo />
        <ThreadsBento />

        <section className="cinema-final" aria-labelledby="final-title">
          <div className="lp-wrap lp-final-inner">
            <h2 id="final-title">What did your <em>client mean?</em></h2>
            <p>Paste the message you already have. The booking example is ready if you don’t.</p>
            <div className="lp-actions lp-actions-center">
              <Link className="lp-button lp-button-light lp-button-large" href="/app">Open BriefReady <span aria-hidden="true">→</span></Link>
              <Link className="lp-button lp-button-ghost lp-button-large" href="/app?example=booking">Try the booking example</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-wrap lp-footer-grid">
          <div className="lp-footer-brand">
            <Link className="lp-brand" href="/" aria-label="BriefReady home">
              <Image src="/briefready.svg" alt="" width={30} height={30} />
              <span>Brief<span>Ready</span></span>
            </Link>
            <p>From a vague client message to a brief you can build from.</p>
          </div>
          <nav aria-label="Product">
            <h3>Product</h3>
            <Link href="/app">Draft studio</Link>
            <Link href="/app?example=booking">Booking rehearsal</Link>
            <Link href="/threads">Shared threads</Link>
          </nav>
          <nav aria-label="Project">
            <h3>Project</h3>
            <a href="https://github.com/UjjvxL/briefready" target="_blank" rel="noopener noreferrer">Source on GitHub <span aria-hidden="true">↗</span></a>
            <Link href="/privacy">Privacy</Link>
          </nav>
        </div>
        <div className="lp-wrap lp-footer-base">
          <span>Built by Ujjval Dubey, Team Single Thread</span>
          <span>CodeAstra India 2026</span>
        </div>
      </footer>

      <MorphNav sections={sections} homeHref="#top">
        {(close) => (
          <div className="morph-menu">
            <ul className="morph-menu-links">
              {sections.map((section, index) => (
                <li key={section.id}>
                  <a href={"#" + section.id} onClick={close}>{section.label}<small>0{index + 1}</small></a>
                </li>
              ))}
            </ul>
            <div className="morph-menu-side">
              <p>Paste a client message and get a reviewable brief in a minute.</p>
              <Link className="morph-cta" href="/app" onClick={close}>Open the studio <span aria-hidden="true">→</span></Link>
              <Link className="morph-cta is-quiet" href="/app?example=booking" onClick={close}>Try the booking example <span aria-hidden="true">→</span></Link>
              <Link className="morph-cta is-quiet" href="/threads" onClick={close}>{signedIn ? "Open your shared threads" : "Sign in to shared threads"} <span aria-hidden="true">→</span></Link>
            </div>
            <div className="morph-menu-foot">
              <Link href="/privacy" onClick={close}>Privacy</Link>
              <a href="https://github.com/UjjvxL/briefready" target="_blank" rel="noopener noreferrer">GitHub</a>
              <div className="morph-switches">
                <button type="button" className="morph-switch" aria-pressed={lightOn} onClick={() => setLightOn(!lightOn)}>
                  <i aria-hidden="true" /> Flashlight
                </button>
                <button type="button" className="morph-switch" aria-pressed={motionOn} onClick={() => setMotionPreference(motionOn ? "off" : "on")}>
                  <i aria-hidden="true" /> Motion
                </button>
              </div>
            </div>
          </div>
        )}
      </MorphNav>
    </div>
  );
}
