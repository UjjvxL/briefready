"use client";
import { useEffect, useRef, useState } from "react";

type Recognition = {
 lang:string; interimResults:boolean; start():void; abort():void;
 onresult: ((e:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null;
 onerror: ((e:{error:string})=>void)|null; onend:(()=>void)|null;
};
export default function Dictate({append,disabled=false}:{append:(text:string)=>void;disabled?:boolean}) {
 const instance=useRef<Recognition|null>(null);
 const [active,setActive]=useState(false),[note,setNote]=useState(""),[lang,setLang]=useState("en-IN");
 useEffect(()=>()=>{if(instance.current){instance.current.onresult=null;instance.current.onend=null;instance.current.onerror=null;instance.current.abort();}},[]);
 function start(){
  if(active){instance.current?.abort();return;}
  const browser=window as typeof window & {SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
  const Engine=browser.SpeechRecognition??browser.webkitSpeechRecognition;
  if(!Engine){setNote("Speech input is unavailable in this browser. You can type below.");return;}
  const mic=new Engine();instance.current=mic;mic.lang=lang;mic.interimResults=false;
  mic.onresult=e=>append(Array.from(e.results,r=>r[0].transcript).join(" "));
  mic.onerror=e=>setNote(e.error==="not-allowed"?"Microphone access was declined. You can still type.":"Speech input stopped. Try again or type your message.");
  mic.onend=()=>setActive(false);setNote("");
  try{mic.start();setActive(true);}catch{setNote("Could not start microphone.");}
 }
 return <div className="dictate" data-active={active}><select value={lang} aria-label="Dictation language" onChange={e=>setLang(e.target.value)} disabled={active||disabled}><option value="en-IN">English</option><option value="hi-IN">हिन्दी</option></select><button type="button" className="dictate-button" disabled={disabled&&!active} aria-pressed={active} onClick={start}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Zm-7 9a7 7 0 0 0 14 0M12 19v2"/></svg><span>{active?"Stop listening":"Dictate"}</span></button><small role="status">{note}</small></div>;
}
