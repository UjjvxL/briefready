// The briefcase drawn flat: the hero before the 3D scene is ready, and the whole story without WebGL or
// with reduced motion. "open" lifts the lid and shows the papers; "glow" is the signed-off finish.
import { useId } from "react";

export default function CaseSketch({ open = false, glow = false, papers = 3, className }: {
  open?: boolean;
  glow?: boolean;
  papers?: number;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  const leather = "cs-leather-" + id;
  const top = "cs-top-" + id;
  const copper = "cs-copper-" + id;
  const light = "cs-light-" + id;
  return (
    <svg className={className} viewBox="0 0 400 300" aria-hidden="true" data-open={open} data-glow={glow}>
      <defs>
        <linearGradient id={leather} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4a2312" />
          <stop offset="1" stopColor="#2a130a" />
        </linearGradient>
        <linearGradient id={top} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5a2c16" />
          <stop offset="1" stopColor="#3b1c0e" />
        </linearGradient>
        <linearGradient id={copper} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f0b07a" />
          <stop offset="0.5" stopColor="#c27240" />
          <stop offset="1" stopColor="#8a4020" />
        </linearGradient>
        <radialGradient id={light} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffc78f" stopOpacity="0.85" />
          <stop offset="1" stopColor="#ffc78f" stopOpacity="0" />
        </radialGradient>
      </defs>
      {glow && <ellipse cx="200" cy="168" rx="190" ry="130" fill={"url(#" + light + ")"} opacity="0.45" />}
      <ellipse cx="200" cy="262" rx="150" ry="16" fill="#000" opacity="0.28" />
      {open ? (
        <g>
          {/* The lid stands open behind the case, lining towards us. */}
          <path d="M70 132 L330 132 L312 34 Q311 26 302 26 L98 26 Q89 26 88 34 Z" fill="#6b3519" />
          <path d="M86 122 L314 122 L300 44 L100 44 Z" fill="none" stroke="#8a4a26" strokeWidth="2" strokeDasharray="5 4" />
          <path d="M56 150 L344 150 L326 128 L74 128 Z" fill="#2a1208" />
          <ellipse cx="200" cy="140" rx="120" ry="16" fill={"url(#" + light + ")"} />
          {Array.from({ length: papers }, (_, index) => (
            <rect key={index} x={118 + index * 34} y={108 - index * 6} width="96" height="44" rx="4"
              fill={index % 2 ? "#f4e6cf" : "#fffdf9"} transform={"rotate(" + (index * 4 - 4) + " " + (166 + index * 34) + " 130)"} />
          ))}
          <path d="M56 150 L344 150 L344 226 Q344 240 330 240 L70 240 Q56 240 56 226 Z" fill={"url(#" + leather + ")"} />
          <path d="M56 152 L344 152" stroke={"url(#" + copper + ")"} strokeWidth="3" />
          <g fill={"url(#" + copper + ")"}>
            <rect x="96" y="160" width="28" height="22" rx="4" />
            <rect x="276" y="160" width="28" height="22" rx="4" />
            <rect x="99" y="180" width="22" height="30" rx="4" transform="rotate(-150 110 180)" />
            <rect x="279" y="180" width="22" height="30" rx="4" transform="rotate(-150 290 180)" />
          </g>
        </g>
      ) : (
        <g>
          <path d="M74 98 L326 98 Q336 98 340 106 L350 124 L50 124 L60 106 Q64 98 74 98 Z" fill={"url(#" + top + ")"} />
          <path d="M92 104 L308 104 L320 120 L80 120 Z" fill="none" stroke="#a8673f" strokeWidth="1.5" strokeDasharray="5 4" opacity="0.8" />
          <text x="200" y="117" textAnchor="middle" fontFamily="var(--font-display)" fontSize="13" fill="#d9965f">BriefReady</text>
          <path d="M50 124 L350 124 L350 152 L50 152 Z" fill="#43200f" />
          <path d="M50 152 L350 152 L350 226 Q350 240 336 240 L64 240 Q50 240 50 226 Z" fill={"url(#" + leather + ")"} />
          <path d="M50 151 L350 151" stroke={"url(#" + copper + ")"} strokeWidth="3" opacity={glow ? 1 : 0.85} />
          <path d="M64 166 L336 166 L336 222 Q336 228 330 228 L70 228 Q64 228 64 222 Z" fill="none" stroke="#a8673f" strokeWidth="1.5" strokeDasharray="5 4" opacity="0.55" />
          <g fill={"url(#" + copper + ")"}>
            <rect x="100" y="140" width="24" height="34" rx="4" />
            <rect x="276" y="140" width="24" height="34" rx="4" />
          </g>
          <path d="M164 166 C164 204 236 204 236 166" fill="none" stroke="#2a130a" strokeWidth="13" strokeLinecap="round" />
          <path d="M164 166 C164 200 236 200 236 166" fill="none" stroke="#5a2c16" strokeWidth="6" strokeLinecap="round" />
          <g fill={"url(#" + copper + ")"}>
            <rect x="154" y="158" width="20" height="16" rx="4" />
            <rect x="226" y="158" width="20" height="16" rx="4" />
          </g>
        </g>
      )}
    </svg>
  );
}
