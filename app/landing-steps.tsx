"use client";

import { useEffect, useRef, useState } from "react";

// The three product moments shown on the landing page, drawn from the real screens.

export function BriefFrame() {
  return (
    <div className="demo demo-brief" role="img"
      aria-label="A client’s WhatsApp message beside the brief drafted from it: one confirmed requirement, one unclear point, one missing item, and the question to ask first.">
      <div className="demo-message">
        <small>Client, on WhatsApp</small>
        <p>Online booking must be live on December 11. We already use a booking service but can only send the approved link on December 14.</p>
        <time>10:42</time>
      </div>
      <div className="demo-draft">
        <div className="demo-head">
          <strong>Draft brief</strong>
          <span>3 requirements</span>
        </div>
        <ul>
          <li><span className="chip chip-ok">Confirmed</span><span>Online booking live by 11 December</span></li>
          <li><span className="chip chip-warn">Unclear</span><span>Link to the existing service, or take bookings on the new site?</span></li>
          <li><span className="chip chip-risk">Missing</span><span>The approved booking link arrives 3 days after launch</span></li>
        </ul>
        <div className="demo-ask">
          <small>Ask first</small>
          <p>Should Book now open your existing booking page, or take bookings on the new site?</p>
        </div>
      </div>
    </div>
  );
}

export function ApproveFrame() {
  const [verdict, setVerdict] = useState<"pending" | "approved" | "changes">("pending");
  return (
    <div className="demo demo-phone">
      <div className="phone">
        <i className="phone-notch" aria-hidden="true" />
        <div className="phone-bar">
          <span>Scope change</span>
          <span className="chip chip-neutral">Shared on WhatsApp</span>
        </div>
        <h3>Collect a ₹500 deposit at booking</h3>
        <p className="phone-by">Proposed by the builder</p>
        <div className="phone-compare">
          <div>
            <small>Previously agreed</small>
            <p>Book now opens the approved booking page.</p>
          </div>
          <div className="is-proposed">
            <small>Proposed</small>
            <p>Book now collects a ₹500 deposit through Razorpay.</p>
          </div>
        </div>
        <div className="phone-check">
          <small>Acceptance check</small>
          <p>On a phone, book a test slot and see the ₹500 deposit charged.</p>
        </div>
        {verdict === "pending" ? (
          <div className="phone-actions">
            <button type="button" className="btn btn-primary" onClick={() => setVerdict("approved")}>Approve this revision</button>
            <button type="button" className="btn btn-quiet" onClick={() => setVerdict("changes")}>Request changes</button>
          </div>
        ) : (
          <p className="phone-done" role="status" data-verdict={verdict}>
            {verdict === "approved" ? "Approved. The builder sees it in the thread." : "Changes requested. The builder is up next."}
            <button type="button" onClick={() => setVerdict("pending")}>Start again</button>
          </p>
        )}
      </div>
    </div>
  );
}

export function CheckFrame({ animate }: { animate: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const [retest, setRetest] = useState(!animate);
  useEffect(() => {
    if (!animate || !host.current) {
      setRetest(true);
      return;
    }
    setRetest(false);
    let timer: ReturnType<typeof setTimeout>;
    // The result flips to “Needs retest” a moment after the card is in view.
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      timer = setTimeout(() => setRetest(true), 1200);
      observer.disconnect();
    }, { threshold: 0.6 });
    observer.observe(host.current);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [animate]);
  return (
    <div className="demo demo-check" ref={host} data-retest={retest}>
      <div className="check-top">
        <strong>Booking page</strong>
        <span className={"chip " + (retest ? "chip-risk" : "chip-ok")} role="status">{retest ? "Needs retest" : "Passed"}</span>
      </div>
      <p className="check-note">
        Scope changed. “Collect a ₹500 deposit at booking” was approved, so the last result no longer counts. Run the check again.
      </p>
      <div className="check-body">
        <small>Acceptance check</small>
        <p>On a phone, book a test slot and see the ₹500 deposit charged.</p>
        <span className="check-link">booking-preview.example.com/book</span>
      </div>
      <div className="check-result">
        <small>Latest result</small>
        <p><span className="chip chip-ok">Passed</span> Tapped Book now on an iPhone; the booking page opened.</p>
        <span className="check-evidence">screenshot.png</span>
      </div>
    </div>
  );
}
