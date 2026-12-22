<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep translation drafts in an admin-only table and publications in a separate public-read table so unpublished copy never reaches visitors.
- Use server functions with authenticated RLS for translation editing and revision-checked SQL functions for saves and publishing to avoid concurrent edits overwriting one another.
- Keep built-in page-copy dictionaries as browser-safe defaults; load only published overrides through the root query provider so every public page uses the same language-scoped copy.
- AI translation reviews use the AI Gateway SDK inside an admin-verified server function; validate exact field keys and bind advisory results to the reviewed draft snapshot so stale flags never imply approval.
