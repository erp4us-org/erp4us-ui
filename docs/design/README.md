# ERP4US workspace design guide

This is the UI repository's reference for [the integrated Workspace](https://github.com/erp4us-org/erp4us/issues/191). Start with the actor's decision: lead with the business reference and answer, show the evidence and its scope, then offer the next permitted action. Keep classic routes and manual operation available without AI. A question, filter, or link never executes a business write.

## Find the work

Use the single search at the top for records, questions and the assistant.
Lists lend it [their search context](../../src/page-search.ts). Choosing a
reference returns you to the field you were filling. The start page greets
by first name. **Today** lists counts from each area the user may read, each
with an icon and a link to the filtered list; a single order may need
attention for more than one reason. With nothing open it says so in one line.

The [sidebar](../../src/shell-sidebar.ts) holds modules and their text entries.
The collapsed rail opens a popover. On phones **Menu** opens the same tree in a
drawer. Return focus to **Menu** on close. Status and notifications follow
the content on phones.

## Review a record

Keep the breadcrumb and [horizontal process bar](../../src/process-strip.ts)
in view. In [RecordLayout](../../src/record-layout.ts) the vertical
[work steps](../../src/task-navigator.ts) scroll with the content. A visit
never marks work complete. For example, [goods receipt](../../src/goods-receipt.ts)
distinguishes expected, recorded and remaining quantities.

Use **Article** and **Article no.** in English. Show who did a step and when
only if the service supplies those facts. The assistant can prepare an action;
the user reviews and confirms it and the owner checks permission and revision.

Show record state inline with a warning mark on its step, a system-wide message
in one slim banner below the header, the result of your own action in a toast,
and later events in notifications linking to the record.

## Spartan first

Before creating or changing a control, check the [spartan/ui components](https://spartan.ng/components/) and [blocks](https://spartan.ng/blocks), then [local Helm components](../../libs/ui) and their use in `src/`. A missing local copy does not mean Spartan lacks the component.

1. Reuse an existing ERP4US composition where it meets the need. Improve the shared component once rather than building another version on a page.
2. Use Spartan primitives directly or compose them. For missing primitives, use the Helm templates matching the `@spartan-ng/brain` version in `package.json`, the `@spartan-ng/helm/*` aliases, existing Lucide icons and the token mapping in `src/styles.css`. Check dependencies before adopting a demo.
3. Migrate as you go. When changing a screen, replace equivalent handwritten controls in the affected workflow, starting with shared ones. Retire superseded styles once their last consumer has moved. Keep each change small enough to verify keyboard and touch behavior, translated labels, both themes, density and narrow layouts.
4. Keep custom code for concrete gaps, such as a required interaction or accessibility behavior that composition cannot provide. Explain the gap and the closest Spartan option in the existing PR. Keep business decisions, authorization, evidence and persistence in their established layers.

For example, `RecordList` composes Table with ERP4US column preferences and mobile summaries. Keep the owner's paging cursors even when adopting Pagination controls. In the assistant, use Message and Bubble for conversation layout and [Trace](https://spartan.ng/components/trace) for reported steps. Use Progress for a known proportion; choose Chart for comparable observations with a defined scope and accessible values.

## Page patterns

These original SVGs are implementation references for hierarchy and behavior; dimensions and sample text are illustrative.

| Pattern                                              | Use and adaptation                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [List](page-patterns/list.svg)                       | Put the title, object-type links where applicable, contextual FilterBar and results in that order. Keep the general search in the shared header. Preserve native table headers and useful column widths. When necessary, use a named, keyboard-scrollable region and show a scroll cue. Keep the owner cursor and sort semantics.                      |
| [Object detail](page-patterns/object-detail.svg)     | Use a readable name and reference before technical provenance. Show the facts needed for the decision first. Group related evidence, keep exact IDs available and provide scoped, bookmarkable reads.                                                                                                                                                  |
| [Process and task](page-patterns/process.svg)        | Use compact horizontal navigation between related destinations or vertical navigation alongside work. Keep the current location, parent link and recorded progress distinct. Use links for destinations; timing, completion, blocks and allowed transitions come from their owner.                                                                     |
| [Overview](page-patterns/overview.svg)               | Surface the decisions and exceptions for the current scope. Link each summary to its evidence; an unavailable count is never zero. Stack summaries by decision priority on narrow screens.                                                                                                                                                             |
| [Hierarchy explorer](page-patterns/explorer.svg)     | Start with nested lists and native disclosure for independently browsable branches. Show the selected object's path and evidence. Avoid a custom tree widget unless its full keyboard model is needed. Stack or reveal the hierarchy and detail on narrow screens.                                                                                     |
| [Assistant panel](page-patterns/assistant-panel.svg) | Extend the one global prompt. Keep scope explicit, evidence linked, uncertainty visible and manual actions available. Expansion, restore and eventual analysis view use the same authorized context. Provide Escape, focus return and cancellation. A suggestion must show its source and require explicit owner-authorized approval before execution. |

### NovaMotion design references

These editable, original SVGs are [maintainer-approved implementation references](https://github.com/erp4us-org/erp4us-ui/issues/248#issuecomment-7652580665). They use synthetic business examples and a generic account label. The [Workspace shell review](../ui-evidence/261/README.md) records the running app separately.

- [Process workspace](references/process-workspace.svg): show connected business destinations and the parent/subprocess path above the work. Use a separate vertical task list with text and icons for owner-backed completed, current, optional and blocked steps.
- [Prompt states](references/prompt-states.svg), [compact search](references/search-01-collapsed.svg), [transient suggestions](references/search-02-suggestions.svg) and [expanded assistant](references/search-03-assistant-expanded.svg): start with one compact input, reveal suggestions on interaction and keep classic search independent of AI. Collapse and restore use the same verified scope and its current conversation. Scope changes clear old evidence; persisted history and the richer analysis view need their own contracts.
- [User and tenant controls](references/user-menu-01-tenant-switcher.svg): keep the active scope and user readable where the session supplies names. Use one set of account controls with only the actions available to the signed-in user. Follow the [latest shell placement decision](https://github.com/erp4us-org/erp4us-ui/issues/261): logo and scope left, viewport-centered search, avatar and account menu at the right. The SVG's scope position is superseded by this placement.

## Shared building blocks

- Use the palette, focus, density and spacing variables in [`public/brand/tokens.css`](../../public/brand/tokens.css). `--shell-block` and `--shell-inline` set chrome spacing, `--section-gap` groups related controls, and `--table-cell-block` follows the density preference. Use Inter for interface text and monospace for exact technical references. Use semantic roles for accents, borders and feedback in both themes; status always needs a readable label.
- For records that belong to a flow, use `ProcessStrip`: icon nodes on a thin line, an optional parent link above, the location as `aria-current="step"` and the owner-recorded stage state (done, current, blocked, unavailable) as text and a badge. Use `TaskNavigator` beside the work in `RecordLayout` for the sections of one record: free navigation, every state with text and a marker shape, collapsed on phones behind one button. `FactGrid` places groups of record facts in two columns on wide work areas. A visit never marks a stage or task as done; states come from the owner's record. The Sales quotation detail is the first reference.
- Use `PageHeading`, `Section`, `ListPanel`, `Feedback`, `StatusLabel` and `TableScroll` before creating feature-specific chrome. Use `PageTabs` for a related set of sections in a record: keep the record path and verified scope in every link, mark the current location, and render links only to available sections. Keep filters in `.filter-bar` within their owning form and use native controls. `BusinessReferenceChoices` renders explicit choices by code and name; the caller queries the owner, checks scope and decides what selection means. Use the `entity-details` description list for labeled record facts.
- Use `FilterBar` inside `ListPanel`, directly above the results. Lead with the most useful owner-backed structured filters, disclose additional filters on demand, and place the sort beside the filter actions. Show applied values as removable chips and offer a filter reset that keeps the search term. Let controls wrap on narrow screens. A contextual picker for choosing a business reference still belongs beside the field it fills.
- Center the shared search independently of the scope and account widths; keep the two side tracks symmetric. When space is limited, put the search on a centered second row with the avatar still at the right of the first row. Keep the full accessible names when truncating; use the menu to show the full actor name on narrow screens. Reveal examples on interaction and reuse the prompt for the assistant. The footer keeps owner-backed health visible without covering page content. Separate unknown, stale, unavailable, denied and empty. Never derive progress or identity from route text.
- Global previews link directly to verified records and to **Show all results**. Extended Search in the main workspace keeps search context as text, with no second prompt. Use links for result types so that a safe keyword or reference and structured filters reopen in the verified company and organization. Show each source's limits and errors separately; report partial coverage rather than synthesizing a total or making unsupported full-text claims. Keep free-form phrases, assistant prompts and cursors out of links.
- Preserve visible keyboard focus, a logical tab order and translated names for collapsed controls. Pair button labels with decorative Lucide icons. Check English and German, light and dark, desktop and narrow viewport; check dense content at zoom. Target WCAG 2.2 AA.

## First references

Warehouse uses scoped Inventory reads, a shared list and section links that retain the record and verified scope. Lead with the warehouse name/code, locate an Article by name or SKU, and keep physical, held and free quantities distinct. Show movement preparation on demand after recorded stock is available. Article catalog and detail use the scoped Master Data reads; Sales uses the saved owner directory and `BusinessReferenceChoices` via its customer picker. Keep filters and applied criteria with their `ListPanel` and preserve owner paging and sorting. Lead Article and Sales details with the Article name/SKU or the recorded order reference/customer. Keep exact technical IDs in a native disclosure after the decision facts. Keep captured customer names in order snapshots distinct from today's partner catalog. Invoices list the balances Sales reports; an invoice shows its lines, totals and payments, and a shipped order offers **Create invoice** for whole delivery notes as the last step of the sales flow. The Sales order detail uses `ProcessNavigator` with typed existing destinations and a current location, and `StatusLabel` for recorded draft/confirmed status. The navigator can lay the same destinations out vertically; graphs, subprocess definitions and runtime task progress remain under [central #512](https://github.com/erp4us-org/erp4us/issues/512). `ContextPanel` supplies the assistant heading and close affordance to the existing global prompt. It preserves cancellation, focus return and scope reset. Resizing, maximized analysis and persisted conversation remain under [central #191](https://github.com/erp4us-org/erp4us/issues/191).

### Owner facts and compatibility

| Fact                                | Current reference and limits                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Company, organization and actor     | Use only the grants and optional labels from verified `/v1/session`. The frozen compatibility pin does not guarantee readable names. Use a translated neutral actor label or distinguish unnamed scopes with an ordinal. Deployments need an owner version and configuration supplying the scoped names from [Backend #583](https://github.com/erp4us-org/erp4us/issues/583) and actor display names from [Backend #458](https://github.com/erp4us-org/erp4us/issues/458).                                                |
| Sign-in lifetime                    | The footer warns about the current access credential and offers renewal or sign-in. Keycloak controls idle and maximum session lifetimes; a browser access-token expiry is not a session deadline. A countdown needs an authoritative provider contract for the effective session deadline.                                                                                                                                                                                                                               |
| Lifecycle, standard, preferred part | Expand **Article management and image** to read and, where granted, review changes against the [Master Data revision from #539](https://github.com/erp4us-org/erp4us/blob/08811e72c56f73c3037f2bd8bd8cb2f7cf596532/contracts/openapi/master-data-v1.yaml#L1015-L1131). New-document guidance is advisory; policy enforcement belongs to the owner creating the document. An older pin reports the read as unavailable.                                                                                                    |
| Primary image and gallery           | With the image read grant, the gallery opens on the recorded primary image and uses its private same-origin thumbnail. Older images can use the original up to the preview's 5 MiB bound. Distinguish storage unavailable, no image, denied and failed content. Closing the disclosure or switching scope clears the preview. Gallery changes require the separate write grant and review.                                                                                                                                |
| Combined catalog and replacements   | The [PIM catalog contract](https://github.com/erp4us-org/erp4us/blob/08811e72c56f73c3037f2bd8bd8cb2f7cf596532/contracts/openapi/master-data-v1.yaml#L1132-L1234) supplies the page cursor and scoped replacement evidence. Reuse the classic list, exact Article links and existing typed class filter form. Keep media and replacement editing in the detail disclosure so the existing record and classification remain the entry point. Stock, prices and other owner sections require their own authorized contracts. |

Use [the UI audit](../ui-audit-31.md) for baseline comparisons. For a material visual change, start the real app via [the mock-first sandbox](../../README.md#mock-first-ui-development). Attempt the task as a first-time ERP user, then compare before/after screenshots with the approved SVGs as a designer. Link actual screenshots with source SHA, route, viewport, locale and fixture/live setup; identify discoverability, terminology and recovery friction and any remaining deviations. Check keyboard, focus, loading, empty and error recovery with existing tooling. Fixture evidence proves presentation and interaction, not owner authorization or deployed behavior.

## Sources

Use [WCAG 2.2](https://www.w3.org/TR/WCAG22/) for accessibility and established usability heuristics for feedback, error recovery and keeping people in control of assistance. ERP4US uses its own layouts, tokens and assets; this guide and AGENTS.md describe them without reference to other products.
