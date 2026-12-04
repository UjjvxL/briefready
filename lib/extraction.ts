import { z } from "zod";
import { hasEvidence, questionPriorities, requirementKinds, statuses } from "./domain.ts";
import type { Requirement } from "./domain.ts";

export const extractInput = z.object({
  source: z.string().max(12000).refine((source) => source.trim().length > 0),
});

export const candidateBrief = z.object({
  items: z.array(z.object({
    text: z.string(),
    status: z.enum(statuses),
    kind: z.enum(requirementKinds),
    quote: z.string().nullable(),
    question: z.string().nullable(),
    priority: z.enum(questionPriorities),
  })),
});

export function reviewCandidates(source: string, result: z.infer<typeof candidateBrief>): Requirement[] {
  return result.items.filter((item) => item.text.trim()).slice(0, 12).map((item, index) => {
    const quote = hasEvidence(source, item.quote) ? item.quote : null;
    return {
      ...item,
      id: "candidate-" + (index + 1),
      quote,
      status: item.status === "confirmed" && !quote ? "unclear" : item.status,
      reviewed: false,
    };
  });
}
