import { z } from "zod";
import { selectionSchema, type CopyFields } from "@/lib/translation-model";

export const reviewInputSchema = selectionSchema.extend({
  content: z.record(z.string().max(12000)),
}).superRefine(({ content }, ctx) => {
  if (Object.keys(content).length > 250 || JSON.stringify(content).length > 60000) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Review one page at a time, with at most 60,000 characters." });
  }
});
export const reviewIssueSchema = z.object({
  field: z.string().min(1).max(120),
  kind: z.enum(["incomplete", "inconsistent"]),
  reason: z.string().trim().min(1).max(240),
});
export const reviewOutputSchema = z.object({ issues: z.array(reviewIssueSchema).max(100) });
export type ReviewIssue = z.infer<typeof reviewIssueSchema>;
export type TranslationReview = { issues: ReviewIssue[]; warning: string | null; checkedAt: string; snapshot: string };

export function reviewSnapshot(content: CopyFields): string {
  return JSON.stringify(Object.entries(content).sort(([a], [b]) => a.localeCompare(b)));
}
export function checkReviewFields(base: CopyFields, content: CopyFields) {
  if (Object.keys(content).some((key) => !Object.hasOwn(base, key))) throw new Error("Translation fields do not match this page.");
}
export function incompleteIssues(base: CopyFields, content: CopyFields): ReviewIssue[] {
  return Object.entries(base).flatMap(([field, source]): ReviewIssue[] => {
    const text = content[field] ?? "";
    if (!text.trim()) return [{ field, kind: "incomplete", reason: "This field is empty. Add the missing translation." }];
    const missing = (source.match(/\{\w+\}/g) ?? []).filter((token) => !text.includes(token));
    return missing.length ? [{ field, kind: "incomplete", reason: `Keep the required placeholder ${missing.join(", ")}.` }] : [];
  });
}
export function mergeReviewIssues(base: CopyFields, local: ReviewIssue[], generated: unknown): ReviewIssue[] {
  const parsed = reviewOutputSchema.parse(generated);
  const result = [...local];
  for (const issue of parsed.issues) {
    if (!Object.hasOwn(base, issue.field)) throw new Error("AI review returned an unknown field.");
    if (!result.some((existing) => existing.field === issue.field && existing.kind === issue.kind)) result.push(issue);
  }
  return result;
}
export function reviewErrorMessage(code: string): string {
  if (code === "payment_required") return "AI review needs more workspace credits. Ask the workspace owner to add credits.";
  if (code === "rate_limited") return "AI review is busy. Wait a little before requesting another review.";
  if (code === "permission_denied") return "AI review is blocked by workspace permissions. Ask a workspace admin to check AI access.";
  if (["network_error", "timeout", "operation_failed", "unknown"].includes(code)) return "The AI review outcome could not be confirmed. Check AI request activity before requesting another review.";
  return "AI review could not finish. Your draft is unchanged.";
}
