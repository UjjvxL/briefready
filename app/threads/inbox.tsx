"use client";

import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { restoreWorkspace } from "../../lib/session";
import { briefSections, exportBrief } from "../../lib/domain";
import { authorRole, checkSummary, participantRole } from "../../lib/delivery";
import type { AcceptanceCheck, CheckResult, ScopeRevision, ThreadRole } from "../../lib/delivery";
import { Glyph } from "../workbench";
import { fileMaterial, maxAttachments, postMaterials, type PendingMaterial, type PostedMaterial } from "../../lib/thread-attachments";
import { AttachmentPicker, PostedAttachments } from "./attachments";
import Coordination from "./coordination";
import type { DeliveryTab } from "./coordination";
import { useGitHubStatus } from "./github";
import { readCapture, removeCapture } from "../../lib/capture";
import ThreadFolio from "../thread-folio";
import Dictate from "./dictate";
import { activityFor } from "../../lib/thread-events";
import { helpEvent } from "../product-help/assistant";
import "./threads.css";
import "./attachments.css";
import "./coordination.css";
import "./delivery.css";

export type Topic = {
  id: string;
  title: string;
  owner_id: string;
  owner_role: ThreadRole;
  peer_email: string;
  closed_at: string | null;
  practice?: boolean;
  github_repo?: string | null;
  waiting_role?: ThreadRole | null;
  waiting_reason?: string | null;
};
export type Entry = {
  attachments?: PostedMaterial[];
  id: number;
  kind: string;
  body: string;
  author_id: string;
  author_role?: ThreadRole | null;
  created_at: string;
};

const draftKey = "briefready-draft-v1";
const actingKey = (topic: string) => "briefready-acting-" + topic;
const githubNotices: Record<string, string> = {
  connected: "GitHub connected. Choose the repository for this topic.",
  cancelled: "GitHub connection was cancelled.",
  expired: "That GitHub sign-in expired. Try connecting again.",
  failed: "GitHub didn’t finish connecting. Try again.",
  unavailable: "GitHub isn’t set up on this deployment.",
};

function NextStep({ yours, role, reason }: { yours: boolean; role: ThreadRole; reason?: string | null }) {
  return (
    <small className="topic-next" data-yours={yours}>
      <b>{yours ? "Your turn" : "Waiting on " + role.toLowerCase()}</b>
      {reason && <span>{reason}</span>}
    </small>
  );
}

const dayKey = (iso: string) => new Date(iso).toDateString();
function dayLabel(iso: string) {
  const day = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (day.toDateString() === today.toDateString()) return "Today";
  if (day.toDateString() === yesterday.toDateString()) return "Yesterday";
  return day.toLocaleDateString(undefined, { day: "numeric", month: "long", ...(day.getFullYear() === today.getFullYear() ? {} : { year: "numeric" }) });
}
const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const fullTime = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

function readActing(topic: string): ThreadRole | null {
  try {
    const value = sessionStorage.getItem(actingKey(topic));
    return value === "Client" || value === "Builder" ? value : null;
  } catch {
    return null;
  }
}

export default function Inbox({ db, session }: { db: SupabaseClient; session: Session }) {
  const [mode, setMode] = useState<"list" | "read" | "new">("list");
  const [scope, setScope] = useState<"All" | "Open" | "Closed" | "Your turn">("All");
  const [scopeOpen, setScopeOpen] = useState(false);
  const [tab, setTab] = useState<DeliveryTab>("scope");
  const [scopeSource, setScopeSource] = useState<Entry | null>(null);
  const [scopeHistory, setScopeHistory] = useState<ScopeRevision[]>([]);
  const [checks, setChecks] = useState<AcceptanceCheck[]>([]);
  const [results, setResults] = useState<CheckResult[]>([]);
  const [scopeReady, setScopeReady] = useState(false);
  const [scopeError, setScopeError] = useState("");
  const [acting, setActing] = useState<ThreadRole | null>(null);
  const [github, reloadGitHub] = useGitHubStatus();
  const [capture, setCapture] = useState("");
  const [loaded, setLoaded] = useState(false),
    [historyReady, setHistoryReady] = useState(false);
  const readingHeading = useRef<HTMLHeadingElement>(null);
  const queueHeading = useRef<HTMLHeadingElement>(null);
  const userNavigated = useRef(false);
  const timeline = useRef<HTMLOListElement | null>(null);
  // Chat-style scrolling: stay on the newest message unless the reader has scrolled up to read older ones.
  const followLatest = useRef(true);
  const seenCount = useRef(0);
  const freshAfter = useRef<number | null>(null);
  const [unseen, setUnseen] = useState(0);
  const sending = useRef(false);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [modifier, setModifier] = useState("Ctrl");
  const [materials, setMaterials] = useState<PendingMaterial[]>([]);
  const [attachmentIssue, setAttachmentIssue] = useState("");
  const [topics, setTopics] = useState<Topic[]>([]),
    [id, pick] = useState(""),
    [entries, setEntries] = useState<Entry[]>([]);
  const [peer, setPeer] = useState(""),
    [role, setRole] = useState<ThreadRole>("Builder"),
    [title, setTitle] = useState(""),
    [practiceNew, setPracticeNew] = useState(false);
  const [body, setBody] = useState(""),
    [kind, setKind] = useState("Reply"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [connection, setConnection] = useState(""),
    [revision, refresh] = useState(0);
  const [search, setSearch] = useState(""),
    [notice, setNotice] = useState(""),
    [handoff, setHandoff] = useState(""),
    [handoffCheck, setHandoffCheck] = useState("");
  const loadedTopic = useRef("");
  const entriesRef = useRef<Entry[]>([]);
  entriesRef.current = entries;

  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setModifier("⌘");
    const url = new URL(location.href);
    const query = url.searchParams;
    if (query.get("from") === "capture") setCapture(readCapture());
    const topic = query.get("topic");
    if (topic && /^[0-9a-f-]{36}$/i.test(topic)) {
      pick(topic);
      setMode("read");
      setActing(readActing(topic));
    }
    const panel = query.get("panel");
    if (panel === "github" || panel === "scope" || panel === "checks") {
      setScopeOpen(true);
      setTab(panel);
    }
    const githubResult = query.get("github");
    if (githubResult) setNotice(githubNotices[githubResult] ?? "");
    if (panel || githubResult) {
      query.delete("panel");
      query.delete("github");
      history.replaceState(history.state, "", url);
    }
    if (query.get("from") === "handoff") {
      try {
        const saved = restoreWorkspace(sessionStorage.getItem(draftKey) ?? "null");
        if (saved?.draft) {
          setHandoff(exportBrief(saved.draft));
          setHandoffCheck(briefSections(saved.draft).check ?? "");
        }
      } catch {
        setNotice("Open your handoff in this tab to attach it.");
      }
    }
  }, []);

  const current = topics.find((t) => t.id === id);
  const myRole: ThreadRole | null = current ? participantRole(current, session.user.id, acting ?? undefined) : null;

  function chooseActing(next: ThreadRole) {
    setActing(next);
    try { sessionStorage.setItem(actingKey(id), next); } catch { /* The choice lasts for this view. */ }
    setNotice("Now acting as " + next.toLowerCase() + ".");
  }

  async function copyLink() {
    try {
      const link = new URL("/threads", location.origin);
      link.searchParams.set("topic", id);
      await navigator.clipboard.writeText(link.href);
      setNotice(current?.practice ? "Link copied." : "Link copied. Share it with the other participant.");
    } catch {
      setNotice("Copy the topic address from your browser.");
    }
  }
  function yourTurn(topic: Topic) {
    if (topic.closed_at || !topic.waiting_role) return false;
    return topic.practice ? true : topic.waiting_role === participantRole(topic, session.user.id);
  }

  const visibleTopics = topics.filter(
    (topic) =>
      topic.title.toLowerCase().includes(search.trim().toLowerCase()) &&
      (scope === "All" || (scope === "Your turn" ? yourTurn(topic) : (scope === "Closed") === Boolean(topic.closed_at))),
  );

  // Topics and conversation: poll every 4 seconds while the tab is visible, fetching only new messages.
  useEffect(() => {
    let live = true;
    let running = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      clearTimeout(timer);
      if (document.hidden || running) return;
      running = true;
      try {
        const { data, error } = await db.from("topics").select("*").order("created_at", { ascending: false });
        if (error) throw error;
        if (!live) return;
        setTopics(data ?? []);
        setLoaded(true);
        if (id && !data.some((topic) => topic.id === id)) {
          setError("This topic is unavailable for " + session.user.email + ". Sign in with the Google account that was invited.");
          pick("");
          setMode("list");
          return;
        }
        if (id) {
          const fresh = loadedTopic.current !== id;
          const batch: Entry[] = [];
          let cursor = fresh ? 0 : Math.max(0, ...entriesRef.current.map((entry) => entry.id));
          for (;;) {
            const page = await db.from("topic_events").select("*").eq("topic_id", id).gt("id", cursor).order("id").limit(250);
            if (page.error) throw page.error;
            if (!live) return;
            batch.push(...page.data);
            if (page.data.length < 250) break;
            cursor = batch[batch.length - 1].id;
          }
          loadedTopic.current = id;
          if (fresh) {
            setEntries(batch);
            // The first message in a topic is usually a request; later ones are usually replies.
            if (!batch.length) setKind("Request");
          }
          else if (batch.length) setEntries((old) => [...old, ...batch.filter((entry) => !old.some((item) => item.id === entry.id))]);
          setHistoryReady(true);
        }
        setConnection("");
      } catch {
        if (live) setConnection("Connection lost. Retrying…");
      } finally {
        running = false;
      }
      if (live) timer = setTimeout(poll, 4000);
    }
    const resume = () => { if (!document.hidden) void poll(); };
    document.addEventListener("visibilitychange", resume);
    void poll();
    return () => {
      live = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [db, id, revision, session.user.email]);
  // Scope revisions, acceptance checks and results for the open topic.
  useEffect(() => {
    if (!id) return;
    let live = true;
    let running = false;
    let timer: ReturnType<typeof setTimeout>;
    async function getDelivery() {
      clearTimeout(timer);
      if (document.hidden || running) return;
      running = true;
      try {
        const [revisions, checkRows, resultRows] = await Promise.all([
          db.from("scope_revisions").select("*").eq("topic_id", id).order("id", { ascending: false }),
          db.from("acceptance_checks").select("*").eq("topic_id", id).order("id"),
          db.from("check_results").select("*").eq("topic_id", id).order("id", { ascending: false }),
        ]);
        if (!live) return;
        if (revisions.error || checkRows.error || resultRows.error) throw new Error("unavailable");
        setScopeHistory(revisions.data ?? []);
        setChecks(checkRows.data ?? []);
        setResults(resultRows.data ?? []);
        setScopeReady(true);
        setScopeError("");
      } catch {
        if (live) setScopeError("Couldn’t load scope and checks. Trying again…");
      } finally {
        running = false;
      }
      if (live) timer = setTimeout(getDelivery, 4000);
    }
    const resume = () => { if (!document.hidden) void getDelivery(); };
    document.addEventListener("visibilitychange", resume);
    void getDelivery();
    return () => { live = false; clearTimeout(timer); document.removeEventListener("visibilitychange", resume); };
  }, [db, id, revision]);

  function showMessage(entry: number) {
    requestAnimationFrame(() => {
      const message = document.getElementById("thread-message-" + entry);
      if (!message) return setNotice("This message is still loading.");
      message.scrollIntoView({ block: "center" });
      message.focus({ preventScroll: true });
    });
  }
  useEffect(() => {
    if (!userNavigated.current) return;
    const heading = mode === "list" ? queueHeading.current : readingHeading.current;
    heading?.focus({ preventScroll: true });
  }, [mode, id]);
  // Confirmations such as “Link copied.” fade after a few seconds.
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 7000);
    return () => clearTimeout(timer);
  }, [notice]);

  // Like a chat app: a new message pulls the conversation down while the reader is at the bottom.
  // If they have scrolled up to read, the conversation stays put and the new messages are counted instead.
  const toLatest = useCallback(() => {
    followLatest.current = true;
    setUnseen(0);
    const list = timeline.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, []);
  useLayoutEffect(() => {
    const added = entries.length - seenCount.current;
    seenCount.current = entries.length;
    if (!entries.length) {
      freshAfter.current = null;
      return;
    }
    // Messages already there when a topic opens appear at once; later ones animate in.
    if (freshAfter.current === null) freshAfter.current = entries[entries.length - 1].id;
    const list = timeline.current;
    if (followLatest.current) {
      if (list) list.scrollTop = list.scrollHeight;
      setUnseen(0);
    } else if (added > 0) setUnseen((count) => count + added);
  }, [entries, id]);
  // Stay on the newest message when the list changes size: the composer grows, the keyboard opens, the window resizes.
  const attachTimeline = useCallback((list: HTMLOListElement | null) => {
    timeline.current = list;
    if (!list || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (followLatest.current) list.scrollTop = list.scrollHeight;
    });
    observer.observe(list);
    return () => {
      observer.disconnect();
      timeline.current = null;
    };
  }, []);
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

  function select(value: string, nextMode: "list" | "read" | "new" = value ? "read" : "new") {
    if (
      (value !== id || nextMode !== mode) &&
      (body.trim() || materials.length) &&
      !window.confirm("Discard this unsent message and switch topics?")
    )
      return;
    if (value === id && nextMode === mode) return;
    followLatest.current = true;
    setUnseen(0);
    userNavigated.current = true;
    loadedTopic.current = "";
    setMode(nextMode);
    setHistoryReady(false);
    setScopeOpen(false);
    setTab("scope");
    setScopeSource(null);
    setScopeHistory([]);
    setChecks([]);
    setResults([]);
    setScopeReady(false);
    setScopeError("");
    setActing(value ? readActing(value) : null);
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
        const email = session.user.email?.toLowerCase() ?? "";
        if (!practiceNew && peer.trim().toLowerCase() === email)
          throw new Error("Use the other participant’s email address, or choose a practice topic to try both roles yourself.");
        const result = await db
          .from("topics")
          .insert({ title: title.trim(), owner_role: role, peer_email: practiceNew ? email : peer.trim().toLowerCase(), practice: practiceNew })
          .select()
          .single();
        if (result.error) throw result.error;
        setTopics((old) => [result.data, ...old.filter((t) => t.id !== result.data.id)]);
        select(result.data.id);
        setKind("Request");
        setTitle("");
        setPeer("");
        if (practiceNew) setNotice("Practice topic created. Use “Acting as” to switch between client and builder.");
        setPracticeNew(false);
      } else {
        if (action === "Send" && materials.length) {
          await postMaterials(db, id, session.user.id, kind, body, materials, myRole);
        } else {
          const result = await db.rpc("record_topic_event", {
            topic: id,
            action: action === "Close" ? "Close" : kind,
            message: body,
            as_role: myRole,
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
  const turnCount = topics.filter(yourTurn).length;
  const stateText = !loaded
    ? "Loading topics…"
    : topics.length === 0
      ? "Your inbox is empty."
      : visibleTopics.length === 0
        ? "No matching topics."
        : "";
  const filters = ["All", "Your turn", "Open", "Closed"] as const;
  const kinds = ["Request", "Reply", "Update"];
  const delivery = checkSummary(checks);
  // On phones, “Use in scope review” shows on the other participant’s newest message (and on any message tapped).
  let latestTheirs: number | null = null;
  for (let index = entries.length - 1; current && myRole && index >= 0; index -= 1) {
    const entry = entries[index];
    const theirs = current.practice ? authorRole(current, entry) !== myRole : entry.author_id !== session.user.id;
    if (theirs && !activityFor(entry.kind, entry.body)) {
      latestTheirs = entry.id;
      break;
    }
  }
  const roles: ThreadRole[] = ["Client", "Builder"];
  return (
    <section className="inbox" data-mode={mode}>
      <header className="inbox-heading">
        <div>
          <h1>Shared threads</h1>
          <p>
            <span>{session.user.email}</span>
            {loaded && topics.length > 0 && (
              <span className="inbox-tally">
                {turnCount > 0 ? turnCount + (turnCount === 1 ? " topic needs you" : " topics need you") : openCount + " open"}
              </span>
            )}
          </p>
        </div>
        <button className="primary button-icon" type="button" disabled={busy} onClick={() => select("", "new")}>
          <Glyph name="plus" />
          New topic
        </button>
      </header>
      {connection && <p className="connection-note" role="status"><i aria-hidden="true" />{connection}</p>}
      {capture && mode !== "read" && <p className="attached-banner"><Glyph name="quote" /> Captured text is ready. Choose an open topic or start one.</p>}
      {handoff && mode !== "read" && (
        <p className="attached-banner">
          <Glyph name="file" /> Your handoff is ready. Choose a topic or create one to share it.
        </p>
      )}
      <div className="mail-layout" data-mode={mode}>
        <aside className="topic-shelf">
          <div className="queue-title">
            <h2 ref={queueHeading} tabIndex={-1}>Inbox</h2>
            <span aria-label={topics.length + " topics"}>{topics.length}</span>
          </div>
          <label className="topic-search">
            <Glyph name="search" />
            <input aria-label="Find a topic" type="search" name="topic-search" autoComplete="off" value={search}
              onChange={(e) => setSearch(e.target.value)} placeholder="Find a topic…" />
          </label>
          <div className="segmented queue-filter" role="group" aria-label="Filter topics"
            style={{ "--count": filters.length, "--index": filters.indexOf(scope) } as CSSProperties}>
            {filters.map((item) => (
              <button type="button" key={item} aria-pressed={item === scope} onClick={() => setScope(item)}>{item}</button>
            ))}
          </div>
          <nav aria-label="Topics">
            {visibleTopics.map((topic) => (
              <button type="button" disabled={busy} aria-current={topic.id === id ? "page" : undefined} key={topic.id}
                data-closed={Boolean(topic.closed_at)} onClick={() => select(topic.id)}>
                <span className="topic-glyph" aria-hidden="true">
                  <Glyph name={topic.closed_at ? "check" : "threads"} size={16} />
                </span>
                <span className="topic-copy">
                  <strong>{topic.title}</strong>
                  <small>
                    {topic.closed_at ? "Closed" : "Open"},{" "}
                    {topic.practice ? "practice topic" : topic.owner_id === session.user.id ? topic.peer_email : "shared with you"}
                  </small>
                  {!topic.closed_at && topic.waiting_role && (
                    <NextStep yours={yourTurn(topic)} role={topic.waiting_role} reason={topic.waiting_reason} />
                  )}
                </span>
              </button>
            ))}
          </nav>
          {stateText && <p className="queue-note" role="status">{stateText}</p>}
        </aside>
        <article className="reading-pane">
          {mode === "new" && (
            <button className="queue-back button-icon" type="button" disabled={busy} onClick={() => select("", "list")}>
              <Glyph name="back" />
              Inbox
            </button>
          )}
          {mode === "new" ? (
            <form className="topic-create" onSubmit={(e) => { e.preventDefault(); void act("Create"); }}>
              <span className="meta-label">
                <Glyph name="lock" /> {practiceNew ? "Just you" : "Two participants"}
              </span>
              <h2 ref={readingHeading} tabIndex={-1}>Start a topic</h2>
              <fieldset className="topic-kind">
                <legend>Who is in this topic?</legend>
                <label>
                  <input type="radio" name="topic-kind" checked={!practiceNew} onChange={() => setPracticeNew(false)} />
                  <span><b>Invite someone</b><small>A client or builder signs in with the Google address you enter.</small></span>
                </label>
                <label>
                  <input type="radio" name="topic-kind" checked={practiceNew} onChange={() => setPracticeNew(true)} />
                  <span><b>Practice on your own</b><small>Switch between client and builder to try every step, including approvals.</small></span>
                </label>
              </fieldset>
              <label>
                Topic
                <input required name="topic-title" autoComplete="off" maxLength={160} placeholder="e.g. Booking page launch…"
                  value={title} onChange={(e) => setTitle(e.target.value)} />
              </label>
              {!practiceNew && <>
                <label>
                  Other participant’s email
                  <input type="email" name="peer-email" required maxLength={320} autoComplete="off" spellCheck={false}
                    placeholder="name@example.com" value={peer} onChange={(e) => setPeer(e.target.value)} />
                </label>
                <small>Share the topic link with them after creating it. They’ll sign in with this address.</small>
              </>}
              <fieldset className="role-picker">
                <legend>{practiceNew ? "Start as" : "Your role"}</legend>
                {roles.slice().reverse().map((value) => (
                  <label key={value}>
                    <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} />
                    <span>
                      <b>{value}</b>
                      <small>{value === "Builder" ? "You’re delivering the work" : "You’re requesting the work"}</small>
                    </span>
                  </label>
                ))}
              </fieldset>
              <div className="create-actions">
                <button className="primary" disabled={busy || !title.trim() || (!practiceNew && !peer.trim())}>
                  {busy ? "Creating…" : practiceNew ? "Create practice topic" : "Create topic"}
                </button>
                <button type="button" disabled={busy} onClick={() => select("", "list")}>Cancel</button>
              </div>
              {error && <p className="material-error" role="alert">{error}</p>}
            </form>
          ) : mode === "read" && current && myRole ? (
            <>
              <header className="reading-head">
                <div className="reading-title">
                  <button className="queue-back button-icon" type="button" disabled={busy} onClick={() => select("", "list")}>
                    <Glyph name="back" />
                    <span className="thread-sr">Inbox</span>
                  </button>
                  <h2 ref={readingHeading} tabIndex={-1}>{current.title}</h2>
                </div>
                <div className="reader-meta">
                  <span className="thread-state" data-closed={!!current.closed_at}>
                    <i aria-hidden="true" />
                    {current.closed_at ? "Closed" : "Open"}
                  </span>
                  {current.practice && <span className="practice-badge">Practice</span>}
                  <span className="reader-peer">
                    {current.practice ? "Only you" : current.owner_id === session.user.id ? "With " + current.peer_email : "Shared with you"}
                  </span>
                  {!current.practice && <span className="reader-role">You’re the {myRole.toLowerCase()}</span>}
                  {current.practice && !current.closed_at && (
                    <div className="acting-as" title="Switch roles to approve your own proposals, record results and see each side’s view.">
                      <span id="acting-label">Acting as</span>
                      <div className="segmented" role="group" aria-labelledby="acting-label"
                        style={{ "--count": 2, "--index": roles.indexOf(myRole) } as CSSProperties}>
                        {roles.map((value) => (
                          <button key={value} type="button" aria-pressed={myRole === value} disabled={busy} onClick={() => chooseActing(value)}>{value}</button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <div className="reader-tools">
                  <button type="button" className="button-icon quiet" onClick={copyLink}>
                    <Glyph name="link" size={15} />
                    Copy topic link
                  </button>
                  {!current.closed_at && (
                    <button type="button" className="quiet" disabled={busy} onClick={() => {
                      if (confirm(current.practice ? "Close this practice topic? Its history will stay available."
                        : "Close this topic for both participants? Its history will stay available.")) void act("Close");
                    }}>
                      Close topic
                    </button>
                  )}
                  <button type="button" className="quiet reader-help" onClick={() => window.dispatchEvent(new Event(helpEvent))}>Help</button>
                </div>
              </header>
              <div className="reader-scope-bar">
                <div className="segmented view-switch" role="group" aria-label="Topic view"
                  style={{ "--count": 2, "--index": scopeOpen ? 1 : 0 } as CSSProperties}>
                  <button type="button" className="button-icon" aria-pressed={!scopeOpen} onClick={() => setScopeOpen(false)}>
                    <Glyph name="chat" size={15} />
                    Messages
                  </button>
                  <button type="button" className="button-icon scope-toggle" aria-expanded={scopeOpen}
                    onClick={() => { setScopeSource(null); setScopeOpen(!scopeOpen); }}>
                    <Glyph name="stack" size={15} />
                    Scope &amp; delivery
                  </button>
                </div>
                {!current.closed_at && current.waiting_role && (
                  <NextStep yours={yourTurn(current)} role={current.waiting_role} reason={current.waiting_reason} />
                )}
                {delivery.retest > 0 && <button type="button" className="delivery-chip" data-tone="risk"
                  onClick={() => { setScopeOpen(true); setTab("checks"); }}>{delivery.retest} {delivery.retest === 1 ? "check needs" : "checks need"} retest</button>}
                {delivery.retest === 0 && delivery.failing > 0 && <button type="button" className="delivery-chip" data-tone="warn"
                  onClick={() => { setScopeOpen(true); setTab("checks"); }}>{delivery.failing} {delivery.failing === 1 ? "check" : "checks"} failing</button>}
                {delivery.total > 0 && delivery.passed === delivery.total && <span className="delivery-chip" data-tone="ok">All checks passed</span>}
              </div>
              <div className="reader-body">
                {scopeOpen && (
                  <div className="scope-sheet">
                    {scopeError && <p role="status" className="material-error">{scopeError}</p>}
                    <Coordination key={id + ":" + (scopeSource?.id ?? "")} db={db} topic={id} title={current.title} user={session.user.id}
                      owner={current.owner_id} ownerRole={current.owner_role} role={myRole} practice={Boolean(current.practice)}
                      closed={Boolean(current.closed_at)} waiting={current.waiting_role ?? null} reason={current.waiting_reason ?? null}
                      githubRepo={current.github_repo ?? null} versions={scopeHistory} checks={checks} results={results} entries={entries}
                      loading={!scopeReady} handoff={handoff} handoffCheck={handoffCheck} source={scopeSource}
                      tab={tab} setTab={setTab} github={github} reloadGitHub={reloadGitHub}
                      refresh={() => refresh((n) => n + 1)} viewMessage={(entry) => { setScopeOpen(false); showMessage(entry); }} />
                  </div>
                )}
                <div className="timeline-frame" inert={scopeOpen} aria-hidden={scopeOpen || undefined}>
                  <ol className="event-timeline" ref={attachTimeline} tabIndex={entries.length ? 0 : undefined} aria-label="Conversation history"
                    onScroll={(event) => {
                      const list = event.currentTarget;
                      followLatest.current = list.scrollHeight - list.scrollTop - list.clientHeight < 48;
                      if (followLatest.current) setUnseen(0);
                    }}>
                    {entries.map((message, index) => {
                      const author = authorRole(current, message);
                      const mine = current.practice ? author === myRole : message.author_id === session.user.id;
                      const fresh = freshAfter.current !== null && message.id > freshAfter.current;
                      const newDay = index === 0 || dayKey(entries[index - 1].created_at) !== dayKey(message.created_at);
                      const activity = activityFor(message.kind, message.body);
                      const divider = newDay && <li className="day-divider" aria-hidden="true"><span>{dayLabel(message.created_at)}</span></li>;
                      if (activity) return (
                        <Fragment key={message.id}>
                          {divider}
                          <li id={"thread-message-" + message.id} tabIndex={-1} className="activity" data-tone={activity.tone} data-fresh={fresh}>
                            <div className="activity-line">
                              <span className="activity-icon" aria-hidden="true"><Glyph name={activity.icon} size={14} /></span>
                              <p>
                                {!activity.standalone && <strong>{mine ? "You" : author} </strong>}
                                {activity.action}
                                {activity.detail && <>
                                  {": "}
                                  {activity.href
                                    ? <a href={activity.href} target="_blank" rel="noopener noreferrer">{activity.detail}</a>
                                    : <span className="activity-detail">{activity.detail}</span>}
                                </>}
                              </p>
                              <time dateTime={message.created_at} title={fullTime(message.created_at)}>{clock(message.created_at)}</time>
                            </div>
                            {!!message.attachments?.length && <PostedAttachments db={db} items={message.attachments} />}
                          </li>
                        </Fragment>
                      );
                      return (
                        <Fragment key={message.id}>
                          {divider}
                          <li id={"thread-message-" + message.id} tabIndex={-1} data-mine={mine} data-fresh={fresh} data-latest-theirs={message.id === latestTheirs || undefined}>
                            <span className="author-mark" aria-hidden="true">{author[0]}</span>
                            <div className="message-body">
                              <div className="message-meta">
                                <strong>{mine ? "You" : author}</strong>
                                {message.kind !== "Reply" && <span className="kind-chip" data-kind={message.kind}>{message.kind}</span>}
                                <time dateTime={message.created_at} title={fullTime(message.created_at)}>{clock(message.created_at)}</time>
                                {!current.closed_at && <button className="scope-from-message" type="button" onClick={() => {
                                  setScopeSource(message); setTab("scope"); setScopeOpen(true);
                                }}>Use in scope review</button>}
                              </div>
                              {(message.body || !!message.attachments?.length) && (
                                <div className="bubble">
                                  {message.body && <p>{message.body}</p>}
                                  {!!message.attachments?.length && <PostedAttachments db={db} items={message.attachments} />}
                                </div>
                              )}
                            </div>
                          </li>
                        </Fragment>
                      );
                    })}
                  </ol>
                  {!entries.length && (
                    <p className="first-message">
                      {current.closed_at ? "This topic is closed." : !historyReady ? "Loading conversation…"
                        : current.practice ? "Send a first request as the client, then switch to builder to reply."
                          : "The conversation starts here. Send the first request below."}
                    </p>
                  )}
                  {unseen > 0 && !scopeOpen && (
                    <button type="button" className="jump-latest" onClick={toLatest}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14m-6-6 6 6 6-6" /></svg>
                      {unseen === 1 ? "1 new message" : unseen + " new messages"}
                    </button>
                  )}
                </div>
              </div>
              {!current.closed_at && !scopeOpen && (
                <form className="thread-composer" noValidate data-dragging={dragging}
                  onDragEnter={(event) => {
                    if (!Array.from(event.dataTransfer.types).includes("Files")) return;
                    dragDepth.current += 1;
                    setDragging(true);
                  }}
                  onDragLeave={() => {
                    dragDepth.current = Math.max(0, dragDepth.current - 1);
                    if (!dragDepth.current) setDragging(false);
                  }}
                  onDragOver={(event) => {
                    if (Array.from(event.dataTransfer.types).includes("Files")) event.preventDefault();
                  }}
                  onDrop={(event) => {
                    dragDepth.current = 0;
                    setDragging(false);
                    if (!event.dataTransfer.files.length) return;
                    event.preventDefault();
                    addFiles(event.dataTransfer.files);
                  }}
                  onSubmit={(e) => { e.preventDefault(); void act("Send"); }}>
                  {handoff && (
                    <button className="insert-handoff quiet button-icon" type="button" disabled={busy || !!body.trim()}
                      onClick={() => { setBody(handoff); setKind("Update"); }}>
                      <Glyph name="file" size={15} />
                      Insert handoff for review
                    </button>
                  )}
                  {capture && <div className="capture-insert">
                    <button type="button" disabled={busy || (body ? body.length + capture.length + 2 : capture.length) > 16000} onClick={() => {
                      setBody(body ? body + "\n\n" + capture : capture); setCapture(""); removeCapture();
                      setNotice("Selection inserted. Review it before sending.");
                    }}>Insert captured text</button>
                    <button type="button" disabled={busy} onClick={() => { setCapture(""); removeCapture(); }}>Discard capture</button>
                  </div>}
                  <div className="composer-input">
                    <textarea
                      onKeyDown={(event) => {
                        if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && !event.nativeEvent.isComposing && canSend && !busy) {
                          event.preventDefault();
                          event.currentTarget.form?.requestSubmit();
                        }
                      }}
                      aria-label="Your message"
                      name="message"
                      rows={1}
                      placeholder={kind === "Reply" ? "Write a reply…" : kind === "Update" ? "Share what changed…" : "What do you need?"}
                      maxLength={16000}
                      disabled={busy}
                      onPaste={(event) => { if (event.clipboardData.files.length) addFiles(event.clipboardData.files); }}
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                    />
                    <button className="primary button-icon send-button" disabled={busy || !canSend}>
                      <span>{busy ? "Sending…" : "Send message"}</span>
                      <Glyph name="send" size={16} />
                    </button>
                  </div>
                  {body.length > 16000 && <small>Shorten this message to 16,000 characters before sending.</small>}
                  <AttachmentPicker key={id} items={materials} busy={busy} onFiles={addFiles}
                    onChange={(items) => { setMaterials(items); setAttachmentIssue(""); }}>
                    <Dictate key={id} disabled={busy}
                      append={(s) => !sending.current && setBody((v) => (v + " " + s).trim().slice(0, 16000))} />
                    <label className="kind-picker" title="Message type">
                      <span className="thread-sr">Message type</span>
                      <select name="message-type" value={kind} disabled={busy} onChange={(e) => setKind(e.target.value)}>
                        {kinds.map((item) => <option key={item} value={item}>{item}</option>)}
                      </select>
                    </label>
                    {current.practice && <span className="composer-as">Sending as {myRole.toLowerCase()}</span>}
                    <span className="send-hint" aria-hidden="true"><kbd>{modifier}</kbd><kbd>Enter</kbd> to send</span>
                  </AttachmentPicker>
                  {attachmentIssue && <p className="material-error" role="alert">{attachmentIssue}</p>}
                  {error && <p className="material-error" role="alert">{error}</p>}
                  <div className="drop-hint" aria-hidden="true">Drop files to attach</div>
                </form>
              )}
            </>
          ) : (
            <div className="inbox-idle">
              <div className="idle-art" aria-hidden="true"><ThreadFolio /></div>
              <h2>{mode === "read" ? "Opening topic…" : topics.length ? "Choose a conversation" : "Your first shared thread"}</h2>
              <p>
                {topics.length
                  ? openCount + " open, " + (topics.length - openCount) + " closed"
                  : "Start with one project question. Invite the person who can answer it, or practice on your own first."}
              </p>
              {mode === "list" && !topics.length && loaded && (
                <div className="row wrap idle-actions">
                  <button type="button" className="primary" onClick={() => select("", "new")}>Start a topic</button>
                  <button type="button" onClick={() => { select("", "new"); setPracticeNew(true); }}>Try a practice topic</button>
                </div>
              )}
            </div>
          )}
        </article>
      </div>
      <div className="inbox-status" role="status">{notice}</div>
      {error && mode !== "new" && (!current || current.closed_at || mode !== "read") && (
        <p className="thread-alert" role="alert">{error}</p>
      )}
    </section>
  );
}
