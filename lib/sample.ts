import type { Draft, Reply } from "./domain.ts";

export const sampleRequest =
  "Online booking must be live on December 11. We already use a booking service, but we can only send the approved booking URL on December 14.";

export const sampleReply: Reply = {
  source: "Let’s use our existing booking page. We can send the approved URL on December 10.",
  path: "external",
  linkExpected: "2026-12-10",
};

export const sampleDraft: Draft = {
  source: sampleRequest,
  items: [
    {
      id: "booking-deadline",
      kind: "deliverable",
      text: "Online booking must be live on December 11.",
      status: "confirmed",
      quote: "Online booking must be live on December 11.",
      question: null,
      reviewed: true,
    },
    {
      id: "booking-experience",
      bookingTopic: "choice",
      text: "The client hasn’t chosen how visitors should book.",
      status: "unclear",
      quote: "We already use a booking service",
      question: "Should Book now open your existing booking page or let visitors choose a time on the new site?",
      priority: "launch",
      reviewed: true,
    },
    {
      id: "booking-link",
      bookingTopic: "approved-link",
      text: "The actual approved booking URL is still needed for the external option.",
      status: "missing",
      quote: null,
      question: "Can you send the approved booking URL once it’s available?",
      priority: "launch",
      reviewed: true,
    },
  ],
  booking: {
    launch: "2026-12-11",
    linkExpected: "2026-12-14",
    onsiteExpected: "",
    path: null,
  },
  reply: null,
};
