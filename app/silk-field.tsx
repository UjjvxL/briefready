"use client";

import { useEffect, useRef } from "react";

// Project a woven surface, then light its faces from their changing slopes.
export default function SilkField({ moving, pulled }: { moving: boolean; pulled: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let width = 0, height = 0, frame = 0, last = -100, elapsed = 0;
    let target = 0, bend = 0, visible = true;
    const columns = 86, rows = 32;
    const mesh = new Float32Array((columns + 1) * (rows + 1) * 3);
    function paint(time: number) {
      frame = 0;
      if (!canvas || !ctx || !width || !height) return;
      if (moving && visible && !document.hidden) frame = requestAnimationFrame(paint);
      if (time - last < 32 && moving) return;
      elapsed += moving ? Math.min(50, time - last) / 1000 : 0;
      last = time;
      bend += (target - bend) * .1;
      ctx.clearRect(0, 0, width, height);
      for (let y = 0; y <= rows; y++) {
        for (let x = 0; x <= columns; x++) {
          const u = x / columns, v = y / rows;
          const phase = u * 13 + v * 2.8 + Math.sin(v * 4 + u * 3 - elapsed * .55) * 1.6 + elapsed * .65 + bend;
          const depth = Math.sin(phase) + .34 * Math.sin(phase * 2 + v * 2);
          const i = 3 * (y * (columns + 1) + x);
          mesh[i] = width * (-.14 + u * 1.3 + .045 * depth);
          mesh[i+1] = height * (.05 + v * .69 + .15 * Math.sin(u * 6 - elapsed * .42) + .12 * depth + u * .12);
          mesh[i+2] = .5 + .5 * Math.cos(phase + .68 * Math.sin(phase + v));
        }
      }
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < columns; x++) {
          const a = 3 * (y * (columns + 1) + x), b = a + 3, d = a + (columns+1)*3, c = d+3;
          const light = mesh[a+2] ** 3 * (.76 + .24 * Math.sin(y / rows * Math.PI));
          ctx.fillStyle = 'rgb(' + (48+182*light) + ',' + (20+123*light) + ',' + (17+85*light) + ')';
          ctx.strokeStyle = ctx.fillStyle;
          ctx.lineWidth = .7;
          ctx.beginPath(); ctx.moveTo(mesh[a],mesh[a+1]); ctx.lineTo(mesh[b],mesh[b+1]); ctx.lineTo(mesh[c],mesh[c+1]); ctx.lineTo(mesh[d],mesh[d+1]); ctx.closePath(); ctx.fill(); ctx.stroke();
        }
      }
    }
    function restart() {
      cancelAnimationFrame(frame);
      last = -100;
      if (visible && !document.hidden) paint(performance.now());
    }
    const resize = new ResizeObserver(() => {
      width = canvas.clientWidth; height = canvas.clientHeight;
      const scale = Math.min(1.4, devicePixelRatio);
      canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0); restart();
    });
    const observe = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; restart(); });
    const hero = canvas.closest("section");
    function point(e: PointerEvent) { target = (pulled ? 2 : 0) + e.clientX / innerWidth * 2 - 1; }
    target = pulled ? 2 : 0;
    hero?.addEventListener("pointermove", point);
    document.addEventListener("visibilitychange", restart);
    resize.observe(canvas); observe.observe(canvas);
    return () => { cancelAnimationFrame(frame); resize.disconnect(); observe.disconnect(); hero?.removeEventListener("pointermove", point); document.removeEventListener("visibilitychange", restart); };
  }, [moving, pulled]);
  return <canvas className="woven-field" ref={ref} aria-hidden="true" />;
}
