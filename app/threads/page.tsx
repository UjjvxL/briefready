"use client";

import Link from "next/link";
import {
  createClient,
  type Session,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
import { restoreWorkspace } from "../../lib/session";
import { exportBrief } from "../../lib/domain";
import { Workbar, Glyph } from "../workbench";
import { fileMaterial, maxAttachments, postMaterials, type PendingMaterial, type PostedMaterial } from "../../lib/thread-attachments";
import { AttachmentPicker, PostedAttachments } from "./attachments";
import Coordination, { type ScopeRevision, type ThreadRole } from "./coordination";
import { readCapture, removeCapture } from "../../lib/capture";
import ThreadPreview from "./thread-preview";
import ThreadFolio from "../thread-folio";
import Dictate from "./dictate";
import "./threads.css";
import "./attachments.css";
import "./coordination.css";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
type Topic = {
  id: string;
  title: string;
  owner_id: string;
  owner_role: ThreadRole;
  peer_email: string;
  closed_at: string | null;
  waiting_role?: ThreadRole | null;
  waiting_reason?: string | null;
};
type Entry = {
  attachments?: PostedMaterial[];
  id: number;
  kind: string;
  body: string;
  author_id: string;
  created_at: string;
};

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
              <span className="meta-label">
                <Glyph name="lock" size={15} /> Private workspace
              </span>
              <h1>
                Shared <em>threads.</em>
              </h1>
              <p>
                Keep the client’s request, your reply, and the decision you
                reach in one place.
              </p>
              <div className="signin-controls">
                <button
                  type="button"
                  className="primary button-icon"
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
                  <small role="status">
                    Sign-in is awaiting service configuration.
                  </small>
                )}
              </div>
            </section>
            <ThreadPreview />
          </div>
        )}
      </main>
    </div>
  );
}
function Inbox({ db, session }: { db: SupabaseClient; session: Session }) {
  const [mode, setMode] = useState<"list" | "read" | "new">("list");
  const [scope, setScope] = useState<"All" | "Open" | "Closed" | "Your turn">("All");
  const [scopeOpen, setScopeOpen] = useState(false);
  const [scopeSource, setScopeSource] = useState<Entry | null>(null);
  const [scopeHistory, setScopeHistory] = useState<ScopeRevision[]>([]);
  const [scopeReady, setScopeReady] = useState(false);
  const [scopeError, setScopeError] = useState("");
  const [capture, setCapture] = useState("");
  const [loaded, setLoaded] = useState(false),
    [historyReady, setHistoryReady] = useState(false);
  const readingHeading = useRef<HTMLHeadingElement>(null);
  const queueHeading = useRef<HTMLHeadingElement>(null);
  const userNavigated = useRef(false);
  const timeline = useRef<HTMLOListElement>(null);
  const followLatest = useRef(true);
  const sending = useRef(false);
  const [materials, setMaterials] = useState<PendingMaterial[]>([]);
  const [attachmentIssue, setAttachmentIssue] = useState("");
  const [topics, setTopics] = useState<Topic[]>([]),
    [id, pick] = useState(""),
    [entries, setEntries] = useState<Entry[]>([]);
  const [peer, setPeer] = useState(""),
    [role, setRole] = useState("Builder"),
    [title, setTitle] = useState("");
  const [body, setBody] = useState(""),
    [kind, setKind] = useState("Request"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [revision, refresh] = useState(0);
  const [search, setSearch] = useState(""),
    [notice, setNotice] = useState(""),
    [handoff, setHandoff] = useState("");
  useEffect(() => {
    const query = new URLSearchParams(location.search);
    if (query.get("from") === "capture") setCapture(readCapture());
    const topic = query.get("topic");
    if (topic && /^[0-9a-f-]{36}$/i.test(topic)) {
      pick(topic);
      setMode("read");
    }
    if (query.get("from") === "handoff") {
      try {
        const saved = restoreWorkspace(
          sessionStorage.getItem("briefready-draft-v1") ?? "null",
        );
        if (saved?.draft) setHandoff(exportBrief(saved.draft));
      } catch {
        setNotice("Open your handoff in this tab to attach it.");
      }
    }
  }, []);
  async function copyLink() {
    try {
      const link = new URL("/threads", location.origin);
      link.searchParams.set("topic", id);
      await navigator.clipboard.writeText(link.href);
      setNotice("Link copied. Share it with the other participant.");
    } catch {
      setNotice("Copy the topic address from your browser.");
    }
  }
  function yourTurn(topic: Topic) {
    const role = topic.owner_id === session.user.id ? topic.owner_role : topic.owner_role === "Client" ? "Builder" : "Client";
    return !topic.closed_at && topic.waiting_role === role;
  }

  const visibleTopics = topics.filter(
    (topic) =>
      topic.title.toLowerCase().includes(search.trim().toLowerCase()) &&
      (scope === "All" || (scope === "Your turn" ? yourTurn(topic) : (scope === "Closed") === Boolean(topic.closed_at))),
  );
  const current = topics.find((t) => t.id === id);
  useEffect(() => {
    let live = true;
    async function poll() {
      try {
        const { data, error } = await db
          .from("topics")
          .select("*")
          .order("created_at", { ascending: false });
        if (error) throw error;
        if (!live) return;
        setTopics(data ?? []);
        setLoaded(true);
        if (id && !data.some((topic) => topic.id === id)) {
          setNotice(
            "This topic is unavailable for " +
              session.user.email +
              ". Sign in with the Google account that was invited.",
          );
          pick("");
          setMode("list");
          return;
        }
        if (id) {
          const history: Entry[] = [];
          let cursor = 0;
          for (;;) {
            const batch = await db
              .from("topic_events")
              .select("*")
              .eq("topic_id", id)
              .gt("id", cursor)
              .order("id")
              .limit(250);
            if (batch.error) throw batch.error;
            if (!live) return;
            history.push(...batch.data);
            if (batch.data.length < 250) break;
            cursor = history[history.length - 1].id;
          }
          setEntries(history);
          setHistoryReady(true);
        }
      } catch (e) {
        if (live)
          setError(
            e instanceof Error ? e.message : "Could not refresh conversation.",
          );
      }
      if (live) timer = setTimeout(poll, 4000);
    }
    let timer: ReturnType<typeof setTimeout>;
    void poll();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [db, id, revision, session.user.email]);
  useEffect(() => {
    if (!id || !scopeOpen) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    async function getScope() {
      const { data, error } = await db.from("scope_revisions").select("*").eq("topic_id", id).order("id", { ascending: false });
      if (!live) return;
      if (error) setScopeError("Couldn’t load scope history. Trying again…");
      else {
        setScopeHistory(data ?? []);
        setScopeReady(true);
        setScopeError("");
      }
      timer = setTimeout(getScope, 4000);
    }
    void getScope();
    return () => { live = false; clearTimeout(timer); };
  }, [db, id, revision, scopeOpen]);

  function showMessage(entry: number) {
    setScopeOpen(false);
    requestAnimationFrame(() => {
      const message = document.getElementById("thread-message-" + entry);
      if (!message) return setNotice("This source message is still loading.");
      message.scrollIntoView({ block: "nearest" });
      message.focus({ preventScroll: true });
    });
  }
  useEffect(() => {
    if (!userNavigated.current) return;
    const heading =
      mode === "list" ? queueHeading.current : readingHeading.current;
    heading?.focus({ preventScroll: true });
  }, [mode, id]);
  useEffect(() => {
    const list = timeline.current;
    if (list && followLatest.current) list.scrollTop = list.scrollHeight;
  }, [entries.length, id]);
  const canSend = Boolean((body.trim() || materials.length) && body.length <= 16000);

  function addFiles(files: FileList) {
    if (sending.current) return;
    const next = [...materials];
    const issues: string[] = [];
    for (const file of Array.from(files)) {
      if (next.length >= maxAttachments) {
        issues.push("Each message can include up to five files and links.");
        break;
      }
      try { next.push(fileMaterial(file)); }
      catch (error) { if (error instanceof Error) issues.push(error.message); }
    }
    setMaterials(next);
    setAttachmentIssue(issues.join(" "));
  }

  function select(
    value: string,
    nextMode: "list" | "read" | "new" = value ? "read" : "new",
  ) {
    if (
      (value !== id || nextMode !== mode) &&
      (body.trim() || materials.length) &&
      !window.confirm("Discard this unsent message and switch topics?")
    )
      return;
    if (value === id && nextMode === mode) return;
    followLatest.current = true;
    userNavigated.current = true;
    setMode(nextMode);
    setHistoryReady(false);
    setScopeOpen(false);
    setScopeSource(null);
    setScopeHistory([]);
    setScopeReady(false);
    setScopeError("");
    const link = new URL(location.href);
    if (value) link.searchParams.set("topic", value);
    else link.searchParams.delete("topic");
    history.replaceState(null, "", link);
    setNotice("");
    pick(value);
    setEntries([]);
    setBody("");
    setMaterials([]);
    setAttachmentIssue("");
    setKind("Reply");
    setError("");
  }
  async function act(action: "Create" | "Send" | "Close") {
    if (sending.current || (action === "Send" && !canSend)) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      if (action === "Create") {
        if (peer.trim().toLowerCase() === session.user.email?.toLowerCase())
          throw new Error("Use the other participant’s email address.");
        const result = await db
          .from("topics")
          .insert({
            title: title.trim(),
            owner_role: role,
            peer_email: peer.trim().toLowerCase(),
          })
          .select()
          .single();
        if (result.error) throw result.error;
        setTopics((old) => [
          result.data,
          ...old.filter((t) => t.id !== result.data.id),
        ]);
        select(result.data.id);
        setKind("Request");
        setTitle("");
        setPeer("");
      } else {
        if (action === "Send" && materials.length) {
          await postMaterials(db, id, session.user.id, kind, body, materials);
        } else {
          const result = await db.rpc("record_topic_event", {
            topic: id,
            action: action === "Close" ? "Close" : kind,
            message: body,
          });
          if (result.error) throw result.error;
        }
        if (action === "Send") {
          followLatest.current = true;
          setBody("");
          setKind("Reply");
          setMaterials([]);
          setAttachmentIssue("");
        }
      }
      refresh((n) => n + 1);
    } catch (e) {
      setError((e as { message?: string }).message ?? "Please try again.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const openCount = topics.filter((topic) => !topic.closed_at).length;
  const stateText = !loaded
    ? "Loading topics…"
    : topics.length === 0
      ? "Your inbox is empty."
      : visibleTopics.length === 0
        ? "No matching topics."
        : "";
  return (
    <section className="inbox" data-mode={mode}>
      <header className="inbox-heading">
        <div>
          <h1>Shared threads</h1>
          <p>{session.user.email}</p>
        </div>
        <button
          className="primary button-icon"
          type="button"
          disabled={busy}
          onClick={() => select("", "new")}
        >
          <Glyph name="plus" />
          New topic
        </button>
      </header>
      {capture && mode !== "read" && <p className="attached-banner"><Glyph name="quote" /> Captured text is ready. Choose an open topic or start one.</p>}
      {handoff && mode !== "read" && (
        <p className="attached-banner">
          <Glyph name="file" /> Your handoff is ready. Choose a topic or create
          one to share it.
        </p>
      )}
      <div className="mail-layout" data-mode={mode}>
        <aside className="topic-shelf">
          <div className="queue-title">
            <h2 ref={queueHeading} tabIndex={-1}>
              Inbox
            </h2>
            <span>{topics.length}</span>
          </div>
          <label className="topic-search">
            <Glyph name="search" />
            <input
              aria-label="Find a topic"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find a topic…"
            />
          </label>
          <div className="queue-filter" role="group" aria-label="Filter topics">
            {(["All", "Your turn", "Open", "Closed"] as const).map((item) => (
              <button
                type="button"
                key={item}
                aria-pressed={item === scope}
                onClick={() => setScope(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <nav aria-label="Topics">
            {visibleTopics.map((topic) => (
              <button
                type="button"
                disabled={busy}
                aria-current={topic.id === id ? "page" : undefined}
                key={topic.id}
                onClick={() => select(topic.id)}
              >
                <Glyph name={topic.closed_at ? "check" : "threads"} />
                <span>
                  <strong>{topic.title}</strong>
                  <small>
                    {topic.closed_at ? "Closed" : "Open"} ·{" "}
                    {topic.owner_id === session.user.id
                      ? topic.peer_email
                      : "Shared with you"}
                  </small>
                  {!topic.closed_at && topic.waiting_role && <small className="topic-next">{yourTurn(topic) ? "Your turn" : "Waiting on " + topic.waiting_role.toLowerCase()} · {topic.waiting_reason}</small>}
                </span>
              </button>
            ))}
          </nav>
          {stateText && (
            <p className="queue-note" role="status">
              {stateText}
            </p>
          )}
        </aside>
        <article className="reading-pane">
          {mode !== "list" && (
            <button
              className="queue-back button-icon"
              type="button"
              disabled={busy}
              onClick={() => select("", "list")}
            >
              <Glyph name="back" />
              Inbox
            </button>
          )}
          {mode === "new" ? (
            <form
              className="topic-create"
              onSubmit={(e) => {
                e.preventDefault();
                void act("Create");
              }}
            >
              <span className="meta-label">
                <Glyph name="lock" /> Two participants
              </span>
              <h2 ref={readingHeading} tabIndex={-1}>
                Start a topic
              </h2>
              <label>
                Topic
                <input
                  required
                  maxLength={160}
                  placeholder="e.g. Booking page launch"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <label>
                Other participant’s email
                <input
                  type="email"
                  required
                  maxLength={320}
                  autoComplete="off"
                  placeholder="name@example.com"
                  value={peer}
                  onChange={(e) => setPeer(e.target.value)}
                />
              </label>
              <small>
                Share the topic link with them after creating it. They’ll sign
                in with this address.
              </small>
              <fieldset className="role-picker">
                <legend>Your role</legend>
                {["Builder", "Client"].map((value) => (
                  <label key={value}>
                    <input
                      type="radio"
                      name="role"
                      value={value}
                      checked={role === value}
                      onChange={() => setRole(value)}
                    />
                    {value}
                  </label>
                ))}
              </fieldset>
              <div className="create-actions">
                <button
                  className="primary"
                  disabled={busy || !title.trim() || !peer.trim()}
                >
                  Create topic
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => select("", "list")}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : mode === "read" && current ? (
            <>
              <header className="reading-head">
                <div className="thread-state">
                  <i data-closed={!!current.closed_at} />
                  {current.closed_at ? "Closed topic" : "Open topic"}
                </div>
                <h2 ref={readingHeading} tabIndex={-1}>
                  {current.title}
                </h2>
                <div className="reader-tools">
                  <span>
                    {current.owner_id === session.user.id
                      ? current.peer_email
                      : "Shared with you"}
                  </span>
                  <button
                    type="button"
                    className="button-icon"
                    onClick={copyLink}
                  >
                    <Glyph name="link" size={15} />
                    Copy topic link
                  </button>
                  {!current.closed_at && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm(
                            "Close this topic for both participants? Its history will stay available.",
                          )
                        )
                          void act("Close");
                      }}
                    >
                      Close topic
                    </button>
                  )}
                </div>
              </header>
              <div className="reader-scope-bar">
                <button type="button" aria-expanded={scopeOpen} onClick={() => {setScopeSource(null); setScopeOpen(!scopeOpen);}}>Scope &amp; next step</button>
                {!current.closed_at && current.waiting_role && <span className="topic-next">{yourTurn(current) ? "Your turn" : "Waiting on " + current.waiting_role.toLowerCase()} · {current.waiting_reason}</span>}
              </div>
              {scopeOpen && <>
                {scopeError && <p role="status" className="material-error">{scopeError}</p>}
                <Coordination key={id + ":" + (scopeSource?.id ?? "")} db={db} topic={id} user={session.user.id} owner={current.owner_id} ownerRole={current.owner_role} closed={Boolean(current.closed_at)}
                  waiting={current.waiting_role ?? null} reason={current.waiting_reason ?? null}
                  versions={scopeHistory} loading={!scopeReady} handoff={handoff} source={scopeSource}
                  refresh={() => refresh(n => n+1)} viewMessage={showMessage} />
              </>}
              <ol
                className="event-timeline"
                ref={timeline}
                tabIndex={entries.length ? 0 : undefined}
                aria-label="Conversation history"
                onScroll={(event) => {
                  const list = event.currentTarget;
                  followLatest.current =
                    list.scrollHeight - list.scrollTop - list.clientHeight < 36;
                }}
              >
                {entries.map((message) => {
                  const author =
                    message.author_id === current.owner_id
                      ? current.owner_role
                      : current.owner_role === "Client"
                        ? "Builder"
                        : "Client";
                  return (
                    <li
                      key={message.id}
                      id={"thread-message-" + message.id}
                      tabIndex={-1}
                      data-mine={message.author_id === session.user.id}
                    >
                      <span className="author-mark" aria-hidden="true">
                        {author[0]}
                      </span>
                      <div>
                        <div className="message-meta">
                          <strong>
                            {author}
                            {message.author_id === session.user.id
                              ? " (you)"
                              : ""}
                          </strong>
                          <span>{message.kind}</span>
                          <time dateTime={message.created_at}>
                            {new Date(message.created_at).toLocaleString(
                              undefined,
                              {
                                month: "short",
                                day: "numeric",
                                hour: "numeric",
                                minute: "2-digit",
                              },
                            )}
                          </time>
                        </div>
                        {message.body && <p>{message.body}</p>}
                        {!!message.attachments?.length && <PostedAttachments db={db} items={message.attachments} />}
                        {!current.closed_at && <button className="scope-from-message" type="button" onClick={() => {
                          setScopeSource(message); setScopeOpen(true);
                          requestAnimationFrame(() => document.querySelector<HTMLElement>(".coordination")?.scrollIntoView({ block: "nearest" }));
                        }}>Use in scope review</button>}
                      </div>
                    </li>
                  );
                })}
              </ol>
              {!entries.length && (
                <p className="first-message">
                  {current.closed_at
                    ? "This topic is closed."
                    : !historyReady
                      ? "Loading conversation…"
                      : "The conversation starts here. Send the first request below."}
                </p>
              )}
              {!current.closed_at && (
                <form
                  className="thread-composer"
                  noValidate
                  onDragOver={event => {
                    if (Array.from(event.dataTransfer.types).includes("Files")) event.preventDefault();
                  }}
                  onDrop={event => {
                    if (!event.dataTransfer.files.length) return;
                    event.preventDefault();
                    addFiles(event.dataTransfer.files);
                  }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void act("Send");
                  }}
                >
                  <div
                    className="compose-types"
                    role="group"
                    aria-label="Message type"
                  >
                    {["Request", "Reply", "Update"].map((item) => (
                      <button
                        type="button"
                        disabled={busy}
                        key={item}
                        aria-pressed={kind === item}
                        onClick={() => setKind(item)}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                  {handoff && (
                    <button
                      className="insert-handoff"
                      type="button"
                      disabled={busy || !!body.trim()}
                      onClick={() => {
                        setBody(handoff);
                        setKind("Update");
                      }}
                    >
                      Insert handoff for review
                    </button>
                  )}
                  {capture && <div className="capture-insert">
                    <button type="button" disabled={busy || (body ? body.length + capture.length + 2 : capture.length) > 16000} onClick={() => {
                      setBody(body ? body + "\n\n" + capture : capture); setCapture(""); removeCapture();
                      setNotice("Selection inserted. Review it before sending.");
                    }}>Insert captured text</button>
                    <button type="button" disabled={busy} onClick={() => {setCapture(""); removeCapture();}}>Discard capture</button>
                  </div>}
                  <textarea
                    onKeyDown={(event) => {
                      if (
                        (event.ctrlKey || event.metaKey) &&
                        event.key === "Enter" &&
                        !event.nativeEvent.isComposing &&
                        canSend &&
                        !busy
                      ) {
                        event.preventDefault();
                        event.currentTarget.form?.requestSubmit();
                      }
                    }}
                    aria-label="Your message"
                    placeholder={
                      kind === "Reply"
                        ? "Write a reply…"
                        : kind === "Update"
                          ? "Share what changed…"
                          : "What do you need?"
                    }
                    maxLength={16000}
                    disabled={busy}
                    onPaste={event => {
                      if (event.clipboardData.files.length) addFiles(event.clipboardData.files);
                    }}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                  />
                  {body.length > 16000 && (
                    <small>
                      Shorten this message to 16,000 characters before sending.
                    </small>
                  )}
                  <AttachmentPicker key={id} items={materials} busy={busy} onFiles={addFiles}
                    onChange={items => { setMaterials(items); setAttachmentIssue(""); }} />
                  {attachmentIssue && <p className="material-error" role="alert">{attachmentIssue}</p>}
                  {error && <p className="material-error" role="alert">{error}</p>}
                  <div className="composer-footer">
                    <Dictate
                      key={id}
                      disabled={busy}
                      append={(s) =>
                        !sending.current && setBody((v) => (v + " " + s).trim().slice(0, 16000))
                      }
                    />
                    <button
                      className="primary button-icon"
                      disabled={busy || !canSend}
                    >
                      {busy ? "Sending…" : "Send message"}
                      <Glyph name="send" size={15} />
                    </button>
                  </div>
                </form>
              )}
            </>
          ) : (
            <div className="inbox-idle">
              <div className="idle-art" aria-hidden="true">
                <ThreadFolio />
              </div>
              <h2>
                {mode === "read"
                  ? "Opening topic…"
                  : topics.length
                    ? "Choose a conversation"
                    : "Your first shared thread"}
              </h2>
              <p>
                {topics.length
                  ? openCount +
                    " open · " +
                    (topics.length - openCount) +
                    " closed"
                  : "Start with one project question. Invite the person who can answer it."}
              </p>
              {mode === "list" && !topics.length && loaded && (
                <button type="button" onClick={() => select("", "new")}>
                  Start a topic
                </button>
              )}
            </div>
          )}
        </article>
      </div>
      <div className="inbox-status" role="status">
        {notice}
      </div>
      {error && (!current || current.closed_at || mode !== "read") && (
        <p className="thread-alert" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
