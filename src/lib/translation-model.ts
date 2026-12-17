import { z } from "zod";

export const pageKeys = ["home", "about", "lawyers", "contact", "careers", "faqs", "articles", "gallery", "practice", "book"] as const;
export const languageCodes = ["en", "am", "ti", "om", "so", "aa", "sid", "wal", "ar"] as const;
export type PageKey = (typeof pageKeys)[number];
export type CopyFields = Record<string, string>;
export const selectionSchema = z.object({ page: z.enum(pageKeys), language: z.enum(languageCodes) });
export const saveSchema = selectionSchema.extend({ content: z.record(z.string().min(1).max(12000)), revision: z.number().int().nonnegative() });
export const publishSchema = selectionSchema.extend({ revision: z.number().int().positive() });

export function flattenCopy(value: unknown, prefix = ""): CopyFields {
  if (typeof value === "string") return { [prefix]: value };
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(Object.entries(value).flatMap(([key, child]) => Object.entries(flattenCopy(child, prefix ? `${prefix}.${key}` : key))));
}

export function applyCopy<T>(base: T, fields: CopyFields, prefix = ""): T {
  if (typeof base === "string") return (fields[prefix] ?? base) as T;
  if (Array.isArray(base)) return base.map((child, index) => applyCopy(child, fields, prefix ? `${prefix}.${index}` : String(index))) as T;
  if (base && typeof base === "object") return Object.fromEntries(Object.entries(base).map(([key, child]) => [key, applyCopy(child, fields, prefix ? `${prefix}.${key}` : key)])) as T;
  return base;
}

export function validateCopy(base: CopyFields, content: CopyFields): void {
  const keys = Object.keys(base);
  if (keys.length !== Object.keys(content).length || keys.some((key) => !(key in content))) throw new Error("Translation fields do not match this page.");
  for (const key of keys) {
    const text = content[key];
    if (typeof text !== "string" || !text.trim() || text.length > 12000) throw new Error(`Enter valid text for ${key}.`);
    const placeholders = base[key]?.match(/\{\w+\}/g) ?? [];
    if (placeholders.some((token) => !text.includes(token))) throw new Error(`Keep ${placeholders.join(", ")} in ${key}.`);
  }
}

export function safeFields(value: unknown): CopyFields {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}
