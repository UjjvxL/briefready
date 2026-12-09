import { useEffect, useRef, useState } from "react";

// Hero scroll progress, shared by the strand field (which measures it) and the 3D case.
type HeroListener = (t: number) => void;
const heroListeners = new Set<HeroListener>();
let heroProgress = 1;
function publishHero(t: number) {
  heroProgress = t;
  heroListeners.forEach((listener) => listener(t));
}
function subscribeHero(listener: HeroListener) {
  heroListeners.add(listener);
  listener(heroProgress);
  return () => { heroListeners.delete(listener); };
}


function ease(value: number) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

// One continuous bundle. The same strands form a loose coil, fork, ruled
// pages and finally a closed loop. All coordinates are viewport-relative.
function contour(scene: number, u: number, strand: number) {
  const a = u * Math.PI * 2;
  switch (scene) {
    case 0: return [.61 + .72 * Math.cos(a + strand * .26), .62 + .36 * Math.sin(a * 2 + strand * .63) - u * .14];
    case 1: return [.83 + .44 * Math.cos(a + strand * .41), .59 + .53 * Math.sin(a + strand * .21)];
    case 2: return [u * 1.34 - .17, .48 + Math.sin(a * .78) * .19 + strand * (.035 + .32 * ease(u * 1.6 - .25))];
    case 3: return [u * 1.36 - .18, .54 + strand * .35 + .16 * Math.sin(a + strand * .42) - u * .17];
    default: return [.5 + (.38 + strand * .043) * Math.cos(a), .51 + (.34 + strand * .05) * Math.sin(a) + .10 * Math.sin(2 * a)];
  }
}

export function ScrollField({ moving }: { moving: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    const hero = document.querySelector<HTMLElement>(".case-scroll");
    const rehearsal = document.getElementById("rehearsal");
    const gallery = document.getElementById("workflow");
    if (!canvas || !ctx || !hero || !rehearsal || !gallery) return;
    let frame = 0, width = 0, height = 0;
    let stops: number[] = [];
    function draw() {
      frame = 0;
      if (!canvas || !ctx || !hero) return;
      const y = window.scrollY;
      const end = stops[1];
      const start = Math.max(0, hero.offsetTop - 60);
      const heroT = moving ? Math.min(1, Math.max(0, (y-start) / Math.max(1,end-start))) : 1;
      publishHero(heroT);
      hero.style.setProperty("--feed", String(ease(heroT / .39)));
      hero.style.setProperty("--lid", String(ease((heroT - .33) / .35)));
      hero.style.setProperty("--lift", String(ease((heroT - .53) / .39)));
      const index = moving ? Math.min(3, Math.max(0, stops.filter(v => v <= y).length - 1)) : 0;
      const blend = moving ? ease((y-stops[index]) / Math.max(1, stops[index+1]-stops[index])) : 0;
      ctx.clearRect(0,0,width,height);
      const ink = ctx.createLinearGradient(0,height*.2,width,height*.8);
      ink.addColorStop(0,"#4d2b26"); ink.addColorStop(.37,"#d78e65"); ink.addColorStop(.56,"#714331"); ink.addColorStop(.81,"#f4b887"); ink.addColorStop(1,"#854930");
      ctx.strokeStyle = ink;
      const strands = width < 700 ? 32 : 52;
      for (let j = 0; j < strands; j++) {
        const strand = j * 2 / (strands-1) - 1;
        ctx.beginPath();
        for (let k=0; k<=96; k++) {
          const u = k/96;
          const from = contour(index,u,strand), to = contour(index+1,u,strand);
          const x = (from[0]+(to[0]-from[0])*blend)*width;
          const py = (from[1]+(to[1]-from[1])*blend)*height;
          if (!k) ctx.moveTo(x,py); else ctx.lineTo(x,py);
        }
        ctx.lineWidth = j % 7 === 0 ? 1.45 : .8;
        ctx.globalAlpha = .18 + .54 * ((1+Math.cos(strand*4.8))/2);
        ctx.stroke();
      }
    }
    function schedule() { if (!frame) frame=requestAnimationFrame(draw); }
    function resize() {
      if (!canvas || !ctx || !hero || !rehearsal || !gallery) return;
      width=canvas.clientWidth; height=canvas.clientHeight;
      const scale=Math.min(1.5,devicePixelRatio);
      canvas.width=Math.round(width*scale); canvas.height=Math.round(height*scale);
      ctx.setTransform(scale,0,0,scale,0,0);
      const top=(el: HTMLElement) => el.getBoundingClientRect().top + scrollY;
      const last=Math.max(1,document.documentElement.scrollHeight-innerHeight);
      stops=[0,top(hero)+hero.offsetHeight-(hero.firstElementChild as HTMLElement).offsetHeight,
        top(rehearsal)+rehearsal.offsetHeight*.25,top(gallery)+gallery.offsetHeight*.42,last];
      schedule();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(document.body); observer.observe(canvas); observer.observe(hero);
    resize(); window.addEventListener("resize",resize); window.addEventListener("scroll",schedule,{passive:true});
    return () => { observer.disconnect(); cancelAnimationFrame(frame); window.removeEventListener("resize",resize); window.removeEventListener("scroll",schedule); };
  }, [moving]);
  return <div className="scroll-field" aria-hidden="true"><canvas ref={ref} /></div>;
}

type CaseScene = {
  setProgress: (t: number) => void;
  setPointer: (x: number, y: number) => void;
  releasePointer: () => void;
  setFlashlight: (on: boolean) => void;
  destroy: () => void;
};

function webglAvailable() {
  try {
    const probe = document.createElement("canvas");
    return Boolean(probe.getContext("webgl2") || probe.getContext("webgl"));
  } catch {
    return false;
  }
}

export function Briefcase({ live = false, flashlight = false }: { live?: boolean; flashlight?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<CaseScene | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const element = canvas.current;
    if (!live || !element || !webglAvailable()) return;
    let disposed = false;
    let unsubscribe = () => {};
    import("./briefcase-scene.js")
      .then(async ({ createBriefcaseScene }) => {
        if (disposed) return;
        const api = (await createBriefcaseScene(element, { progress: heroProgress })) as CaseScene;
        if (disposed) { api.destroy(); return; }
        scene.current = api;
        unsubscribe = subscribeHero((t) => api.setProgress(t));
        setReady(true);
      })
      .catch(() => setReady(false));
    return () => {
      disposed = true;
      unsubscribe();
      scene.current?.destroy();
      scene.current = null;
      setReady(false);
    };
  }, [live]);

  useEffect(() => { scene.current?.setFlashlight(flashlight); }, [flashlight, ready]);

  return <figure className="case-display" data-live={live} data-3d={ready && live} onPointerMove={event => {
      if (event.pointerType !== "mouse") return;
      const el = event.currentTarget, box = el.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width * 2 - 1;
      const y = (event.clientY - box.top) / box.height * 2 - 1;
      el.style.setProperty("--inspect", (x * 9) + "deg");
      scene.current?.setPointer(x, y);
    }} onPointerLeave={event => {
      event.currentTarget.style.removeProperty("--inspect");
      scene.current?.releasePointer();
    }} aria-label="A request goes into the briefcase. The brief comes out with a deadline and a question about booking.">
    <div className="case-prop" aria-hidden="true">
      <div className="case-handle" /><div className="case-back" />
      <div className="case-request"><small>Client message</small><p>“Can we add booking by Dec 11?”</p></div>
      <div className="case-document"><small>Project brief</small><strong>Booking launch</strong><p><b>Due</b> December 11</p><p><b>Clarify</b> Link or on-site booking?</p></div>
      <div className="case-pocket"><span className="case-seal"><img src="/briefready.svg" alt="" />BriefReady</span></div>
      <div className="case-lid"><i /><i /></div>
    </div>
    <canvas ref={canvas} className="case-canvas" aria-hidden="true" />
  </figure>;
}
