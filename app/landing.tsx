"use client";

// The landing page: one story told by one persistent 3D scene behind the page, followed by a working demo,
// the rest of the workflow and the footer. Everything in the story is a function of the scroll position,
// so scrolling back rebuilds the earlier state. Without WebGL, or with reduced motion, the same story is a
// set of plain frames (landing-stills.tsx) and the case is drawn flat.
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties, MouseEvent as ReactMouseEvent } from "react";
import Lenis from "lenis";
import type { CaseScene } from "./case-scene";
import CaseSketch from "./case-sketch";
import Demo from "./landing-demo";
import Features from "./landing-features";
import { chapters, hero } from "./landing-copy";
import { Still } from "./landing-stills";
import { video as walkthrough } from "./walkthrough/chapters";

type Mode = "static" | "cinema";
type Tone = "dark" | "light";

const motionKey = "briefready:motion";
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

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

/** How visible a chapter's caption is at story progress p: it comes in, holds, and leaves before the next. */
function captionOpacity(p: number, from: number, to: number, last: boolean) {
  const width = to - from;
  const enter = clamp01((p - (from + width * 0.06)) / (width * 0.16));
  const leave = last ? 1 : 1 - clamp01((p - (to - width * 0.24)) / (width * 0.16));
  return Math.min(enter, leave);
}

/** The ivory stretch of the story, where text turns dark. Matches envTrack in case-scene.ts. */
const lightStory = (p: number) => p > 0.595 && p < 0.9075;

export default function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const story = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<CaseScene | null>(null);
  const lenis = useRef<Lenis | null>(null);
  const progress = useRef(0);

  const [mode, setMode] = useState<Mode>("static");
  const [motion, setMotion] = useState<boolean | null>(null);
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [navTone, setNavTone] = useState<Tone>("dark");
  const [navSolid, setNavSolid] = useState(false);

  const cinema = mode === "cinema";

  // Motion follows the system setting unless the visitor chose otherwise in the footer. The page is
  // rendered as plain frames first, so it reads the same before any script runs.
  useEffect(() => {
    setSignedIn(hasThreadsSession());
    const system = matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      let stored: string | null = null;
      try {
        stored = localStorage.getItem(motionKey);
      } catch {
        stored = null;
      }
      const on = stored ? stored === "on" : !system.matches;
      setMotion(on);
      setMode(on && supportsWebGL() ? "cinema" : "static");
    };
    apply();
    system.addEventListener("change", apply);
    return () => system.removeEventListener("change", apply);
  }, []);

  // The 3D scene, loaded once the page knows it can play it.
  useEffect(() => {
    const element = canvas.current;
    if (!cinema || !element) return;
    let alive = true;
    import("./case-scene")
      .then(({ createCaseScene }) => createCaseScene(element, {
        compact: matchMedia("(max-width: 820px)").matches || Math.min(screen.width, screen.height) < 600,
        still: false,
        progress: progress.current,
      }))
      .then((created) => {
        if (!alive) {
          created.destroy();
          return;
        }
        scene.current = created;
        setReady(true);
      })
      .catch(() => {
        // A context that fails to start falls back to the drawn story.
        if (alive) setMode("static");
      });
    return () => {
      alive = false;
      scene.current?.destroy();
      scene.current = null;
      setReady(false);
    };
  }, [cinema]);

  // Scroll: smooth scrolling, the story's progress, the captions, the chapter rail and the nav's tone.
  useEffect(() => {
    const scope = root.current;
    const storyElement = story.current;
    if (!scope || !storyElement) return;
    const caps = Array.from(scope.querySelectorAll<HTMLElement>(".chapter .cap"));
    const heroCap = scope.querySelector<HTMLElement>(".hero-cap");
    const rail = scope.querySelector<HTMLElement>(".rail");
    const railItems = Array.from(scope.querySelectorAll<HTMLElement>(".rail a"));
    const toned = Array.from(scope.querySelectorAll<HTMLElement>("[data-section-tone]"));
    const metrics = { top: 0, length: 1, stageEnd: 0 };
    let running = true;
    let tone: Tone = "dark";
    let solid = false;
    let scrim = "";

    const measure = () => {
      const rect = storyElement.getBoundingClientRect();
      metrics.top = rect.top + window.scrollY;
      metrics.length = Math.max(1, storyElement.offsetHeight - window.innerHeight);
      const demo = document.getElementById("workflow");
      metrics.stageEnd = demo ? demo.getBoundingClientRect().bottom + window.scrollY : Infinity;
    };

    const sectionTone = (y: number): Tone => {
      const line = y + 32;
      for (const element of toned) {
        const top = element.getBoundingClientRect().top + y;
        if (line >= top && line < top + element.offsetHeight) return element.dataset.sectionTone as Tone;
      }
      return "dark";
    };

    const update = (y: number) => {
      const nextSolid = y > 24;
      if (nextSolid !== solid) {
        solid = nextSolid;
        setNavSolid(solid);
      }
      if (!cinema) {
        const next = sectionTone(y);
        if (next !== tone) {
          tone = next;
          setNavTone(tone);
        }
        return;
      }
      const p = clamp01((y - metrics.top) / metrics.length);
      const after = Math.max(0, (y - metrics.top - metrics.length) / window.innerHeight);
      progress.current = p;
      scene.current?.setProgress(p);

      const heroOpacity = 1 - clamp01((p - 0.06) / 0.06);
      if (heroCap) {
        heroCap.style.opacity = String(heroOpacity);
        heroCap.style.transform = "translate3d(0," + ((1 - heroOpacity) * -24).toFixed(1) + "px,0)";
        heroCap.style.visibility = heroOpacity > 0.01 ? "visible" : "hidden";
      }
      chapters.forEach((chapter, index) => {
        const cap = caps[index];
        if (!cap) return;
        const last = index === chapters.length - 1;
        const opacity = captionOpacity(p, chapter.range[0], chapter.range[1], last) * (last ? 1 - clamp01(after / 0.35) : 1);
        cap.style.opacity = opacity.toFixed(3);
        cap.style.transform = "translate3d(0," + ((1 - opacity) * 22).toFixed(1) + "px,0)";
        cap.style.visibility = opacity > 0.01 ? "visible" : "hidden";
      });
      if (rail) {
        const shown = p > 0.12 && after < 0.25;
        rail.dataset.shown = String(shown);
        rail.style.setProperty("--p", clamp01((p - 0.15) / 0.85).toFixed(4));
        const active = chapters.findIndex((chapter) => p >= chapter.range[0] && p < chapter.range[1]);
        railItems.forEach((item, index) => {
          item.dataset.active = String(index === (active < 0 && p >= 1 ? chapters.length - 1 : active));
        });
      }
      const light = after <= 0.05 && lightStory(p);
      const nextScrim = light ? "light" : "dark";
      if (nextScrim !== scrim) {
        scrim = nextScrim;
        scope.dataset.stageTone = scrim;
      }
      const next = y < metrics.top + metrics.length + window.innerHeight * 0.5 ? (light ? "light" : "dark") : sectionTone(y);
      if (next !== tone) {
        tone = next;
        setNavTone(tone);
      }
      const shouldRun = y < metrics.stageEnd;
      if (shouldRun !== running) {
        running = shouldRun;
        scene.current?.setRunning(running);
      }
    };

    let smooth: Lenis | null = null;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        update(window.scrollY);
      });
    };
    if (cinema) {
      smooth = new Lenis({ duration: 1.1, anchors: false });
      lenis.current = smooth;
      smooth.on("scroll", (instance: Lenis) => update(instance.scroll));
      const loop = (time: number) => {
        smooth?.raf(time);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    } else window.addEventListener("scroll", onScroll, { passive: true });

    const onResize = () => {
      measure();
      update(window.scrollY);
    };
    const sizer = new ResizeObserver(onResize);
    sizer.observe(document.body);
    measure();
    update(window.scrollY);

    // A link to a chapter or a section lands there at once, rebuilding the scene for that point.
    if (window.location.hash.length > 1) {
      const target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      if (target) {
        requestAnimationFrame(() => {
          measure();
          const top = target.getBoundingClientRect().top + window.scrollY;
          if (smooth) smooth.scrollTo(top, { immediate: true, force: true });
          else window.scrollTo(0, top);
          update(top);
        });
      }
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      sizer.disconnect();
      smooth?.destroy();
      lenis.current = null;
      // Hand the captions back to the stylesheet.
      [heroCap, ...caps].forEach((element) => element?.removeAttribute("style"));
      delete scope.dataset.stageTone;
    };
  }, [cinema]);

  // The pointer tilts the scene a little.
  useEffect(() => {
    if (!cinema || !matchMedia("(pointer: fine)").matches) return;
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      scene.current?.setPointer((event.clientX / window.innerWidth) * 2 - 1, 1 - (event.clientY / window.innerHeight) * 2);
    };
    const leave = () => scene.current?.releasePointer();
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, [cinema]);

  /** In-page links jump straight to their target and move focus there; the rail glides between chapters. */
  function jump(event: ReactMouseEvent<HTMLAnchorElement>, glide = false) {
    const href = event.currentTarget.getAttribute("href") ?? "";
    if (!href.startsWith("#")) return;
    const target = document.getElementById(href.slice(1));
    if (!target) return;
    event.preventDefault();
    const top = target.getBoundingClientRect().top + window.scrollY;
    const distance = Math.abs(top - window.scrollY) / window.innerHeight;
    if (lenis.current) lenis.current.scrollTo(top, glide && distance < 2.6 ? { duration: 0.6 + distance * 0.35 } : { immediate: true, force: true });
    else window.scrollTo({ top, behavior: "auto" });
    history.pushState(null, "", href);
    const focusTarget = target.closest<HTMLElement>("[tabindex]") ?? target;
    focusTarget.focus({ preventScroll: true });
  }

  function chooseMotion(on: boolean) {
    try {
      localStorage.setItem(motionKey, on ? "on" : "off");
      window.location.reload();
    } catch {
      setMotion(on);
      setMode(on && supportsWebGL() ? "cinema" : "static");
    }
  }

  async function ingest(text: string, from: DOMRect | null) {
    await scene.current?.ingest(text, from);
  }

  return (
    <div className="landing" ref={root} data-mode={mode} data-ready={ready}>
      <a className="skip" href="#workflow" onClick={(event) => jump(event)}>Skip to the demo</a>

      <header className="nav" data-tone={navTone} data-solid={navSolid}>
        <div className="lp-wrap nav-inner">
          <Link className="brand" href="/" aria-label="BriefReady home">
            <Image src="/briefready.svg" alt="" width={28} height={28} />
            <span>BriefReady</span>
          </Link>
          <nav className="nav-links" aria-label="Site">
            <a className="nav-link nav-wide" href="#workflow" onClick={(event) => jump(event)}>Workflow</a>
            <a className="nav-link nav-wide" href="#features" onClick={(event) => jump(event)}>Features</a>
            <Link className="nav-link nav-wide" href="/walkthrough">Walkthrough</Link>
            <Link className="nav-link" href="/threads">{signedIn ? "Your threads" : "Sign in"}</Link>
            <Link className="btn btn-small btn-nav" href="/app">Open studio</Link>
          </nav>
        </div>
      </header>

      {cinema && (
        <div className="stage" aria-hidden="true">
          <canvas ref={canvas} className="stage-canvas" />
          <div className="stage-scrim" />
        </div>
      )}

      <main id="main">
        <div className="story" ref={story} aria-label="How BriefReady works">
          <section className="chapter chapter-hero" data-section-tone="dark" aria-labelledby="hero-title" style={{ "--span": 0.15 } as CSSProperties}>
            <span className="anchor" id="top" />
            <div className="hero-art" aria-hidden="true"><CaseSketch glow /></div>
            <div className="hero-cap">
              <h1 id="hero-title">{hero.title}</h1>
              <p className="hero-text">{hero.text}</p>
              <div className="hero-actions">
                <Link className="btn btn-copper" href="/app">Start a brief</Link>
                <a className="btn btn-line" href="#workflow" onClick={(event) => jump(event)}>Experience the workflow</a>
              </div>
              <Link className="hero-watch" href="/walkthrough">
                <span className="hero-watch-icon" aria-hidden="true">
                  <svg viewBox="0 0 16 16" width="14" height="14"><path d="M5 2.8v10.4L13.2 8z" fill="currentColor" /></svg>
                </span>
                <span>Watch the walkthrough</span>
                <small>{walkthrough.minutes} min, narrated</small>
              </Link>
            </div>
            {cinema && <p className="hero-hint" aria-hidden="true">Scroll to open the case</p>}
          </section>

          {chapters.map((chapter, index) => (
            <section
              key={chapter.id}
              className="chapter"
              data-tone={chapter.tone}
              data-section-tone={chapter.tone === "light" ? "light" : "dark"}
              data-last={index === chapters.length - 1}
              aria-labelledby={chapter.id + "-title"}
              style={{ "--span": chapter.range[1] - chapter.range[0] } as CSSProperties}
            >
              <span className="anchor" id={chapter.id} />
              <div className="cap">
                <p className="cap-step"><span>{index + 1}</span> of {chapters.length}</p>
                <h2 id={chapter.id + "-title"}>{chapter.title}</h2>
                <p>{chapter.text}</p>
              </div>
              <div className="still-wrap"><Still id={chapter.id} /></div>
            </section>
          ))}
        </div>

        <nav className="rail" aria-label="Story chapters" data-shown="false">
          <ol>
            {chapters.map((chapter) => (
              <li key={chapter.id}><a href={"#" + chapter.id} onClick={(event) => jump(event, true)}>{chapter.name}</a></li>
            ))}
          </ol>
          <i className="rail-bar" aria-hidden="true" />
        </nav>

        <section className="demo" id="workflow" tabIndex={-1} data-section-tone="dark" aria-labelledby="workflow-title">
          <Demo cinema={cinema && ready} motion={motion === true} ingest={ingest} />
        </section>

        <section className="feats" id="features" tabIndex={-1} data-section-tone="light" aria-labelledby="features-title">
          <Features />
        </section>

        <section className="close" data-section-tone="dark" aria-labelledby="close-title">
          <div className="lp-wrap close-inner">
            <h2 id="close-title">Start with the message you already have.</h2>
            <div className="close-actions">
              <Link className="btn btn-copper" href="/app">Start a brief</Link>
              <Link className="btn btn-line" href="/app?example=booking">Open the booking example</Link>
            </div>
            <p className="close-note">Drafting needs no account, and drafts stay in your browser tab. Shared Threads use Google sign-in.</p>
          </div>
          <footer className="footer">
            <div className="lp-wrap footer-grid">
              <p className="footer-note">From a messy message to a project you both agree on.</p>
              <nav aria-label="Product">
                <h3>Product</h3>
                <Link href="/app">Draft Studio</Link>
                <Link href="/app?example=booking">Launch Rehearsal example</Link>
                <Link href="/threads">Shared Threads</Link>
                <Link href="/walkthrough">Walkthrough video</Link>
              </nav>
              <nav aria-label="Project">
                <h3>Project</h3>
                <a href="https://github.com/UjjvxL/briefready" target="_blank" rel="noopener noreferrer">Source on GitHub</a>
                <Link href="/privacy">Privacy</Link>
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
    </div>
  );
}
