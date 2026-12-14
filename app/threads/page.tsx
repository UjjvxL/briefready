"use client";

import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { Workbar, Glyph } from "../workbench";
import ThreadPreview from "./thread-preview";
import Inbox from "./inbox";
import { browserClient, decisionReturn, returnKey, returnParams, signInWithGoogle, threadsConfigured } from "../../lib/supabase-browser";
import "./threads.css";
import "./attachments.css";
import "./coordination.css";

export default function Threads() {
  const [db, setDb] = useState<SupabaseClient | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const client = browserClient();
    if (!client) return;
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
        for (const name of returnParams) {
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

    setDb(client);
    let active = true;
    const { data } = client.auth.onAuthStateChange((_event, value) =>
      setSession(value),
    );
    void client.auth.getSession().then(({ data: { session: restored } }) => {
      if (!active) return;
      // Continue to a shared scope decision after signing in from it.
      const next = decisionReturn(new URL(location.href).searchParams);
      if (next && restored) {
        location.replace(next);
        return;
      }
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
      const current = new URL(location.href).searchParams;
      await signInWithGoogle(db, Object.fromEntries(returnParams.map((name) => [name, current.get(name)])));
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
                {!threadsConfigured && (
                  <small role="status" className="signin-config">
                    Sign-in is awaiting service configuration.
                  </small>
                )}
              </div>
              <ul className="gateway-facts" aria-label="How shared threads work">
                <li><Glyph name="lock" size={16} />Private to the two invited Google accounts</li>
                <li><Glyph name="check" size={16} />Testing alone? Start a practice topic and switch between client and builder</li>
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
