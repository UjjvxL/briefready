import type { CSSProperties } from "react";
import { formatDate } from "../lib/domain";

function day(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) ? time / 86_400_000 : null;
}

/**
 * A decorative timeline: the deadline and the dependency's expected date as two dots on one line.
 * The dates themselves are always also given as text next to it, so this stays aria-hidden.
 */
export default function DateTimeline({ launch, expected, launchLabel = "Deadline", expectedLabel, tone = "dark" }: {
  launch: string;
  expected: string;
  launchLabel?: string;
  expectedLabel: string;
  tone?: "dark" | "light";
}) {
  const due = day(launch);
  const arrives = day(expected);
  let duePos = 38;
  let arrivePos = 74;
  let status: "blocked" | "fits" | "unknown" = "unknown";
  if (due !== null && arrives !== null) {
    status = arrives > due ? "blocked" : "fits";
    const low = Math.min(due, arrives);
    const span = Math.max(1, Math.max(due, arrives) - low);
    duePos = 16 + ((due - low) / span) * 68;
    arrivePos = 16 + ((arrives - low) / span) * 68;
    if (due === arrives) { duePos = 46; arrivePos = 54; }
  } else if (due === null && arrives !== null) {
    duePos = 74;
    arrivePos = 38;
  }
  const from = Math.min(duePos, arrivePos);
  const to = Math.max(duePos, arrivePos);
  const gap = due !== null && arrives !== null ? Math.round(Math.abs(arrives - due)) : null;
  const gapText = gap === null ? "Date open" : gap === 0 ? "Same day" : gap + (gap === 1 ? " day " : " days ") + (status === "blocked" ? "late" : "spare");
  // Labels grow toward the middle of the rail (one above, one below), so neither runs past the panel edge.
  // The gap pill sits on the rail itself; on the same day the dots are close together, so it moves aside.
  const dueAbove = duePos <= arrivePos;

  return (
    <div className="date-timeline" data-status={status} data-tone={tone} aria-hidden="true"
      style={{ "--from": from + "%", "--to": to + "%" } as CSSProperties}>
      <div className="timeline-rail">
        <i className="timeline-span" />
        <span className="timeline-gap" style={{ left: (gap === 0 ? 80 : (from + to) / 2) + "%" }}>{gapText}</span>
      </div>
      <span className="timeline-point due" data-side={dueAbove ? "end" : "start"} style={{ left: duePos + "%" }}>
        <b />
        <small>{launchLabel}<em>{due === null ? "Not set" : formatDate(launch)}</em></small>
      </span>
      <span className="timeline-point expected" data-open={arrives === null} data-side={dueAbove ? "start" : "end"} style={{ left: arrivePos + "%" }}>
        <b />
        <small>{expectedLabel}<em>{arrives === null ? "Date open" : formatDate(expected)}</em></small>
      </span>
    </div>
  );
}
