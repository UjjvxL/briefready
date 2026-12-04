import type { Metadata } from "next";
import Workspace from "../workspace";
import "../studio.css";

export const metadata: Metadata = { title: "BriefReady Studio · Launch Rehearsal" };

export default function Studio() {
  return <Workspace />;
}
