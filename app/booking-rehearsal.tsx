import { useState } from "react";
import { bookingDecision, bookingLabels, deadlineResult, decisionCard, formatDate } from "../lib/domain";
import type { Booking, BookingPath } from "../lib/domain";
import DateTimeline from "./studio-timeline";

const paths = ["external", "onsite"] as const;
const setup = {
  external: "Needs the approved booking link",
  onsite: "Needs availability and confirmation setup",
};

export const deadlineTitle = {
  blocked: "Booking deadline blocked",
  fits: "The expected date fits the deadline",
  unknown: "A date still needs confirmation",
};

function timing(days: number | null) {
  if (days === null) return "Date open";
  if (days === 0) return "On the deadline";
  const count = Math.abs(days);
  return count + (count === 1 ? " day " : " days ") + (days > 0 ? "late" : "before launch");
}

function VisitorPreview({ path }: { path: BookingPath }) {
  const [opened, setOpened] = useState(false);
  const [slot, setSlot] = useState("");
  return (
    <div className="visitor">
      <div className="preview-bar">
        <span className="chrome-dots" aria-hidden="true"><i /><i /><i /></span>
        <span className="chrome-address">Visitor preview</span>
        <span className="chrome-tag">Simulation</span>
      </div>
      <div className="preview-screen">
        <h3>Book an appointment</h3>
        <p>{path === "external" ? "The visitor starts on your site and continues to your booking provider." :
          "The visitor can choose an available time on your site."}</p>
        <button className="primary" type="button" onClick={() => setOpened(true)}>Book now</button>
        {opened && path === "external" && (
          <div className="preview-result" role="status">
            <strong>Existing booking service</strong>
            <p>This screen represents the external page. Use the approved URL when you test the real link.</p>
          </div>
        )}
        {opened && path === "onsite" && (
          <div className="preview-result">
            <p>Try an example time</p>
            <div className="row wrap" role="group" aria-label="Example appointment times">
              {["10:30", "11:00"].map((time) => (
                <button type="button" key={time} aria-pressed={slot === time} onClick={() => setSlot(time)}>{time}</button>
              ))}
            </div>
            <p className="slot-feedback" role="status">{slot && ("Selected " + slot + " for this preview.")}</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function BookingRehearsal({ booking, preview, onChange, onPreview, onNext, onCopy }: {
  booking: Booking;
  preview: BookingPath;
  onChange: (booking: Booking) => void;
  onPreview: (path: BookingPath) => void;
  onNext: () => void;
  onCopy: (card: string) => void;
}) {
  const result = deadlineResult(booking, preview);
  return (
    <section className="panel rehearsal" aria-label="Launch rehearsal">
      <div className="stage-intro">
        <h2>What should Book now do?</h2>
        <p>Try both previews before you record the client’s choice.</p>
      </div>
      <div className="option-grid" role="group" aria-label="Booking previews">
        {paths.map((path) => {
          const option = deadlineResult(booking, path);
          return (
            <button type="button" key={path} className="option" aria-pressed={preview === path} onClick={() => onPreview(path)}>
              <i className="option-check" aria-hidden="true" />
              <strong>{bookingLabels[path]}</strong>
              <span>{setup[path]}</span>
              <span className={"signal " + option.status}>{timing(option.days)}</span>
            </button>
          );
        })}
      </div>
      <div className="rehearsal-grid">
        <VisitorPreview path={preview} key={preview} />
        <div className="impact" aria-live="polite">
          <span className={"signal " + result.status}>{timing(result.days)}</span>
          <h3>{deadlineTitle[result.status]}</h3>
          <DateTimeline key={preview + booking.launch + result.expected} launch={booking.launch} expected={result.expected}
            expectedLabel={preview === "external" ? "Link expected" : "Setup expected"} />
          <dl className="impact-dates">
            <div><dt>Booking deadline</dt><dd>{formatDate(booking.launch, true)}</dd></div>
            <div><dt>{preview === "external" ? "Approved link expected" : "On-site setup expected"}</dt>
              <dd>{formatDate(result.expected, true)}</dd></div>
          </dl>
          <p>{preview === "external" ? "Verify the approved link on mobile once it arrives." :
            "Check who manages available times and who receives the booking confirmation."}</p>
        </div>
      </div>
      <details className="date-controls">
        <summary>Edit rehearsal dates</summary>
        <div className="date-row">
          <label>Booking deadline<input type="date" max="9999-12-31" value={booking.launch}
            onChange={(event) => onChange({ ...booking, launch: event.target.value })} /></label>
          <label>Approved link expected<input type="date" max="9999-12-31" value={booking.linkExpected}
            onChange={(event) => onChange({ ...booking, linkExpected: event.target.value })} /></label>
          <label>On-site setup expected<input type="date" max="9999-12-31" value={booking.onsiteExpected}
            onChange={(event) => onChange({ ...booking, onsiteExpected: event.target.value })} /></label>
        </div>
      </details>
      <div className="row between wrap">
        <p className="field-note">{booking.path ? "Client’s choice · " + bookingLabels[booking.path] : "Client’s choice · Still open"}</p>
        <div className="row wrap">
          <button type="button" onClick={() => onCopy(decisionCard(bookingDecision(booking)))}>Copy decision card</button>
          <button className="primary" type="button" onClick={onNext}>Review a client reply</button>
        </div>
      </div>
    </section>
  );
}
