import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const threadsConfigured = Boolean(url && key);

// Where to continue after Google sign-in. Supabase only needs /threads on its redirect allow-list.
export const returnKey = "briefready-google-return";
export const returnParams = ["topic", "from", "next", "revision"] as const;

let client: SupabaseClient | null = null;

/** One Supabase client per tab, shared by Shared Threads and the decision page. */
export function browserClient() {
  if (!url || !key) return null;
  client ??= createClient(url, key, { auth: { flowType: "pkce" } });
  return client;
}

export async function signInWithGoogle(db: SupabaseClient, pending: Record<string, string | null | undefined>) {
  const params = new URLSearchParams();
  for (const name of returnParams) {
    const value = pending[name];
    if (value) params.set(name, value);
  }
  try {
    if (params.size) sessionStorage.setItem(returnKey, params.toString());
    else sessionStorage.removeItem(returnKey);
  } catch { /* Sign-in still works; the user returns to the inbox. */ }
  const result = await db.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: new URL("/threads", location.origin).href,
      queryParams: { prompt: "select_account" },
      skipBrowserRedirect: true,
    },
  });
  if (result.error || !result.data.url) throw result.error ?? new Error("Missing redirect URL");
  location.assign(result.data.url);
}

/** The decision page a returning sign-in should continue to, if any. */
export function decisionReturn(search: URLSearchParams) {
  const topic = search.get("topic");
  const revision = search.get("revision");
  if (search.get("next") !== "decision" || !topic || !revision) return null;
  if (!/^[0-9a-f-]{36}$/i.test(topic) || !/^[0-9]{1,18}$/.test(revision)) return null;
  return "/decision?" + new URLSearchParams({ topic, revision }).toString();
}
