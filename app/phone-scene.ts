// The 3D phone in the landing page's "How it works" section. It turns as the visitor scrolls and shows
// the client's side of each step: the chat, the scope decision, the approval and the check. Loaded on
// demand from landing.tsx, which shows the same steps as plain HTML when WebGL or motion is unavailable.
import {
  AdditiveBlending, BoxGeometry, CanvasTexture, CircleGeometry, DirectionalLight, ExtrudeGeometry, Group, Mesh,
  MeshBasicMaterial, MeshPhysicalMaterial, NeutralToneMapping, PerspectiveCamera, PlaneGeometry, PMREMGenerator,
  RingGeometry, Scene, Shape, SRGBColorSpace, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { APPROVE_BUTTON, SCREEN, drawPhoneScreens } from "./phone-screens";

export type PhoneScene = {
  setProgress(value: number): void;
  setPointer(x: number, y: number): void;
  releasePointer(): void;
  destroy(): void;
};

const SCREEN_W = 0.975;
const SCREEN_H = (SCREEN_W * SCREEN.height) / SCREEN.width;

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number) => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};
const damp = (current: number, target: number, rate: number, dt: number) => current + (target - current) * (1 - Math.exp(-rate * dt));

// How the phone is held at points along the section's scroll.
const keys = [
  { at: 0, yaw: -0.68, pitch: 0.22, roll: 0.05, z: -0.7 },
  { at: 0.2, yaw: -0.24, pitch: 0.08, roll: 0.02, z: 0 },
  { at: 0.42, yaw: 0.22, pitch: 0.05, roll: -0.02, z: 0.1 },
  { at: 0.6, yaw: 0.03, pitch: 0.03, roll: 0, z: 0.28 },
  { at: 0.84, yaw: -0.26, pitch: 0.06, roll: 0.02, z: 0.1 },
  { at: 1, yaw: -0.14, pitch: 0.06, roll: 0.01, z: 0 },
];

function held(p: number) {
  let index = 0;
  while (index < keys.length - 2 && p > keys[index + 1].at) index += 1;
  const a = keys[index];
  const b = keys[index + 1];
  const t = smooth((p - a.at) / (b.at - a.at));
  return {
    yaw: a.yaw + (b.yaw - a.yaw) * t,
    pitch: a.pitch + (b.pitch - a.pitch) * t,
    roll: a.roll + (b.roll - a.roll) * t,
    z: a.z + (b.z - a.z) * t,
  };
}

function rounded(width: number, height: number, radius: number) {
  const shape = new Shape();
  const x = -width / 2;
  const y = -height / 2;
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.absarc(x + width - radius, y + radius, radius, -Math.PI / 2, 0, false);
  shape.lineTo(x + width, y + height - radius);
  shape.absarc(x + width - radius, y + height - radius, radius, 0, Math.PI / 2, false);
  shape.lineTo(x + radius, y + height);
  shape.absarc(x + radius, y + height - radius, radius, Math.PI / 2, Math.PI, false);
  shape.lineTo(x, y + radius);
  shape.absarc(x + radius, y + radius, radius, Math.PI, Math.PI * 1.5, false);
  return shape;
}

function canvasTexture(width: number, height: number, paint: (g: CanvasRenderingContext2D) => void) {
  const element = document.createElement("canvas");
  element.width = width;
  element.height = height;
  paint(element.getContext("2d") as CanvasRenderingContext2D);
  const map = new CanvasTexture(element);
  map.colorSpace = SRGBColorSpace;
  return map;
}

export async function createPhoneScene(canvas: HTMLCanvasElement, options: { compact: boolean; progress: number }): Promise<PhoneScene> {
  try {
    await Promise.all([
      document.fonts.load('500 72px "Fraunces Variable"'),
      document.fonts.load('500 35px "Manrope Variable"'),
      document.fonts.load('700 37px "Manrope Variable"'),
    ]);
  } catch {
    /* The screens fall back to system fonts. */
  }

  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, options.compact ? 2 : 1.75));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = NeutralToneMapping;

  const scene = new Scene();
  const camera = new PerspectiveCamera(28, 1, 0.1, 40);
  camera.position.set(0, 0, 6.4);

  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  room.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.75;
  const key = new DirectionalLight(0xffe8d6, 2.2);
  key.position.set(-3, 4, 5);
  const rim = new DirectionalLight(0xff9a5c, 4);
  rim.position.set(4, 2, -3);
  const rimLeft = new DirectionalLight(0xffc49a, 2);
  rimLeft.position.set(-4, -1, -2);
  scene.add(key, rim, rimLeft);

  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(thing: T) => {
    disposables.push(thing);
    return thing;
  };

  const phone = new Group();
  scene.add(phone);

  // The body: black glass on the faces, a dark copper-toned metal band around the edge.
  const bodyGeometry = track(new ExtrudeGeometry(rounded(1.02, 2.11, 0.15), {
    depth: 0.064, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.022, bevelSegments: 6, curveSegments: 24,
  }));
  bodyGeometry.center();
  const glass = track(new MeshPhysicalMaterial({ color: 0x070403, metalness: 0.1, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.06 }));
  const metal = track(new MeshPhysicalMaterial({ color: 0x6b4130, metalness: 0.92, roughness: 0.28, clearcoat: 0.7, clearcoatRoughness: 0.2 }));
  phone.add(new Mesh(bodyGeometry, [glass, metal]));
  const front = 0.054;

  const buttonGeometry = track(new BoxGeometry(1, 1, 1));
  for (const [x, y, height] of [[-0.538, 0.6, 0.1], [-0.538, 0.4, 0.2], [-0.538, 0.16, 0.2], [0.538, 0.36, 0.3]]) {
    const button = new Mesh(buttonGeometry, metal);
    button.scale.set(0.016, height, 0.042);
    button.position.set(x, y, 0);
    phone.add(button);
  }

  // The screens, stacked; each fades in over the one before.
  const screenGeometry = track(new PlaneGeometry(SCREEN_W, SCREEN_H));
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  const layers = drawPhoneScreens().map((element, index) => {
    const map = track(new CanvasTexture(element));
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = maxAnisotropy;
    const material = track(new MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false, opacity: index === 0 ? 1 : 0 }));
    const mesh = new Mesh(screenGeometry, material);
    mesh.position.z = front + 0.0006 + index * 0.0004;
    mesh.renderOrder = 2 + index;
    phone.add(mesh);
    return { mesh, material };
  });

  // A light streak across the glass that slides as the phone turns.
  const streakMap = track(canvasTexture(256, 512, (g) => {
    const gradient = g.createLinearGradient(0, 0, 256, 512);
    gradient.addColorStop(0, "rgba(255,255,255,0)");
    gradient.addColorStop(0.4, "rgba(255,255,255,0)");
    gradient.addColorStop(0.48, "rgba(255,244,232,0.5)");
    gradient.addColorStop(0.54, "rgba(255,244,232,0.16)");
    gradient.addColorStop(0.64, "rgba(255,255,255,0)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gradient;
    g.fillRect(0, 0, 256, 512);
  }));
  const streakMask = track(canvasTexture(256, 540, (g) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, 256, 540);
    g.fillStyle = "#fff";
    g.beginPath();
    if (typeof g.roundRect === "function") g.roundRect(0, 0, 256, 540, 34);
    else g.rect(0, 0, 256, 540);
    g.fill();
  }));
  const streakMaterial = track(new MeshBasicMaterial({
    map: streakMap, alphaMap: streakMask, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0.3,
  }));
  const streak = new Mesh(screenGeometry, streakMaterial);
  streak.position.z = front + 0.004;
  streak.renderOrder = 10;
  phone.add(streak);

  // A tap on "Approve this revision".
  const tapX = ((APPROVE_BUTTON.x + APPROVE_BUTTON.width * 0.64) / SCREEN.width - 0.5) * SCREEN_W;
  const tapY = (0.5 - (APPROVE_BUTTON.y + APPROVE_BUTTON.height / 2) / SCREEN.height) * SCREEN_H;
  const ringMaterial = track(new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  const ring = new Mesh(track(new RingGeometry(0.05, 0.058, 48)), ringMaterial);
  const dotMaterial = track(new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  const dot = new Mesh(track(new CircleGeometry(0.046, 40)), dotMaterial);
  for (const mesh of [ring, dot]) {
    mesh.position.set(tapX, tapY, front + 0.003);
    mesh.renderOrder = 9;
    phone.add(mesh);
  }

  const state = {
    target: clamp01(options.progress),
    p: clamp01(options.progress),
    time: 0,
    last: performance.now(),
    pointer: false,
    px: 0,
    py: 0,
    tx: 0,
    ty: 0,
    frame: 0,
    visible: true,
    width: 0,
    height: 0,
  };

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height || (width === state.width && height === state.height)) return;
    state.width = width;
    state.height = height;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    // Keep the whole phone in view in short or narrow stages.
    const visibleHeight = 2 * camera.position.z * Math.tan((camera.fov * Math.PI) / 360);
    phone.scale.setScalar(Math.min(1, (visibleHeight * 0.74) / 2.15, (visibleHeight * camera.aspect * 0.8) / 1.07));
  }

  function pose() {
    const p = state.p;
    const hold = held(p);
    phone.rotation.set(
      hold.pitch - state.ty * 0.16 + Math.sin(state.time * 0.6) * 0.015,
      hold.yaw + state.tx * 0.28 + Math.sin(state.time * 0.45) * 0.03,
      hold.roll,
      "YXZ",
    );
    phone.position.set(0, Math.sin(state.time * 0.9) * 0.035, hold.z);
    const weights = [1, smooth((p - 0.29) / 0.06), smooth((p - 0.575) / 0.04), smooth((p - 0.7) / 0.06)];
    layers.forEach((layer, index) => {
      layer.material.opacity = weights[index];
      layer.mesh.visible = weights[index] > 0.001;
    });
    const tap = clamp01((p - 0.49) / 0.085);
    dotMaterial.opacity = tap > 0 && tap < 1 ? Math.sin(Math.PI * Math.min(1, tap * 1.25)) * 0.5 : 0;
    ring.scale.setScalar(1 + tap * 1.8);
    ringMaterial.opacity = tap > 0.12 && tap < 1 ? (1 - tap) * 0.75 : 0;
    streakMap.offset.set(-phone.rotation.y * 0.9, 0);
    streakMaterial.opacity = 0.18 + 0.3 * smooth(Math.abs(phone.rotation.y) / 0.5);
  }

  function render() {
    resize();
    pose();
    renderer.render(scene, camera);
  }

  function frame(now: number) {
    state.frame = 0;
    const dt = Math.min(0.05, (now - state.last) / 1000);
    state.last = now;
    state.time += dt;
    state.p = damp(state.p, state.target, 6, dt);
    state.tx = damp(state.tx, state.pointer ? state.px : 0, 3, dt);
    state.ty = damp(state.ty, state.pointer ? state.py : 0, 3, dt);
    render();
    if (state.visible && !document.hidden) state.frame = requestAnimationFrame(frame);
  }

  function start() {
    if (state.frame || !state.visible || document.hidden) return;
    state.last = performance.now();
    state.frame = requestAnimationFrame(frame);
  }

  const visibility = new IntersectionObserver(([entry]) => {
    state.visible = entry.isIntersecting;
    if (state.visible) start();
  });
  visibility.observe(canvas);
  const onVisibility = () => start();
  document.addEventListener("visibilitychange", onVisibility);
  const sizer = new ResizeObserver(() => {
    if (!state.frame) render();
  });
  sizer.observe(canvas);

  render();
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
      state.frame = 0;
      visibility.disconnect();
      sizer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      for (const thing of disposables) thing.dispose();
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
