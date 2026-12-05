import type { Metadata } from "next";
import type { ReactNode } from "react";
import Workspace from "../workspace";
import "../studio.css";

export const metadata: Metadata = { title: "BriefReady Studio" };

export default function StudioLayout({ children }: { children: ReactNode }) {
  return <><Workspace />{children}</>;
}
