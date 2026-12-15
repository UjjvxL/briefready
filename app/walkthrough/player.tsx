"use client";

import { useEffect, useRef, useState } from "react";
import { chapters, video } from "./chapters";

function clock(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds));
  return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
}

/** The narrated walkthrough with captions, and a chapter list that follows the video and jumps within it. */
export default function WalkthroughPlayer() {
  const player = useRef<HTMLVideoElement>(null);
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    const element = player.current;
    if (!element) return;
    const follow = () => {
      const time = element.currentTime;
      let index = 0;
      chapters.forEach((chapter, at) => { if (time >= chapter.start - 0.25) index = at; });
      setCurrent(index);
    };
    element.addEventListener("timeupdate", follow);
    element.addEventListener("seeked", follow);
    return () => {
      element.removeEventListener("timeupdate", follow);
      element.removeEventListener("seeked", follow);
    };
  }, []);

  function jump(index: number) {
    const element = player.current;
    if (!element) return;
    element.currentTime = chapters[index].start + 0.05;
    setCurrent(index);
    void element.play().catch(() => { /* The visitor can press play; the position is already set. */ });
    element.focus({ preventScroll: true });
  }

  return (
    <div className="wt-stage">
      <div className="wt-screen">
        <video ref={player} controls playsInline preload="metadata" poster={video.poster} aria-label="BriefReady walkthrough video">
          <source src={video.src} type="video/mp4" />
          <track kind="captions" srcLang="en" label="English" src={video.captions} default />
          <track kind="chapters" srcLang="en" label="Chapters" src={video.chapters} />
          <p>Your browser can’t play this video. <a href={video.src}>Download the walkthrough</a>.</p>
        </video>
      </div>
      <nav className="wt-chapters" aria-label="Chapters">
        <h2>Chapters</h2>
        <ol>
          {chapters.map((chapter, index) => (
            <li key={chapter.title}>
              <button type="button" aria-current={index === current ? "step" : undefined} onClick={() => jump(index)}>
                <span className="wt-num" aria-hidden="true">{index + 1}</span>
                <span className="wt-title">{chapter.title}</span>
                <time className="wt-time" dateTime={"PT" + Math.floor(chapter.start) + "S"}>{clock(chapter.start)}</time>
              </button>
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
}
