# ERP4US workspace design guide

This is the UI repository's reference for [the integrated Workspace](https://github.com/erp4us-org/erp4us/issues/191). Start with the actor's decision: lead with the business reference and answer, show the evidence and its scope, then offer the next permitted action. Keep classic routes and manual operation available without AI. A question, filter, or link never executes a business write.

## Page patterns

These original SVGs are implementation references for hierarchy and behavior; dimensions and sample text are illustrative.

| Pattern | Use and adaptation |
| --- | --- |
| [List](page-patterns/list.svg) | Put the primary search, applied criteria and results together. Preserve native table headers and useful column widths. When necessary, use a named, keyboard-scrollable region and show a scroll cue. Keep the owner cursor and sort semantics. |
| [Object detail](page-patterns/object-detail.svg) | Use a readable name and reference before technical provenance. Show the facts needed for the decision first. Group related evidence, keep exact IDs available and provide scoped, bookmarkable reads. |
| [Process and task](page-patterns/process.svg) | Use compact horizontal navigation between related destinations or vertical navigation alongside work. Keep the current location, parent link and recorded progress distinct. Use links for destinations; timing, completion, blocks and allowed transitions come from their owner. |
| [Overview](page-patterns/overview.svg) | Surface the decisions and exceptions for the current scope. Link each summary to its evidence; an unavailable count is never zero. Stack summaries by decision priority on narrow screens. |
| [Hierarchy explorer](page-patterns/explorer.svg) | Start with nested lists and native disclosure for independently browsable branches. Show the selected object's path and evidence. Avoid a custom tree widget unless its full keyboard model is needed. Stack or reveal the hierarchy and detail on narrow screens. |
| [Assistant panel](page-patterns/assistant-panel.svg) | Extend the one global prompt. Keep scope explicit, evidence linked, uncertainty visible and manual actions available. Expansion, restore and eventual analysis view use the same authorized context. Provide Escape, focus return and cancellation. A suggestion must show its source and require explicit owner-authorized approval before execution. |

### NovaMotion design references

These editable, original SVGs illustrate the [maintainer-approved direction](https://github.com/erp4us-org/erp4us-ui/issues/248#issuecomment-7652580665). They use synthetic business examples and a generic account label. They are concepts; running-app evidence is recorded separately.

- [Process workspace](references/process-workspace.svg): show connected business destinations and the parent/subprocess path above the work. Use a separate vertical task list with text and icons for owner-backed completed, current, optional and blocked steps.
- [Prompt states](references/prompt-states.svg), [compact search](references/search-01-collapsed.svg), [transient suggestions](references/search-02-suggestions.svg) and [expanded assistant](references/search-03-assistant-expanded.svg): start with one compact input, reveal suggestions on interaction and keep classic search independent of AI. Collapse and restore use the same verified scope and its current conversation. Scope changes clear old evidence; persisted history and the richer analysis view need their own contracts.
- [User and tenant controls](references/user-menu-01-tenant-switcher.svg): keep the active scope and user readable where the session supplies names. Use one set of account controls with only the actions available to the signed-in user.

## Shared building blocks

- Use the palette, focus, density and spacing variables in [`public/brand/tokens.css`](../../public/brand/tokens.css). `--shell-block` and `--shell-inline` set chrome spacing, `--section-gap` groups related controls, and `--table-cell-block` follows the density preference. Use Inter for interface text and monospace for exact technical references. Use semantic roles for accents, borders and feedback in both themes; status always needs a readable label.
- Use `PageHeading`, `Section`, `ListPanel`, `Feedback`, `StatusLabel` and `TableScroll` before creating feature-specific chrome. Keep filters in `.filter-bar` within their owning form and use native controls. `BusinessReferenceChoices` renders explicit choices by code and name; the caller queries the owner, checks scope and decides what selection means. Use the `entity-details` description list for labeled record facts.
- Keep the compact shell's verified scope and account controls in the shared header and give the global prompt its own visual entry. The footer keeps owner-backed health visible without covering page content. Separate unknown, stale, unavailable, denied and empty. Never derive progress or identity from route text.
- Preserve visible keyboard focus, a logical tab order and translated names for collapsed controls. Pair button labels with decorative Lucide icons. Check English and German, light and dark, desktop and narrow viewport; check dense content at zoom. Target WCAG 2.2 AA.

## First references

Article catalog and detail use the scoped Master Data reads; Sales uses the saved owner directory and partner picker. Keep captured customer names in order snapshots distinct from today's partner catalog. The Sales order detail uses `ProcessNavigator` with typed existing destinations and a current location. It shows recorded draft/confirmed status separately. The navigator can lay the same destinations out vertically; graphs, subprocess definitions and runtime task progress remain under [central #512](https://github.com/erp4us-org/erp4us/issues/512). `ContextPanel` supplies the assistant heading and close affordance to the existing global prompt. It preserves the existing cancellation, focus return and scope reset. Resizing, maximized analysis and persisted conversation remain under [central #191](https://github.com/erp4us-org/erp4us/issues/191).

### Owner facts and compatibility

| Fact | Current reference and limits |
| --- | --- |
| Company, organization and actor | Use only the selected grant and optional labels from verified `/v1/session`. The header already consumes owner display names where supplied. The frozen compatibility pin does not guarantee a readable actor name, and verified company/organization labels are still outstanding under [central #191](https://github.com/erp4us-org/erp4us/issues/191). Existing identifier and synthetic-scope fallbacks remain in place. |
| Lifecycle, standard, preferred part | Expand **Article management and image** to read and, where granted, review changes against the [Master Data revision from #539](https://github.com/erp4us-org/erp4us/blob/08811e72c56f73c3037f2bd8bd8cb2f7cf596532/contracts/openapi/master-data-v1.yaml#L1015-L1131). New-document guidance is advisory; policy enforcement belongs to the owner creating the document. An older pin reports the read as unavailable. |
| Primary image and gallery | With the image read grant, the gallery opens on the recorded primary image and uses its private same-origin thumbnail. Older images can use the original up to the preview's 5 MiB bound. Distinguish storage unavailable, no image, denied and failed content. Closing the disclosure or switching scope clears the preview. Gallery changes require the separate write grant and review. |
| Combined catalog and replacements | The [PIM catalog contract](https://github.com/erp4us-org/erp4us/blob/08811e72c56f73c3037f2bd8bd8cb2f7cf596532/contracts/openapi/master-data-v1.yaml#L1132-L1234) supplies the page cursor and scoped replacement evidence. Reuse the classic list, exact Article links and existing typed class filter form. Keep media and replacement editing in the detail disclosure so the existing record and classification remain the entry point. Stock, prices and other owner sections require their own authorized contracts. |

Use [the UI audit](../ui-audit-31.md) for baseline comparisons. For a material visual change, start the real app via [the mock-first sandbox](../../README.md#mock-first-ui-development). Attempt the task as a first-time ERP user, then compare before/after screenshots with the approved SVGs as a designer. Link actual screenshots with source SHA, route, viewport, locale and fixture/live setup; identify discoverability, terminology and recovery friction and any remaining deviations. Check keyboard, focus, loading, empty and error recovery with existing tooling. Fixture evidence proves presentation and interaction, not owner authorization or deployed behavior.

## Sources

Use [SAP Fiori](https://www.sap.com/design-system/fiori-design-web/v1-154/discover/sap-products/sap-s4hana-only/best-practices-for-designing-sap-fiori-apps) for enterprise page patterns, [Fluent 2](https://fluent2.microsoft.design/layout) for layout, [Carbon](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines) for table guidance, [Nielsen's heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) for feedback and recovery, [WCAG 2.2](https://www.w3.org/TR/WCAG22/) for accessibility, and [HAX](https://www.microsoft.com/en-us/haxtoolkit/ai-guidelines/) and [People + AI](https://pair.withgoogle.com/guidebook-v2/) for human control of assistance.

Linear, Notion, Stripe, GitHub, Figma, ChatGPT, Raycast and Vercel inform ideas such as focused layouts, durable links and contextual tools. These are references to their respective products; ERP4US uses its own layouts, tokens and assets.
