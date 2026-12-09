// Real-time 3D briefcase for the landing hero.
// Loaded on demand; the CSS briefcase stays as the fallback (no WebGL, reduced motion).
// Scroll progress t (0..1): the flap opens, the client message drops in,
// and the project brief rises out of the case.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
const damp = (current, target, rate, dt) => current + (target - current) * (1 - Math.exp(-rate * dt));
// r134 treats hex colours as linear; convert so the case reads as the brand's leather.
const srgb = (hex) => new THREE.Color(hex).convertSRGBToLinear();

const LOGO_PATH =
  "M20 26 Q20 15 31 15 H63 C83 15 96 25 96 41 C96 51 91 58 83 63 C98 66 107 75 107 89 C107 105 94 113 74 113 H38 L20 123 Z M36 36 H51 C61 36 67 41 73 48 L81 58 H84 V70 H81 L73 80 C67 87 61 92 51 92 H36 V80 H51 C56 80 60 78 65 72 L71 64 L65 56 C60 50 56 48 51 48 H36 Z";

function canvas2d(width, height) {
  const element = document.createElement("canvas");
  element.width = width;
  element.height = height;
  return [element, element.getContext("2d")];
}

function grainTexture() {
  const [element, g] = canvas2d(512, 512);
  g.fillStyle = "#7d7d7d";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 0.8 + Math.random() * 2.4;
    const v = Math.round(95 + Math.random() * 90);
    g.fillStyle = "rgba(" + v + "," + v + "," + v + ",0.5)";
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  const texture = new THREE.CanvasTexture(element);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2.5, 2.5);
  return texture;
}

function wrapLines(g, text, maxWidth) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? line + " " + word : word;
    if (g.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function paperGround(g, w, h, from, to) {
  const fill = g.createLinearGradient(0, 0, w, h);
  fill.addColorStop(0, from);
  fill.addColorStop(1, to);
  g.fillStyle = fill;
  g.fillRect(0, 0, w, h);
  // A faint fibre so the paper reads as paper under the key light.
  g.globalAlpha = 0.05;
  for (let i = 0; i < 2200; i++) {
    g.fillStyle = Math.random() > 0.5 ? "#7a4a2e" : "#ffffff";
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1);
  }
  g.globalAlpha = 1;
}

function requestTexture() {
  const w = 1024;
  const h = 436;
  const [element, g] = canvas2d(w, h);
  paperGround(g, w, h, "#fff4e2", "#f1dcc0");
  g.fillStyle = "#93492b";
  g.font = '700 30px "Manrope Variable", sans-serif';
  g.fillText("Client message", 64, 86);
  g.fillStyle = "#b98a6c";
  g.fillRect(64, 108, 896, 2);
  g.fillStyle = "#3a2118";
  g.font = 'italic 500 78px "Fraunces Variable", Georgia, serif';
  wrapLines(g, "“Can we add booking by Dec 11?”", 880).forEach((line, i) => g.fillText(line, 64, 212 + i * 92));
  const texture = new THREE.CanvasTexture(element);
  texture.encoding = THREE.sRGBEncoding;
  texture.anisotropy = 8;
  return texture;
}

function briefTexture() {
  const w = 1024;
  const h = 880;
  const [element, g] = canvas2d(w, h);
  paperGround(g, w, h, "#fff8ea", "#f0d8bb");
  g.fillStyle = "#93492b";
  g.font = '700 30px "Manrope Variable", sans-serif';
  g.fillText("Project brief", 72, 96);
  g.fillStyle = "#2a1812";
  g.font = '500 96px "Fraunces Variable", Georgia, serif';
  g.fillText("Booking launch", 72, 214);
  const rows = [
    ["Due", "December 11", "#2f4a2a", "#e3ebd7"],
    ["Clarify", "Link or on-site booking?", "#6a430c", "#f6e4bd"],
    ["Missing", "The approved booking URL", "#7c2c3c", "#f6dde0"],
    ["Check", "Book now opens on mobile", "#5d483d", "#efe2d3"],
  ];
  rows.forEach(([label, value, ink, chip], i) => {
    const y = 300 + i * 132;
    g.fillStyle = "#cfae90";
    g.fillRect(72, y, 880, 2);
    g.fillStyle = chip;
    const chipWidth = 190;
    g.beginPath();
    g.roundRect ? g.roundRect(72, y + 34, chipWidth, 58, 14) : g.rect(72, y + 34, chipWidth, 58);
    g.fill();
    g.fillStyle = ink;
    g.font = '700 30px "Manrope Variable", sans-serif';
    g.fillText(label, 96, y + 74);
    g.fillStyle = "#33201a";
    g.font = '500 40px "Manrope Variable", sans-serif';
    g.fillText(value, 300, y + 76);
  });
  const texture = new THREE.CanvasTexture(element);
  texture.encoding = THREE.sRGBEncoding;
  texture.anisotropy = 8;
  return texture;
}

function badgeTexture() {
  const w = 1024;
  const h = 256;
  const [element, g] = canvas2d(w, h);
  g.clearRect(0, 0, w, h);
  const logo = new Path2D(LOGO_PATH);
  const drawMark = (dx, dy, color) => {
    g.save();
    g.translate(250 + dx, 38 + dy);
    g.scale(1.45, 1.45);
    g.fillStyle = color;
    g.fill(logo, "evenodd");
    g.restore();
  };
  // Embossed: a dark offset below, a light offset above, the face in between.
  drawMark(0, 4, "rgba(40,16,8,0.55)");
  drawMark(0, -2, "rgba(255,214,170,0.35)");
  drawMark(0, 0, "#e6b285");
  g.font = '600 104px "Fraunces Variable", Georgia, serif';
  g.textBaseline = "middle";
  g.fillStyle = "rgba(40,16,8,0.55)";
  g.fillText("BriefReady", 432, 136);
  g.fillStyle = "#e6b285";
  g.fillText("BriefReady", 432, 132);
  const texture = new THREE.CanvasTexture(element);
  texture.encoding = THREE.sRGBEncoding;
  texture.anisotropy = 8;
  return texture;
}

function shadowTexture() {
  const [element, g] = canvas2d(256, 256);
  const fill = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  fill.addColorStop(0, "rgba(6,2,1,0.72)");
  fill.addColorStop(0.45, "rgba(6,2,1,0.32)");
  fill.addColorStop(1, "rgba(6,2,1,0)");
  g.fillStyle = fill;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(element);
}

// A flap outline: square shoulders, generous rounded bottom corners.
function flapShape(width, height, bottomRadius, topRadius) {
  const s = new THREE.Shape();
  const x = -width / 2;
  const y = -height;
  s.moveTo(x + topRadius, 0);
  s.lineTo(x + width - topRadius, 0);
  s.quadraticCurveTo(x + width, 0, x + width, -topRadius);
  s.lineTo(x + width, y + bottomRadius);
  s.quadraticCurveTo(x + width, y, x + width - bottomRadius, y);
  s.lineTo(x + bottomRadius, y);
  s.quadraticCurveTo(x, y, x, y + bottomRadius);
  s.lineTo(x, -topRadius);
  s.quadraticCurveTo(x, 0, x + topRadius, 0);
  return s;
}

function stitch(points, material) {
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const line = new THREE.Line(geometry, material);
  line.computeLineDistances();
  return line;
}

function roundedRectPoints(width, height, radius, segments = 6) {
  const pts = [];
  const hw = width / 2;
  const hh = height / 2;
  const corners = [
    [hw - radius, hh - radius, 0],
    [-hw + radius, hh - radius, Math.PI / 2],
    [-hw + radius, -hh + radius, Math.PI],
    [hw - radius, -hh + radius, (3 * Math.PI) / 2],
  ];
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= segments; i++) {
      const a = start + (i / segments) * (Math.PI / 2);
      pts.push(new THREE.Vector3(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, 0));
    }
  }
  pts.push(pts[0].clone());
  return pts;
}

export async function createBriefcaseScene(canvas, options = {}) {
  try {
    await Promise.all([
      document.fonts.load('italic 500 64px "Fraunces Variable"'),
      document.fonts.load('500 64px "Fraunces Variable"'),
      document.fonts.load('600 32px "Manrope Variable"'),
    ]);
  } catch {
    /* Textures fall back to the system serif. */
  }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = environment;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  camera.position.set(0, 1.35, 11.2);
  camera.lookAt(0, 0.9, 0);

  scene.add(new THREE.HemisphereLight(srgb(0xffe7d2), srgb(0x2b140c), 0.5));
  const key = new THREE.DirectionalLight(srgb(0xffd6b4), 2.1);
  key.position.set(-4.5, 6.5, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(srgb(0xff9b62), 2.4);
  rim.position.set(5.5, 2.5, -4.5);
  scene.add(rim);
  const torch = new THREE.PointLight(srgb(0xffc09a), 0, 9, 1.6);
  torch.position.set(1, 1.5, 4);
  scene.add(torch);

  const disposables = [];
  const track = (thing) => {
    disposables.push(thing);
    return thing;
  };

  const grain = track(grainTexture());
  const leather = track(
    new THREE.MeshPhysicalMaterial({
      color: srgb(0x5c2812),
      roughness: 0.5,
      clearcoat: 0.28,
      clearcoatRoughness: 0.48,
      sheen: 0.7,
      sheenColor: srgb(0xb8643c),
      sheenRoughness: 0.55,
      bumpMap: grain,
      bumpScale: 0.012,
      envMapIntensity: 0.32,
    }),
  );
  const flapLeather = track(leather.clone());
  flapLeather.color = srgb(0x6a2f16);
  const edge = track(new THREE.MeshStandardMaterial({ color: srgb(0x3e1d10), roughness: 0.7, envMapIntensity: 0.3 }));
  const mouth = track(new THREE.MeshStandardMaterial({ color: srgb(0x120704), roughness: 1, envMapIntensity: 0 }));
  const brass = track(new THREE.MeshStandardMaterial({ color: srgb(0xd9a55a), metalness: 1, roughness: 0.3, envMapIntensity: 0.9 }));
  const thread = track(new THREE.LineDashedMaterial({ color: srgb(0xe9b585), dashSize: 0.065, gapSize: 0.05, transparent: true, opacity: 0.75 }));

  const rig = new THREE.Group();
  scene.add(rig);
  const caseGroup = new THREE.Group();
  rig.add(caseGroup);

  const W = 3.4;
  const H = 2.3;
  const D = 0.95;

  const body = new THREE.Mesh(track(new RoundedBoxGeometry(W, H, D, 6, 0.17)), leather);
  caseGroup.add(body);

  // The case's mouth on top, where paper goes in and comes out.
  const slot = new THREE.Mesh(track(new RoundedBoxGeometry(W - 0.42, 0.04, D - 0.36, 3, 0.02)), mouth);
  slot.position.set(0, H / 2 - 0.005, 0);
  caseGroup.add(slot);

  // Front stitching and the embossed badge.
  const bodyStitch = stitch(roundedRectPoints(W - 0.26, H - 0.26, 0.12), thread);
  bodyStitch.position.set(0, 0, D / 2 + 0.004);
  caseGroup.add(bodyStitch);
  const badgeMap = track(badgeTexture());
  const badge = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1.7, 0.425)),
    track(new THREE.MeshStandardMaterial({ map: badgeMap, transparent: true, roughness: 0.6, metalness: 0.15 })),
  );
  badge.position.set(0, -0.72, D / 2 + 0.006);
  caseGroup.add(badge);

  // Little brass feet.
  for (const x of [-1.35, 1.35]) {
    const foot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.075, 0.09, 0.07, 20)), brass);
    foot.position.set(x, -H / 2 - 0.03, 0.22);
    caseGroup.add(foot);
  }

  // Flap: hinged on the top back edge, drapes over the top and down the front.
  const hinge = new THREE.Group();
  hinge.position.set(0, H / 2, -D / 2);
  caseGroup.add(hinge);
  const flapTop = new THREE.Mesh(track(new RoundedBoxGeometry(W + 0.06, 0.07, D + 0.1, 4, 0.03)), flapLeather);
  flapTop.position.set(0, 0.035, (D + 0.1) / 2);
  hinge.add(flapTop);
  const frontHeight = 1.28;
  const frontGeometry = track(
    new THREE.ExtrudeGeometry(flapShape(W + 0.06, frontHeight, 0.42, 0.05), {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 3,
      curveSegments: 18,
    }),
  );
  const flapFront = new THREE.Mesh(frontGeometry, flapLeather);
  flapFront.position.set(0, 0.06, D + 0.07);
  hinge.add(flapFront);
  const flapStitchPoints = flapShape(W - 0.2, frontHeight - 0.16, 0.32, 0.03)
    .getPoints(20)
    .map((p) => new THREE.Vector3(p.x, p.y - 0.06, 0));
  const flapStitch = stitch(flapStitchPoints, thread);
  flapStitch.position.set(0, 0.06, D + 0.07 + 0.08);
  hinge.add(flapStitch);
  for (const x of [-1.02, 1.02]) {
    const clasp = new THREE.Mesh(track(new RoundedBoxGeometry(0.24, 0.34, 0.08, 3, 0.04)), brass);
    clasp.position.set(x, 0.06 - frontHeight + 0.14, D + 0.19);
    hinge.add(clasp);
    const receiver = new THREE.Mesh(track(new RoundedBoxGeometry(0.3, 0.16, 0.06, 3, 0.03)), brass);
    receiver.position.set(x, H / 2 - frontHeight - 0.08, D / 2 + 0.03);
    caseGroup.add(receiver);
  }

  // Handle on the flap.
  const handle = new THREE.Group();
  handle.position.set(0, 0.07, (D + 0.1) / 2);
  hinge.add(handle);
  const grip = new THREE.Mesh(track(new THREE.TorusGeometry(0.56, 0.075, 18, 56, Math.PI)), flapLeather);
  grip.position.y = 0.16;
  handle.add(grip);
  for (const x of [-0.56, 0.56]) {
    const mount = new THREE.Mesh(track(new RoundedBoxGeometry(0.22, 0.2, 0.22, 3, 0.05)), brass);
    mount.position.set(x, 0.1, 0);
    handle.add(mount);
  }
  const lining = new THREE.Mesh(track(new THREE.BoxGeometry(W - 0.1, 0.012, D)), edge);
  lining.position.set(0, -0.002, (D + 0.1) / 2);
  hinge.add(lining);

  // Papers.
  const paperSide = track(new THREE.MeshStandardMaterial({ color: srgb(0xe8d0b2), roughness: 0.9, envMapIntensity: 0.3 }));
  const makePaper = (width, height, map) => {
    const face = track(new THREE.MeshStandardMaterial({ map, roughness: 0.82, envMapIntensity: 0.25 }));
    const geometry = track(new THREE.BoxGeometry(width, height, 0.014));
    return new THREE.Mesh(geometry, [paperSide, paperSide, paperSide, paperSide, face, paperSide]);
  };
  const request = makePaper(2.55, 1.086, track(requestTexture()));
  caseGroup.add(request);
  const brief = makePaper(2.3, 1.976, track(briefTexture()));
  caseGroup.add(brief);

  const shadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(6.2, 3.2)),
    track(new THREE.MeshBasicMaterial({ map: track(shadowTexture()), transparent: true, depthWrite: false })),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -H / 2 - 0.07;
  caseGroup.add(shadow);

  caseGroup.position.y = -0.15;

  const state = {
    target: options.progress ?? 0,
    t: options.progress ?? 0,
    px: 0,
    py: 0,
    tx: 0,
    ty: 0,
    pointerActive: false,
    torch: Boolean(options.flashlight),
    torchLevel: 0,
    width: 0,
    height: 0,
    visible: true,
    frame: 0,
    last: performance.now(),
    clock: 0,
  };

  function pose(t, time) {
    const open = smooth(t / 0.32);
    const feed = smooth((t - 0.2) / 0.36);
    const lift = smooth((t - 0.55) / 0.4);
    hinge.rotation.x = -open * 1.98;
    // The request hovers above the closed case, then drops into the mouth.
    request.position.set(0.05 - feed * 0.05, 2.55 - feed * 2.35 + Math.sin(time * 1.3) * 0.04 * (1 - feed), 0.32 - feed * 0.32);
    request.rotation.set(-0.12 * (1 - feed), 0.05 * (1 - feed), -0.09 * (1 - feed));
    request.visible = feed < 0.995;
    // The brief rises out once the request is in.
    brief.position.set(0, -0.3 + lift * 2.6 + Math.sin(time * 1.1) * 0.035 * lift, lift * 0.55);
    brief.rotation.set(-0.05 * lift, -0.04 * lift, 0.045 * lift);
    brief.scale.setScalar(0.92 + lift * 0.1);
    brief.visible = lift > 0.002;
  }

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height || (width === state.width && height === state.height)) return;
    state.width = width;
    state.height = height;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Keep the whole case and the risen brief in frame on narrow, tall canvases.
    const fit = Math.max(1, 0.95 / camera.aspect);
    camera.position.set(0, 1.35, 11.2 * fit);
    camera.lookAt(0, 0.95, 0);
    camera.updateProjectionMatrix();
  }

  function render(now) {
    state.frame = 0;
    const dt = Math.min(0.05, (now - state.last) / 1000);
    state.last = now;
    state.clock += dt;
    resize();
    state.t = damp(state.t, state.target, 7, dt);
    if (!state.pointerActive) {
      state.px = Math.sin(state.clock * 0.35) * 0.35;
      state.py = Math.sin(state.clock * 0.27) * 0.25;
    }
    state.tx = damp(state.tx, state.px, 4, dt);
    state.ty = damp(state.ty, state.py, 4, dt);
    rig.rotation.y = -0.38 + state.tx * 0.42;
    rig.rotation.x = 0.1 + state.ty * 0.1;
    rig.position.y = Math.sin(state.clock * 0.9) * 0.05;
    state.torchLevel = damp(state.torchLevel, state.torch && state.pointerActive ? 1.15 : 0, 6, dt);
    torch.intensity = state.torchLevel;
    torch.position.set(state.tx * 4.5, 1.2 - state.ty * 3, 3.6);
    pose(state.t, state.clock);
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
      pose(state.t, state.clock);
      renderer.render(scene, camera);
    }
  });
  sizer.observe(canvas);

  resize();
  pose(state.t, 0);
  renderer.render(scene, camera);
  start();

  return {
    setProgress(t) {
      state.target = clamp01(t);
      start();
    },
    setPointer(x, y) {
      state.pointerActive = true;
      state.px = Math.max(-1, Math.min(1, x));
      state.py = Math.max(-1, Math.min(1, y));
    },
    releasePointer() {
      state.pointerActive = false;
    },
    setFlashlight(on) {
      state.torch = on;
    },
    destroy() {
      cancelAnimationFrame(state.frame);
      visibility.disconnect();
      sizer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      for (const thing of disposables) thing.dispose?.();
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
