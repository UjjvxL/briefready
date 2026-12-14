// The landing hero: a client's words drift as slips of paper and, as the visitor scrolls, settle onto one
// agreed brief. Loaded on demand from landing.tsx; the page shows a static brief when WebGL or motion
// is unavailable. Progress t (0..1) comes from the hero's scroll position.
import {
  CanvasTexture, DirectionalLight, DoubleSide, Euler, Group, HemisphereLight, Mesh, MeshStandardMaterial, NoToneMapping,
  PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial, SRGBColorSpace, Vector3, VSMShadowMap, WebGLRenderer,
} from "three";
import { brief, phrases } from "./landing-copy";

export type PaperScene = {
  setProgress(value: number): void;
  setPointer(x: number, y: number): void;
  releasePointer(): void;
  destroy(): void;
};

const ink = "#24160f";
const inkSoft = "#85705f";
const paper = "#fffdf9";
const copper = "#b4552b";
const cream = "#fff1e4";

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number) => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};
const damp = (current: number, target: number, rate: number, dt: number) => current + (target - current) * (1 - Math.exp(-rate * dt));

// A small seeded generator so the cloud looks the same on every visit.
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], random: () => number) {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function sheet(width: number, height: number) {
  const element = document.createElement("canvas");
  element.width = width;
  element.height = height;
  const g = element.getContext("2d") as CanvasRenderingContext2D;
  g.fillStyle = paper;
  g.fillRect(0, 0, width, height);
  // Faint fibres so the paper reads as paper under the light.
  const random = seeded(width * 31 + height);
  g.globalAlpha = 0.05;
  for (let i = 0, n = (width * height) / 700; i < n; i += 1) {
    g.fillStyle = i % 2 ? "#8a5a3a" : "#ffffff";
    g.fillRect(random() * width, random() * height, 1 + random() * 2, 1);
  }
  g.globalAlpha = 1;
  return { element, g };
}

function wrap(g: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? line + " " + word : word;
    if (g.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function texture(element: HTMLCanvasElement) {
  const map = new CanvasTexture(element);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

function slipTexture(text: string) {
  const width = 512;
  const height = 224;
  const { element, g } = sheet(width, height);
  g.fillStyle = ink;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = 'italic 500 46px "Fraunces Variable", Georgia, serif';
  const lines = wrap(g, text, 440);
  lines.forEach((line, index) => g.fillText(line, width / 2, height / 2 + (index - (lines.length - 1) / 2) * 54));
  return texture(element);
}

function briefTexture() {
  // Drawn at 1024 by 1356 and scaled up, so the text stays crisp on dense screens.
  const width = 1024;
  const height = 1356;
  const margin = 92;
  const { element, g } = sheet(width * 1.5, height * 1.5);
  g.scale(1.5, 1.5);
  g.textBaseline = "alphabetic";
  g.fillStyle = inkSoft;
  g.font = '600 26px "Manrope Variable", sans-serif';
  g.fillText(brief.label, margin, 118);
  g.textAlign = "right";
  g.fillText(brief.agreed, width - margin, 118);
  g.textAlign = "left";
  g.fillStyle = ink;
  g.font = '500 86px "Fraunces Variable", Georgia, serif';
  g.fillText(brief.title, margin - 4, 238);

  let y = 318;
  g.fillStyle = "rgba(58,33,20,0.18)";
  g.fillRect(margin, y, width - margin * 2, 2);
  for (const [label, value] of brief.rows) {
    g.fillStyle = inkSoft;
    g.font = '600 26px "Manrope Variable", sans-serif';
    g.fillText(label, margin, y + 52);
    g.fillStyle = ink;
    g.font = '500 37px "Manrope Variable", sans-serif';
    const lines = wrap(g, value, width - margin * 2);
    lines.forEach((line, index) => g.fillText(line, margin, y + 104 + index * 46));
    y += 104 + lines.length * 46 + 22;
    g.fillStyle = "rgba(58,33,20,0.12)";
    g.fillRect(margin, y, width - margin * 2, 2);
  }

  // The client's approval, as a stamp at the foot of the page.
  g.font = '700 30px "Manrope Variable", sans-serif';
  const stampWidth = g.measureText(brief.stamp).width + 104;
  const stampY = height - 170;
  g.fillStyle = copper;
  g.beginPath();
  if (typeof g.roundRect === "function") g.roundRect(margin, stampY, stampWidth, 72, 36);
  else g.rect(margin, stampY, stampWidth, 72);
  g.fill();
  g.fillStyle = cream;
  g.fillText(brief.stamp, margin + 76, stampY + 46);
  g.strokeStyle = cream;
  g.lineWidth = 4;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(margin + 30, stampY + 37);
  g.lineTo(margin + 42, stampY + 49);
  g.lineTo(margin + 60, stampY + 26);
  g.stroke();
  return texture(element);
}

type Slip = {
  mesh: Mesh;
  material: MeshStandardMaterial;
  start: Vector3;
  end: Vector3;
  tilt: Euler;
  from: number;
  phase: number;
  lift: number;
};

export async function createPaperScene(canvas: HTMLCanvasElement, options: { compact: boolean; progress: number }): Promise<PaperScene> {
  try {
    await Promise.all([
      document.fonts.load('italic 500 46px "Fraunces Variable"'),
      document.fonts.load('500 86px "Fraunces Variable"'),
      document.fonts.load('600 26px "Manrope Variable"'),
    ]);
  } catch {
    /* The textures fall back to the system fonts. */
  }

  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(options.compact ? 1.5 : 1.75, window.devicePixelRatio || 1));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;

  const scene = new Scene();
  const camera = new PerspectiveCamera(26, 1, 0.1, 60);
  camera.position.set(0, 0, 13);
  camera.lookAt(0, 0, 0);

  // Daylight from the upper left, as on a desk by a window.
  scene.add(new HemisphereLight(0xffffff, 0xf1e6da, 2.2));
  // Mostly from the front, so each shadow stays close under its sheet of paper.
  const key = new DirectionalLight(0xfff3e6, 1.5);
  key.position.set(-2.5, 3.5, 12);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 24;
  key.shadow.blurSamples = 24;
  key.shadow.bias = -0.0005;
  Object.assign(key.shadow.camera, { left: -5.5, right: 5.5, top: 5.5, bottom: -5.5, near: 1, far: 40 });
  scene.add(key);

  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(thing: T) => {
    disposables.push(thing);
    return thing;
  };

  const group = new Group();
  scene.add(group);

  // The desk is invisible: it shows only the shadows the paper casts on it.
  const desk = new Mesh(
    track(new PlaneGeometry(60, 60)),
    track(new ShadowMaterial({ color: 0x3a1d10, opacity: 0.09, transparent: true })),
  );
  desk.position.z = -1.3;
  desk.receiveShadow = true;
  group.add(desk);

  const briefMaterial = track(new MeshStandardMaterial({ map: track(briefTexture()), roughness: 0.94, metalness: 0, transparent: true, opacity: 0 }));
  briefMaterial.shadowSide = DoubleSide;
  const page = new Mesh(track(new PlaneGeometry(3.1, 4.1)), briefMaterial);
  page.position.z = -0.9;
  page.castShadow = true;
  page.visible = false;
  group.add(page);
  // Beside the copy the stage is narrow, so the scene sits a little to the right of its centre.
  group.position.x = options.compact ? 0 : 0.35;

  const random = seeded(7);
  const count = options.compact ? 14 : phrases.length;
  const cells = shuffle(Array.from({ length: 24 }, (_, index) => [index % 6, Math.floor(index / 6)]), random);
  const order = shuffle(Array.from({ length: count }, (_, index) => index), random);
  const slipGeometry = track(new PlaneGeometry(1.5, 0.656));
  const slips: Slip[] = phrases.slice(0, count).map((text, index) => {
    const [column, row] = cells[index];
    const start = new Vector3(
      (column - 2.5) * 0.72 + (random() - 0.5) * 0.5,
      (1.5 - row) * 1.25 + (random() - 0.5) * 0.6,
      -0.2 + random() * 1.5,
    );
    const end = new Vector3(
      -1 + (index % 3) * 1 + (random() - 0.5) * 0.24,
      1.42 - Math.floor(index / 3) * 0.42 + (random() - 0.5) * 0.12,
      -0.9 + 0.012 + index * 0.004,
    );
    const tilt = new Euler((random() - 0.5) * 0.5, (random() - 0.5) * 0.6, (random() - 0.5) * 0.8);
    const material = track(new MeshStandardMaterial({
      map: track(slipTexture(text)), roughness: 0.94, metalness: 0, side: DoubleSide, transparent: true, opacity: 0,
    }));
    material.shadowSide = DoubleSide;
    const mesh = new Mesh(slipGeometry, material);
    mesh.castShadow = true;
    mesh.position.copy(start);
    mesh.rotation.copy(tilt);
    group.add(mesh);
    return { mesh, material, start, end, tilt, from: 0.08 + 0.5 * (order[index] / count), phase: random() * Math.PI * 2, lift: 0.4 + random() * 0.6 };
  });

  const state = {
    target: clamp01(options.progress),
    t: clamp01(options.progress),
    intro: 0,
    born: performance.now(),
    pointer: false,
    px: 0,
    py: 0,
    tx: 0,
    ty: 0,
    clock: 0,
    last: performance.now(),
    frame: 0,
    visible: true,
    width: 0,
    height: 0,
  };
  const position = new Vector3();

  function pose(dt: number) {
    const t = state.t;
    // The page arrives first; the words then land on it one by one and are absorbed.
    const pageIn = smooth((t - 0.14) / 0.26);
    briefMaterial.opacity = pageIn;
    page.visible = pageIn > 0.001;
    page.castShadow = pageIn > 0.35;
    page.scale.setScalar(0.965 + 0.035 * pageIn);

    for (let index = 0; index < slips.length; index += 1) {
      const slip = slips[index];
      const landing = smooth((t - slip.from) / 0.42);
      const entrance = smooth(state.intro * 1.6 - (index / slips.length) * 0.6);
      const loose = 1 - landing;
      const absorbed = smooth((landing - 0.74) / 0.26);
      // Each slip arcs from its place in the cloud down onto the page.
      position.copy(slip.start).lerp(slip.end, landing);
      position.y += Math.sin(landing * Math.PI) * slip.lift;
      position.z += Math.sin(landing * Math.PI) * 0.6;
      // On load the cloud gathers from further away.
      position.x += slip.start.x * 0.45 * (1 - entrance);
      position.y += slip.start.y * 0.45 * (1 - entrance);
      position.z -= 2.2 * (1 - entrance);
      // While loose, the slips breathe.
      position.y += Math.sin(state.clock * 0.65 + slip.phase) * 0.08 * loose;
      position.x += Math.cos(state.clock * 0.5 + slip.phase * 1.7) * 0.05 * loose;
      slip.mesh.position.copy(position);
      slip.mesh.rotation.set(
        slip.tilt.x * loose + Math.sin(state.clock * 0.6 + slip.phase) * 0.05 * loose,
        slip.tilt.y * loose + Math.cos(state.clock * 0.45 + slip.phase) * 0.06 * loose,
        slip.tilt.z * loose + Math.sin(state.clock * 0.5 + slip.phase * 1.3) * 0.04 * loose,
      );
      slip.mesh.scale.setScalar(1 - 0.34 * landing);
      const opacity = entrance * (1 - absorbed);
      slip.material.opacity = opacity;
      slip.mesh.visible = opacity > 0.01;
      slip.mesh.castShadow = opacity > 0.4;
    }

    // The cloud leans toward the pointer; the finished page lies flat.
    const weight = 1 - smooth((t - 0.1) / 0.5);
    const aimX = state.pointer ? state.px : Math.sin(state.clock * 0.22) * 0.35;
    const aimY = state.pointer ? state.py : Math.cos(state.clock * 0.19) * 0.3;
    state.tx = damp(state.tx, aimX, 3, dt);
    state.ty = damp(state.ty, aimY, 3, dt);
    group.rotation.y = state.tx * 0.1 * weight;
    group.rotation.x = -state.ty * 0.07 * weight;
  }

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height || (width === state.width && height === state.height)) return;
    state.width = width;
    state.height = height;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    // Tall, narrow canvases show the scene a little smaller; short, wide ones (phones) a little larger.
    group.scale.setScalar(Math.max(0.78, Math.min(1.2, camera.aspect / 0.92)));
  }

  function render(now: number) {
    state.frame = 0;
    const dt = Math.min(0.05, (now - state.last) / 1000);
    state.last = now;
    state.clock += dt;
    state.intro = Math.min(1, (now - state.born) / 1500);
    state.t = damp(state.t, state.target, 7, dt);
    resize();
    pose(dt);
    renderer.render(scene, camera);
    if (state.visible && !document.hidden) state.frame = requestAnimationFrame(render);
  }

  function start() {
    if (state.frame || !state.visible || document.hidden) return;
    state.last = performance.now();
    state.frame = requestAnimationFrame(render);
  }

  const visibility = new IntersectionObserver(([entry]) => {
    state.visible = entry.isIntersecting;
    if (state.visible) start();
  });
  visibility.observe(canvas);
  const onVisibility = () => start();
  document.addEventListener("visibilitychange", onVisibility);
  const sizer = new ResizeObserver(() => {
    resize();
    if (!state.frame) {
      pose(0);
      renderer.render(scene, camera);
    }
  });
  sizer.observe(canvas);

  resize();
  pose(0);
  renderer.render(scene, camera);
  start();

  return {
    setProgress(value) {
      state.target = clamp01(value);
      start();
    },
    setPointer(x, y) {
      state.pointer = true;
      state.px = Math.max(-1, Math.min(1, x));
      state.py = Math.max(-1, Math.min(1, y));
    },
    releasePointer() {
      state.pointer = false;
    },
    destroy() {
      cancelAnimationFrame(state.frame);
      visibility.disconnect();
      sizer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      for (const thing of disposables) thing.dispose();
      renderer.dispose();
    },
  };
}
