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
};
export function Glyph({
  name,
  size = 18,
}: {
  name: keyof typeof paths;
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
    <header className="workbar">
      <a className="work-skip" href="#work-content">
        Skip to content
      </a>
      <Link href="/" className="work-brand">
        <Image width={32} height={32} src="/briefready.svg" alt="" />
        <b>BriefReady</b>
      </Link>
      <nav aria-label="Product navigation">
        <Link href="/app" aria-current={area === "studio" ? "page" : undefined}>
          <Glyph name="studio" />
          Draft studio
        </Link>
        <Link
          href="/threads"
          aria-current={area === "threads" ? "page" : undefined}
        >
          <Glyph name="threads" />
          Shared threads
        </Link>
      </nav>
      {account && <div className="work-account">{account}</div>}
    </header>
  );
}
