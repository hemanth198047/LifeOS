# Resource Discovery Architecture (ALIVE §45-50)

Date: 2026-12-19. Implemented in A9.

## Principles
Discover, don't scrape. Use official APIs and open licences; store links plus metadata and short user notes, **not copies** of third-party content. Every resource carries source, licence, retrieval date and a verification state (unverified / checked / flagged).

## Sources and verified constraints
| Source | Constraint (checked A0) |
|---|---|
| OpenAlex (papers) | Free API key required since 2026-02-13; $1/day budget on free key; data CC0 |
| YouTube Data API | 10,000 units/day default, search costs 100 units, so about 100 searches/day per project; cache and prefer curated channel/playlist lists; embed with the official player only |
| Crossref, Open Library, arXiv, Europe PMC, OpenStax, MIT OCW, Wikipedia/Wikimedia | **Not yet re-verified** (Q). Verify terms and limits when A9 starts |
| PhET, GeoGebra | Link out only (licensing; see OPEN_SOURCE_RESOURCE_REGISTRY.md) |
| User-supplied URLs | Fetched through the existing SSRF guard (`UrlGuard`); metadata only |

## Pipeline
query -> source adapters (parallel, rate-limited, cached) -> normalise -> dedupe -> age/safety filter -> rank (relevance, authority, recency, level fit) -> present with source and "why this" -> user saves to **Library** (collections, tags, notes, links to curriculum nodes and story).

## Quality and safety
- Authority tiers (official/educational/community/unknown); age filter strict for minors; domain allowlist mode for child-safe.
- AI summaries are labelled as AI and never replace the source link; never present an unchecked AI answer as a citation.
- Dead-link check job; broken links flagged, not silently dropped.
- Quota exhaustion degrades gracefully with an honest message and cached results.

## Data
resources, resource_collections, resource_links (to story/curriculum), resource_checks, source_quota_state.
