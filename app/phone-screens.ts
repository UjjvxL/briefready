// The screens on the landing page's 3D phone, drawn on canvases: the client's chat, the scope decision
// (before and after approving) and the acceptance check. Used by phone-scene.ts.

export const SCREEN = { width: 900, height: 1902, radius: 118 };
/** Where "Approve this revision" sits on the decision screen, for the tap. */
export const APPROVE_BUTTON = { x: 64, y: SCREEN.height - 356, width: SCREEN.width - 128, height: 120 };

const C = {
  paper: "#fcf7f1",
  panel: "#f3eadf",
  chat: "#eee3d5",
  ink: "#24160f",
  ink2: "#5d483d",
  ink3: "#85705f",
  line: "rgba(58,33,20,0.12)",
  lineStrong: "rgba(58,33,20,0.24)",
  copper: "#98431f",
  copper5: "#b4552b",
  copper7: "#7a3418",
  copper1: "#fbe9dc",
  cream: "#fff1e4",
  cream3: "#b89c8a",
  espresso: "#1e130f",
  white: "#ffffff",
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
};

type G = CanvasRenderingContext2D;
const sans = (weight: number, size: number) => `${weight} ${size}px "Manrope Variable", "Segoe UI", system-ui, sans-serif`;
const serif = (weight: number, size: number) => `${weight} ${size}px "Fraunces Variable", Georgia, serif`;
const W = SCREEN.width;
const H = SCREEN.height;

function shape(g: G, x: number, y: number, width: number, height: number, radius: number) {
  g.beginPath();
  if (typeof g.roundRect === "function") g.roundRect(x, y, width, height, radius);
  else g.rect(x, y, width, height);
}

function surface(fill: string) {
  const element = document.createElement("canvas");
  element.width = W;
  element.height = H;
  const g = element.getContext("2d") as G;
  // Everything is drawn inside the screen's rounded corners; outside stays transparent.
  shape(g, 0, 0, W, H, SCREEN.radius);
  g.clip();
  g.fillStyle = fill;
  g.fillRect(0, 0, W, H);
  g.textBaseline = "alphabetic";
  return { element, g };
}

function write(g: G, text: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = "left") {
  g.font = font;
  g.fillStyle = color;
  g.textAlign = align;
  g.fillText(text, x, y);
  g.textAlign = "left";
}

function wrap(g: G, text: string, max: number) {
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

/** Writes wrapped text from a first baseline; returns the last baseline. */
function paragraph(g: G, text: string, x: number, y: number, max: number, font: string, color: string, lineHeight: number) {
  g.font = font;
  g.fillStyle = color;
  const lines = wrap(g, text, max);
  lines.forEach((line, index) => g.fillText(line, x, y + index * lineHeight));
  return y + (lines.length - 1) * lineHeight;
}

function statusBar(g: G, ink: string) {
  write(g, "10:42", 96, 92, sans(650, 40), ink);
  g.fillStyle = "#000";
  shape(g, W / 2 - 130, 30, 260, 78, 39);
  g.fill();
  g.fillStyle = ink;
  for (let bar = 0; bar < 4; bar += 1) {
    const height = 10 + bar * 7;
    shape(g, 636 + bar * 15, 86 - height, 10, height, 3);
    g.fill();
  }
  g.strokeStyle = ink;
  g.lineCap = "round";
  g.lineWidth = 6;
  for (const radius of [9, 19, 29]) {
    g.beginPath();
    g.arc(728, 90, radius, -Math.PI * 0.75, -Math.PI * 0.25);
    g.stroke();
  }
  g.lineWidth = 3.5;
  shape(g, 770, 60, 62, 31, 9);
  g.stroke();
  shape(g, 776, 66, 42, 19, 5);
  g.fill();
  shape(g, 836, 69, 5, 13, 2);
  g.fill();
}

function homeBar(g: G, ink: string) {
  g.fillStyle = ink;
  shape(g, W / 2 - 150, H - 34, 300, 11, 6);
  g.fill();
}

function chip(g: G, x: number, y: number, label: string, bg: string, fg: string, dot: string, align: "left" | "right" = "left") {
  g.font = sans(650, 28);
  const width = g.measureText(label).width + 76;
  const left = align === "right" ? x - width : x;
  g.fillStyle = bg;
  shape(g, left, y, width, 56, 28);
  g.fill();
  g.fillStyle = dot;
  g.beginPath();
  g.arc(left + 30, y + 28, 7, 0, Math.PI * 2);
  g.fill();
  write(g, label, left + 48, y + 38, sans(650, 28), fg);
  return width;
}

function appBar(g: G, label: string, colors: [string, string, string]) {
  g.fillStyle = "#e5c39f";
  shape(g, 64, 148, 66, 66, 17);
  g.fill();
  write(g, "B", 97, 197, serif(700, 44), "#7f3b2a", "center");
  g.font = sans(750, 36);
  const brief = g.measureText("Brief").width;
  write(g, "Brief", 148, 194, sans(750, 36), C.ink);
  write(g, "Ready", 148 + brief, 194, sans(750, 36), C.copper);
  chip(g, W - 64, 153, label, colors[0], colors[1], colors[2], "right");
  g.fillStyle = C.line;
  g.fillRect(64, 252, W - 128, 2);
}

function button(g: G, rect: { x: number; y: number; width: number; height: number }, label: string, primary: boolean) {
  shape(g, rect.x, rect.y, rect.width, rect.height, rect.height / 2);
  if (primary) {
    g.fillStyle = C.copper;
    g.fill();
  } else {
    g.strokeStyle = C.lineStrong;
    g.lineWidth = 3;
    g.stroke();
  }
  write(g, label, rect.x + rect.width / 2, rect.y + rect.height / 2 + 13, sans(700, 37), primary ? C.cream : C.ink, "center");
}

function shadowed(g: G, paint: () => void) {
  g.save();
  g.shadowColor = "rgba(58,33,20,0.12)";
  g.shadowBlur = 14;
  g.shadowOffsetY = 4;
  paint();
  g.restore();
}

/** A chat bubble; returns where the next one starts. */
function bubble(g: G, side: "in" | "out", body: string, time: string, y: number) {
  const font = sans(500, 35);
  const lineHeight = 48;
  const padX = 32;
  const padY = 24;
  const max = 640;
  g.font = font;
  const lines = wrap(g, body, max - padX * 2);
  const widest = Math.max(...lines.map((line) => g.measureText(line).width));
  g.font = sans(500, 25);
  const timeWidth = g.measureText(time).width;
  g.font = font;
  const last = g.measureText(lines[lines.length - 1]).width;
  const inline = last + timeWidth + 26 <= max - padX * 2;
  const width = Math.min(max, Math.max(widest, inline ? last + timeWidth + 26 : timeWidth) + padX * 2);
  const height = padY * 2 + lines.length * lineHeight + (inline ? 0 : 34);
  const x = side === "out" ? W - 40 - width : 40;
  shadowed(g, () => {
    g.fillStyle = side === "out" ? C.copper1 : C.white;
    shape(g, x, y, width, height, 34);
    g.fill();
  });
  lines.forEach((line, index) => write(g, line, x + padX, y + padY + 36 + index * lineHeight, font, C.ink));
  write(g, time, x + width - padX, y + height - padY - 2, sans(500, 25), C.ink3, "right");
  return y + height;
}

function linkCard(g: G, y: number) {
  const x = 40;
  const width = 660;
  const imageHeight = 236;
  const height = imageHeight + 226;
  shadowed(g, () => {
    g.fillStyle = C.white;
    shape(g, x, y, width, height, 34);
    g.fill();
  });
  g.save();
  shape(g, x, y, width, height, 34);
  g.clip();
  g.fillStyle = C.espresso;
  g.fillRect(x, y, width, imageHeight);
  const glow = g.createRadialGradient(x + width * 0.78, y + 60, 0, x + width * 0.78, y + 60, 300);
  glow.addColorStop(0, "rgba(217,120,74,0.45)");
  glow.addColorStop(1, "rgba(217,120,74,0)");
  g.fillStyle = glow;
  g.fillRect(x, y, width, imageHeight);
  g.strokeStyle = "#d9784a";
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(x + 250, y - 10);
  g.bezierCurveTo(x + 420, y + 150, x + 520, y + 20, x + width + 10, y + 120);
  g.stroke();
  write(g, "Project brief", x + 36, y + 136, sans(600, 26), C.cream3);
  write(g, "Booking page launch", x + 36, y + 196, serif(500, 50), C.cream);
  g.restore();
  write(g, "Booking page launch: the brief", x + 36, y + imageHeight + 62, sans(700, 33), C.ink);
  write(g, "3 deliverables and 1 open question", x + 36, y + imageHeight + 110, sans(500, 30), C.ink2);
  write(g, "briefready-eta.vercel.app", x + 36, y + imageHeight + 160, sans(500, 26), C.ink3);
  write(g, "10:41", x + width - 32, y + imageHeight + 160, sans(500, 25), C.ink3, "right");
  return y + height;
}

function chatScreen() {
  const { element, g } = surface(C.chat);
  g.fillStyle = C.paper;
  g.fillRect(0, 0, W, 282);
  statusBar(g, C.ink);
  g.strokeStyle = C.copper;
  g.lineWidth = 7;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(76, 178);
  g.lineTo(54, 204);
  g.lineTo(76, 230);
  g.stroke();
  g.fillStyle = C.copper5;
  g.beginPath();
  g.arc(152, 204, 46, 0, Math.PI * 2);
  g.fill();
  write(g, "A", 152, 222, serif(600, 48), C.cream, "center");
  write(g, "Arjun", 222, 196, sans(700, 40), C.ink);
  write(g, "Web developer", 222, 240, sans(500, 30), C.ink3);
  g.fillStyle = C.line;
  g.fillRect(0, 280, W, 2);

  g.fillStyle = "rgba(255,255,255,0.7)";
  shape(g, W / 2 - 74, 312, 148, 52, 26);
  g.fill();
  write(g, "Today", W / 2, 347, sans(600, 26), C.ink3, "center");

  let y = 392;
  y = bubble(g, "out", "Online booking must be live on 11 December", "10:31", y) + 14;
  y = bubble(g, "out", "We use a booking service, but they only send the approved link on the 14th", "10:32", y) + 14;
  y = bubble(g, "out", "Maybe a deposit too?", "10:33", y) + 40;
  y = bubble(g, "in", "Here’s the brief. Can you approve it?", "10:41", y) + 14;
  y = linkCard(g, y) + 40;
  bubble(g, "out", "Opening it now", "10:42", y);

  g.fillStyle = C.paper;
  g.fillRect(0, 1716, W, H - 1716);
  g.fillStyle = C.white;
  shape(g, 40, 1740, 690, 92, 46);
  g.fill();
  write(g, "Message", 86, 1798, sans(500, 34), C.ink3);
  g.fillStyle = C.copper5;
  g.beginPath();
  g.arc(806, 1786, 46, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = C.cream;
  shape(g, 796, 1758, 20, 36, 10);
  g.fill();
  g.strokeStyle = C.cream;
  g.lineWidth = 5;
  g.beginPath();
  g.arc(806, 1782, 18, 0.15 * Math.PI, 0.85 * Math.PI);
  g.moveTo(806, 1800);
  g.lineTo(806, 1810);
  g.stroke();
  homeBar(g, C.ink);
  return element;
}

function decisionScreen(approved: boolean) {
  const { element, g } = surface(C.paper);
  statusBar(g, C.ink);
  appBar(g, approved ? "Approved" : "Scope change", approved ? [C.okBg, C.okInk, C.okDot] : [C.warnBg, C.warnInk, C.warnDot]);
  write(g, "Booking page launch", 64, 322, sans(600, 30), C.ink3);
  let y = paragraph(g, "Collect a ₹500 deposit at booking", 64, 410, W - 128, serif(500, 72), C.ink, 80);
  write(g, "Proposed by Arjun at 10:44", 64, y + 62, sans(500, 30), C.ink3);

  y += 110;
  g.fillStyle = C.panel;
  shape(g, 64, y, W - 128, 214, 30);
  g.fill();
  write(g, "Previously agreed", 100, y + 58, sans(650, 28), C.ink3);
  paragraph(g, "Book now opens the approved booking page.", 100, y + 112, W - 200, sans(500, 35), C.ink, 48);

  y += 236;
  g.fillStyle = C.copper1;
  shape(g, 64, y, W - 128, 214, 30);
  g.fill();
  g.fillStyle = C.copper5;
  shape(g, 64, y, 9, 214, 4);
  g.fill();
  write(g, "Proposed", 100, y + 58, sans(650, 28), C.copper);
  paragraph(g, "Book now collects a ₹500 deposit through Razorpay.", 100, y + 112, W - 200, sans(500, 35), C.copper7, 48);

  y += 262;
  g.fillStyle = C.line;
  g.fillRect(64, y, W - 128, 2);
  write(g, "Acceptance check", 64, y + 62, sans(650, 28), C.ink3);
  paragraph(g, "On a phone, book a test slot and see the ₹500 deposit charged.", 64, y + 116, W - 128, sans(500, 35), C.ink, 48);

  if (!approved) {
    button(g, APPROVE_BUTTON, "Approve this revision", true);
    button(g, { ...APPROVE_BUTTON, y: APPROVE_BUTTON.y + 142 }, "Request changes", false);
  } else {
    const top = APPROVE_BUTTON.y - 100;
    g.fillStyle = C.okBg;
    shape(g, 64, top, W - 128, 362, 40);
    g.fill();
    g.fillStyle = C.okDot;
    g.beginPath();
    g.arc(W / 2, top + 104, 56, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = C.white;
    g.lineWidth = 10;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.beginPath();
    g.moveTo(W / 2 - 24, top + 106);
    g.lineTo(W / 2 - 6, top + 124);
    g.lineTo(W / 2 + 26, top + 88);
    g.stroke();
    write(g, "You approved this revision", W / 2, top + 236, sans(700, 40), C.okInk, "center");
    write(g, "Arjun sees it in the thread.", W / 2, top + 292, sans(500, 32), C.okInk, "center");
  }
  homeBar(g, C.ink);
  return element;
}

function checkScreen() {
  const { element, g } = surface(C.paper);
  statusBar(g, C.ink);
  appBar(g, "Acceptance check", [C.neutralBg, C.ink2, C.ink3]);
  write(g, "Booking page launch", 64, 322, sans(600, 30), C.ink3);
  write(g, "Booking page", 64, 414, serif(500, 76), C.ink);
  chip(g, 64, 458, "Needs retest", C.riskBg, C.riskInk, C.riskDot);

  let y = 560;
  g.font = sans(600, 34);
  const banner = wrap(g, "Scope changed. The ₹500 deposit was approved, so the last result no longer counts.", W - 200);
  const bannerHeight = 64 + banner.length * 46;
  g.fillStyle = C.riskBg;
  shape(g, 64, y, W - 128, bannerHeight, 30);
  g.fill();
  banner.forEach((line, index) => write(g, line, 100, y + 74 + index * 46, sans(600, 34), C.riskInk));

  y += bannerHeight + 56;
  write(g, "Check", 64, y, sans(650, 28), C.ink3);
  y = paragraph(g, "On a phone, book a test slot and see the ₹500 deposit charged.", 64, y + 54, W - 128, sans(500, 35), C.ink, 48);
  write(g, "booking-preview.example.com/book", 64, y + 64, sans(600, 31), C.copper);
  g.font = sans(600, 31);
  g.fillStyle = C.copper;
  g.fillRect(64, y + 74, g.measureText("booking-preview.example.com/book").width, 3);

  y += 130;
  g.fillStyle = C.line;
  g.fillRect(64, y, W - 128, 2);
  g.globalAlpha = 0.55;
  write(g, "Earlier result", 64, y + 62, sans(650, 28), C.ink3);
  chip(g, 64, y + 90, "Passed", C.okBg, C.okInk, C.okDot);
  paragraph(g, "Tapped Book now on an iPhone; the booking page opened.", 64, y + 206, W - 128, sans(500, 33), C.ink2, 46);
  g.globalAlpha = 1;

  button(g, APPROVE_BUTTON, "Record a new result", true);
  button(g, { ...APPROVE_BUTTON, y: APPROVE_BUTTON.y + 142 }, "Open the preview", false);
  homeBar(g, C.ink);
  return element;
}

/** The four screens in the order the phone shows them. */
export function drawPhoneScreens() {
  return [chatScreen(), decisionScreen(false), decisionScreen(true), checkScreen()];
}
