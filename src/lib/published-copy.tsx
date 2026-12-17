import { createContext, useContext, type ReactNode } from "react";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { readPublishedTranslations } from "@/lib/translations.functions";

export const publishedCopyOptions = queryOptions({
  queryKey: ["published-page-copy"], queryFn: () => readPublishedTranslations(), staleTime: 0, refetchInterval: 30000,
});
type Publications = Awaited<ReturnType<typeof readPublishedTranslations>>;
const PublishedCopyContext = createContext<Publications>([]);
export function PublishedCopyProvider({ children }: { children: ReactNode }) {
  const { data } = useSuspenseQuery(publishedCopyOptions);
  return <PublishedCopyContext.Provider value={data}>{children}</PublishedCopyContext.Provider>;
}
export function usePublishedCopy() { return useContext(PublishedCopyContext); }
