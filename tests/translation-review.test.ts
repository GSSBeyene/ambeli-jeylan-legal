import { describe, expect, test } from "bun:test";
import { checkReviewFields, incompleteIssues, mergeReviewIssues, reviewInputSchema, reviewSnapshot, reviewErrorMessage } from "../src/lib/translation-review";

describe("translation review safeguards", () => {
  test("incomplete drafts can be reviewed without saving", () => {
    expect(reviewInputSchema.parse({ page: "gallery", language: "am", content: { title: "" } }).content.title).toBe("");
    expect(incompleteIssues({ title: "Gallery", eyebrow: "Gallery" }, { title: "" }).map((issue) => issue.field)).toEqual(["title", "eyebrow"]);
  });
  test("missing placeholders get short incomplete reasons", () => {
    expect(incompleteIssues({ bookWith: "Book with {name}" }, { bookWith: "Book now" })).toEqual([{ field: "bookWith", kind: "incomplete", reason: "Keep the required placeholder {name}." }]);
  });
  test("valid names and placeholders do not cause automatic flags", () => {
    expect(incompleteIssues({ title: "Gallery", bookWith: "Book with {name}" }, { title: "ማዕከለ ስዕላት", bookWith: "Meet {name}" })).toEqual([]);
  });
  test("AI cannot reference fields that do not belong to this page", () => {
    expect(() => mergeReviewIssues({ title: "Gallery" }, [], { issues: [{ field: "unknown", kind: "inconsistent", reason: "Wrong" }] })).toThrow();
    expect(() => checkReviewFields({ title: "Gallery" }, { unknown: "Draft" })).toThrow();
  });
  test("reasons must be short and have valid categories", () => {
    expect(() => mergeReviewIssues({ title: "Gallery" }, [], { issues: [{ field: "title", kind: "inconsistent", reason: "x".repeat(241) }] })).toThrow();
    expect(() => mergeReviewIssues({ title: "Gallery" }, [], { issues: [{ field: "title", kind: "approved", reason: "Fine" }] })).toThrow();
  });
  test("duplicate AI flags do not obscure basic incomplete flags", () => {
    const base = { title: "Gallery" }; const local = incompleteIssues(base, { title: "" });
    expect(mergeReviewIssues(base, local, { issues: [{ field: "title", kind: "incomplete", reason: "Empty" }] })).toEqual(local);
  });
  test("editing invalidates the snapshot but field order does not", () => {
    expect(reviewSnapshot({ title: "A", sub: "B" })).toBe(reviewSnapshot({ sub: "B", title: "A" }));
    expect(reviewSnapshot({ title: "A" })).not.toBe(reviewSnapshot({ title: "B" }));
  });
  test("oversized review payloads are rejected", () => {
    expect(() => reviewInputSchema.parse({ page: "about", language: "en", content: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [String(i), "x".repeat(10000)])) })).toThrow();
  });
  test("unknown outcomes request checking activity rather than automatic replay", () => {
    expect(reviewErrorMessage("network_error")).toContain("Check AI request activity");
  });
});
