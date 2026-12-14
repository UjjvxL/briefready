// The landing page's one persistent scene: an espresso leather briefcase with copper hardware that takes in
// a client's messages, opens, sorts them, rehearses the launch, follows the thread to approval and closes on
// the signed-off brief. Every pose is a pure function of the story's scroll progress (0..1), so scrolling back
// rebuilds the earlier state. Loaded on demand by landing.tsx; without WebGL the page shows drawn frames.
import {
  AdditiveBlending, AmbientLight, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color,
  DirectionalLight, DoubleSide, Euler, ExtrudeGeometry, Group, HalfFloatType, Line, LineDashedMaterial,
  LinearMipmapLinearFilter, Material, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial,
  NeutralToneMapping, Path, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Quaternion, Raycaster,
  RepeatWrapping, Scene, ShaderMaterial, Shape, ShapeGeometry, SRGBColorSpace, Texture, TorusGeometry, TubeGeometry,
  Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  badgeSheet, drawSheets, glowSheet, grainSheet, PX_PER_UNIT, setQuality, shadowSheet, userSheet,
  type Sheet, type Sheets,
} from "./case-textures";

export type CaseScene = {
  setProgress(value: number): void;
  setPointer(x: number, y: number): void;
  releasePointer(): void;
  /** The demo: a sheet with the visitor's message flies from `from` (a screen rectangle) into the case. */
  ingest(text: string, from: DOMRect | null): Promise<void>;
  /** Stops drawing while the stage is covered by the rest of the page. */
  setRunning(on: boolean): void;
  destroy(): void;
};

type Options = {
  /** Phones and small windows: lower resolution sheets, no bloom. */
  compact: boolean;
  /** Reduced motion: draw the closed case once and never animate. */
  still: boolean;
  progress: number;
  /** Called each frame with the colours the page should put behind and on its text. */
  onTone?: (env: number) => void;
};

/* ------------------------------------------------------------------ easing and keyframes */

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
const window01 = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
const span = (p: number, a: number, b: number) => smooth(window01(p, a, b));
const easeIn = (t: number) => t * t * t;
const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const damp = (current: number, target: number, rate: number, dt: number) => current + (target - current) * (1 - Math.exp(-rate * dt));
const pulse = (p: number, center: number, width: number) => Math.exp(-(((p - center) / width) ** 2));

type Ease = "smooth" | "in" | "out" | "linear";
const easeBy = (t: number, ease: Ease = "smooth") =>
  ease === "in" ? easeIn(clamp01(t)) : ease === "out" ? easeOut(clamp01(t)) : ease === "linear" ? clamp01(t) : smooth(t);

type Track = { p: number; v: number[]; ease?: Ease }[];

/** Interpolates a keyframe track at p into out. Segments ease in and out, so the camera rests on each key. */
function sample(track: Track, p: number, out: number[]) {
  const first = track[0];
  const last = track[track.length - 1];
  if (p <= first.p) return copyInto(out, first.v);
  if (p >= last.p) return copyInto(out, last.v);
  for (let i = 0; i < track.length - 1; i += 1) {
    const a = track[i];
    const b = track[i + 1];
    if (p <= b.p) {
      const t = easeBy((p - a.p) / Math.max(1e-6, b.p - a.p), b.ease);
      for (let k = 0; k < out.length; k += 1) out[k] = lerp(a.v[k], b.v[k], t);
      return out;
    }
  }
  return copyInto(out, last.v);
}

function copyInto(out: number[], v: number[]) {
  for (let k = 0; k < out.length; k += 1) out[k] = v[k];
  return out;
}

/* ------------------------------------------------------------------ the story, as numbers */

type Layout = "wide" | "tall";
const HALF_PI = Math.PI / 2;

// Case pose: x, y, z, rotation x, y, z, scale.
const casePose: Record<Layout, Track> = {
  wide: [
    { p: 0, v: [0, 0, 0, 0.5, -0.62, 0.06, 1] },
    { p: 0.12, v: [0, 0, 0, 0.5, -0.62, 0.06, 1] },
    { p: 0.27, v: [0, -0.45, 0, 0.42, -0.3, 0.03, 0.95] },
    { p: 0.31, v: [0, -0.45, 0, 0.42, -0.25, 0.02, 0.95] },
    { p: 0.42, v: [0, -0.5, 0.3, 0.3, -0.06, 0, 1] },
    { p: 0.46, v: [0, -0.62, 0.2, 0.32, 0, 0, 1] },
    { p: 0.56, v: [0, -1.75, -0.3, 0.45, 0, 0, 0.88] },
    // Below the frame while the work is on the desk, then back up for the signed-off brief.
    { p: 0.64, v: [0, -6.8, -1.2, 0.5, 0.16, 0, 0.8] },
    { p: 0.88, v: [0, -6.8, -1.2, 0.5, 0.16, 0, 0.8] },
    { p: 0.93, v: [0, -0.6, 0.1, 0.32, -0.05, 0, 1] },
    { p: 0.955, v: [0, -0.5, 0.1, 0.34, -0.12, 0, 1] },
    { p: 0.99, v: [0, -0.06, 0, 0.48, -0.55, 0.05, 0.97] },
    { p: 1, v: [0, 0, 0, 0.5, -0.62, 0.06, 0.95] },
  ],
  tall: [
    { p: 0, v: [0, 0, 0, 0.55, -0.55, 0.05, 1] },
    { p: 0.12, v: [0, 0, 0, 0.55, -0.55, 0.05, 1] },
    { p: 0.27, v: [0, -1.25, 0, 0.45, -0.3, 0.02, 0.8] },
    { p: 0.31, v: [0, -1.25, 0, 0.45, -0.25, 0.02, 0.8] },
    { p: 0.42, v: [0, -0.4, 0.3, 0.32, -0.05, 0, 0.95] },
    { p: 0.46, v: [0, -0.6, 0.2, 0.34, 0, 0, 0.95] },
    { p: 0.56, v: [0, -6.4, -0.4, 0.5, 0, 0, 0.75] },
    { p: 0.64, v: [0, -8.4, -1.2, 0.5, 0.1, 0, 0.7] },
    { p: 0.88, v: [0, -8.4, -1.2, 0.5, 0.1, 0, 0.7] },
    { p: 0.93, v: [0, -0.6, 0.1, 0.34, -0.05, 0, 0.95] },
    { p: 0.955, v: [0, -0.5, 0.1, 0.36, -0.12, 0, 0.95] },
    { p: 0.99, v: [0, -0.05, 0, 0.52, -0.5, 0.04, 0.95] },
    { p: 1, v: [0, 0, 0, 0.55, -0.55, 0.05, 0.92] },
  ],
};

// Camera: position, target, and where the target sits on screen (shift right and up, as a share of the view).
const cameraPose: Record<Layout, Track> = {
  wide: [
    { p: 0, v: [0, 1.45, 10, 0, 0, 0, 0.235, 0] },
    { p: 0.12, v: [0, 1.45, 10, 0, 0, 0, 0.235, 0] },
    { p: 0.26, v: [0, 1.2, 11.2, 0, 0.35, 0, 0.1, 0.02] },
    { p: 0.31, v: [0, 1.3, 11, 0, 0.3, 0, 0.1, 0.02] },
    { p: 0.42, v: [0, 4.4, 7.3, 0, -0.45, 0, 0.1, 0.02] },
    { p: 0.47, v: [0, 3.2, 8.8, 0, -0.05, 0, 0.08, 0.02] },
    { p: 0.55, v: [0, 1.6, 11.6, 0, 0.72, 0, 0.05, 0.03] },
    { p: 0.6, v: [0, 1.6, 11.6, 0, 0.72, 0, 0.05, 0.03] },
    { p: 0.7, v: [0, 1.15, 10.4, 0, 0.8, 0, 0.1, 0.03] },
    { p: 0.75, v: [0, 1.15, 10.4, 0, 0.8, 0, 0.1, 0.03] },
    { p: 0.84, v: [0.25, 1.05, 10.9, 0.25, 0.75, 0, 0.09, 0.03] },
    { p: 0.89, v: [0.25, 1.05, 10.9, 0.25, 0.75, 0, 0.09, 0.03] },
    { p: 0.93, v: [0, 4, 7.6, 0, -0.3, 0, 0.1, 0.02] },
    { p: 0.96, v: [0, 3.4, 8.1, 0, -0.25, 0, 0.12, 0.02] },
    { p: 1, v: [0, 1.4, 9.4, 0, 0, 0, 0.22, 0] },
  ],
  tall: [
    { p: 0, v: [0, 2.5, 16.6, 0, 0, 0, 0, 0.25] },
    { p: 0.12, v: [0, 2.5, 16.6, 0, 0, 0, 0, 0.25] },
    { p: 0.26, v: [0, 1.4, 15.8, 0, 0.9, 0, 0, 0.17] },
    { p: 0.31, v: [0, 1.4, 15.8, 0, 0.9, 0, 0, 0.17] },
    { p: 0.42, v: [0, 6.2, 11.4, 0, -0.4, 0, 0, 0.17] },
    { p: 0.47, v: [0, 4.5, 13, 0, 0.1, 0, 0, 0.17] },
    { p: 0.55, v: [0, 1.5, 13.6, 0, 1.0, 0, 0, 0.17] },
    { p: 0.6, v: [0, 1.5, 13.6, 0, 1.0, 0, 0, 0.17] },
    { p: 0.7, v: [0, 1.2, 14.4, 0, 1.15, 0, 0, 0.17] },
    { p: 0.75, v: [0, 1.2, 14.4, 0, 1.15, 0, 0, 0.17] },
    { p: 0.84, v: [0, 1.0, 13, 0, 0.9, 0, 0, 0.17] },
    { p: 0.89, v: [0, 1.0, 13, 0, 0.9, 0, 0, 0.17] },
    { p: 0.93, v: [0, 6, 12, 0, -0.3, 0, 0, 0.17] },
    { p: 0.96, v: [0, 5, 12.8, 0, -0.2, 0, 0, 0.18] },
    { p: 1, v: [0, 2.5, 16.6, 0, 0, 0, 0, 0.25] },
  ],
};

// The environment: 0 espresso silk, 1 warm paper, 2 ivory workspace, 3 deep copper.
const envTrack: Track = [
  { p: 0, v: [0] },
  { p: 0.2, v: [0] },
  { p: 0.27, v: [1] },
  { p: 0.57, v: [1] },
  { p: 0.62, v: [2] },
  { p: 0.885, v: [2] },
  { p: 0.93, v: [3] },
  { p: 1, v: [3] },
];

const LID_OPEN = 1.92;
const LATCH_OPEN = 1.7;

const lidAngle = (p: number) => LID_OPEN * (span(p, 0.305, 0.4) * (1 - easeIn(window01(p, 0.952, 0.976))));
const latchAngle = (p: number) => LATCH_OPEN * (span(p, 0.278, 0.305) * (1 - easeOut(window01(p, 0.976, 0.988))));

/** One keyframe for a card. space "case" positions are inside the case and follow it. */
type Key = {
  p: number;
  at: [number, number, number];
  rot?: [number, number, number];
  s?: number;
  o?: number;
  space?: "case";
  /** Bend the path from the previous key through this world point. */
  via?: [number, number, number];
  ease?: Ease;
};

const flat = (spin = 0): [number, number, number] => [-HALF_PI, 0, spin];
const CENTER: [number, number, number] = [0, 1.0, 0.8];

type CardName = keyof Sheets;
type Plan = Partial<Record<CardName, Key[]>>;

/** Where every card is, chapter by chapter. */
function cardPlan(layout: Layout): Plan {
  const wide = layout === "wide";
  // Input hover spots around the case, then where each one lies inside it.
  const hover = wide
    ? { message: [-2.7, 1.55, 0.6], voice: [1.55, 2.05, 0.2], photo: [2.8, 0.3, 0.3], pdf: [-3.25, 0.3, 0.1] }
    : { message: [-0.35, 1.86, 0.6], voice: [0.4, 2.78, 0.4], photo: [-1.05, 0.57, 0.5], pdf: [1.05, 0.67, 0.2] };
  const hoverScale = wide ? { message: 0.74, voice: 0.68, photo: 0.6, pdf: 0.58 } : { message: 0.78, voice: 0.74, photo: 0.56, pdf: 0.52 };
  const inside = {
    message: [-0.42, -0.34, -0.32], voice: [0.5, -0.33, -0.36], photo: [-0.55, -0.32, 0.3], pdf: [0.62, -0.31, 0.26],
  };
  const starts = {
    message: [-10, 3.2, 1.5], voice: [7.5, 7, -2], photo: [8.5, -4.5, 2], pdf: [-8, -5.5, 2.5],
  };
  const tumble = { message: [0.3, 0.9, -0.5], voice: [-0.6, -0.8, 0.4], photo: [0.5, -0.9, 0.6], pdf: [-0.4, 1.0, -0.5] };
  const plan: Plan = {};
  (["message", "voice", "photo", "pdf"] as const).forEach((name, i) => {
    const h = hover[name] as [number, number, number];
    const st = starts[name] as [number, number, number];
    const s = hoverScale[name];
    const spin = [0.1, -0.2, 0.25, -0.12][i];
    const face: [number, number, number] = wide ? [0, -h[0] * 0.04, [0.05, -0.04, -0.07, 0.06][i]] : [0, 0, [0.04, -0.05, -0.06, 0.05][i]];
    plan[name] = [
      { p: 0, at: st, rot: tumble[name] as [number, number, number], s, o: 0 },
      { p: 0.15 + i * 0.012, at: st, rot: tumble[name] as [number, number, number], s, o: 0 },
      { p: 0.16 + i * 0.012, at: st, rot: tumble[name] as [number, number, number], s, o: 1 },
      { p: 0.235 + i * 0.01, at: h, rot: face, s, o: 1, via: [(st[0] + h[0]) / 2, Math.max(st[1], h[1]) + 1.4, 2.2], ease: "out" },
      { p: 0.33, at: [h[0] * 0.94, h[1] + 0.06, h[2]], rot: face, s, o: 1 },
      { p: 0.4 + i * 0.012, at: inside[name] as [number, number, number], rot: flat(spin), s: 0.5, o: 1, space: "case", via: [h[0] * 0.3, h[1] + 1.2, 1.0] },
      { p: 1, at: inside[name] as [number, number, number], rot: flat(spin), s: 0.5, o: 1, space: "case" },
    ];
  });

  // The three groups rise out of the case and fan out.
  const groups = ["evidence", "unclear", "questions"] as const;
  groups.forEach((name, i) => {
    const board: [number, number, number] = wide ? [(i - 1) * 2.62, 1.5 - Math.abs(i - 1) * 0.08, 0.3 - Math.abs(i - 1) * 0.12] : [(i - 1) * 0.06, 2.12 - i * 1.32, 0.3 + i * 0.2];
    const rot: [number, number, number] = wide ? [0, -(i - 1) * 0.1, (1 - i) * 0.025] : [0, 0, (i - 1) * -0.03];
    const s = wide ? 0.94 : 1.2;
    const start: [number, number, number] = [(i - 1) * 0.35, -0.3, 0.05];
    plan[name] = [
      { p: 0, at: start, rot: flat((i - 1) * 0.1), s: 0.45, o: 0, space: "case" },
      { p: 0.447, at: start, rot: flat((i - 1) * 0.1), s: 0.45, o: 0, space: "case" },
      { p: 0.457, at: start, rot: flat((i - 1) * 0.1), s: 0.45, o: 1, space: "case" },
      { p: 0.53 + i * 0.012, at: board, rot, s, o: 1, via: [board[0] * 0.4, board[1] + 1.4, 1.2] },
      { p: 0.598, at: board, rot, s, o: 1 },
      { p: 0.632, at: [0, wide ? 1.35 : 2.4, 0.2], rot: [0, 0, 0], s: 0.5, o: 0 },
      { p: 1, at: [0, wide ? 1.35 : 2.4, 0.2], rot: [0, 0, 0], s: 0.5, o: 0 },
    ];
  });
  // Launch rehearsal: two options unfold horizontally, with the launch line under them. On wide screens the
  // pair sits right of centre, clear of the caption in the lower left.
  const optionY = wide ? 1.56 : 1.79;
  const optionX = wide ? 1.13 : 0.93;
  const optionS = wide ? 1.04 : 0.94;
  const revisionAt: [number, number, number] = wide ? [-1.05, 0.72, 0.3] : [-0.13, 0.71, 0.3];
  const revisionS = wide ? 0.88 : 1;
  plan.optionA = [
    { p: 0, at: [0, optionY, 0.2], rot: [0, 1.25, 0], s: 0.55, o: 0 },
    { p: 0.612, at: [0, optionY, 0.2], rot: [0, 1.25, 0], s: 0.55, o: 0 },
    { p: 0.63, at: [0, optionY, 0.25], rot: [0, 1.15, 0], s: 0.7, o: 1 },
    { p: 0.695, at: [-optionX, optionY, 0.35], rot: [0, 0.06, 0], s: optionS, o: 1 },
    { p: 0.745, at: [-optionX, optionY, 0.35], rot: [0, 0.04, 0], s: optionS, o: 1 },
    { p: 0.775, at: revisionAt, rot: [0, 0.03, 0], s: revisionS, o: 0 },
    { p: 1, at: revisionAt, rot: [0, 0.03, 0], s: revisionS, o: 0 },
  ];
  plan.optionB = [
    { p: 0, at: [0, optionY, 0.15], rot: [0, -1.25, 0], s: 0.55, o: 0 },
    { p: 0.612, at: [0, optionY, 0.15], rot: [0, -1.25, 0], s: 0.55, o: 0 },
    { p: 0.63, at: [0, optionY, 0.2], rot: [0, -1.15, 0], s: 0.7, o: 1 },
    { p: 0.695, at: [optionX, optionY, 0.35], rot: [0, -0.06, 0], s: optionS, o: 1 },
    { p: 0.745, at: [optionX, optionY, 0.35], rot: [0, -0.04, 0], s: optionS, o: 1 },
    { p: 0.775, at: [optionX + 3, optionY - 0.2, 0], rot: [0, -0.5, 0], s: 0.7, o: 0 },
    { p: 1, at: [optionX + 3, optionY - 0.2, 0], rot: [0, -0.5, 0], s: 0.7, o: 0 },
  ];
  const lineY = wide ? -0.12 : 0.1;
  const lineS = wide ? 0.68 : 0.84;
  plan.timeline = [
    { p: 0, at: [0, lineY - 0.25, 0.5], s: lineS, o: 0 },
    { p: 0.665, at: [0, lineY - 0.25, 0.5], s: lineS, o: 0 },
    { p: 0.69, at: [0, lineY, 0.5], s: lineS, o: 1 },
    { p: 0.745, at: [0, lineY, 0.5], s: lineS, o: 1 },
    { p: 0.765, at: [0, lineY - 0.25, 0.5], s: lineS * 0.96, o: 0 },
    { p: 1, at: [0, lineY - 0.25, 0.5], s: lineS * 0.96, o: 0 },
  ];

  // The shared thread: two messages, the revision and its approval, the issue and the verified preview. On wide
  // screens it reads left to right across the top, then down the right, around the caption.
  const T = wide
    ? { client: [-1.62, 2.62, 0.3], builder: [-0.72, 1.92, 0.35], stamp: [-0.5, 0.64, 0.45], issue: [1.62, 2.28, 0.25], preview: [1.98, 0.5, 0.45] }
    : { client: [-0.4, 2.5, 0.3], builder: [0.4, 1.83, 0.35], stamp: [0.55, 0.71, 0.45], issue: [-0.49, -0.81, 0.25], preview: [1.12, -0.68, 0.3] };
  const threadScale = wide ? 0.92 : 1;
  const gather = (p: number): Key => ({ p, at: CENTER, rot: [0, 0, 0], s: 0.3, o: 0 });
  const appear = (at: number[], rot: [number, number, number], s: number, from: number, to: number, offset: [number, number, number]): Key[] => [
    { p: 0, at: [at[0] + offset[0], at[1] + offset[1], at[2] + offset[2]], rot, s, o: 0 },
    { p: from, at: [at[0] + offset[0], at[1] + offset[1], at[2] + offset[2]], rot, s, o: 0 },
    { p: to, at: at as [number, number, number], rot, s, o: 1, ease: "out" },
    { p: 0.895, at: at as [number, number, number], rot, s, o: 1 },
    gather(0.93),
    gather(1),
  ];
  plan.client = appear(T.client, [0, wide ? 0.08 : 0, 0], threadScale, 0.752, 0.772, [0, -0.35, 0]);
  plan.builder = appear(T.builder, [0, wide ? 0.05 : 0, 0], threadScale, 0.768, 0.788, [0, -0.35, 0]);
  plan.revision = [
    { p: 0, at: revisionAt, rot: [0, 0.03, 0], s: revisionS, o: 0 },
    { p: 0.755, at: revisionAt, rot: [0, 0.03, 0], s: revisionS, o: 0 },
    { p: 0.778, at: revisionAt, rot: [0, 0.03, 0], s: revisionS, o: 1 },
    { p: 0.812, at: revisionAt, rot: [0, 0.03, 0], s: revisionS, o: 1 },
    { p: 0.82, at: revisionAt, rot: [0, 0.03, 0], s: revisionS, o: 0 },
    { p: 1, at: revisionAt, rot: [0, 0.03, 0], s: revisionS, o: 0 },
  ];
  plan.revisionApproved = [
    { p: 0, at: revisionAt, rot: [0, 0.03, 0], s: revisionS, o: 0 },
    { p: 0.812, at: revisionAt, rot: [0, 0.03, 0], s: revisionS, o: 0 },
    { p: 0.82, at: revisionAt, rot: [0, 0.03, 0], s: revisionS, o: 1 },
    { p: 0.895, at: revisionAt, rot: [0, 0.03, 0], s: revisionS, o: 1 },
    gather(0.93),
    gather(1),
  ];
  const stampS = wide ? 0.62 : 0.6;
  plan.stamp = [
    { p: 0, at: [T.stamp[0], T.stamp[1], T.stamp[2] + 1.4], rot: [0, 0, -0.4], s: 1.4, o: 0 },
    { p: 0.796, at: [T.stamp[0], T.stamp[1], T.stamp[2] + 1.4], rot: [0, 0, -0.4], s: 1.4, o: 0 },
    { p: 0.814, at: T.stamp as [number, number, number], rot: [0, 0.03, -0.14], s: stampS, o: 1, ease: "in" },
    { p: 0.895, at: T.stamp as [number, number, number], rot: [0, 0.03, -0.14], s: stampS, o: 1 },
    gather(0.93),
    gather(1),
  ];
  plan.issue = appear(T.issue, [0, wide ? -0.08 : 0, 0], 0.84, 0.825, 0.85, wide ? [2, 0.15, -0.2] : [0, -0.4, 0]);
  const previewS = wide ? 0.66 : 0.68;
  plan.preview = [
    { p: 0, at: [T.preview[0], T.preview[1] - 0.6, T.preview[2]], rot: [0, wide ? -0.14 : 0, 0], s: previewS, o: 0 },
    { p: 0.85, at: [T.preview[0], T.preview[1] - 0.6, T.preview[2]], rot: [0, wide ? -0.14 : 0, 0], s: previewS, o: 0 },
    { p: 0.872, at: T.preview as [number, number, number], rot: [0, wide ? -0.12 : 0, 0], s: previewS, o: 1, ease: "out" },
    { p: 0.879, at: T.preview as [number, number, number], rot: [0, wide ? -0.12 : 0, 0], s: previewS, o: 1 },
    { p: 0.886, at: T.preview as [number, number, number], rot: [0, wide ? -0.12 : 0, 0], s: previewS, o: 0 },
    { p: 1, at: T.preview as [number, number, number], rot: [0, wide ? -0.12 : 0, 0], s: previewS, o: 0 },
  ];
  plan.previewPassed = [
    { p: 0, at: T.preview as [number, number, number], rot: [0, wide ? -0.12 : 0, 0], s: previewS, o: 0 },
    { p: 0.879, at: T.preview as [number, number, number], rot: [0, wide ? -0.12 : 0, 0], s: previewS, o: 0 },
    { p: 0.886, at: T.preview as [number, number, number], rot: [0, wide ? -0.12 : 0, 0], s: previewS, o: 1 },
    { p: 0.895, at: T.preview as [number, number, number], rot: [0, wide ? -0.12 : 0, 0], s: previewS, o: 1 },
    gather(0.93),
    gather(1),
  ];

  // The signed-off brief comes together, then goes back in the case.
  plan.brief = [
    { p: 0, at: CENTER, rot: [0, 0, 0], s: 0.4, o: 0 },
    { p: 0.9, at: CENTER, rot: [0, 0, 0], s: 0.4, o: 0 },
    { p: 0.925, at: [0, 0.8, 0.8], rot: [0, -0.05, 0], s: wide ? 0.7 : 0.8, o: 1 },
    { p: 0.935, at: [0, 0.84, 0.8], rot: [0, -0.05, 0], s: wide ? 0.7 : 0.8, o: 1 },
    { p: 0.962, at: [0.02, -0.29, 0.02], rot: flat(0.04), s: 0.6, o: 1, space: "case", via: [0, 1.5, 0.9], ease: "in" },
    { p: 1, at: [0.02, -0.29, 0.02], rot: flat(0.04), s: 0.6, o: 1, space: "case" },
  ];
  return plan;
}

/** Which cards a faint copper line joins, and when it draws itself. Lines run bottom to top, or side to side in
 * the layout named by `across`. */
const connectors: { from: CardName; to: CardName; start: number; end: number; across?: Layout }[] = [
  { from: "client", to: "builder", start: 0.772, end: 0.79 },
  { from: "builder", to: "revision", start: 0.782, end: 0.8 },
  { from: "revisionApproved", to: "issue", start: 0.825, end: 0.848, across: "wide" },
  { from: "issue", to: "preview", start: 0.852, end: 0.872, across: "tall" },
];

/* ------------------------------------------------------------------ geometry helpers */

function roundedRect<T extends Shape | Path>(target: T, width: number, depth: number, radius: number): T {
  const x = -width / 2;
  const y = -depth / 2;
  const r = Math.min(radius, width / 2, depth / 2);
  target.moveTo(x + r, y);
  target.lineTo(x + width - r, y);
  target.quadraticCurveTo(x + width, y, x + width, y + r);
  target.lineTo(x + width, y + depth - r);
  target.quadraticCurveTo(x + width, y + depth, x + width - r, y + depth);
  target.lineTo(x + r, y + depth);
  target.quadraticCurveTo(x, y + depth, x, y + depth - r);
  target.lineTo(x, y + r);
  target.quadraticCurveTo(x, y, x + r, y);
  return target;
}

/** Extrudes a plan shape upward (along y) and gives it soft creased normals. */
function upright(shape: Shape, height: number, bevel: number, curveSegments = 12) {
  const raw = new ExtrudeGeometry(shape, {
    depth: Math.max(0.001, height - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments,
  });
  raw.rotateX(-HALF_PI);
  raw.translate(0, bevel, 0);
  const geometry = toCreasedNormals(raw, Math.PI / 3);
  raw.dispose();
  return geometry;
}

function loopPoints(width: number, depth: number, radius: number, y: number, count = 96) {
  const shape = roundedRect(new Shape(), width, depth, radius);
  return shape.getSpacedPoints(count).map((point) => new Vector3(point.x, y, -point.y));
}

function texture(canvas: HTMLCanvasElement, anisotropy: number) {
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = anisotropy;
  map.minFilter = LinearMipmapLinearFilter;
  return map;
}

/* ------------------------------------------------------------------ the scene */

export async function createCaseScene(canvas: HTMLCanvasElement, options: Options): Promise<CaseScene> {
  const { compact, still } = options;
  try {
    await Promise.all([
      document.fonts.load('500 40px "Manrope Variable"'),
      document.fonts.load('700 40px "Manrope Variable"'),
      document.fonts.load('500 56px "Fraunces Variable"'),
      document.fonts.load('italic 400 34px "Fraunces Variable"'),
    ]);
  } catch {
    /* The sheets fall back to system fonts. */
  }
  setQuality(compact ? 0.72 : 1);

  const bloomOn = !compact && !still;
  const renderer = new WebGLRenderer({ canvas, antialias: !bloomOn, alpha: false, powerPreference: "high-performance" });
  const pixelRatio = Math.min(window.devicePixelRatio || 1, compact ? 1.6 : 1.5);
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 80);
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  room.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.55;

  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(thing: T) => {
    disposables.push(thing);
    return thing;
  };

  /* lights */
  const ambient = new AmbientLight(0xffe8d6, 0.18);
  const key = new DirectionalLight(0xffe2c4, 2.6);
  key.position.set(-4, 7, 6);
  const rim = new DirectionalLight(0xff8a4c, 2.6);
  rim.position.set(5, 2.5, -5);
  const fill = new DirectionalLight(0xffd2b0, 0.5);
  fill.position.set(4, -1, 5);
  const inner = new PointLight(0xffb36b, 0, 5, 1.6);
  scene.add(ambient, key, rim, fill);

  /* backdrop: the four environments, blended by one number */
  const backdropMaterial = keep(new ShaderMaterial({
    uniforms: {
      uEnv: { value: 0 },
      uTime: { value: 0 },
      uAspect: { value: 1 },
      uFocus: { value: new Vector2(0.65, 0.5) },
      uGlow: { value: 0 },
      cEspresso: { value: new Color("#0f0805") },
      cSilk: { value: new Color("#b7653a") },
      cWarm: { value: new Color("#2a160c") },
      cLamp: { value: new Color("#8a5430") },
      cIvory: { value: new Color("#f3ecdf") },
      cIvoryEdge: { value: new Color("#e6d9c6") },
      cLine: { value: new Color("#b58763") },
      cCopper: { value: new Color("#a4502a") },
      cCopperDeep: { value: new Color("#3a1206") },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.999, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uEnv; uniform float uTime; uniform float uAspect; uniform vec2 uFocus; uniform float uGlow;
      uniform vec3 cEspresso; uniform vec3 cSilk; uniform vec3 cWarm; uniform vec3 cLamp; uniform vec3 cIvory;
      uniform vec3 cIvoryEdge; uniform vec3 cLine; uniform vec3 cCopper; uniform vec3 cCopperDeep;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      // Draped silk: a slow height field of long diagonal folds, warped so no two folds match.
      float drape(vec2 p, float t) {
        p = mat2(0.86, -0.5, 0.5, 0.86) * p;
        vec2 w = p + 0.32 * vec2(sin(p.y * 1.6 + t * 0.11), sin(p.x * 1.1 - t * 0.09));
        float h = sin(w.x * 2.2 + w.y * 0.5 + t * 0.08);
        h += 0.5 * sin(w.x * 3.7 - w.y * 0.9 + 1.7 - t * 0.06);
        h += 0.2 * sin(w.x * 6.9 + w.y * 1.4 + 0.6 + t * 0.05);
        return h;
      }
      // Lit like satin: a broad soft sheen across each fold and a narrow highlight on its crest.
      vec2 satin(vec2 p, float t) {
        const float e = 0.01;
        float h = drape(p, t);
        vec2 g = vec2(drape(p + vec2(e, 0.0), t) - h, drape(p + vec2(0.0, e), t) - h) / e;
        vec3 n = normalize(vec3(-g * 0.17, 1.0));
        vec3 l = normalize(vec3(-0.5, 0.5, 0.7));
        vec3 hv = normalize(l + vec3(0.0, 0.0, 1.0));
        return vec2(max(dot(n, l), 0.0), pow(max(dot(n, hv), 0.0), 70.0));
      }
      vec3 env0(vec2 q, vec2 uv) {
        vec2 s = satin(q * 3.1 + vec2(0.6, 0.0), uTime);
        // The cloth lies across the right of the frame, away from the headline.
        float lay = smoothstep(-0.55, 0.55, q.x + 0.3 * q.y);
        vec3 cloth = cSilk * (0.03 + 0.62 * pow(s.x, 5.0)) + vec3(1.0, 0.74, 0.55) * s.y * 0.42;
        vec3 c = cEspresso + cloth * lay;
        vec2 v = uv - 0.5;
        return c * (1.0 - dot(v, v) * 1.2);
      }
      vec3 env1(vec2 q, vec2 uv) {
        vec2 d = uv - uFocus; d.x *= uAspect;
        vec3 c = mix(cWarm, cLamp, exp(-dot(d, d) * 3.2) * 0.85);
        c *= 0.94 + 0.08 * noise(uv * vec2(uAspect, 1.0) * 220.0);
        vec2 v = uv - 0.5;
        return c * (1.0 - dot(v, v) * 0.9);
      }
      vec3 env2(vec2 q, vec2 uv) {
        vec2 v = uv - 0.5;
        vec3 c = mix(cIvory, cIvoryEdge, smoothstep(0.1, 0.55, dot(v, v) * 1.6));
        c *= 0.985 + 0.02 * noise(uv * vec2(uAspect, 1.0) * 300.0);
        // Faint lines drifting across the workspace.
        float lines = 0.0;
        for (int i = 0; i < 5; i++) {
          float fi = float(i);
          float y = 0.12 + fi * 0.19 + 0.05 * sin(q.x * (1.1 + fi * 0.3) + uTime * (0.12 + fi * 0.03) + fi * 1.7);
          lines += smoothstep(0.0025, 0.0, abs(uv.y - y)) * (0.5 + 0.5 * sin(q.x * 3.0 - uTime * 0.4 + fi));
        }
        return mix(c, cLine, clamp(lines, 0.0, 1.0) * 0.16);
      }
      vec3 env3(vec2 q, vec2 uv) {
        vec2 d = uv - uFocus; d.x *= uAspect;
        float r = length(d);
        vec3 c = mix(cCopper, cCopperDeep, smoothstep(0.0, 0.95, r));
        vec2 s = satin(q * 2.6 + vec2(0.4, 0.1), uTime);
        c *= 0.82 + 0.3 * pow(s.x, 3.0);
        c += vec3(1.0, 0.76, 0.56) * s.y * 0.08;
        c += cCopper * uGlow * 0.35 * exp(-r * r * 6.0);
        return c;
      }
      vec3 envAt(float e, vec2 q, vec2 uv) {
        if (e < 0.5) return env0(q, uv);
        if (e < 1.5) return env1(q, uv);
        if (e < 2.5) return env2(q, uv);
        return env3(q, uv);
      }
      void main() {
        vec2 q = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);
        float lo = floor(uEnv);
        float t = uEnv - lo;
        vec3 color = envAt(lo, q, vUv);
        if (t > 0.001) color = mix(color, envAt(lo + 1.0, q, vUv), t);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    depthTest: false,
    depthWrite: false,
  }));
  const backdrop = new Mesh(keep(new PlaneGeometry(2, 2)), backdropMaterial);
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -10;
  scene.add(backdrop);

  /* materials */
  const grain = keep(new CanvasTexture(grainSheet().canvas));
  grain.wrapS = grain.wrapT = RepeatWrapping;
  grain.repeat.set(1.6, 1.6);
  // Espresso: nearly black, warm in the light, with a low waxed sheen.
  const leather = keep(new MeshPhysicalMaterial({
    color: new Color("#2a1209"),
    roughness: 0.56,
    sheen: 0.32,
    sheenColor: new Color("#8f4d2a"),
    sheenRoughness: 0.5,
    clearcoat: 0.16,
    clearcoatRoughness: 0.5,
    envMapIntensity: 0.75,
    bumpMap: grain,
    bumpScale: 0.6,
  }));
  const suede = keep(new MeshStandardMaterial({ color: new Color("#6b3519"), roughness: 1, envMapIntensity: 0.3 }));
  const suedeFloor = keep(new MeshStandardMaterial({ color: new Color("#7d4222"), roughness: 1, envMapIntensity: 0.3, side: DoubleSide }));
  const copper = keep(new MeshPhysicalMaterial({
    color: new Color("#c9804e"), metalness: 1, roughness: 0.26, clearcoat: 0.35, clearcoatRoughness: 0.2,
    emissive: new Color("#ff7a36"), emissiveIntensity: 0,
  }));
  const bead = keep(new MeshPhysicalMaterial({
    color: new Color("#c9804e"), metalness: 1, roughness: 0.3, emissive: new Color("#ff8a46"), emissiveIntensity: 0,
  }));
  const stitch = keep(new LineDashedMaterial({ color: new Color("#d6a37c"), dashSize: 0.05, gapSize: 0.035, transparent: true, opacity: 0.7 }));

  /* the case */
  const W = 3.0;
  const D = 2.1;
  const HB = 0.46;
  const HL = 0.26;
  const T = 0.075;
  const R = 0.2;

  const rig = new Group();
  scene.add(rig);
  const caseRoot = new Group();
  rig.add(caseRoot);
  const body = new Group();
  caseRoot.add(body);

  // Base: walls around an open interior, and a floor.
  const wallShape = roundedRect(new Shape(), W - 0.06, D - 0.06, R);
  wallShape.holes.push(roundedRect(new Path(), W - T * 2, D - T * 2, R - T * 0.6) );
  const walls = new Mesh(keep(upright(wallShape, HB, 0.03)), leather);
  walls.position.y = -HB;
  body.add(walls);
  const floor = new Mesh(keep(upright(roundedRect(new Shape(), W - 0.1, D - 0.1, R - 0.02), 0.07, 0.03)), leather);
  floor.position.y = -HB;
  body.add(floor);
  // The bevel pulls the wall's inner face in, so the cavity is a little smaller than the hole.
  const CW = W - T * 2 - 0.06;
  const CD = D - T * 2 - 0.06;
  const liningShape = roundedRect(new Shape(), CW + 0.012, CD + 0.012, R - T * 0.7);
  liningShape.holes.push(roundedRect(new Path(), CW - 0.02, CD - 0.02, R - T * 0.8) );
  const lining = new Mesh(keep(upright(liningShape, HB - 0.11, 0)), suede);
  lining.position.y = -HB + 0.07;
  body.add(lining);
  const liningFloor = new Mesh(keep(new ShapeGeometry(roundedRect(new Shape(), CW - 0.01, CD - 0.01, R - T * 0.8), 10)), suedeFloor);
  liningFloor.rotation.x = -HALF_PI;
  liningFloor.position.y = -HB + 0.075;
  body.add(liningFloor);

  // A copper bead along the seam, on the base and the lid.
  const beadPath = new CatmullRomCurve3(loopPoints(W - 0.02, D - 0.02, R, 0, 120), true);
  const beadGeometry = keep(new TubeGeometry(beadPath, 240, 0.016, 8, true));
  const baseBead = new Mesh(beadGeometry, bead);
  baseBead.position.y = -0.012;
  body.add(baseBead);

  // Handle on the front, with copper mounts.
  const handle = new Group();
  handle.position.set(0, -0.2, D / 2 - 0.01);
  body.add(handle);
  const grip = new Mesh(keep(new TorusGeometry(0.46, 0.072, 18, 64, Math.PI)), leather);
  // Forward and a little down, the way a handle hangs.
  grip.rotation.x = HALF_PI + 0.5;
  handle.add(grip);
  for (const x of [-0.46, 0.46]) {
    const mount = new Mesh(keep(new RoundedBoxGeometry(0.2, 0.16, 0.14, 3, 0.04)), copper);
    mount.position.set(x, 0, 0.03);
    handle.add(mount);
  }

  // Latches: a plate on the base, a catch on the lid, and a lever that flips up to lock them.
  const latchX = 1.02;
  const levers: Group[] = [];
  const plateGeometry = keep(new RoundedBoxGeometry(0.3, 0.22, 0.05, 3, 0.02));
  const leverGeometry = keep(new RoundedBoxGeometry(0.22, 0.3, 0.04, 3, 0.018));
  const catchGeometry = keep(new RoundedBoxGeometry(0.26, 0.1, 0.045, 3, 0.018));
  for (const x of [-latchX, latchX]) {
    const plate = new Mesh(plateGeometry, copper);
    plate.position.set(x, -0.15, D / 2 + 0.005);
    body.add(plate);
    const pivot = new Group();
    pivot.position.set(x, -0.24, D / 2 + 0.035);
    body.add(pivot);
    const lever = new Mesh(leverGeometry, copper);
    lever.position.set(0, 0.15, 0.002);
    pivot.add(lever);
    levers.push(pivot);
  }

  // The lid, hinged along the back edge.
  const lid = new Group();
  lid.position.set(0, 0, -D / 2);
  caseRoot.add(lid);
  const lidShell = new Mesh(keep(upright(roundedRect(new Shape(), W - 0.06, D - 0.06, R), HL, 0.04)), leather);
  lidShell.position.set(0, 0, D / 2);
  lid.add(lidShell);
  const lidLining = new Mesh(keep(new ShapeGeometry(roundedRect(new Shape(), W - 0.16, D - 0.16, R - 0.05), 10)), suedeFloor);
  lidLining.rotation.x = HALF_PI;
  lidLining.position.set(0, -0.002, D / 2);
  lid.add(lidLining);
  const lidBead = new Mesh(beadGeometry, bead);
  lidBead.position.set(0, 0.012, D / 2);
  lid.add(lidBead);
  for (const x of [-latchX, latchX]) {
    const hook = new Mesh(catchGeometry, copper);
    hook.position.set(x, 0.075, D + 0.008);
    lid.add(hook);
  }
  // The stitched panel and the embossed mark on top.
  const stitchLine = new Line(keep(new BufferGeometry().setFromPoints(loopPoints(W - 0.34, D - 0.34, R - 0.1, 0, 160))), stitch);
  stitchLine.computeLineDistances();
  stitchLine.position.set(0, HL + 0.002, D / 2);
  lid.add(stitchLine);
  const badgeMap = keep(texture(badgeSheet().canvas, anisotropy));
  const badge = new Mesh(keep(new PlaneGeometry(1.5, 0.375)), keep(new MeshStandardMaterial({
    map: badgeMap, transparent: true, roughness: 0.5, metalness: 0.35, depthWrite: false,
  })));
  badge.rotation.x = -HALF_PI;
  badge.position.set(0, HL + 0.004, D / 2 + 0.35);
  lid.add(badge);

  // Light inside the case.
  const glowMap = keep(new CanvasTexture(glowSheet().canvas));
  const innerGlow = new Mesh(keep(new PlaneGeometry(CW, CD)), keep(new MeshBasicMaterial({
    map: glowMap, color: new Color("#ffb070"), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false,
  })));
  innerGlow.rotation.x = -HALF_PI;
  innerGlow.position.y = -HB + 0.09;
  body.add(innerGlow);
  inner.position.set(0, -0.05, 0);
  caseRoot.add(inner);

  // The illuminated finish: a copper halo behind the case.
  const halo = new Mesh(keep(new PlaneGeometry(9, 9)), keep(new MeshBasicMaterial({
    map: glowMap, color: new Color("#ff9a5a"), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false,
  })));
  halo.position.set(0, 0.2, -2.5);
  rig.add(halo);

  // A soft shadow below, so the case floats.
  const shadowMap = keep(new CanvasTexture(shadowSheet().canvas));
  const floorShadow = new Mesh(keep(new PlaneGeometry(4.4, 3.4)), keep(new MeshBasicMaterial({
    map: shadowMap, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false,
  })));
  floorShadow.rotation.x = -HALF_PI;
  rig.add(floorShadow);

  /* cards */
  type Card = { name: CardName; group: Group; face: Mesh; shadow: Mesh; material: MeshBasicMaterial; shadowMaterial: MeshBasicMaterial; plan: Key[] };
  const cards = new Map<CardName, Card>();
  const cardRoot = new Group();
  scene.add(cardRoot);
  let layout: Layout = "wide";
  let planned = false;

  function buildCards() {
    const sheets: Sheets = drawSheets();
    const shadowGeometry = keep(new PlaneGeometry(1, 1));
    (Object.keys(sheets) as CardName[]).forEach((name, index) => {
      const sheet: Sheet = sheets[name];
      const map = keep(texture(sheet.canvas, anisotropy));
      const material = keep(new MeshBasicMaterial({ map, transparent: true, depthWrite: true, alphaTest: 0.02 }));
      const width = sheet.width / PX_PER_UNIT;
      const height = sheet.height / PX_PER_UNIT;
      const face = new Mesh(keep(new PlaneGeometry(width, height)), material);
      const shadowMaterial = keep(new MeshBasicMaterial({ map: shadowMap, color: 0x2a1408, transparent: true, opacity: 0, depthWrite: false }));
      const shadow = new Mesh(shadowGeometry, shadowMaterial);
      shadow.scale.set(width * 1.32, height * 1.32, 1);
      shadow.position.set(0.04, -0.08, -0.03);
      const group = new Group();
      group.add(shadow, face);
      group.renderOrder = index;
      group.visible = false;
      cardRoot.add(group);
      cards.set(name, { name, group, face, shadow, material, shadowMaterial, plan: [] });
    });
  }

  function applyPlan() {
    const plan = cardPlan(layout);
    cards.forEach((card) => {
      card.plan = plan[card.name] ?? [];
    });
  }

  /* connectors: faint copper lines that draw themselves between cards */
  const linkMaterial = keep(new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new Color("#a8562c") }, uOpacity: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float along; varying float vAlong;
      void main() { vAlong = along; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uColor; uniform float uOpacity; varying float vAlong;
      void main() {
        float dash = step(0.45, fract(vAlong * 9.0 - uTime * 0.6));
        gl_FragColor = vec4(uColor, uOpacity * (0.35 + 0.65 * dash));
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  }));
  const LINK_POINTS = 40;
  const links = connectors.map((connector) => {
    const geometry = keep(new BufferGeometry());
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(LINK_POINTS * 3), 3));
    const along = new Float32Array(LINK_POINTS);
    for (let i = 0; i < LINK_POINTS; i += 1) along[i] = i / (LINK_POINTS - 1);
    geometry.setAttribute("along", new BufferAttribute(along, 1));
    const line = new Line(geometry, linkMaterial);
    line.frustumCulled = false;
    line.visible = false;
    scene.add(line);
    return { ...connector, line, geometry };
  });

  /* composer */
  let composer: EffectComposer | null = null;
  let bloom: UnrealBloomPass | null = null;
  if (bloomOn) {
    composer = new EffectComposer(renderer, new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }));
    composer.setPixelRatio(pixelRatio);
    composer.addPass(new RenderPass(scene, camera));
    // The high pass keeps whole pixels above the threshold, so it sits above paper white: only copper glints
    // and the lit interior bloom, never the cards.
    bloom = new UnrealBloomPass(new Vector2(1, 1), 0.4, 0.6, 1.02);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  /* state */
  const state = {
    target: clamp01(options.progress),
    p: clamp01(options.progress),
    time: 0,
    last: performance.now(),
    frame: 0,
    running: true,
    px: 0,
    py: 0,
    tx: 0,
    ty: 0,
    pointer: false,
    width: 0,
    height: 0,
    ingest: null as null | {
      start: number; mesh: Mesh; from: Vector3; fromScale: number; resolve: () => void; resolved: boolean;
      map: Texture; geometry: BufferGeometry; material: Material;
    },
  };

  const caseValues = [0, 0, 0, 0, 0, 0, 0];
  const cameraValues = [0, 0, 0, 0, 0, 0, 0, 0];
  const envValue = [0];
  const tmpV = new Vector3();
  const tmpV2 = new Vector3();
  const tmpQ = new Quaternion();
  const tmpE = new Euler();
  const caseQuat = new Quaternion();
  const caseScale = new Vector3();
  const caseMatrix = new Matrix4();
  const target = new Vector3();
  const raycaster = new Raycaster();

  type Pose = { pos: Vector3; quat: Quaternion; scale: number; opacity: number };
  const poseA: Pose = { pos: new Vector3(), quat: new Quaternion(), scale: 1, opacity: 1 };
  const poseB: Pose = { pos: new Vector3(), quat: new Quaternion(), scale: 1, opacity: 1 };

  function keyPose(out: Pose, key: Key) {
    const [rx, ry, rz] = key.rot ?? [0, 0, 0];
    tmpQ.setFromEuler(tmpE.set(rx, ry, rz));
    if (key.space === "case") {
      out.pos.set(key.at[0], key.at[1], key.at[2]).applyMatrix4(caseMatrix);
      out.quat.copy(caseQuat).multiply(tmpQ);
      out.scale = (key.s ?? 1) * caseScale.x;
    } else {
      out.pos.set(key.at[0], key.at[1], key.at[2]);
      out.quat.copy(tmpQ);
      out.scale = key.s ?? 1;
    }
    out.opacity = key.o ?? 1;
  }

  function placeCard(card: Card, p: number, envNow: number) {
    const plan = card.plan;
    if (!plan.length) {
      card.group.visible = false;
      return;
    }
    let a = plan[0];
    let b = plan[0];
    let t = 0;
    if (p <= plan[0].p) a = b = plan[0];
    else if (p >= plan[plan.length - 1].p) a = b = plan[plan.length - 1];
    else {
      for (let i = 0; i < plan.length - 1; i += 1) {
        if (p <= plan[i + 1].p) {
          a = plan[i];
          b = plan[i + 1];
          t = easeBy((p - a.p) / Math.max(1e-6, b.p - a.p), b.ease);
          break;
        }
      }
    }
    keyPose(poseA, a);
    if (a !== b) {
      keyPose(poseB, b);
      const pos = card.group.position;
      if (b.via) {
        // Quadratic bezier through the control point.
        const u = 1 - t;
        tmpV.set(b.via[0], b.via[1], b.via[2]);
        pos.set(
          u * u * poseA.pos.x + 2 * u * t * tmpV.x + t * t * poseB.pos.x,
          u * u * poseA.pos.y + 2 * u * t * tmpV.y + t * t * poseB.pos.y,
          u * u * poseA.pos.z + 2 * u * t * tmpV.z + t * t * poseB.pos.z,
        );
      } else pos.lerpVectors(poseA.pos, poseB.pos, t);
      card.group.quaternion.slerpQuaternions(poseA.quat, poseB.quat, t);
      card.group.scale.setScalar(lerp(poseA.scale, poseB.scale, t));
      card.material.opacity = lerp(poseA.opacity, poseB.opacity, t);
    } else {
      card.group.position.copy(poseA.pos);
      card.group.quaternion.copy(poseA.quat);
      card.group.scale.setScalar(poseA.scale);
      card.material.opacity = poseA.opacity;
    }
    const visible = card.material.opacity > 0.004;
    card.group.visible = visible;
    if (!visible) return;
    // Paper takes the room's light: warm lamplight in the dark chapters, plain daylight on the ivory desk.
    const ivory = Math.max(0, 1 - Math.abs(envNow - 2));
    card.material.color.setRGB(lerp(0.95, 1, ivory), lerp(0.905, 1, ivory), lerp(0.83, 1, ivory));
    card.shadowMaterial.opacity = card.material.opacity * (0.12 + 0.2 * ivory);
    if (!still) {
      // A slow drift, so hovering paper never looks pasted on.
      const phase = card.group.renderOrder * 1.7;
      card.group.position.y += Math.sin(state.time * 0.8 + phase) * 0.018;
    }
  }

  function anchor(name: CardName, out: Vector3, side: "top" | "bottom" | "left" | "right") {
    const card = cards.get(name);
    if (!card) return out.set(0, 0, 0);
    const geometry = card.face.geometry as PlaneGeometry;
    const { width, height } = geometry.parameters;
    const x = side === "left" ? -width / 2 : side === "right" ? width / 2 : 0;
    const y = side === "top" ? height / 2 : side === "bottom" ? -height / 2 : 0;
    return card.face.localToWorld(out.set(x, y, 0.01));
  }

  function placeLinks(p: number) {
    const fadeOut = 1 - span(p, 0.895, 0.915);
    links.forEach((link) => {
      const grow = window01(p, link.start, link.end);
      const from = cards.get(link.from);
      const to = cards.get(link.to);
      const show = grow > 0 && fadeOut > 0 && from?.group.visible && to?.group.visible;
      link.line.visible = Boolean(show);
      if (!show) return;
      const sideways = link.across === layout;
      anchor(link.from, tmpV, sideways ? "right" : "bottom");
      anchor(link.to, tmpV2, sideways ? "left" : "top");
      const positions = link.geometry.getAttribute("position") as BufferAttribute;
      const drawn = Math.max(2, Math.round(LINK_POINTS * grow));
      for (let i = 0; i < LINK_POINTS; i += 1) {
        const u = Math.min(i, drawn - 1) / (LINK_POINTS - 1);
        // A gentle sag, like a thread between two pins.
        const sag = Math.sin(u * Math.PI) * 0.18;
        positions.setXYZ(i, lerp(tmpV.x, tmpV2.x, u), lerp(tmpV.y, tmpV2.y, u) - sag, lerp(tmpV.z, tmpV2.z, u) + 0.02);
      }
      positions.needsUpdate = true;
      link.geometry.setDrawRange(0, drawn);
    });
    linkMaterial.uniforms.uOpacity.value = fadeOut * 0.9;
  }

  function layoutFor(width: number, height: number): Layout {
    return width / height < 0.85 ? "tall" : "wide";
  }

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height || (width === state.width && height === state.height)) return;
    state.width = width;
    state.height = height;
    renderer.setSize(width, height, false);
    composer?.setSize(width, height);
    bloom?.setSize(width * pixelRatio, height * pixelRatio);
    camera.aspect = width / height;
    backdropMaterial.uniforms.uAspect.value = width / height;
    const next = layoutFor(width, height);
    if (next !== layout || !planned) {
      layout = next;
      planned = true;
      applyPlan();
    }
  }

  function pose(p: number) {
    // The case.
    sample(casePose[layout], p, caseValues);
    const ingest = state.ingest;
    const ingestT = ingest ? clamp01((state.time - ingest.start) / 1.9) : 0;
    const ingestOpen = ingest ? span(ingestT, 0.04, 0.24) * (1 - easeIn(window01(ingestT, 0.6, 0.78))) : 0;
    const bounce = pulse(p, 0.9895, 0.0035) + (ingest ? pulse(ingestT, 0.86, 0.03) : 0);
    const float = still ? 0 : (1 - 0.7 * span(p, 0.3, 0.42) * (1 - span(p, 0.93, 1))) * Math.sin(state.time * 0.9);
    caseRoot.position.set(caseValues[0], caseValues[1] + float * 0.06 - bounce * 0.03, caseValues[2]);
    caseRoot.rotation.set(
      caseValues[3] + ingestOpen * 0.22 + bounce * 0.02 + (still ? 0 : Math.sin(state.time * 0.7) * 0.012),
      caseValues[4] + state.tx * 0.16 * (1 - span(p, 0.3, 0.4) * (1 - span(p, 0.95, 1))),
      caseValues[5] + (still ? 0 : Math.sin(state.time * 0.55) * 0.012),
    );
    caseRoot.scale.setScalar(caseValues[6]);
    lid.rotation.x = -Math.max(lidAngle(p), ingestOpen * 1.45);
    const latch = Math.max(latchAngle(p), ingest ? LATCH_OPEN * span(ingestT, 0, 0.12) * (1 - easeOut(window01(ingestT, 0.78, 0.86))) : 0);
    levers.forEach((lever) => {
      lever.rotation.x = latch;
    });
    caseRoot.updateMatrixWorld(true);
    caseMatrix.copy(caseRoot.matrixWorld);
    caseRoot.matrixWorld.decompose(tmpV, caseQuat, caseScale);
    floorShadow.position.set(caseValues[0], caseValues[1] - 1.35, caseValues[2]);
    floorShadow.scale.setScalar(caseValues[6] * (1 - float * 0.04));

    // Light: the interior glows while the case is open; the finish lights the copper.
    const open = Math.max(span(p, 0.31, 0.38) * (1 - span(p, 0.956, 0.972)), ingestOpen);
    const finish = span(p, 0.95, 1);
    const glint = pulse(p, 0.989, 0.005) + (ingest ? pulse(ingestT, 0.87, 0.04) : 0);
    inner.intensity = open * 2.4;
    (innerGlow.material as MeshBasicMaterial).opacity = open * 0.2;
    copper.emissiveIntensity = glint * 1.4 + finish * 0.1;
    bead.emissiveIntensity = finish * 0.9 + glint * 0.6;
    rim.intensity = 2.6 + finish * 2.2;
    (halo.material as MeshBasicMaterial).opacity = finish * 0.22;

    // The environment.
    sample(envTrack, p, envValue);
    const env = envValue[0];
    const ivory = Math.max(0, 1 - Math.abs(env - 2));
    backdropMaterial.uniforms.uEnv.value = env;
    backdropMaterial.uniforms.uGlow.value = finish;
    (floorShadow.material as MeshBasicMaterial).opacity = 0.5 - ivory * 0.32;
    key.intensity = 2.6 + ivory * 0.4;
    ambient.intensity = 0.18 + ivory * 0.5;
    if (bloom) bloom.strength = (0.4 + finish * 0.3) * (1 - ivory);
    options.onTone?.(env);

    // The camera.
    sample(cameraPose[layout], p, cameraValues);
    const fit = layout === "tall" ? Math.max(1, 0.5 / camera.aspect) : Math.max(1, 1.45 / camera.aspect);
    target.set(cameraValues[3], cameraValues[4], cameraValues[5]);
    camera.position.set(cameraValues[0], cameraValues[1], cameraValues[2]).sub(target).multiplyScalar(fit).add(target);
    camera.position.x += state.tx * 0.3;
    camera.position.y += state.ty * 0.18;
    camera.lookAt(target);
    const w = state.width || 1;
    const h = state.height || 1;
    camera.setViewOffset(w, h, -cameraValues[6] * w, cameraValues[7] * h, w, h);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // Where the case sits on screen, for the lamp in the backdrop.
    tmpV.copy(caseRoot.position).project(camera);
    backdropMaterial.uniforms.uFocus.value.set(tmpV.x * 0.5 + 0.5, tmpV.y * 0.5 + 0.5);

    // The papers.
    cards.forEach((card) => placeCard(card, p, env));
    placeLinks(p);
    if (ingest) placeIngest(ingest, ingestT);
  }

  function placeIngest(ingest: NonNullable<typeof state.ingest>, t: number) {
    const fly = easeBy(window01(t, 0.1, 0.62), "smooth");
    // The sheet arcs from the form into the open case.
    tmpV2.set(0.0, -0.3, 0.05).applyMatrix4(caseMatrix);
    const mid = tmpV.copy(ingest.from).lerp(tmpV2, 0.5);
    mid.y += 1.6;
    const u = 1 - fly;
    ingest.mesh.position.set(
      u * u * ingest.from.x + 2 * u * fly * mid.x + fly * fly * tmpV2.x,
      u * u * ingest.from.y + 2 * u * fly * mid.y + fly * fly * tmpV2.y,
      u * u * ingest.from.z + 2 * u * fly * mid.z + fly * fly * tmpV2.z,
    );
    tmpQ.setFromEuler(tmpE.set(-HALF_PI, 0, 0.06));
    poseB.quat.copy(caseQuat).multiply(tmpQ);
    ingest.mesh.quaternion.copy(camera.quaternion).slerp(poseB.quat, fly);
    ingest.mesh.scale.setScalar(lerp(ingest.fromScale, 0.55 * caseScale.x, fly));
    ingest.mesh.visible = t < 0.74;
    if (t >= 0.64 && !ingest.resolved) {
      ingest.resolved = true;
      ingest.resolve();
    }
  }

  function draw() {
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }

  function render() {
    resize();
    pose(state.p);
    draw();
  }

  function frame(now: number) {
    state.frame = 0;
    const dt = Math.min(0.05, (now - state.last) / 1000);
    state.last = now;
    state.time += dt;
    // Big jumps (a link to the demo, a refresh mid-page) land at once; scrolling eases.
    if (Math.abs(state.target - state.p) > 0.12) state.p = state.target;
    else state.p = damp(state.p, state.target, 10, dt);
    if (Math.abs(state.p - state.target) < 0.00005) state.p = state.target;
    state.tx = damp(state.tx, state.pointer ? state.px : 0, 2.2, dt);
    state.ty = damp(state.ty, state.pointer ? state.py : 0, 2.2, dt);
    backdropMaterial.uniforms.uTime.value = state.time;
    linkMaterial.uniforms.uTime.value = state.time;
    render();
    if (state.ingest && state.time - state.ingest.start > 1.9) finishIngest();
    if (state.running && !document.hidden) state.frame = requestAnimationFrame(frame);
  }

  function finishIngest() {
    const ingest = state.ingest;
    if (!ingest) return;
    if (!ingest.resolved) ingest.resolve();
    scene.remove(ingest.mesh);
    ingest.map.dispose();
    ingest.geometry.dispose();
    ingest.material.dispose();
    state.ingest = null;
  }

  function start() {
    if (still || state.frame || !state.running || document.hidden) return;
    state.last = performance.now();
    state.frame = requestAnimationFrame(frame);
  }

  if (!still) buildCards();
  resize();
  applyPlan();
  render();
  start();

  const onVisibility = () => start();
  document.addEventListener("visibilitychange", onVisibility);
  const sizer = new ResizeObserver(() => {
    if (!state.frame) render();
  });
  sizer.observe(canvas);

  return {
    setProgress(value) {
      state.target = clamp01(value);
      if (still) {
        state.p = state.target;
        render();
      }
    },
    setPointer(x, y) {
      state.pointer = true;
      state.px = Math.max(-1, Math.min(1, x));
      state.py = Math.max(-1, Math.min(1, y));
    },
    releasePointer() {
      state.pointer = false;
    },
    ingest(text, from) {
      if (still) return Promise.resolve();
      finishIngest();
      const sheet = userSheet(text);
      const map = texture(sheet.canvas, anisotropy);
      const geometry = new PlaneGeometry(sheet.width / PX_PER_UNIT, sheet.height / PX_PER_UNIT);
      const material = new MeshBasicMaterial({ map, transparent: true, depthWrite: true, alphaTest: 0.02 });
      const mesh = new Mesh(geometry, material);
      mesh.renderOrder = 50;
      scene.add(mesh);
      // Start where the form is: a point along the ray through its centre, sized to match it.
      const distance = 6;
      const rect = from ?? new DOMRect(state.width * 0.25, state.height * 0.5, state.width * 0.3, state.height * 0.2);
      const ndc = new Vector2(((rect.left + rect.width / 2) / state.width) * 2 - 1, -((rect.top + rect.height / 2) / state.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const origin = raycaster.ray.at(distance, new Vector3());
      const visibleHeight = 2 * distance * Math.tan((camera.fov * Math.PI) / 360);
      const fromScale = Math.max(0.2, (rect.width / state.height) * visibleHeight / (sheet.width / PX_PER_UNIT));
      return new Promise<void>((resolve) => {
        state.ingest = { start: state.time, mesh, from: origin, fromScale, resolve, resolved: false, map, geometry, material };
        if (!state.frame) {
          state.last = performance.now();
          state.frame = requestAnimationFrame(frame);
        }
      });
    },
    setRunning(on) {
      state.running = on;
      if (on) start();
      else {
        cancelAnimationFrame(state.frame);
        state.frame = 0;
      }
    },
    destroy() {
      cancelAnimationFrame(state.frame);
      state.frame = 0;
      sizer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      finishIngest();
      for (const thing of disposables) thing.dispose();
      environment.dispose();
      pmrem.dispose();
      bloom?.dispose();
      composer?.dispose();
      renderer.dispose();
    },
  };
}
