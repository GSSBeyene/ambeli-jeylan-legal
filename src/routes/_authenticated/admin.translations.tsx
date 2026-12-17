import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, useQueryClient, queryOptions } from "@tanstack/react-query";
import { Suspense, useState } from "react";
import { Save, Send, RefreshCw, ExternalLink, Languages } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { LANGUAGES, type LangCode } from "@/lib/i18n";
import { getDefaultPageCopy } from "@/lib/page-copy-defaults";
import { flattenCopy, validateCopy, type PageKey, type CopyFields } from "@/lib/translation-model";
import { readTranslationDraft, saveTranslationDraft, publishTranslation } from "@/lib/translations.functions";
import { publishedCopyOptions } from "@/lib/published-copy";
import { contentMeta } from "@/lib/seo-i18n";

const pages: { key: PageKey; label: string; path: string }[] = [
  { key: "home", label: "Home", path: "/" }, { key: "about", label: "About", path: "/about" },
  { key: "practice", label: "Practice Areas", path: "/practice-areas" }, { key: "lawyers", label: "Lawyers", path: "/lawyers" },
  { key: "contact", label: "Contact", path: "/contact" }, { key: "book", label: "Booking", path: "/book" },
  { key: "faqs", label: "FAQs", path: "/faqs" }, { key: "articles", label: "Articles", path: "/articles" },
  { key: "gallery", label: "Gallery", path: "/gallery" }, { key: "careers", label: "Careers", path: "/careers" },
];
const draftOptions = (page: PageKey, language: LangCode) => queryOptions({
  queryKey: ["translation-draft", page, language], queryFn: () => readTranslationDraft({ data: { page, language } }), staleTime: 0,
});
export const Route = createFileRoute("/_authenticated/admin/translations")({
  head: () => ({ meta: contentMeta("Translations", "Edit, save drafts and publish multilingual page text for Ambeli Jeylan Law Office.") }),
  loader: ({ context }) => context.queryClient.ensureQueryData(draftOptions("home", "en")),
  component: TranslationsPage,
});
function TranslationsPage() {
  const [page, setPage] = useState<PageKey>("home");
  const [language, setLanguage] = useState<LangCode>("en");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  function switchTo(change: () => void) {
    if (dirty && !window.confirm("Discard unsaved changes?")) return;
    setDirty(false); change();
  }
  return <div className="space-y-6 min-w-0">
    <div className="flex items-center gap-3"><Languages className="h-6 w-6 text-accent" /><h2 className="font-serif text-2xl text-navy">Page translations</h2></div>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="space-y-2 text-sm font-medium">Page<select aria-label="Page" disabled={busy} value={page} onChange={(e) => switchTo(() => setPage(e.target.value as PageKey))} className="block w-full rounded-sm border border-input bg-background p-2.5">{pages.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}</select></label>
      <label className="space-y-2 text-sm font-medium">Language<select aria-label="Language" disabled={busy} value={language} onChange={(e) => switchTo(() => setLanguage(e.target.value as LangCode))} className="block w-full rounded-sm border border-input bg-background p-2.5">{LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label} — {l.native}</option>)}</select></label>
    </div>
    <Suspense fallback={<p className="text-muted-foreground">Loading translation…</p>}><Editor key={`${page}-${language}`} page={page} language={language} onDirty={setDirty} onBusy={setBusy} /></Suspense>
  </div>;
}
function Editor({ page, language, onDirty, onBusy }: { page: PageKey; language: LangCode; onDirty: (dirty: boolean) => void; onBusy: (busy: boolean) => void }) {
  const { data } = useSuspenseQuery(draftOptions(page, language));
  const [fields, setFields] = useState<CopyFields>(data.content);
  const [savedFields, setSavedFields] = useState<CopyFields>(data.content);
  const [revision, setRevision] = useState(data.revision);
  const [mode, setMode] = useState<"draft" | "published">("draft");
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState(false);
  const [error, setError] = useState("");
  const client = useQueryClient();
  const save = useServerFn(saveTranslationDraft);
  const publish = useServerFn(publishTranslation);
  const baseline = flattenCopy(getDefaultPageCopy(language)[page]);
  const english = flattenCopy(getDefaultPageCopy("en")[page]);
  const dirty = JSON.stringify(fields) !== JSON.stringify(savedFields);
  const changes = Object.keys(fields).filter((key) => fields[key] !== data.publishedContent[key]).length;
  const dir = language === "ar" ? "rtl" : "ltr";
  const selectedPage = pages.find((p) => p.key === page);
  async function run(action: "save" | "publish" | "reload") {
    setBusy(true); onBusy(true); setError("");
    try {
      if (action === "save") {
        validateCopy(baseline, fields);
        const result = await save({ data: { page, language, content: fields, revision } });
        setRevision(result.revision); setSavedFields({ ...fields }); onDirty(false);
        toast.success("Draft saved. Published text is unchanged.");
      } else if (action === "publish") {
        await publish({ data: { page, language, revision } });
        toast.success("Translation published.");
        await client.invalidateQueries({ queryKey: publishedCopyOptions.queryKey });
      }
      await client.invalidateQueries({ queryKey: draftOptions(page, language).queryKey });
      if (action === "reload") {
        const refreshed = await client.fetchQuery(draftOptions(page, language));
        setFields(refreshed.content); setSavedFields(refreshed.content); setRevision(refreshed.revision); onDirty(false);
      }
    } catch (err) { setError(err instanceof Error ? err.message : "Translation could not be updated."); }
    finally { setBusy(false); onBusy(false); }
  }
  const visible = mode === "draft" ? fields : data.publishedContent;
  return <div className="space-y-5">
    <div className="flex flex-wrap justify-between items-center gap-3 border-y border-border py-4">
      <div className="flex gap-1" role="group" aria-label="Copy version">
        <Button variant={mode === "draft" ? "default" : "outline"} onClick={() => setMode("draft")}>Draft</Button>
        <Button variant={mode === "published" ? "default" : "outline"} onClick={() => setMode("published")}>Published</Button>
      </div>
      <Button variant="outline" asChild><a href={`${selectedPage?.path ?? "/"}?lang=${language}`} target="_blank" rel="noopener noreferrer"><ExternalLink />View page</a></Button>
    </div>
    <div className="text-sm text-muted-foreground flex flex-wrap gap-x-5 gap-y-1" aria-live="polite">
      <span>{dirty ? "Unsaved changes" : revision ? `Saved draft · revision ${revision}` : "Original translation"}</span>
      <span>{changes} changed fields</span>
      <span>{data.publishedAt ? `Published ${new Date(data.publishedAt).toLocaleString()}` : "Original text is live"}</span>
    </div>
    {error && <p role="alert" className="text-sm text-destructive border border-destructive rounded-sm p-3">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <Button disabled={busy || mode !== "draft" || (!dirty && revision > 0)} onClick={() => run("save")}><Save />Save draft</Button>
      <Button disabled={busy || dirty || !revision || (revision === data.publishedRevision)} onClick={() => setConfirmation(true)}><Send />Publish</Button>
      <Button variant="outline" disabled={busy} onClick={() => { if (!dirty || window.confirm("Discard unsaved changes and reload?")) run("reload"); }}><RefreshCw />Reload</Button>
    </div>
    <div className="divide-y divide-border">
      {Object.keys(baseline).map((key) => <div key={key} className="grid gap-3 py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="min-w-0"><label htmlFor={`copy-${key}`} className="block text-sm font-medium break-words">{key.split(".").map((part) => /^\d+$/.test(part) ? String(Number(part) + 1) : part.replace(/([A-Z])/g, " $1")).join(" · ")}</label>{language !== "en" && <p className="mt-2 text-xs text-muted-foreground whitespace-pre-wrap break-words" lang="en">{english[key]}</p>}</div>
        <textarea id={`copy-${key}`} aria-label={key} lang={language} dir={dir} disabled={busy} readOnly={mode === "published"} rows={(visible[key]?.length ?? 0) > 100 ? 4 : 2} maxLength={12000} value={visible[key] ?? ""} onChange={(e) => { const updated = { ...fields, [key]: e.target.value }; setFields(updated); onDirty(JSON.stringify(updated) !== JSON.stringify(savedFields)); }} className="w-full min-w-0 rounded-sm border border-input bg-background p-3 text-sm leading-relaxed focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring read-only:bg-secondary/30" />
      </div>)}
    </div>
    <AlertDialog open={confirmation} onOpenChange={setConfirmation}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Publish this translation?</AlertDialogTitle><AlertDialogDescription>{selectedPage?.label} · {LANGUAGES.find((l) => l.code === language)?.label}. The saved draft will replace the live page text for this language.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => run("publish")}>Publish translation</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}
