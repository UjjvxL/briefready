export const dynamicParams = false;

export function generateStaticParams() {
  return ["brief", "rehearsal", "handoff"].map((step) => ({ step }));
}

export default function StudioStep() {
  return null;
}
