import type { Viewport } from "next";
import "lenis/dist/lenis.css";
import "./landing.css";
import Landing from "./landing";

// The landing page is dark; the rest of the product keeps the light colour from the root layout.
export const viewport: Viewport = { themeColor: "#0b0604" };

export default function Home() {
  return <Landing />;
}
