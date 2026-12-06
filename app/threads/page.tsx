"use client";

import Link from "next/link";
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState, type FormEvent } from "react";
import { restoreWorkspace } from "../../lib/session";
import { exportBrief } from "../../lib/domain";
import ThreadFolio from "../thread-folio";
import Dictate from "./dictate";
import "./threads.css";

const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
type Topic={id:string;title:string;owner_id:string;owner_role:string;peer_email:string;closed_at:string|null};
type Entry={id:number;kind:string;body:string;author_id:string;created_at:string};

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
    const failure = callback.searchParams.has("error") || new URLSearchParams(callback.hash.slice(1)).has("error");
    if (callback.searchParams.has("code") || failure) {
      try {
        const pending = new URLSearchParams(sessionStorage.getItem(returnKey) ?? "");
        sessionStorage.removeItem(returnKey);
        for (const name of ["topic", "from"]) {
          const value = pending.get(name);
          if (value) callback.searchParams.set(name, value);
        }
      } catch { /* Continue without restoring the topic when storage is unavailable. */ }
      if (failure) {
        for (const name of ["error", "error_code", "error_description"]) callback.searchParams.delete(name);
        callback.hash = "";
        setError("Google sign-in didn’t complete. Try again with the account invited to the thread.");
      }
      history.replaceState(history.state, "", callback);
    }

    const client = createClient(url, key, { auth: { flowType: "pkce" } });
    setDb(client);
    let active = true;
    const { data } = client.auth.onAuthStateChange((_event, value) => setSession(value));
    void client.auth.getSession().then(() => {
      if (!active) return;
      // The SDK clears successful authorization codes. Clear failed codes as well.
      const current = new URL(location.href);
      if (current.searchParams.has("code")) {
        current.searchParams.delete("code");
        history.replaceState(history.state, "", current);
        setError("This sign-in attempt has expired. Please continue with Google again.");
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
      if (result.error || !result.data.url) throw result.error ?? new Error("Missing redirect URL");
      location.assign(result.data.url);
    } catch {
      setError("Couldn’t open Google sign-in. Please try again.");
      setBusy(false);
    }
  }

  return (
    <main className="correspondence">
      <header>
        <Link href="/">BriefReady</Link>
        <Link href="/app">Draft workspace</Link>
        {session && <button type="button" onClick={async () => {
          const result = await db?.auth.signOut({ scope: "local" });
          if (result?.error) setError("Couldn’t sign out. Please try again.");
        }}>Sign out</button>}
      </header>
      {session && db ? <Inbox key={session.user.id} db={db} session={session} /> : (
        <section className="login-spread">
          <aside className="folio-cover"><ThreadFolio /><h2>Shared threads</h2>
            <p>Keep each client request, reply, and decision together in one conversation.</p>
          </aside>
          <div className="letter login">
            <h1>Sign in to shared threads.</h1>
            <p>Choose the Google account that matches the email on your invitation.</p>
            <button className="google-sign-in" type="button" disabled={!ready || busy} onClick={() => void signIn()}>
              {busy ? "Opening Google…" : "Continue with Google"}
            </button>
            {(!url || !key) && <p role="status">Shared thread sign-in is awaiting service configuration.</p>}
          </div>
        </section>
      )}
      {error && <p role="alert">{error}</p>}
    </main>
  );
}

function Inbox({db,session}:{db:SupabaseClient;session:Session}){
 const [topics,setTopics]=useState<Topic[]>([]),[id,pick]=useState(""),[entries,setEntries]=useState<Entry[]>([]);
 const [peer,setPeer]=useState(""),[role,setRole]=useState("Builder"),[title,setTitle]=useState("");
 const [body,setBody]=useState(""),[kind,setKind]=useState("Request"),[busy,setBusy]=useState(false),[error,setError]=useState(""),[revision,refresh]=useState(0);
 const [search,setSearch]=useState(""),[notice,setNotice]=useState(""),[handoff,setHandoff]=useState("");
 useEffect(()=>{
  const query=new URLSearchParams(location.search);
  const topic=query.get("topic");
  if(topic && /^[0-9a-f-]{36}$/i.test(topic))pick(topic);
  if(query.get("from")==="handoff"){
   try {
    const saved=restoreWorkspace(sessionStorage.getItem("briefready-draft-v1")??"null");
    if(saved?.draft)setHandoff(exportBrief(saved.draft));
   } catch {setNotice("Open your handoff in this tab to attach it.");}
  }
 },[]);
 async function copyLink(){
  try{const link=new URL("/threads",location.origin);link.searchParams.set("topic",id);
   await navigator.clipboard.writeText(link.href);setNotice("Link copied. Share it with the other participant.");}
  catch {setNotice("Copy the topic address from your browser.");}
 }
 const visibleTopics=topics.filter(topic=>topic.title.toLowerCase().includes(search.trim().toLowerCase()));
 const current=topics.find(t=>t.id===id);
 useEffect(()=>{
  let live=true;
  async function poll(){
   try{
    const {data,error}=await db.from("topics").select("*").order("created_at",{ascending:false});
    if(error)throw error;if(!live)return;setTopics(data??[]);
    if(id&&!data.some(topic=>topic.id===id)){setNotice("This topic is unavailable for "+session.user.email+". Sign in with the Google account that was invited.");pick("");return;}
    if(id){
     const history:Entry[]=[];let cursor=0;
     for(;;){const batch=await db.from("topic_events").select("*").eq("topic_id",id).gt("id",cursor).order("id").limit(250);
      if(batch.error)throw batch.error;if(!live)return;history.push(...batch.data);if(batch.data.length<250)break;cursor=history[history.length-1].id;}
     setEntries(history);
    }
   }catch(e){if(live)setError(e instanceof Error?e.message:"Could not refresh conversation.");}
   if(live)timer=setTimeout(poll,4000);
  }
  let timer:ReturnType<typeof setTimeout>;void poll();return()=>{live=false;clearTimeout(timer);};
 },[db,id,revision,session.user.email]);
 function select(value:string){
  if(value!==id && body.trim() && !window.confirm("Discard this unsent message and switch topics?"))return;
  const link=new URL(location.href);if(value)link.searchParams.set("topic",value);else link.searchParams.delete("topic");
  history.replaceState(null,"",link);setNotice("");pick(value);setEntries([]);setBody("");setKind("Reply");setError("");}
 async function act(action:"Create"|"Send"|"Close"){
  if(busy)return;setBusy(true);setError("");
  try{
   if(action==="Create"){
    const result=await db.from("topics").insert({title:title.trim(),owner_role:role,peer_email:peer.trim().toLowerCase()}).select().single();
    if(result.error)throw result.error;setTopics(old=>[result.data,...old.filter(t=>t.id!==result.data.id)]);select(result.data.id);setKind("Request");setTitle("");setPeer("");
   }else{
    const result=await db.rpc("record_topic_event",{topic:id,action:action==="Close"?"Close":kind,message:body});if(result.error)throw result.error;if(action==="Send"){setBody("");setKind("Reply");}
   }
   refresh(n=>n+1);
  }catch(e){setError((e as {message?:string}).message??"Please try again.");}finally{setBusy(false);}
 }
 return <section><h1>Shared threads</h1>{handoff&&<p className="attached-banner">Your handoff is ready. Choose a topic or create one to share it.</p>}
 <div className="mail-layout"><aside className="topic-shelf"><button disabled={busy} onClick={()=>select("")}>New topic ＋</button><label>Find a topic<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search by title"/></label><nav aria-label="Topics">{visibleTopics.map(t=><button disabled={busy} aria-current={t.id===id?"page":undefined} key={t.id} onClick={()=>select(t.id)}>{t.title}{t.closed_at?" · Closed":""}</button>)}</nav></aside>
 <article className="letter">{!current?<form onSubmit={e=>{e.preventDefault();void act("Create");}}><h2>Start a topic</h2><label>Topic<input required maxLength={160} value={title} onChange={e=>setTitle(e.target.value)}/></label><label>Your role<select value={role} onChange={e=>setRole(e.target.value)}><option>Builder</option><option>Client</option></select></label><label>Other participant’s email<input type="email" required value={peer} onChange={e=>setPeer(e.target.value)}/></label><p>Ask them to sign in with this address to see the conversation.</p><button disabled={busy}>Create topic</button></form>:<>
 <div className="topic-toolbar"><button type="button" onClick={copyLink}>Copy topic link</button></div><small>{current.closed_at?"Closed topic":"Open topic"}</small><h2>{current.title}</h2><ol className="event-timeline">{entries.map(m=><li key={m.id} data-mine={m.author_id===session.user.id}><small>{m.author_id===current.owner_id?current.owner_role:current.owner_role==="Client"?"Builder":"Client"}{m.author_id===session.user.id?" (you)":""} · {m.kind} · {new Date(m.created_at).toLocaleString()}</small><p>{m.body}</p></li>)}</ol>
 {!current.closed_at&&<form onSubmit={e=>{e.preventDefault();void act("Send");}}><label>Message type<select value={kind} onChange={e=>setKind(e.target.value)}>{["Request","Reply","Update"].map(v=><option key={v}>{v}</option>)}</select></label>
 {handoff&&<button type="button" disabled={!!body.trim()} onClick={()=>{setBody(handoff);setKind("Update");}}>Insert handoff for review</button>}
 <label>Your message<textarea maxLength={16000} required value={body} onChange={e=>setBody(e.target.value)}/></label>{body.length>16000&&<small>Shorten this message to 16,000 characters before sending.</small>}<Dictate key={id} append={s=>setBody(v=>(v+" "+s).trim().slice(0,16000))}/><div><button disabled={busy||!body.trim()||body.length>16000}>Send message</button> <button type="button" disabled={busy} onClick={()=>{if(confirm("Close this topic for both participants? Its history will stay available."))void act("Close");}}>Close topic</button></div></form>}</>}
 <p role="status">{notice}</p>{error&&<p role="alert">{error}</p>}</article></div></section>;
}
