"use client";

import {
  createClient,
  type Session,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { Workbar, Glyph } from "../workbench";
import ThreadPreview from "./thread-preview";
import Inbox from "./inbox";
import "./threads.css";
import "./attachments.css";
import "./coordination.css";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const returnKey = "briefready-google-return";

export default function Threads() {
  const [db, setDb] = useState<SupabaseClient | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!url || !key) return;
    const callback = new URL(location.href);
    const failure =
      callback.searchParams.has("error") ||
      new URLSearchParams(callback.hash.slice(1)).has("error");
    if (callback.searchParams.has("code") || failure) {
      try {
        const pending = new URLSearchParams(
          sessionStorage.getItem(returnKey) ?? "",
        );
        sessionStorage.removeItem(returnKey);
        for (const name of ["topic", "from"]) {
          const value = pending.get(name);
          if (value) callback.searchParams.set(name, value);
        }
      } catch {
        /* Continue without restoring the topic when storage is unavailable. */
      }
      if (failure) {
        for (const name of ["error", "error_code", "error_description"])
          callback.searchParams.delete(name);
        callback.hash = "";
        setError(
          "Google sign-in didn’t complete. Try again with the account invited to the thread.",
        );
      }
      history.replaceState(history.state, "", callback);
    }

    const client = createClient(url, key, { auth: { flowType: "pkce" } });
    setDb(client);
    let active = true;
    const { data } = client.auth.onAuthStateChange((_event, value) =>
      setSession(value),
    );
    void client.auth.getSession().then(() => {
      if (!active) return;
      // The SDK clears successful authorization codes. Clear failed codes as well.
      const current = new URL(location.href);
      if (current.searchParams.has("code")) {
        current.searchParams.delete("code");
        history.replaceState(history.state, "", current);
        setError(
          "This sign-in attempt has expired. Please continue with Google again.",
        );
      }
      setReady(true);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  async function signIn() {
    if (!db || busy) return;
    setBusy(true);
    setError("");
    try {
      const current = new URL(location.href);
      const pending = new URLSearchParams();
      for (const name of ["topic", "from"]) {
        const value = current.searchParams.get(name);
        if (value) pending.set(name, value);
      }
      if (pending.size) sessionStorage.setItem(returnKey, pending.toString());
      else sessionStorage.removeItem(returnKey);
      const result = await db.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: new URL("/threads", current.origin).href,
          queryParams: { prompt: "select_account" },
          skipBrowserRedirect: true,
        },
      });
      if (result.error || !result.data.url)
        throw result.error ?? new Error("Missing redirect URL");
      location.assign(result.data.url);
    } catch {
      setError("Couldn’t open Google sign-in. Please try again.");
      setBusy(false);
    }
  }

  return (
    <div className="workbench correspondence">
      <Workbar
        area="threads"
        account={
          session && (
            <button
              type="button"
              onClick={async () => {
                const result = await db?.auth.signOut({ scope: "local" });
                if (result?.error)
                  setError("Couldn’t sign out. Please try again.");
              }}
            >
              Sign out
            </button>
          )
        }
      />
      <main id="work-content" className="thread-main">
        {error && (
          <p className="thread-alert" role="alert">
            {error}
          </p>
        )}
        {session && db ? (
          <Inbox key={session.user.id} db={db} session={session} />
        ) : (
          <div className="thread-gateway">
            <section className="access-copy">
              <span className="meta-label gateway-chip">
                <Glyph name="lock" size={15} /> Private workspace
              </span>
              <h1>
                <span className="gateway-line">Shared</span>
                <em className="gateway-line">threads.</em>
              </h1>
              <p>
                Keep the client’s request, your reply, and the decision you
                reach in one place.
              </p>
              <div className="signin-controls">
                <button
                  type="button"
                  className="primary button-icon signin-button"
                  disabled={!ready || busy}
                  onClick={() => void signIn()}
                >
                  {busy ? "Opening Google…" : "Continue with Google"}
                  <Glyph name="next" />
                </button>
                <small>
                  Joining a topic? Use the Google account that was invited.
                </small>
                {(!url || !key) && (
                  <small role="status" className="signin-config">
                    Sign-in is awaiting service configuration.
                  </small>
                )}
              </div>
              <ul className="gateway-facts" aria-label="How shared threads work">
                <li><Glyph name="lock" size={16} />Private to the two invited Google accounts</li>
                <li><Glyph name="clip" size={16} />Files up to 6&nbsp;MB, five per message</li>
                <li><Glyph name="quote" size={16} />English and Hindi dictation</li>
              </ul>
            </section>
            <ThreadPreview />
          </div>
        )}
      </main>
    </div>
  );
}
