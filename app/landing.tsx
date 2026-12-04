"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties, PointerEvent } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { loadFog } from "./ambient-fog";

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

const steps = [
  ["01", "Find the gaps", "Paste a message. See what’s stated, what needs clarification, and what’s missing. Check every quote against the original."],
  ["02", "Rehearse the launch", "Try two interpretations. Compare what you’d build, what you’d need, and whether it’ll arrive in time."],
  ["03", "Review the reply", "See what the client’s answer changes, approve it, and copy the revised brief with a check someone can actually run."],
];

function AmbientFog() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const media = matchMedia("(min-width: 820px) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    let visible = false;
    let generation = 0;
    let effect: { destroy(): void } | undefined;
    const refresh = async () => {
      const request = ++generation;
      effect?.destroy();
      effect = undefined;
      if (!visible || !media.matches || document.hidden) return;
      if (!document.createElement("canvas").getContext("webgl")) return;
      try {
        const mount = await loadFog();
        if (request === generation) effect = mount(element);
      } catch { /* The CSS atmosphere is the baseline. */ }
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (visible === entry.isIntersecting) return;
      visible = entry.isIntersecting;
      void refresh();
    }, { threshold: 0.12 });
    observer.observe(element);
    media.addEventListener("change", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      generation += 1;
      observer.disconnect();
      media.removeEventListener("change", refresh);
      document.removeEventListener("visibilitychange", refresh);
      effect?.destroy();
    };
  }, []);
  return <div className="cinema-fog" ref={host} aria-hidden="true" />;
}

function GlassRehearsal() {
  const [split, setSplit] = useState(false);
  return <div className="glass-lab">
    <div className="glass-stage" data-split={split}>
      <div className="glass-shards" aria-hidden="true">
        {shards.map(([clip, x, y, rotation], index) => <i key={clip} style={{
          "--shape": "polygon(" + clip + ")", "--dx": x + "px", "--dy": y + "px",
          "--spin": rotation + "deg", "--delay": index * 18 + "ms",
        } as CSSProperties} />)}
      </div>
      {!split && <div className="glass-message">
        <span className="cinema-caption">Client request</span>
        <blockquote>“We need online booking by December 11.”</blockquote>
      </div>}
      {split && <div className="glass-options" role="status">
        <div><span className="cinema-caption">Existing booking page</span><strong>3 days late</strong>
          <p>The approved link arrives Dec 14.</p></div>
        <div><span className="cinema-caption">Booking on the new site</span><strong>Date still open</strong>
          <p>Someone needs to set up availability and confirmations.</p></div>
      </div>}
    </div>
    <div className="cinema-actions">
      <button type="button" className="cinema-button cinema-light" aria-pressed={split}
        onClick={() => setSplit(!split)}>{split ? "Reset the request" : "Reveal the two builds"}</button>
      <Link className="cinema-button cinema-ghost" href="/app?example=booking">Try the full rehearsal</Link>
    </div>
  </div>;
}

export default function Landing() {
  const scene = useRef<HTMLDivElement>(null);
  const [lightOn, setLightOn] = useState(true);

  useEffect(() => {
    if (!scene.current) return;
    gsap.registerPlugin(ScrollTrigger);
    const motions = gsap.matchMedia();
    motions.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.from("[data-hero-line]", { yPercent: 63, opacity: 0.45, duration: 0.78, stagger: 0.11, ease: "power3.out", clearProps: "all" });
      gsap.fromTo(".cinema-silk-art", { scale: 1.025 }, {
        scale: 1.13, yPercent: 9, ease: "none", scrollTrigger: { trigger: ".cinema-hero", start: "top top", end: "bottom top", scrub: true },
      });
      gsap.fromTo(".pour-stream", { scaleY: 0.045 }, {
        scaleY: 1, ease: "none", scrollTrigger: { trigger: ".pour-workflow", start: "top 77%", end: "bottom 65%", scrub: true },
      });
      gsap.fromTo(".pour-wave", { clipPath: "inset(0 0 100% 0 round 20%)" }, {
        clipPath: "inset(0 0 0% 0 round 20%)", ease: "none",
        scrollTrigger: { trigger: ".cinema-workflow", start: "top 92%", end: "bottom 59%", scrub: true },
      });
      for (const step of gsap.utils.toArray<HTMLElement>("[data-pour-step]")) {
        gsap.from(step, { y: 24, duration: 0.9, ease: "power3.out", scrollTrigger: { trigger: step, start: "top 85%", once: true } });
      }
    }, scene.current);
    motions.add("(pointer: fine) and (prefers-reduced-motion: no-preference)", () => {
      const lenis = new Lenis({ duration: 0.95, anchors: true, stopInertiaOnNavigate: true });
      const tick = (seconds: number) => lenis.raf(seconds * 1000);
      gsap.ticker.add(tick);
      lenis.on("scroll", ScrollTrigger.update);
      return () => {
        gsap.ticker.remove(tick);
        lenis.destroy();
      };
    }, scene.current);
    return () => motions.revert();
  }, []);

  function handleLight(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== "mouse") return;
    const hero = event.currentTarget;
    const bounds = hero.getBoundingClientRect();
    hero.style.setProperty("--beam-x", ((event.clientX - bounds.left) / bounds.width) * 100 + "%");
    hero.style.setProperty("--beam-y", ((event.clientY - bounds.top) / bounds.height) * 100 + "%");
  }

  function bendPage(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") return;
    const target = event.currentTarget;
    const bounds = target.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    target.style.setProperty("--bend-x", (y * -14) + "deg");
    target.style.setProperty("--bend-y", (x * 20) + "deg");
    target.style.setProperty("--corner", (15 + Math.max(0, x + y) * 15) + "%");
  }

  function releasePage(event: PointerEvent<HTMLDivElement>) {
    for (const name of ["--bend-x", "--bend-y", "--corner"]) event.currentTarget.style.removeProperty(name);
  }

  return (
    <div className="cinema" ref={scene}>
      <a className="cinema-skip" href="#main-content">Skip to content</a>
      <header className="cinema-nav">
        <div className="cinema-wrap cinema-nav-inner">
          <Link className="cinema-brand" href="/" aria-label="BriefReady home">
            <Image src="/briefready.svg" alt="" width={36} height={36} /><span>Brief<span>Ready</span></span>
          </Link>
          <nav aria-label="Main navigation">
            <a href="#rehearsal">Rehearsal</a>
            <a href="#workflow">Workflow</a>
          </nav>
          <Link className="cinema-button cinema-nav-cta" href="/app">Open workspace</Link>
        </div>
      </header>
      <main id="main-content">
        <section className="cinema-hero" data-flashlight={lightOn} onPointerMove={handleLight}>
          <Image className="cinema-silk-art" src="/briefready-silk.webp" alt="" fill preload sizes="100vw" />
          <div className="cinema-hero-wash" aria-hidden="true" />
          <div className="cinema-beam" aria-hidden="true" />
          <div className="cinema-wrap cinema-hero-grid">
            <div className="cinema-hero-content">
              <p className="cinema-caption">The brief workspace for client projects</p>
              <h1>
                <span className="cinema-headline-line"><span data-hero-line>Looks clear.</span></span>
                <span className="cinema-headline-line"><em data-hero-line>Until you build it.</em></span>
              </h1>
              <p>Turn a client message into a brief you can verify. Rehearse the decision that could change what gets built.</p>
              <div className="cinema-actions">
                <Link className="cinema-button cinema-light" href="/app">Build a brief</Link>
                <a className="cinema-button cinema-ghost" href="#rehearsal">Explore the rehearsal</a>
              </div>
              <small>No sign-up. Try it with your own request.</small>
            </div>
            <div className="silk-specimen" onPointerMove={bendPage} onPointerLeave={releasePage}>
              <div className="silk-sheet" aria-label="Example client brief">
                <div className="cinema-sheet-top"><Image src="/briefready.svg" width={26} height={26} alt="" /><span>Booking launch</span><span>Brief</span></div>
                <p>What should <em>Book now</em> do?</p>
                <div className="cinema-sheet-item"><span>Confirmed</span><strong>Booking live on Dec 11</strong></div>
                <div className="cinema-sheet-item"><span>Open choice</span><strong>External link or on-site booking?</strong></div>
                <div className="cinema-sheet-item"><span>Blocked</span><strong>Approved link expected Dec 14</strong></div>
              </div>
            </div>
          </div>
          <div className="cinema-wrap cinema-hero-controls">
            <button type="button" className="flashlight-button" aria-pressed={lightOn} onClick={() => setLightOn(!lightOn)}>
              <span aria-hidden="true" /> Flashlight {lightOn ? "on" : "off"}
            </button>
          </div>
        </section>
        <section id="rehearsal" className="cinema-rehearsal">
          <AmbientFog />
          <div className="cinema-wrap cinema-rehearsal-grid">
            <div>
              <p className="cinema-caption">Launch Rehearsal</p>
              <h2>One request.<br /><em>Two possible builds.</em></h2>
              <p>“Add booking” could be a link or an entire booking flow. See what each option needs before you quote the work.</p>
            </div>
            <GlassRehearsal />
          </div>
        </section>
        <section id="workflow" className="cinema-workflow">
          <div className="pour-field" aria-hidden="true"><div className="pour-wave" /></div>
          <div className="cinema-wrap cinema-workflow-grid">
            <div className="cinema-workflow-intro">
              <p className="cinema-caption">From message to handoff</p>
              <h2>Get the brief<br /><em>ready to build.</em></h2>
            </div>
            <div className="pour-workflow">
              <div className="pour-track" aria-hidden="true"><div className="pour-stream" /></div>
              {steps.map(([number, title, detail]) => <div className="pour-step" key={title} data-pour-step>
                <span className="pour-index" aria-hidden="true">{number}</span><div><h3>{title}</h3><p>{detail}</p></div>
              </div>)}
            </div>
          </div>
        </section>
        <section className="cinema-final">
          <div className="cinema-wrap">
            <h2>What did your client mean?</h2>
            <Link className="cinema-button cinema-light" href="/app">Open BriefReady</Link>
          </div>
        </section>
      </main>
      <footer className="cinema-wrap cinema-footer"><span>BriefReady</span><span>Built by Ujjval Dubey · Team Single Thread</span></footer>
    </div>
  );
}
