"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import "./morph-nav.css";

export type MorphSection = { id: string; label: string };

/**
 * Bottom morphing navigation.
 * Collapsed: a pill with the brand mark, section tabs (a sliding highlight follows the
 * section in view) and a menu button. Open: the same shell grows into a panel.
 * Only clip-path, transform and opacity animate.
 */
export default function MorphNav({
  sections,
  label = "Main navigation",
  homeHref = "#top",
  children,
}: {
  sections: MorphSection[];
  label?: string;
  homeHref?: string;
  children: (close: () => void) => ReactNode;
}) {
  const box = useRef<HTMLElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(sections[0]?.id ?? "");

  // Clip the shell to the bar while closed. Measured, so the bar can sit anywhere.
  useLayoutEffect(() => {
    const element = box.current;
    const pill = bar.current;
    if (!element || !pill) return;
    function measure() {
      if (!element || !pill) return;
      const outer = element.getBoundingClientRect();
      const inner = pill.getBoundingClientRect();
      element.style.setProperty("--clip-t", inner.top - outer.top + "px");
      element.style.setProperty("--clip-r", outer.right - inner.right + "px");
      element.style.setProperty("--clip-b", outer.bottom - inner.bottom + "px");
      element.style.setProperty("--clip-l", inner.left - outer.left + "px");
      element.style.setProperty("--bar-r", inner.height / 2 + "px");
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    observer.observe(pill);
    return () => observer.disconnect();
  }, []);

  // Scroll spy: the section crossing the middle of the viewport is current.
  useEffect(() => {
    const targets = sections
      .map(({ id }) => document.getElementById(id))
      .filter((element): element is HTMLElement => Boolean(element));
    if (!targets.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (hit) setActive(hit.target.id);
      },
      { rootMargin: "-45% 0px -50% 0px", threshold: [0, 0.01] },
    );
    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, [sections]);

  // Slide the highlight to the current tab.
  useLayoutEffect(() => {
    const rail = track.current;
    if (!rail) return;
    function place() {
      if (!rail) return;
      const tab = rail.querySelector<HTMLElement>('[data-id="' + active + '"]');
      if (!tab) {
        rail.style.setProperty("--hl-w", "0px");
        return;
      }
      rail.style.setProperty("--hl-x", tab.offsetLeft + "px");
      rail.style.setProperty("--hl-w", tab.offsetWidth + "px");
    }
    place();
    const observer = new ResizeObserver(place);
    observer.observe(rail);
    return () => observer.disconnect();
  }, [active]);

  useEffect(() => {
    if (!open) return;
    const first = panel.current?.querySelector<HTMLElement>("a, button");
    const focusTimer = window.setTimeout(() => first?.focus({ preventScroll: true }), 60);
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    }
    function onPointer(event: PointerEvent) {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  const close = () => setOpen(false);
  const current = sections.find((section) => section.id === active)?.label ?? sections[0]?.label;

  return (
    <nav ref={box} className="morph" data-open={open} aria-label={label}>
      <div className="morph-shell" aria-hidden="true" />
      <div className="morph-fill" aria-hidden="true" />
      <div ref={panel} id="morph-panel" className="morph-panel" inert={!open}>
        {children(close)}
      </div>
      <div ref={bar} className="morph-bar">
        <a className="morph-home" href={homeHref} aria-label="BriefReady, back to top" onClick={close}>
          <Image src="/briefready.svg" alt="" width={30} height={30} />
        </a>
        <div ref={track} className="morph-track">
          <span className="morph-highlight" aria-hidden="true" />
          {sections.map((section) => (
            <a
              key={section.id}
              data-id={section.id}
              className="morph-tab"
              href={"#" + section.id}
              aria-current={active === section.id ? "location" : undefined}
              onClick={close}
            >
              {section.label}
            </a>
          ))}
        </div>
        <span className="morph-current" aria-hidden="true">{current}</span>
        <button
          ref={toggle}
          type="button"
          className="morph-toggle"
          aria-expanded={open}
          aria-controls="morph-panel"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((value) => !value)}
        >
          <span aria-hidden="true" />
          <span aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
