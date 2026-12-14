// Server-only helpers for the GitHub connection. The builder's GitHub token lives in an encrypted,
// httpOnly cookie scoped to /api/github, so browser code never sees it and nothing stores it in the database.

export const sessionCookie = "br_github";
export const stateCookie = "br_github_state";
export const cookiePath = "/api/github";
const sessionDays = 7;

export type GitHubConfig = { clientId: string; clientSecret: string; secret: string; api: string; web: string };
export type GitHubSession = { token: string; login: string; scope: string };

export function githubConfig(): GitHubConfig | null {
  const clientId = process.env.GITHUB_CLIENT_ID?.trim();
  const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  return {
    clientId, clientSecret,
    secret: process.env.GITHUB_TOKEN_SECRET?.trim() || clientSecret,
    // Overridable so automated tests can point at a local stand-in for GitHub.
    api: (process.env.GITHUB_API_URL?.trim() || "https://api.github.com").replace(/\/$/, ""),
    web: (process.env.GITHUB_WEB_URL?.trim() || "https://github.com").replace(/\/$/, ""),
  };
}

export function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  return url && key ? { url: url.replace(/\/$/, ""), key } : null;
}

function base64url(bytes: Uint8Array) {
  return Buffer.from(bytes).toString("base64url");
}

async function key(secret: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("briefready-github:" + secret));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function seal(value: unknown, secret: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify(value));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(secret), data));
  return base64url(iv) + "." + base64url(sealed);
}

export async function unseal<T>(value: string | undefined, secret: string): Promise<T | null> {
  if (!value) return null;
  try {
    const [iv, data] = value.split(".");
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: Buffer.from(iv, "base64url") },
      await key(secret), Buffer.from(data, "base64url"));
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  } catch {
    return null;
  }
}

export function readCookie(request: Request, name: string) {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index > 0 && part.slice(0, index).trim() === name) return decodeURIComponent(part.slice(index + 1).trim());
  }
  return undefined;
}

/**
 * The origin the browser used. request.url can name the server's bind address (localhost) rather than
 * the host the person typed, which would split cookies across two origins, so prefer the Host headers.
 */
export function siteOrigin(request: Request) {
  const url = new URL(request.url);
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(",")[0].trim();
  const proto = (request.headers.get("x-forwarded-proto") ?? "").split(",")[0].trim() || url.protocol.replace(":", "");
  if (!/^[A-Za-z0-9.-]+(:\d+)?$|^\[[0-9A-Fa-f:]+\](:\d+)?$/.test(host) || !/^https?$/.test(proto)) return url.origin;
  return proto + "://" + host;
}

export function cookie(request: Request, name: string, value: string, maxAge: number) {
  const secure = siteOrigin(request).startsWith("https:") ? "; Secure" : "";
  return name + "=" + encodeURIComponent(value) + "; Path=" + cookiePath + "; Max-Age=" + maxAge + "; HttpOnly; SameSite=Lax" + secure;
}

export async function sessionSetCookie(request: Request, session: GitHubSession, config: GitHubConfig) {
  return cookie(request, sessionCookie, await seal(session, config.secret), sessionDays * 24 * 60 * 60);
}

export async function readSession(request: Request, config: GitHubConfig) {
  const session = await unseal<GitHubSession>(readCookie(request, sessionCookie), config.secret);
  return session?.token ? session : null;
}

/** Only allow returning to a path on this site, never to another origin. */
export function safeReturn(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/threads";
  try {
    const target = new URL(value, "https://briefready.invalid");
    return target.origin === "https://briefready.invalid" ? target.pathname + target.search : "/threads";
  } catch {
    return "/threads";
  }
}

export function github(config: GitHubConfig, token: string, path: string, init: RequestInit = {}) {
  return fetch(config.api + path, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + token,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "BriefReady",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
    signal: AbortSignal.timeout(15000),
  });
}

export class RpcError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** Call a Supabase RPC as the signed-in user, so row-level security and role checks still apply. */
export async function rpc<T>(name: string, args: Record<string, unknown>, accessToken: string): Promise<T> {
  const config = supabaseConfig();
  if (!config) throw new RpcError("Shared Threads isn’t configured on this deployment.", 503);
  const response = await fetch(config.url + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: { apikey: config.key, Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const expired = response.status === 401 || /JWT/i.test(data?.message ?? "");
    throw new RpcError(expired ? "Your sign-in expired. Refresh the page and try again." : data?.message ?? "Couldn’t update this topic.",
      expired ? 401 : 409);
  }
  return data as T;
}

export function bearer(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  return header.startsWith("Bearer ") ? header.slice(7).trim() : "";
}

export function withParam(path: string, key: string, value: string) {
  const target = new URL(path, "https://briefready.invalid");
  target.searchParams.set(key, value);
  return target.pathname + target.search;
}

export function json(data: unknown, status = 200, headers?: HeadersInit) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });
}
