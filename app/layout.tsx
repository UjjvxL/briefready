import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/manrope";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/fraunces/wght-italic.css";
import "./tokens.css";
import "./globals.css";
import ProductHelp from "./product-help/assistant";

export const viewport: Viewport = { themeColor: "#150d0a" };

export const metadata: Metadata = {
  title: "BriefReady — Launch Rehearsal",
  description: "Turn a client message into a project brief, rehearse a launch decision, and review what changes.",
  icons: { icon: "/briefready.svg" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}<ProductHelp /></body></html>;
}
