import type { Metadata, Viewport } from "next";
import "lenis/dist/lenis.css";
import "./landing.css";
import Landing from "./landing";

export const metadata: Metadata = {
  title: "BriefReady — From a messy message to a project you both agree on",
  description: "Turn client conversations into clear requirements, test decisions before building, and verify what gets delivered.",
};

// The landing page is dark; the rest of the product keeps the light colour from the root layout.
export const viewport: Viewport = { themeColor: "#0b0604" };

export default function Home() {
  return <Landing />;
}
