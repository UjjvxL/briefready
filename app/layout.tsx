import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/manrope";
import "@fontsource-variable/fraunces/opsz.css";
import "@fontsource-variable/fraunces/opsz-italic.css";
import "./tokens.css";
import "./globals.css";
import ProductHelp from "./product-help/assistant";

export const viewport: Viewport = { themeColor: "#fcf7f1" };

export const metadata: Metadata = {
  title: "BriefReady — Agree on the work before you build it",
  description: "Turn a client’s message into a brief, get every scope change approved on their phone, and check each deliverable against what was agreed.",
  icons: { icon: "/briefready.svg" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}<ProductHelp /></body></html>;
}
