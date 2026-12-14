"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

import { features, phrases, steps } from "./landing-copy";
import type { FeatureKey } from "./landing-copy";
import { Chars, Cursor, FeaturePreview, Roll, useMagnetic } from "./landing-fx";
import { ApproveFrame, BriefFrame, CheckFrame } from "./landing-steps";
import type { PhoneScene } from "./phone-scene";
import { yarn } from "./thread-math";
import type { ThreadScene } from "./thread-scene";

type Tone = "dark" | "light" | "copper";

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

/** The wound ball drawn flat, for browsers without WebGL. */
function YarnSketch() {
  const path = useMemo(() => {
    const count = 1600;
    const points = yarn(count, 19);
    let d = "";
    for (let i = 0; i < count; i += 1) {
      d += (i ? "L" : "M") + (50 + points[i * 3] * 40).toFixed(2) + " " + (50 - points[i * 3 + 1] * 40).toFixed(2);
    }
    return d;
  }, []);
  return <svg viewBox="0 0 100 100" aria-hidden="true"><path d={path} /></svg>;
}

/** Words that light up one by one as the manifesto scrolls past. */
function Words({ text }: { text: string }) {
  return <>{text.split(" ").map((word, index) => <span className="mw" key={index}>{word} </span>)}</>;
}

export default function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLElement>(null);
  const heroCanvas = useRef<HTMLCanvasElement>(null);
  const how = useRef<HTMLElement>(null);
  const phoneCanvas = useRef<HTMLCanvasElement>(null);
  const counter = useRef<HTMLSpanElement>(null);
  const howBar = useRef<HTMLElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const orb = useRef<HTMLAnchorElement>(null);
  const thread = useRef<ThreadScene | null>(null);
  const phone = useRef<PhoneScene | null>(null);
  const heroProgress = useRef(0);
  const howProgress = useRef(0);
  const revealed = useRef(false);

  const [signedIn, setSignedIn] = useState(false);
  const [motion, setMotion] = useState<boolean | null>(null);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [phoneState, setPhoneState] = useState<"idle" | "live" | "failed">("idle");
  const [wound, setWound] = useState(false);
  const [intro, setIntro] = useState<"pending" | "done">("pending");
  const [active, setActive] = useState(0);
  const [tone, setTone] = useState<Tone>("dark");
  const [navTone, setNavTone] = useState<Tone>("dark");
  const [navHidden, setNavHidden] = useState(false);
  const [navSolid, setNavSolid] = useState(false);
  const [shown, setShown] = useState<FeatureKey | null>(null);
  const [hovering, setHovering] = useState(false);

  const howStatic = motion !== true || webgl === false || phoneState === "failed";
  useMagnetic(orb, motion === true);

  // Motion follows the system setting unless the visitor chose otherwise in the footer.
  useEffect(() => {
    setSignedIn(hasThreadsSession());
    setWebgl(supportsWebGL());
    const system = matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      let stored: string | null = null;
      try {
        stored = localStorage.getItem(motionKey);
      } catch {
        stored = null;
      }
      setMotion(stored ? stored === "on" : !system.matches);
    };
    apply();
    system.addEventListener("change", apply);
    return () => system.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    if (motion === false) setIntro("done");
  }, [motion]);

  // The hero scene. With motion it winds the thread while the page loads; without, it draws the ball once.
  useEffect(() => {
    const element = heroCanvas.current;
    if (motion === null || webgl !== true || !element) return;
    let alive = true;
    // The page never waits long for the scene: the words come in after a few seconds whatever happens.
    let fallback = motion ? window.setTimeout(() => setWound(true), 3400) : 0;
    import("./thread-scene")
      .then(({ createThreadScene }) => createThreadScene(element, {
        compact: matchMedia("(max-width: 900px)").matches,
        still: !motion,
        progress: heroProgress.current,
        onWind: (value) => {
          if (counter.current) counter.current.textContent = String(Math.round(value * 100)).padStart(2, "0");
          hero.current?.style.setProperty("--wind", value.toFixed(3));
        },
        onWound: () => setWound(true),
      }))
      .then((created) => {
        if (!alive) {
          created.destroy();
          return;
        }
        thread.current = created;
        // Once the scene is up, give the thread its full wind before the fallback.
        if (motion) {
          window.clearTimeout(fallback);
          fallback = window.setTimeout(() => setWound(true), 3000);
        }
      })
      .catch(() => {
        if (!alive) return;
        setWebgl(false);
        setWound(true);
      });
    return () => {
      alive = false;
      window.clearTimeout(fallback);
      thread.current?.destroy();
      thread.current = null;
    };
  }, [motion, webgl]);

  useEffect(() => {
    if (motion !== true || webgl !== false) return;
    const timer = window.setTimeout(() => setWound(true), 300);
    return () => window.clearTimeout(timer);
  }, [motion, webgl]);

  // Once the thread is wound, the headline rises letter by letter.
  useEffect(() => {
    const scope = root.current;
    if (motion !== true || !wound || revealed.current || !scope) return;
    revealed.current = true;
    gsap.timeline({ onComplete: () => setIntro("done") })
      .set(scope.querySelector(".hero-title"), { autoAlpha: 1 })
      .fromTo(scope.querySelectorAll(".hero-title .ch"), { yPercent: 118, rotate: 7, y: 0 }, { yPercent: 0, rotate: 0, duration: 1.3, ease: "expo.out", stagger: 0.024 }, 0)
      .fromTo(scope.querySelectorAll(".hero [data-rise]"), { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 1, ease: "power3.out", stagger: 0.08 }, 0.5)
      .fromTo(scope.querySelector(".nav"), { autoAlpha: 0, y: -16 }, { autoAlpha: 1, y: 0, duration: 0.9, ease: "power3.out" }, 0.3);
  }, [motion, wound]);

  // The phone, created as its section comes near.
  useEffect(() => {
    const element = phoneCanvas.current;
    const section = how.current;
    if (motion !== true || webgl !== true || !element || !section) return;
    let alive = true;
    let begun = false;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || begun) return;
      begun = true;
      observer.disconnect();
      import("./phone-scene")
        .then(({ createPhoneScene }) => createPhoneScene(element, { compact: matchMedia("(max-width: 900px)").matches, progress: howProgress.current }))
        .then((created) => {
          if (!alive) {
            created.destroy();
            return;
          }
          phone.current = created;
          setPhoneState("live");
        })
        .catch(() => {
          if (alive) setPhoneState("failed");
        });
    }, { rootMargin: "120% 0px" });
    observer.observe(section);
    return () => {
      alive = false;
      observer.disconnect();
      phone.current?.destroy();
      phone.current = null;
    };
  }, [motion, webgl]);

  // Smooth scrolling and everything tied to the scroll position.
  useEffect(() => {
    const scope = root.current;
    if (motion !== true || !scope) return;
    gsap.registerPlugin(ScrollTrigger);
    const lenis = new Lenis({ duration: 1.15, anchors: true });
    let velocity = 0;
    lenis.on("scroll", ScrollTrigger.update);
    lenis.on("scroll", (instance: Lenis) => {
      velocity = instance.velocity;
      setNavHidden(instance.scroll > 240 && instance.direction === 1);
      setNavSolid(instance.scroll > 30);
    });
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const context = gsap.context(() => {
      ScrollTrigger.create({
        trigger: ".hero",
        start: "top top",
        end: "bottom bottom",
        onUpdate: (self) => {
          heroProgress.current = self.progress;
          thread.current?.setProgress(self.progress);
        },
      });
      gsap.timeline({ scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom bottom", scrub: 0.8 } })
        .fromTo(".hero-row-1", { xPercent: 0 }, { xPercent: -3, ease: "none", duration: 1 }, 0)
        .fromTo(".hero-row-2", { xPercent: 0 }, { xPercent: 3, ease: "none", duration: 1 }, 0)
        .fromTo(".hero-foot", { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: -28, ease: "none", duration: 0.26 }, 0.04)
        .fromTo(".hero-caption", { autoAlpha: 0, y: 26 }, { autoAlpha: 1, y: 0, ease: "none", duration: 0.16 }, 0.76);

      gsap.fromTo(".mw", { opacity: 0.14 }, {
        opacity: 1, ease: "none", stagger: 0.06,
        scrollTrigger: { trigger: ".manifesto", start: "top 70%", end: "bottom 64%", scrub: 0.5 },
      });

      ScrollTrigger.create({
        trigger: ".how",
        start: "top top",
        end: "bottom bottom",
        onUpdate: (self) => {
          howProgress.current = self.progress;
          phone.current?.setProgress(self.progress);
          setActive(self.progress < 0.33 ? 0 : self.progress < 0.69 ? 1 : 2);
          howBar.current?.style.setProperty("--p", self.progress.toFixed(4));
        },
      });

      gsap.utils.toArray<HTMLElement>(".sec").forEach((section) => {
        const value = (section.dataset.tone ?? "dark") as Tone;
        ScrollTrigger.create({ trigger: section, start: "top 55%", end: "bottom 55%", onToggle: (self) => self.isActive && setTone(value) });
        ScrollTrigger.create({ trigger: section, start: "top 40px", end: "bottom 40px", onToggle: (self) => self.isActive && setNavTone(value) });
      });

      gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((heading) => {
        gsap.fromTo(heading.querySelectorAll(".ch"), { yPercent: 118 }, {
          yPercent: 0, duration: 1.2, ease: "expo.out", stagger: 0.014,
          scrollTrigger: { trigger: heading, start: "top 86%", once: true },
        });
      });

      // The marquee drifts on its own and speeds up with the scroll.
      const rows = gsap.utils.toArray<HTMLElement>(".marquee-row");
      const offsets = rows.map(() => 0);
      let running = false;
      ScrollTrigger.create({ trigger: ".marquee", start: "top bottom", end: "bottom top", onToggle: (self) => { running = self.isActive; } });
      const drift = (_time: number, delta: number) => {
        if (!running) return;
        const boost = 1 + Math.min(8, Math.abs(velocity) * 0.3);
        rows.forEach((row, index) => {
          const half = row.scrollWidth / 2;
          if (!half) return;
          const direction = index % 2 ? -1 : 1;
          offsets[index] = (((offsets[index] + direction * 48 * boost * (delta / 1000)) % half) + half) % half;
          row.style.transform = "translate3d(" + (-offsets[index]).toFixed(2) + "px, 0, 0)";
        });
      };
      gsap.ticker.add(drift);
      return () => gsap.ticker.remove(drift);
    }, scope);

    document.fonts?.ready.then(() => ScrollTrigger.refresh());
    return () => {
      context.revert();
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, [motion]);

  useEffect(() => {
    if (motion === true) ScrollTrigger.refresh();
  }, [motion, howStatic]);

  // The feature preview trails the pointer.
  useEffect(() => {
    const element = preview.current;
    if (motion !== true || !element || !matchMedia("(pointer: fine)").matches) return;
    const xTo = gsap.quickTo(element, "x", { duration: 0.55, ease: "power3" });
    const yTo = gsap.quickTo(element, "y", { duration: 0.55, ease: "power3" });
    const move = (event: PointerEvent) => {
      xTo(event.clientX);
      yTo(event.clientY);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, [motion]);

  function aim(event: ReactPointerEvent<HTMLElement>, target: ThreadScene | PhoneScene | null) {
    if (event.pointerType !== "mouse" || !target) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    target.setPointer(((event.clientX - bounds.left) / bounds.width) * 2 - 1, 1 - ((event.clientY - bounds.top) / bounds.height) * 2);
  }

  function chooseMotion(on: boolean) {
    try {
      localStorage.setItem(motionKey, on ? "on" : "off");
      window.location.reload();
    } catch {
      setMotion(on);
    }
  }

  return (
    <div
      className="landing"
      ref={root}
      data-motion={motion === null ? "pending" : String(motion)}
      data-intro={intro}
      data-wound={wound}
      data-tone={tone}
    >
      <a className="skip" href="#main">Skip to content</a>

      <header className="nav" data-tone={navTone} data-hidden={navHidden} data-solid={navSolid}>
        <div className="lp-wrap nav-inner">
          <Link className="brand" href="/" aria-label="BriefReady home">
            <Image src="/briefready.svg" alt="" width={28} height={28} />
            <span>Brief<span>Ready</span></span>
          </Link>
          <nav className="nav-links" aria-label="Site">
            <a className="nav-link nav-wide" href="#how"><Roll>How it works</Roll></a>
            <Link className="nav-link" href="/threads"><Roll>{signedIn ? "Your threads" : "Sign in"}</Roll></Link>
            <Link className="btn btn-small btn-line" href="/app"><Roll>Open studio</Roll></Link>
          </nav>
        </div>
      </header>

      <main id="main">
        <section className="sec hero" ref={hero} data-tone="dark" aria-labelledby="hero-title">
          <div
            className="hero-pin"
            onPointerMove={(event) => aim(event, thread.current)}
            onPointerLeave={() => thread.current?.releasePointer()}
          >
            {webgl === false ? (
              <div className="hero-sketch" aria-hidden="true"><YarnSketch /></div>
            ) : (
              <canvas
                key={String(motion)}
                ref={heroCanvas}
                className="hero-canvas"
                role="img"
                aria-label="A copper thread wound into a ball. As the page scrolls, it unwinds into one straight line."
              />
            )}
            <div className="hero-shade" aria-hidden="true" />
            <div className="lp-wrap hero-content">
              {/* Two lines on wide screens, four on a phone. */}
              <h1 className="hero-title" id="hero-title" aria-label="Agree on the work before you build it.">
                <span className="hero-row hero-row-1"><Chars text="Agree on" /> <Chars text="the work" /></span>
                <span className="hero-row hero-row-2"><Chars text="before you" /> <Chars text="build it." /></span>
              </h1>
              <div className="hero-foot">
                <p className="hero-sub" data-rise>
                  BriefReady turns a client’s message into a brief, gets every change approved on their phone, and checks each deliverable against what was agreed.
                </p>
                <div className="hero-actions" data-rise>
                  <Link className="btn btn-copper" href="/app"><Roll>Start a brief</Roll></Link>
                  <Link className="btn btn-line" href="/app?example=booking"><Roll>Try the booking example</Roll></Link>
                </div>
                <div className="hero-meta" aria-hidden="true">
                  {motion === true && <span className="hero-count"><span ref={counter}>00</span></span>}
                  <span className="hero-scroll" data-rise>Scroll<i /></span>
                </div>
              </div>
            </div>
            <p className="hero-caption lp-wrap" aria-hidden="true">One thread, from the first message to the last check.</p>
          </div>
        </section>

        <section className="sec manifesto" data-tone="dark" aria-label="Why BriefReady">
          <div className="lp-wrap">
            <p className="manifesto-text">
              <Words text="Clients don’t send specs. They send voice notes" />
              <span className="mw mpill mpill-voice" aria-hidden="true">{Array.from({ length: 9 }, (_, index) => <i key={index} />)}</span>
              <span className="sr-only">, </span>
              <Words text="screenshots" />
              <span className="mw mpill mpill-shot" aria-hidden="true"><i /><i /><i /></span>
              <Words text="and “one more thing”. BriefReady turns every message into a brief you both approve, and keeps it true until launch." />
            </p>
          </div>
        </section>

        <section className="sec how" id="how" ref={how} data-tone="dark" data-static={howStatic} aria-labelledby="how-title">
          {howStatic ? (
            <div className="lp-wrap how-static">
              <h2 id="how-title">One thread, three moments.</h2>
              <ol className="how-static-list">
                {steps.map((step, index) => (
                  <li key={step.title}>
                    <div className="how-static-copy">
                      <span className="how-num">0{index + 1}</span>
                      <h3>{step.title}</h3>
                      <p>{step.text}</p>
                    </div>
                    <div className="how-static-frame">
                      {index === 0 ? <BriefFrame /> : index === 1 ? <ApproveFrame /> : <CheckFrame animate={motion === true} />}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          ) : (
            <div className="how-pin">
              <div className="lp-wrap how-grid">
                <div className="how-copy">
                  <h2 id="how-title" aria-label="One thread, three moments." data-reveal>
                    <Chars className="how-line" text="One thread," />
                    <Chars className="how-line" text="three moments." />
                  </h2>
                  <ol className="how-steps">
                    {steps.map((step, index) => (
                      <li className="how-step" key={step.title} data-active={active === index}>
                        <span className="how-num">0{index + 1}</span>
                        <div>
                          <strong>{step.title}</strong>
                          <p>{step.text}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                  <i className="how-bar" ref={howBar} aria-hidden="true" />
                </div>
                <div
                  className="how-stage"
                  onPointerMove={(event) => aim(event, phone.current)}
                  onPointerLeave={() => phone.current?.releasePointer()}
                >
                  <div className="how-glow" aria-hidden="true" />
                  <canvas ref={phoneCanvas} className="phone-canvas" data-live={phoneState === "live"} aria-hidden="true" />
                </div>
              </div>
            </div>
          )}
        </section>

        <section className="sec marquee" data-tone="copper" aria-label="Things clients say">
          <ul className="sr-only">{phrases.map((phrase) => <li key={phrase}>{phrase}</li>)}</ul>
          {[0, 1].map((row) => {
            const line = row ? [...phrases.slice(6), ...phrases.slice(0, 6)] : phrases;
            return (
              <div className="marquee-row" key={row} aria-hidden="true">
                {[...line, ...line].map((phrase, index) => <span key={index}>{phrase}</span>)}
              </div>
            );
          })}
        </section>

        <section className="sec feats" data-tone="light" aria-labelledby="feats-title">
          <div className="lp-wrap">
            <h2 id="feats-title" aria-label="Made for how clients actually talk." data-reveal>
              <Chars text="Made for how clients actually talk." />
            </h2>
            <ul className="feat-list">
              {features.map((item) => (
                <li
                  className="feat"
                  key={item.key}
                  data-cursor="feature"
                  onPointerEnter={(event) => {
                    if (event.pointerType !== "mouse") return;
                    setShown(item.key);
                    setHovering(true);
                  }}
                  onPointerLeave={() => setHovering(false)}
                >
                  <strong>{item.key === "hindi" ? <>English and <span lang="hi">हिन्दी</span></> : item.title}</strong>
                  <span>{item.text}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="feat-preview" ref={preview} aria-hidden="true">
            <div className="feat-preview-card" data-show={hovering && shown !== null}>
              <FeaturePreview kind={shown} />
            </div>
          </div>
        </section>

        <section className="sec close" data-tone="dark" aria-labelledby="close-title">
          <div className="lp-wrap">
            <h2 id="close-title" aria-label="Start with the message you already have." data-reveal>
              <Chars text="Start with the message you already have." />
            </h2>
            <div className="close-row">
              <Link ref={orb} className="orb" href="/app" data-cursor="hide"><Roll>Start a brief</Roll></Link>
              <div className="close-side">
                <p>Paste it into the studio and send the brief from there. The booking example is a finished thread, if you want to see one first.</p>
                <Link className="text-link" href="/app?example=booking"><Roll>Try the booking example</Roll></Link>
              </div>
            </div>
          </div>
          <footer className="footer">
            <div className="lp-wrap footer-grid">
              <p className="footer-note">From a client’s message to work you both agreed on.</p>
              <nav aria-label="Product">
                <h3>Product</h3>
                <Link href="/app"><Roll>Draft studio</Roll></Link>
                <Link href="/app?example=booking"><Roll>Booking rehearsal</Roll></Link>
                <Link href="/threads"><Roll>Shared threads</Roll></Link>
              </nav>
              <nav aria-label="Project">
                <h3>Project</h3>
                <a href="https://github.com/UjjvxL/briefready" target="_blank" rel="noopener noreferrer"><Roll>Source on GitHub</Roll></a>
                <Link href="/privacy"><Roll>Privacy</Roll></Link>
              </nav>
            </div>
            <div className="lp-wrap footer-base">
              <span>Built by Ujjval Dubey, Team Single Thread</span>
              <span>CodeAstra India 2026</span>
              {motion !== null && (
                <button type="button" className="motion-toggle" aria-pressed={motion} onClick={() => chooseMotion(!motion)}>
                  {motion ? "Turn motion off" : "Turn motion on"}
                </button>
              )}
            </div>
            <p className="wordmark" aria-hidden="true">BriefReady</p>
          </footer>
        </section>
      </main>

      <div className="grain" aria-hidden="true" />
      <Cursor enabled={motion === true} />
    </div>
  );
}
