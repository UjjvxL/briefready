import { useEffect, useRef, useState } from "react";

const frames = [
  { title: "Find the commitment.", source: "“We need online booking by December 11.”", label: "Confirmed", tone: "ok", step: "Brief", result: "Booking live by Dec 11" },
  { title: "Test the assumption.", source: "“The approved link arrives December 14.”", label: "3 days late", tone: "risk", step: "Rehearsal", result: "External booking lands after launch" },
  { title: "Close the loop.", source: "“We can send the approved link on December 10.”", label: "Date fits", tone: "ok", step: "Handoff", result: "Check stays pending: test the link on mobile" },
];

export default function WorkflowGallery({ moving }: { moving: boolean }) {
  const outer = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  useEffect(() => {
    const el = outer.current, rail = track.current;
    if (!el || !rail) return;
    function sync() {
      if (!el || !rail) return;
      if (moving && innerWidth >= 820) {
        const range = el.offsetHeight - innerHeight;
        const progress = Math.min(1, Math.max(0, -el.getBoundingClientRect().top / Math.max(1, range)));
        rail.scrollLeft = progress * (rail.scrollWidth - rail.clientWidth);
      }
      setActive(Math.round(rail.scrollLeft / Math.max(1, rail.clientWidth)));
    }
    sync();
    window.addEventListener("scroll", sync, { passive: true }); window.addEventListener("resize", sync);
    rail.addEventListener("scroll", syncIndex, { passive: true });
    function syncIndex() { if (!rail || !el) return;
      const ratio = rail.scrollLeft / Math.max(1, rail.scrollWidth - rail.clientWidth);
      el.style.setProperty("--fill", String(.06 + .94 * ratio));
      setActive(Math.round(rail.scrollLeft / Math.max(1, rail.clientWidth))); }
    return () => { window.removeEventListener("scroll", sync); window.removeEventListener("resize", sync); rail.removeEventListener("scroll",syncIndex); };
  }, [moving]);
  function select(index: number) {
    const el = outer.current, rail = track.current;
    if (!el || !rail) return;
    const behavior = moving ? "smooth" : "instant";
    if (moving && innerWidth >= 820) window.scrollTo({ top: scrollY + el.getBoundingClientRect().top + (el.offsetHeight - innerHeight) * index / 2, behavior });
    else rail.scrollTo({ left: index * rail.clientWidth, behavior });
  }
  return <section id="workflow" className="film-gallery" ref={outer} data-scrub={moving} aria-label="Booking workflow">
    <div className="film-pin"><div className="lp-wrap">
      <div className="film-header"><h2>Inside the <em>brief.</em></h2><nav aria-label="Workflow scenes">{frames.map((frame,i) =>
        <button key={frame.title} type="button" aria-label={frame.step + ": " + frame.title} aria-current={active === i ? "step" : undefined} onClick={() => select(i)}>0{i+1}</button>)}</nav></div>
      <div className="film-track" ref={track}>{frames.map((frame,i) => <article key={frame.title} className="film-frame" data-index={i}>
        <div className="film-copy"><span className="lp-kicker">{"0" + (i + 1) + " " + frame.step}</span><h3>{frame.title}</h3></div>
        <div className="film-evidence">
          <span className={"chip chip-" + frame.tone}>{frame.label}</span>
          <blockquote>{frame.source}</blockquote>
          <p>{frame.result}</p>
        </div>
      </article>)}</div><div className="film-meter" aria-hidden="true"><i /></div>
    </div></div></section>;
}
