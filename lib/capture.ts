export const captureKey = "briefready-capture-selection";
export const captureLimit = 12000;

export function readCapture() {
  try {
    const raw = sessionStorage.getItem(captureKey);
    if (!raw) return "";
    const value = JSON.parse(raw);
    if (typeof value.text === "string" && value.text.length <= captureLimit
      && Number.isFinite(value.expires) && value.expires > Date.now()) return value.text;
    sessionStorage.removeItem(captureKey);
  } catch { /* The composer works even when browser storage is unavailable. */ }
  return "";
}

export function saveCapture(text: string) {
  sessionStorage.setItem(captureKey, JSON.stringify({ text, expires: Date.now() + 30 * 60 * 1000 }));
}

export function removeCapture() {
  try { sessionStorage.removeItem(captureKey); } catch { /* A blocked store cannot be cleared here. */ }
}
