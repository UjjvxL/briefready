import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Scope decision · BriefReady" };

export default function DecisionLayout({ children }: { children: ReactNode }) {
  return children;
}
