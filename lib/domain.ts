export const statuses = ["confirmed", "unclear", "missing"] as const;
export const questionPriorities = ["launch", "scope", "detail"] as const;
export type RequirementStatus = (typeof statuses)[number];
export type QuestionPriority = (typeof questionPriorities)[number];
export type BookingPath = "external" | "onsite";
export const requirementKinds = ["deliverable", "constraint", "decision"] as const;
export type RequirementKind = (typeof requirementKinds)[number];

export type Requirement = {
  id: string;
  text: string;
  status: RequirementStatus;
  quote: string | null;
  question: string | null;
  reviewed: boolean;
  priority?: QuestionPriority;
  kind?: RequirementKind;
  bookingTopic?: "choice" | "approved-link";
};

export type Booking = {
  launch: string;
  linkExpected: string;
  onsiteExpected: string;
  path: BookingPath | null;
};

export type Reply = {
  source: string;
  linkExpected: string;
  path: BookingPath;
};

export type DecisionOption = { title: string; work: string; dependency: string; expected: string; check: string };
export type DecisionIndex = 0 | 1;
export type Decision = {
  question: string;
  launch: string;
  options: [DecisionOption, DecisionOption];
  approved: { option: DecisionIndex; reply: string } | null;
};

export type Draft = {
  source: string;
  items: Requirement[];
  booking: Booking | null;
  reply: Reply | null;
  decision?: Decision;
};

export const bookingLabels = {
  external: "Open the existing booking page",
  onsite: "Let visitors book on the new site",
} satisfies Record<BookingPath, string>;

export const bookingChecks = {
  external: "On mobile, tap Book now and verify that the approved booking page opens.",
  onsite: "On mobile, pick a test slot and verify that the intended person or system receives the booking.",
} satisfies Record<BookingPath, string>;

export const priorityLabels = {
  launch: "Launch",
  scope: "Scope",
  detail: "Detail",
} satisfies Record<QuestionPriority, string>;

export const blankBooking: Booking = { launch: "", linkExpected: "", onsiteExpected: "", path: null };

export function startDecision(question: string): Decision {
  const option = { title: "", work: "", dependency: "", expected: "", check: "" };
  return { question, launch: "", options: [{ ...option }, { ...option }], approved: null };
}

export function bookingDecision(booking: Booking): Decision {
  return {
    question: "Should Book now open your existing booking page or let visitors choose a time on the new site?",
    launch: booking.launch,
    options: [
      { title: bookingLabels.external, work: "Link Book now to the approved booking service.", dependency: "Approved booking link",
        expected: booking.linkExpected, check: bookingChecks.external },
      { title: bookingLabels.onsite, work: "Let visitors pick a time and send a booking confirmation.", dependency: "Availability and confirmation setup",
        expected: booking.onsiteExpected, check: bookingChecks.onsite },
    ],
    approved: null,
  };
}

export function dateImpact(launch: string, expected: string) {
  const result = compareDates(launch, expected);
  if (result.status === "unknown") return "Timing still needs confirmation";
  if (result.status === "fits") return result.days === 0 ? "Expected on the deadline" : "Expected before the deadline";
  return result.days + (result.days === 1 ? " day after the deadline" : " days after the deadline");
}

export function readyToCompare(decision: Decision) {
  const titles = decision.options.map((option) => option.title.trim().toLowerCase());
  return Boolean(decision.question.trim() && titles.every(Boolean) && titles[0] !== titles[1]);
}

export function decisionCard(decision: Decision) {
  return [
    decision.question,
    "Target launch: " + formatDate(decision.launch, true),
    ...decision.options.map((option) => [
      option.title,
      option.work,
      option.dependency && "Needs: " + option.dependency,
      "Expected date: " + formatDate(option.expected, true) + " (" + dateImpact(decision.launch, option.expected) + ")",
    ].filter(Boolean).join("\n")),
    "Which option should we plan to deliver?",
  ].join("\n\n");
}

export function hasEvidence(source: string, quote: string | null) {
  return Boolean(quote?.trim() && source.includes(quote));
}

export function canConfirm(source: string, item: Requirement) {
  return Boolean(item.text.trim() && hasEvidence(source, item.quote));
}

export function deadlineResult(booking: Booking, path: BookingPath) {
  const expected = path === "external" ? booking.linkExpected : booking.onsiteExpected;
  return compareDates(booking.launch, expected);
}

export function compareDates(launch: string, expected: string) {
  const launchTime = calendarTime(launch);
  const expectedTime = calendarTime(expected);
  if (launchTime === null || expectedTime === null) return { status: "unknown", expected, days: null } as const;
  const days = (expectedTime - launchTime) / 86_400_000;
  const status = days > 0 ? "blocked" : "fits";
  return { status, expected, days } as const;
}

export function prepareReply(booking: Booking, reply: Reply): Booking {
  return {
    ...booking,
    path: reply.path,
    linkExpected: reply.path === "external" && reply.linkExpected ? reply.linkExpected : booking.linkExpected,
  };
}

export function activeItems(draft: Draft) {
  return draft.items.filter((item) => {
    if (item.bookingTopic === "choice") return !draft.booking?.path;
    if (item.bookingTopic === "approved-link") return draft.booking?.path !== "onsite";
    return true;
  });
}

function calendarTime(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + "T00:00:00Z");
  const time = date.getTime();
  return Number.isFinite(time) && date.toISOString().slice(0, 10) === value ? time : null;
}

export function formatDate(value: string, includeYear = false) {
  const time = calendarTime(value);
  if (time === null) return "To be confirmed";
  return new Intl.DateTimeFormat("en-GB", {
    month: "short", day: "numeric", timeZone: "UTC", year: includeYear ? "numeric" : undefined,
  }).format(time);
}

export function openQuestions(items: Requirement[], resolvedQuestion?: string) {
  const seen = new Set<string>();
  const questions = items
    .filter((item) => item.question?.trim() && item.question.trim() !== resolvedQuestion?.trim()
      && (item.status !== "confirmed" || !item.reviewed))
    .map((item): { text: string; priority: QuestionPriority } =>
      ({ text: item.question!.trim(), priority: item.priority ?? "detail" }))
    .sort((left, right) => questionPriorities.indexOf(left.priority) - questionPriorities.indexOf(right.priority));
  return questions.filter(({ text }) => {
    if (seen.has(text)) return false;
    seen.add(text);
    return true;
  });
}

export function briefSections(draft: Draft) {
  const items = activeItems(draft);
  const confirmed = items.filter(
    (item) => item.reviewed && item.status === "confirmed" && canConfirm(draft.source, item),
  );
  const outstanding = items.filter((item) => !confirmed.includes(item) && item.text.trim());
  const questions = openQuestions(items, draft.decision?.approved ? draft.decision.question : undefined);
  if (draft.booking) {
    const { launch, path } = draft.booking;
    const lines = ["Launch deadline: " + formatDate(launch, true)];
    if (path) {
      const result = deadlineResult(draft.booking, path);
      lines.push("Booking decision: " + bookingLabels[path]);
      lines.push("Dependency expected: " + formatDate(result.expected, true));
      lines.push("Date conflict: " + ({
        unknown: "To be confirmed",
        blocked: "Dependency arrives after launch",
        fits: "Expected date fits",
      }[result.status]));
    } else {
      if (!items.some((item) => item.bookingTopic === "choice" && item.question?.trim())) {
        questions.unshift({ text: "Which booking option should we build?", priority: "launch" });
      }
    }
    return { confirmed, outstanding, questions, launch: lines, check: path ? bookingChecks[path] : null };
  }
  if (draft.decision?.approved) {
    const { decision } = draft;
    const option = decision.options[draft.decision.approved.option];
    const launch = ["Launch deadline: " + formatDate(decision.launch, true), "Recorded decision: " + option.title];
    if (option.work.trim()) launch.push("Planned work: " + option.work);
    if (option.dependency.trim()) launch.push("Dependency: " + option.dependency);
    launch.push("Schedule: " + dateImpact(decision.launch, option.expected));
    return { confirmed, outstanding, questions, launch, check: option.check.trim() || "Agree on a check that demonstrates the selected option works." };
  }
  return { confirmed, outstanding, questions, launch: [], check: null };
}

export function openStatus(item: Requirement) {
  return item.status === "confirmed" && !item.reviewed ? "needs review" : item.status;
}

export function deliverables(draft: Draft) {
  return activeItems(draft).filter((item) => item.kind === "deliverable" && item.reviewed
    && item.status === "confirmed" && canConfirm(draft.source, item));
}

export function exportBrief(draft: Draft) {
  const { confirmed, outstanding, questions, launch, check } = briefSections(draft);
  const sections = [
    "# Project brief",
    "## Confirmed\n" + (confirmed.map((item) => "- " + item.text + '\n  Evidence: “' + item.quote + '”').join("\n") || "No reviewed items yet."),
    "## Open items\n" + (outstanding.map((item) => "- " + item.text + " (" + openStatus(item) + ")").join("\n") || "No open items recorded."),
    "## Questions for the client\n" + (questions.map(({ text }) => "- " + text).join("\n") || "No questions recorded."),
    "## Deliverables checklist\n" + (deliverables(draft).map((item) => "- [ ] " + item.text).join("\n") || "No confirmed deliverables yet."),
  ];
  sections.push("## Original client request\n" + draft.source.split(/\r?\n/).map((line) => "> " + line).join("\n"));
  if (launch.length) sections.push("## Launch plan\n" + launch.join("\n"));
  if (draft.reply) sections.push("## Reviewed client reply\n" + draft.reply.source);
  if (draft.decision?.approved) sections.push("## Reviewed client reply\n" + draft.decision.approved.reply);
  if (check) sections.push("## Handoff check (pending)\n" + check);
  return sections.join("\n\n");
}
