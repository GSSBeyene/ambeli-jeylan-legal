CREATE TABLE public.page_translation_drafts (
 page_key text NOT NULL CHECK (page_key IN ('home','about','lawyers','contact','careers','faqs','articles','gallery','practice','book')),
 language text NOT NULL CHECK (language IN ('en','am','ti','om','so','aa','sid','wal','ar')),
 content jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(content) = 'object'),
 revision integer NOT NULL DEFAULT 1,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (page_key, language)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.page_translation_drafts TO authenticated;
GRANT ALL ON public.page_translation_drafts TO service_role;
ALTER TABLE public.page_translation_drafts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage translation drafts" ON public.page_translation_drafts FOR ALL TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE TABLE public.page_translation_publications (
 page_key text NOT NULL CHECK (page_key IN ('home','about','lawyers','contact','careers','faqs','articles','gallery','practice','book')),
 language text NOT NULL CHECK (language IN ('en','am','ti','om','so','aa','sid','wal','ar')),
 content jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(content) = 'object'),
 revision integer NOT NULL,
 published_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (page_key, language)
);
GRANT SELECT ON public.page_translation_publications TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.page_translation_publications TO authenticated;
GRANT ALL ON public.page_translation_publications TO service_role;
ALTER TABLE public.page_translation_publications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Visitors read published translations" ON public.page_translation_publications FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admins insert published translations" ON public.page_translation_publications FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins update published translations" ON public.page_translation_publications FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins remove published translations" ON public.page_translation_publications FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE FUNCTION public.save_page_translation(_page_key text, _language text, _content jsonb, _expected_revision integer) RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE current_revision integer;
BEGIN
 IF NOT public.has_role((select auth.uid()), 'admin') THEN RAISE EXCEPTION 'Admin access required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(_page_key || ':' || _language));
 SELECT revision INTO current_revision FROM public.page_translation_drafts WHERE page_key = _page_key AND language = _language;
 IF coalesce(current_revision, 0) <> _expected_revision THEN RAISE EXCEPTION 'Translation changed. Reload before saving.'; END IF;
 INSERT INTO public.page_translation_drafts(page_key, language, content, revision) VALUES (_page_key, _language, _content, _expected_revision + 1) ON CONFLICT (page_key, language) DO UPDATE SET content = excluded.content, revision = excluded.revision, updated_at = now();
 RETURN _expected_revision + 1;
END $$;
REVOKE EXECUTE ON FUNCTION public.save_page_translation(text,text,jsonb,integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_page_translation(text,text,jsonb,integer) TO authenticated, service_role;
CREATE FUNCTION public.publish_page_translation(_page_key text, _language text, _expected_revision integer) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE draft public.page_translation_drafts;
BEGIN
 IF NOT public.has_role((select auth.uid()), 'admin') THEN RAISE EXCEPTION 'Admin access required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(_page_key || ':' || _language));
 SELECT * INTO draft FROM public.page_translation_drafts WHERE page_key = _page_key AND language = _language;
 IF draft.revision IS NULL OR draft.revision <> _expected_revision THEN RAISE EXCEPTION 'Translation changed. Reload before publishing.'; END IF;
 INSERT INTO public.page_translation_publications(page_key, language, content, revision) VALUES (draft.page_key, draft.language, draft.content, draft.revision) ON CONFLICT (page_key, language) DO UPDATE SET content = excluded.content, revision = excluded.revision, published_at = now();
END $$;
REVOKE EXECUTE ON FUNCTION public.publish_page_translation(text,text,integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.publish_page_translation(text,text,integer) TO authenticated, service_role;