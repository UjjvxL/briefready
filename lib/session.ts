import { z } from "zod";
import { questionPriorities, requirementKinds, statuses } from "./domain.ts";

const path = z.enum(["external", "onsite"]);
const option = z.object({
  title: z.string(), work: z.string(), dependency: z.string(), expected: z.string(), check: z.string(),
});
const draft = z.object({
  source: z.string(),
  items: z.array(z.object({
    id: z.string(),
    text: z.string(),
    status: z.enum(statuses),
    quote: z.string().nullable(),
    question: z.string().nullable(),
    reviewed: z.boolean(),
    priority: z.enum(questionPriorities).optional(),
    kind: z.enum(requirementKinds).optional(),
    bookingTopic: z.enum(["choice", "approved-link"]).optional(),
  })),
  booking: z.object({
    launch: z.string(),
    linkExpected: z.string(),
    onsiteExpected: z.string(),
    path: path.nullable(),
  }).nullable(),
  reply: z.object({
    source: z.string(),
    linkExpected: z.string(),
    path,
  }).nullable(),
  decision: z.object({
    question: z.string(),
    launch: z.string(),
    options: z.tuple([option, option]),
    approved: z.object({ option: z.union([z.literal(0), z.literal(1)]), reply: z.string() }).nullable(),
  }).optional(),
});

const workspace = z.object({
  source: z.string(),
  draft: draft.nullable(),
  stage: z.number().int().min(0).max(2),
  preview: path,
});

export function restoreWorkspace(value: string) {
  const stored: unknown = JSON.parse(value);
  const current = workspace.safeParse(stored);
  if (current.success) return current.data;
  const previous = draft.safeParse(stored);
  if (!previous.success) return null;
  return {
    source: previous.data.source,
    draft: previous.data,
    stage: 0,
    preview: previous.data.booking?.path ?? "external" as const,
  };
}

/** A draft handed over from elsewhere in the app, such as the landing page's demo, checked before use. */
export function parseDraft(value: unknown) {
  const result = draft.safeParse(value);
  return result.success ? result.data : null;
}
