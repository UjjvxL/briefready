// A draft made on the landing page, waiting for Draft Studio in the same tab. The studio opens it at
// /app?from=demo, and asks first if the tab already holds a brief, so existing work is never overwritten.
import type { Draft } from "./domain.ts";

export const handoffKey = "briefready-landing-draft";
const lifetime = 30 * 60 * 1000;

export function saveHandoff(draft: Draft, now = Date.now()) {
  sessionStorage.setItem(handoffKey, JSON.stringify({ expires: now + lifetime, draft }));
}

/** The waiting draft as stored, or null when there is none or it has expired. Validate it before use. */
export function readHandoff(now = Date.now()): unknown {
  try {
    const raw = sessionStorage.getItem(handoffKey);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (value && Number.isFinite(value.expires) && value.expires > now && value.draft) return value.draft;
    sessionStorage.removeItem(handoffKey);
  } catch { /* Storage can be blocked; the studio still opens. */ }
  return null;
}

export function removeHandoff() {
  try { sessionStorage.removeItem(handoffKey); } catch { /* A blocked store cannot be cleared here. */ }
}
