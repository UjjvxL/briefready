// The landing hero: one copper thread winds itself into a ball while the page loads and, as the visitor
// scrolls, unwinds into a single straight line. Loaded on demand from landing.tsx, which shows a drawn
// fallback when WebGL is unavailable. Progress (0..1) comes from the hero's scroll position.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, DynamicDrawUsage, Fog,
  HalfFloatType, Mesh, MeshPhysicalMaterial, NeutralToneMapping, PerspectiveCamera, PlaneGeometry, PMREMGenerator,
  Points, Scene, ShaderMaterial, Sprite, SpriteMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderTarget,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { yarn } from "./thread-math";

export type ThreadScene = {
  setProgress(value: number): void;
  setPointer(x: number, y: number): void;
  releasePointer(): void;
  destroy(): void;
};

type Options = {
  /** Phones and small windows: fewer points, no bloom. */
  compact: boolean;
  /** Reduced motion: draw the finished ball once and never animate. */
  still: boolean;
  progress: number;
  /** Called every frame while the thread winds itself up, with 0..1. */
  onWind?: (value: number) => void;
  onWound?: () => void;
};

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number) => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};
const easeInOut = (value: number) => {
  const t = clamp01(value);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
const damp = (current: number, target: number, rate: number, dt: number) => current + (target - current) * (1 - Math.exp(-rate * dt));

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

/** A round tube along a centre line that can move every frame. */
class Tube {
  readonly geometry = new BufferGeometry();
  radius = 0.02;
  private readonly positions: Float32Array;
  private readonly normals: Float32Array;
  private readonly cos: Float32Array;
  private readonly sin: Float32Array;

  constructor(private readonly count: number, private readonly radial: number) {
    const ring = radial + 1;
    this.positions = new Float32Array(count * ring * 3);
    this.normals = new Float32Array(count * ring * 3);
    this.cos = new Float32Array(ring);
    this.sin = new Float32Array(ring);
    for (let j = 0; j < ring; j += 1) {
      const angle = (j / radial) * Math.PI * 2;
      this.cos[j] = Math.cos(angle);
      this.sin[j] = Math.sin(angle);
    }
    const index = count * ring < 65536 ? new Uint16Array((count - 1) * radial * 6) : new Uint32Array((count - 1) * radial * 6);
    let k = 0;
    for (let i = 0; i < count - 1; i += 1) {
      for (let j = 0; j < radial; j += 1) {
        // Counter-clockwise seen from outside, so the faces point out of the tube.
        const a = i * ring + j;
        const b = a + ring;
        index[k++] = a;
        index[k++] = a + 1;
        index[k++] = b;
        index[k++] = b;
        index[k++] = a + 1;
        index[k++] = b + 1;
      }
    }
    this.geometry.setIndex(new BufferAttribute(index, 1));
    this.geometry.setAttribute("position", new BufferAttribute(this.positions, 3).setUsage(DynamicDrawUsage));
    this.geometry.setAttribute("normal", new BufferAttribute(this.normals, 3).setUsage(DynamicDrawUsage));
  }

  update(line: Float32Array) {
    const { count, radial, positions, normals } = this;
    const ring = radial + 1;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    for (let i = 0; i < count; i += 1) {
      const a = Math.max(0, i - 1) * 3;
      const b = Math.min(count - 1, i + 1) * 3;
      let tx = line[b] - line[a];
      let ty = line[b + 1] - line[a + 1];
      let tz = line[b + 2] - line[a + 2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl;
      ty /= tl;
      tz /= tl;
      // Parallel transport by projection: keep the last normal, minus its part along the new tangent.
      let along = nx * tx + ny * ty + nz * tz;
      let px = nx - tx * along;
      let py = ny - ty * along;
      let pz = nz - tz * along;
      let pl = Math.hypot(px, py, pz);
      if (pl < 1e-5) {
        const pick = Math.abs(tx) < 0.9 ? [1, 0, 0] : [0, 1, 0];
        along = pick[0] * tx + pick[1] * ty;
        px = pick[0] - tx * along;
        py = pick[1] - ty * along;
        pz = -tz * along;
        pl = Math.hypot(px, py, pz) || 1;
      }
      nx = px / pl;
      ny = py / pl;
      nz = pz / pl;
      const bx = ty * nz - tz * ny;
      const by = tz * nx - tx * nz;
      const bz = tx * ny - ty * nx;
      // Both ends taper, so the open ends never show.
      const taper = Math.min(1, i / 14, (count - 1 - i) / 14);
      const r = this.radius * (0.2 + 0.8 * taper);
      const cx = line[i * 3];
      const cy = line[i * 3 + 1];
      const cz = line[i * 3 + 2];
      for (let j = 0; j < ring; j += 1) {
        const ox = this.cos[j] * nx + this.sin[j] * bx;
        const oy = this.cos[j] * ny + this.sin[j] * by;
        const oz = this.cos[j] * nz + this.sin[j] * bz;
        const o = (i * ring + j) * 3;
        normals[o] = ox;
        normals[o + 1] = oy;
        normals[o + 2] = oz;
        positions[o] = cx + ox * r;
        positions[o + 1] = cy + oy * r;
        positions[o + 2] = cz + oz * r;
      }
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.normal.needsUpdate = true;
  }

  /** Draws the thread from its start up to a fraction of its length. */
  showUpTo(fraction: number) {
    const segments = Math.floor((this.count - 1) * clamp01(fraction));
    this.geometry.setDrawRange(0, segments * this.radial * 6);
  }
}

function glowTexture() {
  const size = 128;
  const element = document.createElement("canvas");
  element.width = size;
  element.height = size;
  const g = element.getContext("2d") as CanvasRenderingContext2D;
  const gradient = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, "rgba(255,240,224,1)");
  gradient.addColorStop(0.16, "rgba(255,178,122,0.8)");
  gradient.addColorStop(0.45, "rgba(217,120,74,0.2)");
  gradient.addColorStop(1, "rgba(217,120,74,0)");
  g.fillStyle = gradient;
  g.fillRect(0, 0, size, size);
  const map = new CanvasTexture(element);
  map.colorSpace = SRGBColorSpace;
  return map;
}

/** Specks of dust drifting up through the light. */
function dust(count: number) {
  const random = seeded(11);
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = random() * 2 - 1;
    positions[i * 3 + 1] = random() * 2 - 1;
    positions[i * 3 + 2] = -2.5 + random() * 5.5;
    // A few large, soft specks sit close to the lens.
    sizes[i] = random() < 0.08 ? 10 + random() * 18 : 1.6 + random() * 3.2;
    phases[i] = random();
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("size", new BufferAttribute(sizes, 1));
  geometry.setAttribute("phase", new BufferAttribute(phases, 1));
  const material = new ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      span: { value: new Vector2(8, 5) },
      scale: { value: 9 },
      color: { value: new Color("#ffc699") },
    },
    vertexShader: /* glsl */ `
      attribute float size;
      attribute float phase;
      uniform float time;
      uniform vec2 span;
      uniform float scale;
      varying float vAlpha;
      void main() {
        float rise = fract(position.y * 0.5 + 0.5 + time * (0.008 + phase * 0.016));
        vec3 p = vec3(position.x * span.x * 0.5 + sin(time * 0.3 + phase * 6.2831) * 0.08, (rise - 0.5) * span.y, position.z);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = size * scale / -mv.z;
        gl_Position = projectionMatrix * mv;
        float edge = smoothstep(0.0, 0.12, rise) * smoothstep(1.0, 0.88, rise);
        vAlpha = edge * (0.45 + 0.35 * sin(time * (0.7 + phase) + phase * 40.0));
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vAlpha;
        gl_FragColor = vec4(color * a, a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  return { points, geometry, material };
}

export async function createThreadScene(canvas: HTMLCanvasElement, options: Options): Promise<ThreadScene> {
  const { compact, still } = options;
  const bloomOn = !compact;
  const renderer = new WebGLRenderer({ canvas, antialias: !bloomOn, alpha: false, powerPreference: "high-performance" });
  const pixelRatio = Math.min(window.devicePixelRatio || 1, compact ? 1.75 : 1.5);
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;

  const scene = new Scene();
  const base = new Color("#0b0604");
  const fog = new Fog(base, 8, 12);
  scene.fog = fog;
  const camera = new PerspectiveCamera(30, 1, 0.1, 60);
  camera.position.set(0, 0, 9);

  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  room.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.9;

  // Warm light from the upper left, and a copper rim from behind that outlines the far loops.
  const key = new DirectionalLight(0xffe4cc, 2.4);
  key.position.set(-4, 5, 6);
  const rim = new DirectionalLight(0xff8a4c, 3.2);
  rim.position.set(5, 1.5, -4);
  scene.add(key, rim);

  // The backdrop: espresso, lit by a soft copper glow behind the ball.
  const backdropMaterial = new ShaderMaterial({
    uniforms: {
      base: { value: base },
      glow: { value: new Color("#552713") },
      center: { value: new Vector2(0.7, 0.55) },
      aspect: { value: 1 },
      reach: { value: 0.3 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.999, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 base;
      uniform vec3 glow;
      uniform vec2 center;
      uniform float aspect;
      uniform float reach;
      varying vec2 vUv;
      void main() {
        vec2 d = vUv - center;
        d.x *= aspect;
        float r = length(d) / max(reach, 0.001);
        vec3 color = base + glow * exp(-r * r * 0.5);
        vec2 v = vUv - 0.5;
        color *= 1.0 - dot(v, v) * 0.9;
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    depthTest: false,
    depthWrite: false,
  });
  const backdrop = new Mesh(new PlaneGeometry(2, 2), backdropMaterial);
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -10;
  scene.add(backdrop);

  const count = compact ? 1500 : 2600;
  const ball = yarn(count, compact ? 16 : 19);
  const tube = new Tube(count, compact ? 7 : 9);
  const copper = new MeshPhysicalMaterial({
    color: new Color("#c9733f"), metalness: 1, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.28,
  });
  const thread = new Mesh(tube.geometry, copper);
  thread.frustumCulled = false;
  scene.add(thread);

  // A point of light at the moving end: where the thread is being wound, then where it is pulled.
  const glowMap = glowTexture();
  const tipMaterial = new SpriteMaterial({ map: glowMap, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, toneMapped: false });
  const tip = new Sprite(tipMaterial);
  scene.add(tip);

  const motes = dust(compact ? 80 : 170);
  scene.add(motes.points);

  let composer: EffectComposer | null = null;
  let bloom: UnrealBloomPass | null = null;
  if (bloomOn) {
    composer = new EffectComposer(renderer, new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }));
    composer.setPixelRatio(pixelRatio);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new Vector2(256, 256), 0.6, 0.55, 0.7);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  const layout = { cx: 0, cy: 0, radius: 1.4, lineY: 0, length: 10 };
  const lineX = new Float32Array(count);
  const work = new Float32Array(count * 3);
  const tipAt = new Vector3();
  const state = {
    target: clamp01(options.progress),
    p: clamp01(options.progress),
    windClock: still ? 1 : 0,
    wind: still ? 1 : 0,
    wound: still,
    spin: 0.8,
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
    mode: "" as "" | "ball" | "line",
  };

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height || (width === state.width && height === state.height)) return false;
    state.width = width;
    state.height = height;
    renderer.setSize(width, height, false);
    composer?.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const visibleHeight = 2 * camera.position.z * Math.tan((camera.fov * Math.PI) / 360);
    const visibleWidth = visibleHeight * camera.aspect;
    if (camera.aspect >= 0.95) {
      layout.cx = visibleWidth * 0.215;
      layout.cy = visibleHeight * 0.085;
      layout.radius = Math.min(visibleHeight * 0.285, visibleWidth * 0.19);
    } else {
      layout.cx = 0;
      layout.cy = visibleHeight * 0.2;
      layout.radius = Math.min(visibleWidth * 0.34, visibleHeight * 0.17);
    }
    layout.lineY = layout.cy;
    layout.length = visibleWidth * 1.6;
    // Unwound, the core ends at the right edge and the free end far off to the left.
    for (let i = 0; i < count; i += 1) lineX[i] = layout.length / 2 - (i / (count - 1)) * layout.length;
    tube.radius = layout.radius * 0.0115;
    backdropMaterial.uniforms.center.value.set(0.5 + layout.cx / visibleWidth, 0.5 + layout.cy / visibleHeight);
    backdropMaterial.uniforms.aspect.value = camera.aspect;
    backdropMaterial.uniforms.reach.value = layout.radius / visibleHeight;
    fog.near = camera.position.z - layout.radius * 0.3;
    fog.far = camera.position.z + layout.radius * 2.8;
    motes.material.uniforms.span.value.set(visibleWidth * 1.1, visibleHeight * 1.15);
    motes.material.uniforms.scale.value = pixelRatio * camera.position.z;
    tip.scale.setScalar(layout.radius * 0.5);
    state.mode = "";
    return true;
  }

  function pose() {
    const p = state.p;
    const yaw = state.spin + state.tx * 0.45;
    const pitch = 0.35 - state.ty * 0.3 + Math.sin(state.time * 0.31) * 0.06;
    if (p <= 0.0005) {
      // Wound: the ball is built once around its centre and turned as a whole.
      if (state.mode !== "ball") {
        for (let i = 0; i < count * 3; i += 1) work[i] = ball[i] * layout.radius;
        tube.update(work);
        state.mode = "ball";
      }
      thread.position.set(layout.cx, layout.cy, 0);
      thread.rotation.set(pitch, yaw, 0, "YXZ");
      return;
    }
    // Unwinding: the free end goes first, each point arcing out of the ball onto the line.
    state.mode = "line";
    thread.position.set(0, 0, 0);
    thread.rotation.set(0, 0, 0);
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const radius = layout.radius * (1 - 0.32 * smooth(p));
    const span = 0.3;
    for (let i = 0; i < count; i += 1) {
      const t = i / (count - 1);
      const ax = ball[i * 3];
      const ay = ball[i * 3 + 1];
      const az = ball[i * 3 + 2];
      let x = layout.cx + (cy * ax + sy * sp * ay + sy * cp * az) * radius;
      let y = layout.cy + (cp * ay - sp * az) * radius;
      let z = (-sy * ax + cy * sp * ay + cy * cp * az) * radius;
      const s = easeInOut((p - (1 - t) * (1 - span)) / span);
      if (s > 0) {
        const arc = Math.sin(Math.PI * s);
        const lx = lineX[i];
        const ly = layout.lineY + Math.sin(lx * 1.4 + state.time * 1.2) * 0.007 * s;
        x += (lx - x) * s;
        y += (ly - y) * s + arc * layout.radius * 0.26;
        z += -z * s + arc * layout.radius * 0.55;
      }
      work[i * 3] = x;
      work[i * 3 + 1] = y;
      work[i * 3 + 2] = z;
    }
    tube.update(work);
  }

  function placeTip() {
    let opacity = 0;
    let i = count - 1;
    if (!state.wound) {
      i = Math.min(count - 1, Math.floor(state.wind * (count - 1)));
      opacity = 1 - smooth((state.wind - 0.88) / 0.12);
    } else if (state.mode === "line") {
      opacity = smooth(state.p / 0.04) * (1 - smooth((state.p - 0.2) / 0.12));
    }
    tipAt.set(work[i * 3], work[i * 3 + 1], work[i * 3 + 2]);
    if (state.mode === "ball") tipAt.applyMatrix4(thread.matrixWorld);
    tip.position.copy(tipAt);
    tipMaterial.opacity = opacity * 0.9;
    tip.visible = opacity > 0.01;
  }

  const draw = () => (composer ? composer.render() : renderer.render(scene, camera));

  function render() {
    resize();
    pose();
    thread.updateMatrixWorld();
    tube.showUpTo(state.wind);
    placeTip();
    motes.material.uniforms.time.value = state.time;
    draw();
  }

  function frame(now: number) {
    state.frame = 0;
    const dt = Math.min(0.05, (now - state.last) / 1000);
    state.last = now;
    state.time += dt;
    if (!state.wound) {
      // A visitor who scrolls before the thread is wound should not wait for it.
      state.windClock += (dt / 2.6) * (state.target > 0.002 ? 4 : 1);
      state.wind = easeInOut(state.windClock);
      options.onWind?.(state.wind);
      if (state.windClock >= 1) {
        state.wound = true;
        state.wind = 1;
        options.onWound?.();
      }
    }
    state.p = damp(state.p, state.target, 5, dt);
    if (Math.abs(state.p - state.target) < 0.0004) state.p = state.target;
    state.spin += dt * (0.12 + (1 - state.wind) * 1.5 + state.p * 0.9);
    state.tx = damp(state.tx, state.pointer ? state.px : 0, 2.5, dt);
    state.ty = damp(state.ty, state.pointer ? state.py : 0, 2.5, dt);
    camera.position.x = state.tx * 0.18;
    camera.position.y = state.ty * 0.12;
    camera.lookAt(0, 0, 0);
    render();
    if (state.visible && !document.hidden) state.frame = requestAnimationFrame(frame);
  }

  function start() {
    if (still || state.frame || !state.visible || document.hidden) return;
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
      if (still) {
        state.p = state.target;
        render();
      } else start();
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
      tube.geometry.dispose();
      copper.dispose();
      backdrop.geometry.dispose();
      backdropMaterial.dispose();
      glowMap.dispose();
      tipMaterial.dispose();
      motes.geometry.dispose();
      motes.material.dispose();
      environment.dispose();
      pmrem.dispose();
      bloom?.dispose();
      composer?.dispose();
      renderer.dispose();
    },
  };
}
