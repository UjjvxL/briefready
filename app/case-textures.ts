// The papers and cards in the landing page's briefcase story, drawn on canvases. Used by case-scene.ts.
// Sizes are in canvas pixels at full quality; the scene turns them into world units (PX_PER_UNIT).
import { launchOptions, sorted, threadStory } from "./landing-copy";

export const PX_PER_UNIT = 400;

export type Sheet = { canvas: HTMLCanvasElement; width: number; height: number };

const C = {
  paper: "#fffdf9",
  paper2: "#fbf5ec",
  panel: "#f3eadf",
  ink: "#24160f",
  ink2: "#5d483d",
  ink3: "#85705f",
  line: "rgba(58,33,20,0.12)",
  lineStrong: "rgba(58,33,20,0.22)",
  copper: "#98431f",
  copper5: "#b4552b",
  copper7: "#7a3418",
  copper1: "#fbe9dc",
  copper2: "#f6d0b5",
  okBg: "#e5ecda",
  okInk: "#2f4a2a",
  okDot: "#6f915f",
  warnBg: "#f7e7c3",
  warnInk: "#6a430c",
  warnDot: "#c48a2c",
  riskBg: "#f8e0e2",
  riskInk: "#7c2c3c",
  riskDot: "#c25467",
  neutralBg: "#eee2d4",
  espresso: "#1e130f",
};

type G = CanvasRenderingContext2D;
const sans = (weight: number, size: number) => `${weight} ${size}px "Manrope Variable", "Segoe UI", system-ui, sans-serif`;
const serif = (weight: number, size: number, italic = false) =>
  `${italic ? "italic " : ""}${weight} ${size}px "Fraunces Variable", Georgia, serif`;

let quality = 1;

/** Compact screens draw every sheet at a lower resolution; the world size stays the same. */
export function setQuality(value: number) {
  quality = value;
}

function sheet(width: number, height: number, paint: (g: G) => void): Sheet {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * quality);
  canvas.height = Math.round(height * quality);
  const g = canvas.getContext("2d") as G;
  g.scale(quality, quality);
  g.textBaseline = "alphabetic";
  paint(g);
  return { canvas, width, height };
}

function shape(g: G, x: number, y: number, width: number, height: number, radius: number) {
  g.beginPath();
  if (typeof g.roundRect === "function") g.roundRect(x, y, width, height, radius);
  else g.rect(x, y, width, height);
}

function write(g: G, text: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = "left") {
  g.font = font;
  g.fillStyle = color;
  g.textAlign = align;
  g.fillText(text, x, y);
  g.textAlign = "left";
}

function wrap(g: G, text: string, max: number, font: string) {
  g.font = font;
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? line + " " + word : word;
    if (g.measureText(next).width > max && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Wrapped text from a first baseline, clamped to maxLines with an ellipsis. Returns the last baseline. */
function paragraph(g: G, text: string, x: number, y: number, max: number, font: string, color: string, lineHeight: number, maxLines = 99) {
  let lines = wrap(g, text, max, font);
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    let last = lines[maxLines - 1];
    while (last.length > 1 && g.measureText(last + "…").width > max) last = last.slice(0, -1);
    lines[maxLines - 1] = last.trimEnd() + "…";
  }
  g.font = font;
  g.fillStyle = color;
  lines.forEach((line, index) => g.fillText(line, x, y + index * lineHeight));
  return y + (lines.length - 1) * lineHeight;
}

function chip(g: G, x: number, y: number, label: string, bg: string, fg: string, dot: string | null, size = 26) {
  g.font = sans(700, size);
  const pad = size * 0.7;
  const dotSpace = dot ? size * 0.75 : 0;
  const width = g.measureText(label).width + pad * 2 + dotSpace;
  const height = size * 1.75;
  shape(g, x, y, width, height, height / 2);
  g.fillStyle = bg;
  g.fill();
  if (dot) {
    g.beginPath();
    g.arc(x + pad + size * 0.22, y + height / 2, size * 0.22, 0, Math.PI * 2);
    g.fillStyle = dot;
    g.fill();
  }
  write(g, label, x + pad + dotSpace, y + height / 2 + size * 0.36, sans(700, size), fg);
  return width;
}

function card(g: G, width: number, height: number, radius: number, fill = C.paper) {
  shape(g, 0, 0, width, height, radius);
  g.fillStyle = fill;
  g.fill();
  g.save();
  shape(g, 0, 0, width, height, radius);
  g.clip();
  // A faint fibre, so paper reads as paper under the light.
  g.globalAlpha = 0.035;
  for (let i = 0; i < width * height * 0.0022; i += 1) {
    g.fillStyle = i % 2 ? "#7a4a2e" : "#ffffff";
    g.fillRect(Math.random() * width, Math.random() * height, 1 + Math.random() * 2.5, 1);
  }
  g.restore();
  g.globalAlpha = 1;
  shape(g, 1, 1, width - 2, height - 2, radius);
  g.strokeStyle = C.line;
  g.lineWidth = 2;
  g.stroke();
}

function avatar(g: G, x: number, y: number, r: number, initial: string, bg: string, fg: string) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = bg;
  g.fill();
  write(g, initial, x, y + r * 0.36, sans(700, r), fg, "center");
}

/* ---------------------------------------------------------------- the client's inputs */

function messageSheet() {
  const W = 880;
  const H = 360;
  return sheet(W, H, (g) => {
    // Bubble with a tail at the lower left.
    g.beginPath();
    g.moveTo(40, 0);
    g.lineTo(W - 40, 0);
    g.quadraticCurveTo(W, 0, W, 40);
    g.lineTo(W, H - 76);
    g.quadraticCurveTo(W, H - 36, W - 40, H - 36);
    g.lineTo(84, H - 36);
    g.quadraticCurveTo(40, H, 6, H - 2);
    g.quadraticCurveTo(36, H - 40, 34, H - 76);
    g.lineTo(0, 40);
    g.quadraticCurveTo(0, 0, 40, 0);
    g.closePath();
    g.fillStyle = C.paper;
    g.fill();
    g.strokeStyle = C.line;
    g.lineWidth = 2;
    g.stroke();
    avatar(g, 74, 70, 30, "M", "#d8e5d2", "#2f4a2a");
    write(g, "Meera", 122, 66, sans(700, 30), C.ink);
    write(g, "on WhatsApp", 122, 98, sans(500, 24), C.ink3);
    paragraph(g, "Need a website like Airbnb, something simple, preferably by next Friday.", 48, 170, W - 100, sans(500, 40), C.ink, 54);
    write(g, "10:42", W - 44, H - 64, sans(500, 22), C.ink3, "right");
  });
}

function voiceSheet() {
  const W = 860;
  const H = 330;
  return sheet(W, H, (g) => {
    card(g, W, H, 44);
    g.beginPath();
    g.arc(92, 96, 50, 0, Math.PI * 2);
    g.fillStyle = C.copper5;
    g.fill();
    g.beginPath();
    g.moveTo(80, 72);
    g.lineTo(114, 96);
    g.lineTo(80, 120);
    g.closePath();
    g.fillStyle = "#fff6ee";
    g.fill();
    // The waveform; the part already played is darker.
    const bars = 34;
    for (let i = 0; i < bars; i += 1) {
      const h = 14 + Math.abs(Math.sin(i * 1.7) * 38 + Math.sin(i * 0.6) * 16);
      g.fillStyle = i < 13 ? C.copper7 : "rgba(122,52,24,0.32)";
      shape(g, 172 + i * 17, 96 - h / 2, 9, h, 4.5);
      g.fill();
    }
    write(g, "0:42", W - 48, 108, sans(600, 30), C.ink2, "right");
    g.fillStyle = C.line;
    g.fillRect(44, 172, W - 88, 2);
    write(g, "Voice note, as dictated", 44, 222, sans(600, 24), C.ink3);
    paragraph(g, "“Guests must see photos and the price of each stay. Maybe online payments too?”", 44, 266, W - 88, serif(400, 30, true), C.ink, 38, 2);
  });
}

function photoSheet() {
  const W = 600;
  const H = 700;
  return sheet(W, H, (g) => {
    shape(g, 0, 0, W, H, 12);
    g.fillStyle = "#fbfaf6";
    g.fill();
    // The photo: a sketch on paper, on a warm desk.
    g.save();
    shape(g, 34, 34, W - 68, 520, 4);
    g.clip();
    const desk = g.createLinearGradient(0, 34, W, 554);
    desk.addColorStop(0, "#9b6a45");
    desk.addColorStop(1, "#5e3a22");
    g.fillStyle = desk;
    g.fillRect(34, 34, W - 68, 520);
    g.translate(W / 2, 300);
    g.rotate(-0.06);
    g.fillStyle = "#f2ece1";
    g.fillRect(-200, -230, 400, 470);
    g.strokeStyle = "rgba(70,60,52,0.85)";
    g.lineWidth = 3;
    g.lineCap = "round";
    const pencil = (points: number[][]) => {
      g.beginPath();
      points.forEach(([x, y], i) => {
        const jx = x + (Math.random() - 0.5) * 2.4;
        const jy = y + (Math.random() - 0.5) * 2.4;
        if (i) g.lineTo(jx, jy);
        else g.moveTo(jx, jy);
      });
      g.stroke();
    };
    const box = (x: number, y: number, w: number, h: number) => pencil([[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]);
    box(-170, -200, 340, 44);
    pencil([[-150, -178], [-60, -178]]);
    box(-170, -136, 340, 36);
    for (let i = 0; i < 3; i += 1) {
      const y = -82 + i * 104;
      box(-170, y, 120, 86);
      pencil([[-170, y], [-50, y + 86]]);
      pencil([[-50, y], [-170, y + 86]]);
      pencil([[-30, y + 18], [120, y + 18]]);
      pencil([[-30, y + 44], [70, y + 44]]);
      box(-30, y + 60, 74, 22);
    }
    g.font = "italic 26px Georgia, serif";
    g.fillStyle = "rgba(70,60,52,0.9)";
    g.fillText("₹ / night", 52, -82 + 50);
    g.restore();
    // A soft lamp falloff, so it reads as a photo.
    const lamp = g.createRadialGradient(W * 0.35, 160, 40, W * 0.5, 300, 420);
    lamp.addColorStop(0, "rgba(255,240,210,0.16)");
    lamp.addColorStop(1, "rgba(20,8,2,0.28)");
    g.fillStyle = lamp;
    g.fillRect(34, 34, W - 68, 520);
    write(g, "Sketch of the listing page", W / 2, 626, serif(400, 30, true), C.ink2, "center");
  });
}

function pdfSheet() {
  const W = 560;
  const H = 740;
  return sheet(W, H, (g) => {
    g.beginPath();
    g.moveTo(14, 0);
    g.lineTo(W - 86, 0);
    g.lineTo(W, 86);
    g.lineTo(W, H - 14);
    g.quadraticCurveTo(W, H, W - 14, H);
    g.lineTo(14, H);
    g.quadraticCurveTo(0, H, 0, H - 14);
    g.lineTo(0, 14);
    g.quadraticCurveTo(0, 0, 14, 0);
    g.closePath();
    g.fillStyle = C.paper;
    g.fill();
    g.strokeStyle = C.line;
    g.lineWidth = 2;
    g.stroke();
    g.beginPath();
    g.moveTo(W - 86, 0);
    g.lineTo(W - 86, 86);
    g.lineTo(W, 86);
    g.closePath();
    g.fillStyle = "#ecdfcf";
    g.fill();
    chip(g, 40, 40, "PDF", "#f3d9d2", "#8e2f22", null, 22);
    write(g, "Brand guide", 40, 168, serif(500, 52), C.ink);
    write(g, "Meera Stays · version 2", 40, 210, sans(500, 24), C.ink3);
    // The client's logo and colours.
    shape(g, 40, 252, 108, 108, 26);
    g.fillStyle = "#1f4f4a";
    g.fill();
    write(g, "MS", 94, 322, serif(600, 44), "#f1e6cf", "center");
    const swatches = ["#1f4f4a", "#e9d8b4", "#d9825b"];
    swatches.forEach((color, i) => {
      g.beginPath();
      g.arc(214 + i * 92, 306, 36, 0, Math.PI * 2);
      g.fillStyle = color;
      g.fill();
      g.strokeStyle = C.line;
      g.stroke();
    });
    g.fillStyle = C.copper1;
    shape(g, 32, 404, W - 64, 62, 12);
    g.fill();
    write(g, "Use our logo and colours.", 48, 446, sans(700, 30), C.ink);
    g.fillStyle = "rgba(58,33,20,0.12)";
    [520, 556, 592, 628, 664].forEach((y, i) => {
      shape(g, 40, y, (W - 80) * (i % 3 === 2 ? 0.62 : 0.94), 14, 7);
      g.fill();
    });
  });
}

/* ---------------------------------------------------------------- the sorted brief */

function groupSheet(kind: "evidence" | "unclear" | "questions") {
  const W = 940;
  const pad = 52;
  const max = W - pad * 2 - 30;
  const measure = document.createElement("canvas").getContext("2d") as G;
  const rows = kind === "evidence"
    ? sorted.evidence.map((item) => ({ text: item.text, from: item.from }))
    : kind === "unclear"
      ? sorted.unclear.map((item) => ({ text: "“" + item.text + "”", from: item.from }))
      : sorted.questions.map((text) => ({ text, from: "" }));
  const bodyFont = kind === "unclear" ? serif(400, 34, true) : sans(600, 34);
  const heights = rows.map((row) => wrap(measure, row.text, max, bodyFont).length * 46 + (row.from ? 40 : 0) + 36);
  const H = Math.round(210 + heights.reduce((a, b) => a + b, 0) + 20);
  return sheet(W, H, (g) => {
    card(g, W, H, 36);
    const [label, bg, ink, dot, title] = kind === "evidence"
      ? ["Confirmed", C.okBg, C.okInk, C.okDot, "Evidence"]
      : kind === "unclear"
        ? ["Unclear", C.warnBg, C.warnInk, C.warnDot, "Uncertainties"]
        : ["Ask the client", C.copper1, C.copper7, C.copper5, "Questions"];
    chip(g, pad, 46, label, bg, ink, dot, 24);
    write(g, String(rows.length), W - pad, 82, sans(600, 30), C.ink3, "right");
    write(g, title, pad, 166, serif(500, 56), C.ink);
    let y = 214;
    rows.forEach((row, i) => {
      g.fillStyle = C.line;
      g.fillRect(pad, y, W - pad * 2, 2);
      y += 56;
      if (kind === "questions") write(g, String(i + 1), pad, y, sans(700, 30), C.copper5);
      else {
        g.fillStyle = dot;
        shape(g, pad, y - 32, 6, 40, 3);
        g.fill();
      }
      const last = paragraph(g, row.text, pad + 30, y, max, bodyFont, C.ink, 46);
      y = last;
      if (row.from) {
        y += 40;
        write(g, "From the " + row.from.toLowerCase().replace(".pdf", " PDF"), pad + 30, y, sans(500, 24), C.ink3);
      }
      y += 34;
    });
  });
}

/* ---------------------------------------------------------------- launch rehearsal */

function optionSheet(index: 0 | 1) {
  const option = launchOptions[index];
  const W = 760;
  const H = 900;
  return sheet(W, H, (g) => {
    card(g, W, H, 40);
    chip(g, 52, 50, option.name, C.neutralBg, C.ink2, null, 24);
    let y = paragraph(g, option.title, 52, 196, W - 104, serif(500, 60), C.ink, 66);
    y = paragraph(g, option.work, 52, y + 64, W - 104, sans(500, 32), C.ink2, 44);
    g.fillStyle = C.line;
    g.fillRect(52, y + 44, W - 104, 2);
    write(g, "Depends on", 52, y + 104, sans(600, 24), C.ink3);
    paragraph(g, option.needs, 52, y + 150, W - 104, sans(700, 32), C.ink, 42);
    const fits = option.fits;
    shape(g, 52, H - 150, W - 104, 96, 48);
    g.fillStyle = fits ? C.okBg : C.riskBg;
    g.fill();
    g.beginPath();
    g.arc(104, H - 102, 14, 0, Math.PI * 2);
    g.fillStyle = fits ? C.okDot : C.riskDot;
    g.fill();
    write(g, option.result, 134, H - 90, sans(700, 34), fits ? C.okInk : C.riskInk);
  });
}

function timelineSheet() {
  const W = 1700;
  const H = 250;
  return sheet(W, H, (g) => {
    shape(g, 0, 0, W, H, 32);
    g.fillStyle = "rgba(255,253,249,0.94)";
    g.fill();
    g.strokeStyle = C.line;
    g.lineWidth = 2;
    g.stroke();
    const y = 128;
    const x0 = 90;
    const x1 = W - 90;
    g.fillStyle = C.lineStrong;
    g.fillRect(x0, y - 2, x1 - x0, 4);
    const at = (f: number) => x0 + (x1 - x0) * f;
    const tick = (f: number, color: string, label: string, sub: string, above: boolean, size = 12) => {
      g.beginPath();
      g.arc(at(f), y, size, 0, Math.PI * 2);
      g.fillStyle = color;
      g.fill();
      write(g, label, at(f), above ? y - 40 : y + 62, sans(700, 28), C.ink, "center");
      if (sub) write(g, sub, at(f), above ? y - 76 : y + 98, sans(500, 22), C.ink3, "center");
    };
    tick(0.02, C.ink3, "Today", "", true, 9);
    tick(0.44, C.okDot, "A ready", "Thursday", false);
    // The launch line.
    g.fillStyle = C.copper5;
    g.fillRect(at(0.5) - 2, y - 58, 4, 116);
    write(g, "Launch", at(0.5), y - 72, sans(700, 28), C.copper7, "center");
    write(g, "next Friday", at(0.5) + 14, y + 52, sans(500, 22), C.copper7, "left");
    tick(0.95, C.riskDot, "B ready", "12 days late", false);
  });
}

/* ---------------------------------------------------------------- shared thread */

function bubbleSheet(side: "client" | "builder") {
  const W = 820;
  const text = side === "client" ? threadStory.client : threadStory.builder;
  const measure = document.createElement("canvas").getContext("2d") as G;
  const lines = wrap(measure, text, W - 110, sans(500, 34)).length;
  const H = 132 + lines * 46;
  return sheet(W, H, (g) => {
    const fill = side === "client" ? C.paper : C.copper1;
    g.beginPath();
    if (side === "client") {
      g.moveTo(36, 0); g.lineTo(W - 36, 0); g.quadraticCurveTo(W, 0, W, 36);
      g.lineTo(W, H - 64); g.quadraticCurveTo(W, H - 28, W - 36, H - 28);
      g.lineTo(70, H - 28); g.quadraticCurveTo(34, H, 4, H - 2); g.quadraticCurveTo(28, H - 34, 26, H - 64);
      g.lineTo(0, 36); g.quadraticCurveTo(0, 0, 36, 0);
    } else {
      g.moveTo(36, 0); g.lineTo(W - 36, 0); g.quadraticCurveTo(W, 0, W, 36);
      g.lineTo(W - 26, H - 64); g.quadraticCurveTo(W - 28, H - 34, W - 4, H - 2); g.quadraticCurveTo(W - 34, H, W - 70, H - 28);
      g.lineTo(36, H - 28); g.quadraticCurveTo(0, H - 28, 0, H - 64);
      g.lineTo(0, 36); g.quadraticCurveTo(0, 0, 36, 0);
    }
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = C.line;
    g.lineWidth = 2;
    g.stroke();
    write(g, side === "client" ? "Meera · Client" : "You · Builder", 44, 58, sans(700, 24), side === "client" ? C.ink3 : C.copper7);
    paragraph(g, text, 44, 112, W - 110, sans(500, 34), C.ink, 46);
  });
}

function revisionSheet(approved: boolean) {
  const W = 900;
  const H = 600;
  return sheet(W, H, (g) => {
    card(g, W, H, 36);
    write(g, "Revision 2", 52, 104, serif(500, 54), C.ink);
    if (approved) chip(g, W - 260, 62, "Approved", C.okBg, C.okInk, C.okDot, 24);
    else chip(g, W - 330, 62, "Awaiting review", C.warnBg, C.warnInk, C.warnDot, 24);
    const rows: [string, string][] = [
      ["Scope", threadStory.scope],
      ["Launch", "Next Friday · fits"],
      ["Acceptance check", threadStory.check],
    ];
    let y = 168;
    rows.forEach(([label, value]) => {
      g.fillStyle = C.line;
      g.fillRect(52, y, W - 104, 2);
      write(g, label, 52, y + 52, sans(600, 24), C.ink3);
      paragraph(g, value, 52, y + 100, W - 104, sans(600, 34), C.ink, 44, 2);
      y += 140;
    });
  });
}

function stampSheet() {
  const W = 520;
  const H = 210;
  return sheet(W, H, (g) => {
    g.strokeStyle = C.copper5;
    g.lineWidth = 9;
    shape(g, 10, 10, W - 20, H - 20, 28);
    g.stroke();
    g.lineWidth = 3;
    shape(g, 26, 26, W - 52, H - 52, 18);
    g.stroke();
    write(g, "Approved", W / 2, H / 2 + 30, serif(600, 84, true), C.copper5, "center");
    // Ink that didn't take: a stamp is never perfect.
    g.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 260; i += 1) {
      g.fillStyle = "rgba(0,0,0," + (0.2 + Math.random() * 0.6) + ")";
      g.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 4, 1 + Math.random() * 3);
    }
    g.globalCompositeOperation = "source-over";
  });
}

function issueSheet() {
  const W = 900;
  const H = 500;
  return sheet(W, H, (g) => {
    card(g, W, H, 32, "#fffefc");
    chip(g, 52, 46, "Open", "#e3f1e4", "#1f6a35", "#2f9e4f", 24);
    write(g, "Issue #24", 200, 84, sans(600, 28), C.ink3);
    write(g, "GitHub", W - 52, 84, sans(700, 26), C.ink2, "right");
    paragraph(g, threadStory.issue, 52, 168, W - 104, sans(700, 38), C.ink, 50, 2);
    g.fillStyle = C.line;
    g.fillRect(52, 262, W - 104, 2);
    write(g, "Acceptance check", 52, 318, sans(600, 24), C.ink3);
    shape(g, 52, 344, 34, 34, 8);
    g.strokeStyle = C.ink3;
    g.lineWidth = 3;
    g.stroke();
    write(g, threadStory.check, 104, 372, sans(500, 32), C.ink);
    write(g, "Created from BriefReady scope revision #2", 52, H - 44, sans(500, 22), C.ink3);
  });
}

function previewSheet(passed: boolean) {
  const W = 560;
  const H = 980;
  return sheet(W, H, (g) => {
    shape(g, 0, 0, W, H, 72);
    g.fillStyle = C.espresso;
    g.fill();
    g.save();
    shape(g, 18, 18, W - 36, H - 36, 56);
    g.clip();
    g.fillStyle = C.paper;
    g.fillRect(0, 0, W, H);
    shape(g, 44, 60, W - 88, 52, 26);
    g.fillStyle = C.panel;
    g.fill();
    write(g, "Preview link", W / 2, 95, sans(600, 22), C.ink3, "center");
    write(g, "Meera Stays", 48, 176, serif(600, 40), "#1f4f4a");
    for (let i = 0; i < 2; i += 1) {
      const y = 208 + i * 238;
      const photo = g.createLinearGradient(48, y, W - 48, y + 150);
      photo.addColorStop(0, i ? "#c7a27c" : "#7fa39b");
      photo.addColorStop(1, i ? "#8a5a3a" : "#3f6b64");
      shape(g, 48, y, W - 96, 150, 22);
      g.fillStyle = photo;
      g.fill();
      write(g, i ? "Lake cottage" : "Hill house", 48, y + 192, sans(700, 28), C.ink);
      write(g, i ? "₹3,600 / night" : "₹4,200 / night", W - 48, y + 192, sans(600, 26), C.ink2, "right");
    }
    // The client's check, at the bottom of the screen.
    shape(g, 18, H - 320, W - 36, 320, 0);
    g.fillStyle = C.panel;
    g.fill();
    write(g, "Acceptance check", 48, H - 262, sans(600, 22), C.ink3);
    paragraph(g, threadStory.check, 48, H - 216, W - 96, sans(600, 30), C.ink, 38, 2);
    if (passed) {
      shape(g, 48, H - 140, W - 96, 76, 38);
      g.fillStyle = C.okBg;
      g.fill();
      write(g, "✓ Passed, verified by Meera", W / 2, H - 92, sans(700, 26), C.okInk, "center");
    } else {
      shape(g, 48, H - 140, (W - 108) / 2, 76, 38);
      g.fillStyle = C.copper5;
      g.fill();
      write(g, "Passed", 48 + (W - 108) / 4, H - 92, sans(700, 26), "#fff6ee", "center");
      shape(g, 60 + (W - 108) / 2, H - 140, (W - 108) / 2, 76, 38);
      g.strokeStyle = C.lineStrong;
      g.lineWidth = 2;
      g.stroke();
      write(g, "Failed", 60 + (W - 108) * 0.75, H - 92, sans(700, 26), C.ink2, "center");
    }
    g.restore();
  });
}

function briefSheet() {
  const W = 780;
  const H = 880;
  return sheet(W, H, (g) => {
    card(g, W, H, 30);
    write(g, "Project brief", 56, 92, sans(700, 26), C.copper);
    write(g, "Meera Stays website", 56, 168, serif(500, 56), C.ink);
    const rows: [string, string][] = [
      ["Deliverables", "Listings with photos and prices"],
      ["", "Enquiry form"],
      ["", "Logo and brand colours"],
      ["Launch", "Next Friday"],
      ["Later", "Online payments"],
      ["Checks", "1 passed"],
    ];
    let y = 228;
    rows.forEach(([label, value]) => {
      if (label) {
        g.fillStyle = C.line;
        g.fillRect(56, y, W - 112, 2);
        y += 56;
        write(g, label, 56, y, sans(600, 24), C.ink3);
      } else y += 50;
      write(g, value, 232, y, sans(600, 29), C.ink);
    });
    // The seal.
    const cx = W - 150;
    const cy = H - 150;
    const seal = g.createRadialGradient(cx - 20, cy - 24, 10, cx, cy, 96);
    seal.addColorStop(0, "#e3955e");
    seal.addColorStop(1, "#8e3a17");
    g.beginPath();
    for (let i = 0; i <= 48; i += 1) {
      const a = (i / 48) * Math.PI * 2;
      const r = 92 + Math.sin(i * 2.7) * 5;
      if (i) g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      else g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    g.fillStyle = seal;
    g.fill();
    g.beginPath();
    g.arc(cx, cy, 66, 0, Math.PI * 2);
    g.strokeStyle = "rgba(255,226,200,0.55)";
    g.lineWidth = 3;
    g.stroke();
    g.strokeStyle = "#fff0e2";
    g.lineWidth = 12;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(cx - 32, cy + 2);
    g.lineTo(cx - 8, cy + 26);
    g.lineTo(cx + 36, cy - 24);
    g.stroke();
    write(g, "Approved by client", 56, H - 120, sans(700, 30), C.okInk);
    write(g, "Both sides agreed on this version.", 56, H - 80, sans(500, 24), C.ink3);
  });
}

/** The visitor's own message, for the demo. */
export function userSheet(text: string) {
  const W = 760;
  const H = 520;
  return sheet(W, H, (g) => {
    card(g, W, H, 34);
    write(g, "Your client’s message", 48, 78, sans(700, 26), C.copper);
    paragraph(g, text.replace(/\s+/g, " ").trim() || "…", 48, 150, W - 96, sans(500, 36), C.ink, 50, 7);
  });
}

/** The brand mark pressed into the lid. */
export function badgeSheet() {
  const LOGO = "M20 26 Q20 15 31 15 H63 C83 15 96 25 96 41 C96 51 91 58 83 63 C98 66 107 75 107 89 C107 105 94 113 74 113 H38 L20 123 Z M36 36 H51 C61 36 67 41 73 48 L81 58 H84 V70 H81 L73 80 C67 87 61 92 51 92 H36 V80 H51 C56 80 60 78 65 72 L71 64 L65 56 C60 50 56 48 51 48 H36 Z";
  return sheet(1024, 256, (g) => {
    const logo = new Path2D(LOGO);
    const mark = (dx: number, dy: number, color: string) => {
      g.save();
      g.translate(238 + dx, 40 + dy);
      g.scale(1.4, 1.4);
      g.fillStyle = color;
      g.fill(logo, "evenodd");
      g.restore();
    };
    // Pressed in: dark above, light below, the face between.
    mark(0, -3, "rgba(20,8,3,0.55)");
    mark(0, 3, "rgba(255,206,160,0.28)");
    mark(0, 0, "#d9965f");
    g.font = serif(500, 100);
    g.textBaseline = "middle";
    g.fillStyle = "rgba(20,8,3,0.55)";
    g.fillText("BriefReady", 420, 125);
    g.fillStyle = "rgba(255,206,160,0.28)";
    g.fillText("BriefReady", 420, 131);
    g.fillStyle = "#d9965f";
    g.fillText("BriefReady", 420, 128);
  });
}

/** A soft rounded shadow, stretched under every card. */
export function shadowSheet() {
  return sheet(256, 256, (g) => {
    g.shadowColor = "rgba(20,8,3,1)";
    g.shadowBlur = 36;
    g.shadowOffsetX = 1000;
    g.fillStyle = "#000";
    shape(g, 48 - 1000, 48, 160, 160, 24);
    g.fill();
  });
}

/** A round glow: the light inside the case, and the copper halo at the end. */
export function glowSheet() {
  return sheet(256, 256, (g) => {
    const fill = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    fill.addColorStop(0, "rgba(255,255,255,1)");
    fill.addColorStop(0.35, "rgba(255,255,255,0.42)");
    fill.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = fill;
    g.fillRect(0, 0, 256, 256);
  });
}

/** Leather grain for the bump map. */
export function grainSheet() {
  return sheet(512, 512, (g) => {
    g.fillStyle = "#808080";
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i += 1) {
      const v = Math.round(100 + Math.random() * 70);
      g.fillStyle = "rgba(" + v + "," + v + "," + v + ",0.55)";
      g.beginPath();
      g.arc(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 2.6, 0, Math.PI * 2);
      g.fill();
    }
  });
}

export function drawSheets() {
  return {
    message: messageSheet(),
    voice: voiceSheet(),
    photo: photoSheet(),
    pdf: pdfSheet(),
    evidence: groupSheet("evidence"),
    unclear: groupSheet("unclear"),
    questions: groupSheet("questions"),
    optionA: optionSheet(0),
    optionB: optionSheet(1),
    timeline: timelineSheet(),
    client: bubbleSheet("client"),
    builder: bubbleSheet("builder"),
    revision: revisionSheet(false),
    revisionApproved: revisionSheet(true),
    stamp: stampSheet(),
    issue: issueSheet(),
    preview: previewSheet(false),
    previewPassed: previewSheet(true),
    brief: briefSheet(),
  };
}

export type Sheets = ReturnType<typeof drawSheets>;
