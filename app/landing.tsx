"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties, PointerEvent } from "react";
import gsap from "gsap";

import Lenis from "lenis";


import { Briefcase, ScrollField } from "./briefcase";
import WorkflowGallery from "./workflow-gallery";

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

function RequestPane() { return (<div className="glass-message">
        <span className="cinema-caption">Client request</span>
        <blockquote>“We need online booking by December 11.”</blockquote>
      </div>); }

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
      }, 800);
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
        <div><span className="cinema-caption">Existing booking page</span><strong>3 days late</strong>
          <p>The approved link arrives Dec 14.</p></div>
        <div><span className="cinema-caption">Booking on the new site</span><strong>Date still open</strong>
          <p>Someone needs to set up availability and confirmations.</p></div>
      </div>}
    </div>
    <div className="cinema-actions">
      <button type="button" className="cinema-button cinema-light" onClick={fracture}>{split ? "Replay glass break" : "Break open the brief"}</button>
      <Link className="cinema-button cinema-ghost" href="/app?example=booking">Try the full rehearsal</Link>
    </div>
  </div>;
}

export default function Landing() {
  const scene = useRef<HTMLDivElement>(null);
  const [lightOn, setLightOn] = useState(true);

  const [motionPreference, setMotionPreference] = useState<"system" | "on" | "off">("system");
  const [systemReduced, setSystemReduced] = useState<boolean | null>(null);
  const motionOn = motionPreference === "on" || (motionPreference === "system" && systemReduced === false);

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
      gsap.from("[data-hero-line]", { y: 16, opacity: 0.65, duration: 0.58, stagger: 0.09, ease: "power3.out", clearProps: "all" });
    }, scene.current);
    const lenis = new Lenis({ duration: 0.95, anchors: { offset: -96 }, stopInertiaOnNavigate: true });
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
    <div className="cinema" data-motion={motionPreference} ref={scene}>
      <a className="cinema-skip" href="#main-content">Skip to content</a>
      <ScrollField moving={motionOn} />
      <header className="cinema-nav">
        <div className="cinema-wrap cinema-nav-inner">
          <Link className="cinema-brand" href="/" aria-label="BriefReady home">
            <Image src="/briefready.svg" alt="" width={36} height={36} /><span>Brief<span>Ready</span></span>
          </Link>
          <nav aria-label="Main navigation">
            <a href="#main-content">Overview</a><a href="#rehearsal">Rehearsal</a>
            <a href="#workflow">Workflow</a></nav><div className="mast-actions"><Link className="mast-login" href="/threads">Sign in</Link>
          <Link className="cinema-button cinema-nav-cta" href="/app">Workspace <span aria-hidden="true">↗</span></Link></div>
        </div>
      </header>
      <main id="main-content">
        <section className="case-scroll" data-moving={motionOn}>
          <div className="cinema-hero case-pin" data-flashlight={lightOn} onPointerMove={handleLight}>
          <div className="cinema-beam" aria-hidden="true" />
          <div className="clasp-reveal" aria-hidden="true">
            <div className="clasp-aperture"><span className="clasp-face"><Image src="/briefready.svg" alt="" width={34} height={34} /></span></div>
          </div>
          <div className="cinema-wrap cinema-hero-grid">
            <div className="cinema-hero-content">
              <h1>
                <span className="cinema-headline-line"><span data-hero-line>From a request</span></span>
                <span className="cinema-headline-line"><em data-hero-line>to a clear brief.</em></span>
              </h1>
              <p>Turn a client’s words into deliverables, open questions, and a brief you can both agree on.</p>
              <div className="cinema-actions">
                <Link className="cinema-button cinema-light" href="/app">Start a brief <span aria-hidden="true">→</span></Link>
                <a className="cinema-text-link" href="#rehearsal">Watch the rehearsal</a>
              </div>
            </div>
            <Briefcase />
          </div>
          <div className="cinema-wrap cinema-hero-controls">
            {motionOn && <span className="case-instruction">Scroll to unpack <b aria-hidden="true">↓</b></span>}
            <button type="button" className="flashlight-button" aria-pressed={lightOn} onClick={() => setLightOn(!lightOn)}>
              <span aria-hidden="true" /> Flashlight
            </button>
            <button type="button" className="flashlight-button" aria-pressed={motionOn}
              onClick={() => setMotionPreference(motionOn ? "off" : "on")}>
              <span aria-hidden="true" /> Motion
            </button>
          </div>
          </div>
        </section>
        <section id="rehearsal" className="cinema-rehearsal">

          <div className="cinema-wrap cinema-rehearsal-grid">
            <div>
              <p className="cinema-caption">Launch Rehearsal</p>
              <h2>One request.<br /><em>Two possible builds.</em></h2>
              <p>“Add booking” could be a link or an entire booking flow. See what each option needs before you quote the work.</p>
            </div>
            <GlassRehearsal moving={motionOn} />
          </div>
        </section>
        <WorkflowGallery moving={motionOn} />
        <section className="cinema-final">
          <div className="cinema-wrap">
            <h2>What did your client mean?</h2>
            <Link className="cinema-button cinema-light" href="/app">Open BriefReady</Link>
          </div>
        </section>
      </main>
      <footer className="cinema-wrap cinema-footer"><span>BriefReady</span><span>Built by Ujjval Dubey · Team Single Thread</span><Link href="/privacy">Privacy</Link></footer>
    </div>
  );
}
