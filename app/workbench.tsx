import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import "./workbench.css";

const paths = {
  clip: "M8 13l6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l9-9m-3 12 7-7",
  studio: "M4 5h16v14H4zM9 5v14",
  threads: "M20 5H4v11h4v4l5-4h7zM8 9h8m-8 3h5",
  pen: "m5 16 10-10 3 3L8 19l-4 1zM13 8l3 3",
  file: "M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h5",
  fork: "M5 5v4c0 4 9 2 9 6v4M5 9v10m6-3 3 3 3-3",
  send: "m3 10 18-7-7 18-3-8-8-3Zm8 3 7-7",
  plus: "M12 5v14M5 12h14",
  search: "M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-1 5 5 5",
  back: "m13 5-7 7 7 7M6 12h14",
  next: "m11 5 7 7-7 7M18 12H4",
  lock: "M6 10h12v11H6zM8 10V7a4 4 0 0 1 8 0v3",
  link: "m10 14 4-4m-6 3-2 2a3 3 0 0 0 4 4l4-4m2-4 2-2a3 3 0 0 0-4-4l-4 4",
  stack: "m3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5",
  check: "m5 12 4 4L19 6",
  quote: "M4 7h6v6l-4 4m8-10h6v6l-4 4",
  menu: "M4 8h16M4 16h10",
  close: "M6 6l12 12M18 6 6 18",
  home: "M4 11 12 4l8 7v9h-5v-6H9v6H4z",
  shield: "M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  dot: "M12 12h.01",
  chat: "M4 5h16v11H9l-5 4zM8 9h8m-8 3h5",
  camera: "M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm5 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm5.5-1.5h.01",
  git: "M6 3v12m12-6a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm12-12a9 9 0 0 1-9 9",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  external: "M14 4h6v6m0-6-9 9m7 1v6H4V6h6",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0",
};
export type GlyphName = keyof typeof paths;
export function Glyph({
  name,
  size = 18,
}: {
  name: GlyphName;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Workbar({
  area,
  account,
}: {
  area: "studio" | "threads";
  account?: ReactNode;
}) {
  return (
    <header className="workbar" data-area={area}>
      <a className="work-skip" href="#work-content">
        Skip to content
      </a>
      <Link href="/" className="work-brand" aria-label="BriefReady home">
        <Image width={30} height={30} src="/briefready.svg" alt="" />
        <b>
          Brief<span>Ready</span>
        </b>
      </Link>
      <nav aria-label="Product navigation" className="area-switch" data-area={area}>
        <Link href="/app" aria-current={area === "studio" ? "page" : undefined}>
          <Glyph name="studio" size={16} />
          <span>Draft studio</span>
        </Link>
        <Link
          href="/threads"
          aria-current={area === "threads" ? "page" : undefined}
        >
          <Glyph name="threads" size={16} />
          <span>Shared threads</span>
        </Link>
      </nav>
      {account && <div className="work-account">{account}</div>}
    </header>
  );
}
