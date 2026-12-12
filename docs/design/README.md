# ERP4US workspace design guide

This is the UI repository's reference for [the integrated Workspace](https://github.com/erp4us-org/erp4us/issues/191). Start with the actor's decision: lead with the business reference and answer, show the evidence and its scope, then offer the next permitted action. Keep classic routes and manual operation available without AI. A question, filter, or link never executes a business write.

## Page patterns

These original SVGs define hierarchy and behavior; dimensions and sample text are illustrative.

| Pattern | Use and adaptation |
| --- | --- |
| [List](page-patterns/list.svg) | Put the primary search, applied criteria and results together. Preserve native table headers and useful column widths. When necessary, use a named, keyboard-scrollable region and show a scroll cue. Keep the owner cursor and sort semantics. |
| [Object detail](page-patterns/object-detail.svg) | Use a readable name and reference before technical provenance. Show the facts needed for the decision first. Group related evidence, keep exact IDs available and provide scoped, bookmarkable reads. |
| [Process and task](page-patterns/process.svg) | Use compact horizontal navigation between related destinations or vertical navigation alongside work. Keep the current location, parent link and recorded progress distinct. Use links for destinations; timing, completion, blocks and allowed transitions come from their owner. |
| [Overview](page-patterns/overview.svg) | Surface the decisions and exceptions for the current scope. Link each summary to its evidence; an unavailable count is never zero. Stack summaries by decision priority on narrow screens. |
| [Hierarchy explorer](page-patterns/explorer.svg) | Start with nested lists and native disclosure for independently browsable branches. Show the selected object's path and evidence. Avoid a custom tree widget unless its full keyboard model is needed. Stack or reveal the hierarchy and detail on narrow screens. |
| [Assistant panel](page-patterns/assistant-panel.svg) | Extend the one global prompt. Keep scope explicit, evidence linked, uncertainty visible and manual actions available. Expansion, restore and eventual analysis view use the same authorized context. Provide Escape, focus return and cancellation. A suggestion must show its source and require explicit owner-authorized approval before execution. |

## Shared building blocks

- Use the palette, focus, density and spacing variables in `src/styles.css` and `src/preferences.ts`. Use Inter for interface text and monospace for exact technical references. Use semantic roles for accents, borders and feedback in both themes; status always needs a readable label.
- Use `PageHeading`, `Section`, `Feedback` and `TableScroll` before creating feature-specific chrome. Keep filters and pickers native where possible, with translated labels, explicit apply/selection and clear recovery. Keep business-specific data, validation and actions in the feature.
- Keep the compact shell's verified scope and account controls in the shared header and give the global prompt its own visual entry. The footer keeps owner-backed health visible without covering page content. Separate unknown, stale, unavailable, denied and empty. Never derive progress or identity from route text.
- Preserve visible keyboard focus, a logical tab order and translated names for collapsed controls. Pair button labels with decorative Lucide icons. Check English and German, light and dark, desktop and narrow viewport; check dense content at zoom. Target WCAG 2.2 AA.

## First references

Article catalog and detail use the scoped Master Data reads; Sales uses the saved owner directory and partner picker. Keep captured customer names in order snapshots distinct from today's partner catalog. Show the verified session display name when supplied. Track readable tenant/company and organization labels in [central #191](https://github.com/erp4us-org/erp4us/issues/191); use the existing verified scope identifiers when the owner has no display labels.

Use [the UI audit](../ui-audit-31.md) for baseline comparisons. For a material visual change, review a real user task on the running app and link screenshots with the exact source SHA, route, viewport, locale and fixture/live setup. Check keyboard, focus, loading, empty and error recovery with existing tooling. Fixture evidence proves presentation and interaction, not owner authorization or deployed behavior.

## Sources

Use [SAP Fiori](https://www.sap.com/design-system/fiori-design-web/v1-154/discover/sap-products/sap-s4hana-only/best-practices-for-designing-sap-fiori-apps) for enterprise page patterns, [Fluent 2](https://fluent2.microsoft.design/layout) for layout, [Carbon](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines) for table guidance, [Nielsen's heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) for feedback and recovery, [WCAG 2.2](https://www.w3.org/TR/WCAG22/) for accessibility, and [HAX](https://www.microsoft.com/en-us/haxtoolkit/ai-guidelines/) and [People + AI](https://pair.withgoogle.com/guidebook-v2/) for human control of assistance.

Linear, Notion, Stripe, GitHub, Figma, ChatGPT, Raycast and Vercel inform ideas such as focused layouts, durable links and contextual tools. These are references to their respective products; ERP4US uses its own layouts, tokens and assets.
