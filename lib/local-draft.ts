import type { Requirement, RequirementKind } from "./domain.ts";

const explicit = /^(?:please\s+)?(?:build|create|design|deliver|add|remove|keep|include|use|publish|redesign|do not|don't|no)\b|\b(?:we|i|the client)\s+(?:need|want|require)\b|\bmust\b/i;
const tentative = /\b(?:maybe|might|could|perhaps|hopefully|probably|consider|ideally|if possible|if we can|would be nice|not sure)\b|\?\s*$/i;
const vague = /\b(?:asap|soon|modern|simple|intuitive|seamless|easy to use|professional|flexible|robust|quickly|around|something like)\b/i;
const dateTerms = /\b(?:launch|deadline|go live|due|asap|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\bby\s+\d/i;
const exclusions = /^(?:no|do not|don't|exclude|without)\b|\b(?:out of scope|not needed|no need)\b/i;
const alternate = /\beither\b|\bor\b/i;
const statedDate = /\b\d{4}-\d{2}-\d{2}\b|\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}\b|\b\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i;
const relativeDate = /\b(?:today|tomorrow|this week|next week|next month|next quarter|end of (?:the )?(?:week|month)|asap|soon|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;

function chunks(source: string) {
  const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });
  return source.split(/\r?\n/).flatMap((line) => {
    const content = line.trim().replace(/^(?:[-*•]\s+|\d+[.)]\s+)/u, "");
    return Array.from(segmenter.segment(content), ({ segment }) => segment.trim());
  }).filter((line) => /[\p{L}\p{N}]/u.test(line));
}

function assess(line: string, index: number): Requirement {
  const timing = dateTerms.test(line) || statedDate.test(line) || relativeDate.test(line);
  const isExclusion = exclusions.test(line);
  const isConstraint = isExclusion || timing || /\b(?:budget|cost|only|limit)\b/i.test(line);
  const unsettled = tentative.test(line) || vague.test(line) || alternate.test(line)
    || (timing && relativeDate.test(line) && !statedDate.test(line));
  const affirmative = explicit.test(line) && !unsettled;
  const kind: RequirementKind = isConstraint ? "constraint" : affirmative ? "deliverable" : "decision";
  let question = null;
  if (!affirmative) {
    if (timing) question = "What calendar date should we use, and what must be ready by then?";
    else if (tentative.test(line)) question = "Can you confirm whether this should be part of the first delivery?";
    else if (alternate.test(line)) question = "Which option should we plan to deliver?";
    else if (vague.test(line)) question = "What would an example of the result you want look like?";
  }
  return {
    id: "local-" + (index + 1),
    text: line,
    status: affirmative ? "confirmed" : "unclear",
    kind,
    quote: line,
    question,
    priority: timing ? "launch" : "scope",
    reviewed: false,
  };
}

export function draftLocally(source: string): Requirement[] {
  if (!source.trim()) return [];
  const lines = [...new Set(chunks(source))];
  const items = lines.slice(0, 24).map(assess);
  if (lines.length > 24) {
    items.push({
      id: "local-more",
      text: "There are additional passages in the original request to review.",
      status: "missing", kind: "decision", quote: null, question: null, reviewed: false,
    });
  }
  if (!lines.some((line) => dateTerms.test(line) || statedDate.test(line) || relativeDate.test(line))) {
    items.push({
      id: "local-deadline", text: "Delivery deadline", status: "missing", kind: "decision",
      quote: null, question: "When do you need the first version delivered?", priority: "launch", reviewed: false,
    });
  }
  if (!items.some((item) => item.kind === "deliverable")) {
    items.push({
      id: "local-scope", text: "What the first version should deliver", status: "missing", kind: "decision",
      quote: null, question: "What is the one thing the first version must let a user do?", priority: "scope", reviewed: false,
    });
  }
  return items;
}
