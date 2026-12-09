"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties, MouseEvent as ReactMouseEvent } from "react";
import { Glyph } from "./workbench";
import type { GlyphName } from "./workbench";

export type DockStep = { path: string; label: string };
export type DockSummary = { label: string; value: string; tone?: "ok" | "warn" | "risk" }[];

const stepGlyphs: GlyphName[] = ["pen", "file", "fork", "send"];
const menuLinks: { href: string; label: string; note: string; glyph: GlyphName }[] = [
  { href: "/app", label: "Draft studio", note: "Request to handoff", glyph: "studio" },
  { href: "/threads", label: "Shared threads", note: "Talk it through", glyph: "threads" },
  { href: "/", label: "Home", note: "The BriefReady story", glyph: "home" },
  { href: "/privacy", label: "Privacy", note: "What is stored where", glyph: "shield" },
];

function plainClick(event: ReactMouseEvent) {
  return !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0);
}

/**
 * The studio's bottom navigation. Four stage tabs with a sliding highlight, and a menu button that
 * morphs the dock upward into a panel with the draft summary and the product links.
 */
export default function StudioDock({ steps, stage, enabled, onGo, summary, hasDraft, project }: {
  steps: readonly DockStep[];
  stage: number;
  enabled: (index: number) => boolean;
  onGo: (index: number) => void;
  summary: DockSummary;
  hasDraft: boolean;
  project: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const firstLink = useRef<HTMLAnchorElement>(null);
  const next = hasDraft && stage < steps.length - 1 && enabled(stage + 1) ? stage + 1 : null;

  useEffect(() => { setOpen(false); }, [stage]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => firstLink.current?.focus({ preventScroll: true }));
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      toggle.current?.focus();
    }
    function onPointer(event: PointerEvent) {
      if (root.current?.contains(event.target as Node)) return;
      const focusInside = root.current?.contains(document.activeElement);
      setOpen(false);
      if (focusInside) toggle.current?.focus({ preventScroll: true });
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <nav ref={root} className="studio-dock" data-open={open} aria-label="BriefReady workspace">
      <div className="dock-sheet" aria-hidden="true" />
      <div className="dock-menu" id="studio-dock-menu" inert={!open}>
        <div className="dock-menu-head">
          <p><span>Step {stage + 1} of {steps.length}</span> {steps[stage].label}</p>
          <small>{project}</small>
        </div>
        <dl className="dock-summary">
          {summary.map((row) => (
            <div key={row.label} data-tone={row.tone}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
        {next !== null && (
          <button type="button" className="dock-continue" onClick={() => { setOpen(false); onGo(next); }}>
            Continue to {steps[next].label} <Glyph name="next" size={16} />
          </button>
        )}
        <ul className="dock-links">
          {menuLinks.map((link, index) => (
            <li key={link.href}>
              <Link href={link.href} ref={index === 0 ? firstLink : undefined}
                aria-current={link.href === "/app" ? "page" : undefined}
                onClick={(event) => {
                  if (link.href === "/app" && plainClick(event)) { event.preventDefault(); setOpen(false); onGo(0); return; }
                  setOpen(false);
                }}>
                <Glyph name={link.glyph} size={17} />
                <span><b>{link.label}</b><small>{link.note}</small></span>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <div className="dock-bar">
        <div className="dock-track" data-stage={stage} style={{ "--stage": stage } as CSSProperties}>
          {steps.map(({ path, label }, index) => {
            const content = <><Glyph name={stepGlyphs[index]} /><span>{label}</span></>;
            return enabled(index) ? (
              <Link key={path} className="dock-step" href={path} aria-current={stage === index ? "step" : undefined}
                onClick={(event) => {
                  if (!plainClick(event)) return;
                  event.preventDefault();
                  onGo(index);
                }}>{content}</Link>
            ) : (
              <span key={path} className="dock-step" aria-disabled="true">{content}</span>
            );
          })}
        </div>
        <button ref={toggle} type="button" className="dock-toggle" aria-expanded={open} aria-controls="studio-dock-menu"
          aria-label={open ? "Close studio menu" : "Open studio menu"} onClick={() => setOpen(!open)}>
          <span className="dock-toggle-icon" aria-hidden="true"><i /><i /></span>
        </button>
      </div>

      {next !== null && (
        <Link key={next} className="dock-next" href={steps[next].path} onClick={(event) => {
          if (!plainClick(event)) return;
          event.preventDefault();
          onGo(next);
        }}>
          <span>Next</span> {steps[next].label} <Glyph name="next" size={15} />
        </Link>
      )}
    </nav>
  );
}
