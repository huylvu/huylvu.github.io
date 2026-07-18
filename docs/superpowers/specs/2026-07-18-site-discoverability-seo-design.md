# Site Discoverability and SEO Design

## Purpose

Make `https://huylvu.github.io/` the single authoritative public website for Huy Le Vu and improve its discoverability in Google, Bing, ChatGPT Search, and other crawler-based discovery systems.

The work should preserve the site's current visual identity. This is a technical SEO, entity-clarity, and crawlable-content improvement, not a redesign.

## Success Criteria

- Every public page intended for discovery has one stable canonical URL on `huylvu.github.io`.
- The homepage clearly identifies Huy Le Vu in visible HTML and machine-readable `ProfilePage`/`Person` data.
- Research titles, coauthors, publication details, and abstracts are present in the initial HTML response.
- Each blog post has a crawlable, static URL with page-specific metadata and visible HTML content.
- The sitemap contains all important indexable pages and excludes error pages, duplicate variants, private utilities, and local artifacts.
- Googlebot, Bingbot, and OAI-SearchBot can fetch the public site successfully.
- Existing navigation, dark mode, research toggles, and blog reading behavior continue to work.

## Canonical Domain

The only canonical domain is:

`https://huylvu.github.io/`

The implementation must not emit links, canonical tags, structured data, sitemap entries, or metadata that reference the expired `huylevu.com` domain. Because that domain is no longer controlled by Huy, the site cannot redirect it. External profiles that still link to it must be updated separately.

## Scope

### Homepage

- Add a visible `h1` containing the name Huy Le Vu without changing the established layout.
- Rewrite the short biography for accuracy, grammar, and current positioning.
- Add a self-referential canonical URL and complete Open Graph metadata.
- Add JSON-LD using `ProfilePage` with a `Person` as `mainEntity`.
- Include only verified external identifiers in `sameAs`; do not invent ORCID, Scholar, LinkedIn, or other profile URLs.
- Link prominently to the research and blog sections using canonical paths.

### Research Page

- Preserve `research/research.json` as the practical content source if possible.
- Generate or maintain the complete research list in static HTML so crawlers receive the substantive content without executing JavaScript.
- Keep JavaScript only for optional interactions such as expanding abstracts.
- Give the page a unique title, description, canonical URL, `h1`, and relevant profile/publication structured data.
- Keep publication claims descriptive. Do not add citation counts, causal descriptions, or credentials not present in the source data.

### Blog

- Replace query-only discovery URLs such as `/blog/post.html?slug=...` with one static HTML page per post under `/blog/posts/<slug>/`.
- Each post page must contain its title, date, article body, canonical URL, description, and `Article` or `BlogPosting` JSON-LD in the initial HTML.
- The blog index must link directly to the static post URLs.
- Existing Markdown files remain the editable content source. A small build helper may generate the static post pages, but generated pages must be committed because GitHub Pages serves the repository directly.
- The legacy query-based reader may remain temporarily for compatibility, but it must canonicalize or redirect users to the static URL when the slug is valid.

### Sitemap and Robots

- Rebuild `sitemap.xml` from a reviewed allowlist of public, indexable pages.
- Include the homepage, research page, blog index, static blog posts, and selected public projects that have meaningful standalone content.
- Use consistent trailing-slash URLs matching GitHub Pages behavior.
- Exclude 404 pages, search/result states, duplicate files, experimental pages, private bookmark surfaces, and pages marked `noindex`.
- Keep the general crawler allow rule and explicitly allow `OAI-SearchBot` for clarity.
- Keep the sitemap declaration in `robots.txt`.

### External Entity Signals

The code change can improve on-site identity but cannot repair external backlinks. The handoff must therefore include a checklist to update:

- RePEc author homepage from `huylevu.com` to `https://huylvu.github.io/`.
- DEPOCEN profile or publication pages where an author homepage can be supplied.
- Google Scholar, ORCID, LinkedIn, GitHub profile, and other researcher profiles only where Huy owns an existing account.

All profiles should use the same spelling, affiliation, research description, and website URL where the platform permits it.

## Content and Identity Constraints

- Use `Huy Le Vu` as the primary English display name.
- Vietnamese or alternate name forms may be included only after they are confirmed from an existing public profile or by Huy.
- Do not add unverified degrees, application status, positions, publications, awards, identifiers, or social accounts.
- Do not describe the site as highly ranked or promise a ranking outcome.
- Do not add `llms.txt` as a substitute for crawlable HTML, sitemap coverage, or structured data.

## Implementation Boundaries

- Preserve the existing static GitHub Pages architecture and visual styling.
- Avoid a framework migration or unrelated refactor.
- Keep changes surgical: shared metadata may use a small generator only where it reduces duplication and is easy to rerun.
- Do not alter unrelated apps under `other/` unless they are selected for sitemap inclusion and need minimal metadata corrections.
- Do not stage or publish existing untracked work that is outside this SEO change.

## Verification

Before handoff:

1. Validate all changed HTML for one title, one canonical URL, a useful description, and a clear `h1` where appropriate.
2. Parse every JSON-LD block as valid JSON and confirm that referenced URLs resolve to the canonical domain.
3. Confirm that important research and blog text appears in the raw HTML response without JavaScript.
4. Check every sitemap URL for a successful public response after deployment.
5. Confirm that `robots.txt` is reachable and does not block Googlebot, Bingbot, or OAI-SearchBot.
6. Check internal links and ensure legacy blog links still lead to the intended post.
7. Compare desktop and mobile rendering of the homepage, research page, blog index, and one blog post.
8. Verify the deployed artifact rather than treating local file checks as sufficient.

## Deployment and Indexing Handoff

Implementation is complete only when the intended changes are committed and, if Huy authorizes publishing, pushed to the GitHub Pages source branch and verified on the public URL.

After deployment, Huy should verify the `https://huylvu.github.io/` property in Google Search Console, submit `/sitemap.xml`, inspect the homepage and research page, and request indexing for the small set of highest-priority URLs. Indexing and ranking remain search-engine decisions and may take days or weeks.
