import { describe, expect, test } from "bun:test";
import { applyCopy, flattenCopy, validateCopy, pageKeys, languageCodes } from "../src/lib/translation-model";
import { getDefaultPageCopy } from "../src/lib/page-copy-defaults";

describe("page-copy editing", () => {
  test("all nine languages have valid editable page fields", () => {
    expect(languageCodes.length).toBe(9);
    for (const language of languageCodes) for (const page of pageKeys) {
      const defaults = getDefaultPageCopy(language)[page];
      const fields = flattenCopy(defaults);
      expect(Object.keys(fields).length).toBeGreaterThan(0);
      expect(() => validateCopy(fields, fields)).not.toThrow();
      expect(applyCopy(defaults, fields)).toEqual(defaults);
    }
  });
  test("published changes preserve nested lists and leave built-in text unchanged", () => {
    const original = { title: "Original", items: [{ q: "Question", a: "Answer" }] };
    const changed = applyCopy(original, { title: "New", "items.0.a": "Updated answer" });
    expect(changed).toEqual({ title: "New", items: [{ q: "Question", a: "Updated answer" }] });
    expect(original.items[0]?.a).toBe("Answer");
  });
  test("publishing cannot accept missing page fields", () => {
    expect(() => validateCopy({ title: "Title", sub: "Subtitle" }, { title: "New" })).toThrow();
  });
  test("publishing cannot accept unknown fields", () => {
    expect(() => validateCopy({ title: "Title" }, { title: "New", other: "Unknown" })).toThrow();
  });
  test("blank text cannot be saved", () => {
    expect(() => validateCopy({ title: "Title" }, { title: "   " })).toThrow();
  });
  test("lawyer name placeholders must be kept", () => {
    expect(() => validateCopy({ bookWith: "Book with {name}" }, { bookWith: "Book now" })).toThrow();
    expect(() => validateCopy({ bookWith: "Book with {name}" }, { bookWith: "Meet {name}" })).not.toThrow();
  });
});
