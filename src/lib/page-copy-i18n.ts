import { useI18n } from "@/lib/i18n";
import { getDefaultPageCopy, type PageCopy } from "@/lib/page-copy-defaults";
import { usePublishedCopy } from "@/lib/published-copy";
import { applyCopy, pageKeys } from "@/lib/translation-model";
export type { PageCopy } from "@/lib/page-copy-defaults";

export function usePageCopy(): PageCopy {
  const { lang } = useI18n();
  const published = usePublishedCopy();
  const copy = { ...getDefaultPageCopy(lang) };
  for (const page of pageKeys) {
    const row = published.find((item) => item.language === lang && item.page === page);
    if (row) Object.assign(copy, { [page]: applyCopy(copy[page], row.content) });
  }
  return copy;
}
