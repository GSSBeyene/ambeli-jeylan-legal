import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { getDefaultPageCopy } from "@/lib/page-copy-defaults";
import { flattenCopy, safeFields, selectionSchema, saveSchema, publishSchema, validateCopy } from "@/lib/translation-model";
import { reviewInputSchema, checkReviewFields, reviewSnapshot } from "@/lib/translation-review";

export const reviewTranslationDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator(reviewInputSchema)
  .handler(async ({ data, context }) => {
    const { data: admin, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (roleError || !admin) throw new Error("Admin access required.");
    const defaults = flattenCopy(getDefaultPageCopy("en")[data.page]);
    checkReviewFields(defaults, data.content);
    const { data: published, error } = await context.supabase.from("page_translation_publications")
      .select("content").eq("page_key", data.page).eq("language", "en").maybeSingle();
    if (error) throw new Error("English reference could not be loaded. Your draft is unchanged.");
    const reference = { ...defaults };
    const overrides = safeFields(published?.content);
    for (const key of Object.keys(reference)) if (typeof overrides[key] === "string") reference[key] = overrides[key];
    const { runTranslationReview } = await import("@/lib/translation-review.server");
    const review = await runTranslationReview(data.page, data.language, reference, data.content);
    return { ...review, checkedAt: new Date().toISOString(), snapshot: reviewSnapshot(data.content) };
  });

export const readPublishedTranslations = createServerFn({ method: "GET" }).handler(async () => {
  const url = process.env['SUPABASE_URL'];
  const key = process.env['SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !key) throw new Error("Page translations are unavailable.");
  const client = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
      headers.set("apikey", key);
      return fetch(input, { ...init, headers });
    } },
  });
  const { data, error } = await client.from("page_translation_publications").select("page_key, language, content").order("page_key").order("language").limit(90);
  if (error) throw new Error("Page translations could not be loaded.");
  return (data ?? []).map((row) => ({ page: row.page_key, language: row.language, content: safeFields(row.content) }));
});

export const readTranslationDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator(selectionSchema)
  .handler(async ({ data, context }) => {
    const { data: admin, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (roleError || !admin) throw new Error("Admin access required.");
    const [draft, published] = await Promise.all([
      context.supabase.from("page_translation_drafts").select("content, revision, updated_at").eq("page_key", data.page).eq("language", data.language).maybeSingle(),
      context.supabase.from("page_translation_publications").select("content, revision, published_at").eq("page_key", data.page).eq("language", data.language).maybeSingle(),
    ]);
    if (draft.error || published.error) throw new Error("Translation could not be loaded.");
    return {
      content: draft.data ? safeFields(draft.data.content) : flattenCopy(getDefaultPageCopy(data.language)[data.page]),
      revision: draft.data?.revision ?? 0,
      updatedAt: draft.data?.updated_at ?? null,
      publishedContent: published.data ? safeFields(published.data.content) : flattenCopy(getDefaultPageCopy(data.language)[data.page]),
      publishedRevision: published.data?.revision ?? 0,
      publishedAt: published.data?.published_at ?? null,
    };
  });

export const saveTranslationDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator(saveSchema)
  .handler(async ({ data, context }) => {
    validateCopy(flattenCopy(getDefaultPageCopy(data.language)[data.page]), data.content);
    const { data: revision, error } = await context.supabase.rpc("save_page_translation", {
      _page_key: data.page, _language: data.language, _content: data.content, _expected_revision: data.revision,
    });
    if (error) throw new Error(error.message.includes("Reload") ? "Another admin changed this translation. Reload before saving." : "Draft could not be saved. Check your admin access.");
    return { revision };
  });

export const publishTranslation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator(publishSchema)
  .handler(async ({ data, context }) => {
    const { data: draft, error: readError } = await context.supabase.from("page_translation_drafts").select("content").eq("page_key", data.page).eq("language", data.language).maybeSingle();
    if (readError || !draft) throw new Error("Save a draft before publishing.");
    validateCopy(flattenCopy(getDefaultPageCopy(data.language)[data.page]), safeFields(draft.content));
    const { error } = await context.supabase.rpc("publish_page_translation", { _page_key: data.page, _language: data.language, _expected_revision: data.revision });
    if (error) throw new Error(error.message.includes("Reload") ? "Another admin changed this translation. Reload before publishing." : "Translation could not be published. Check your admin access.");
    return { published: true };
  });
