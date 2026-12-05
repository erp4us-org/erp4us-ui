# Current UI visual inventory and consistency audit

Scope: [UI #31](https://github.com/erp4us-org/erp4us-ui/issues/31). These are screenshots of the running Angular application, using synthetic Playwright browser fixtures. They show UI behavior and presentation; they do not establish live service, identity, authorization or write outcomes. The screenshots are a baseline for review of the proposed [Workspace suite](https://github.com/erp4us-org/erp4us/issues/191), [intent-first flows](https://github.com/erp4us-org/erp4us/issues/192) and [Solution Designer](https://github.com/erp4us-org/erp4us/issues/189), separate from the [website demonstrator](https://github.com/erp4us-org/erp4us-org.github.io/issues/20).

## Evidence and reproduction

Download the **issue-31-ui-inventory** Actions artifact linked in the PR. Unzip it and find the 77 PNGs by filename below. Each PNG has a same-name JSON file with the exact source SHA, route, scenario, viewport, effective page language and theme, browser version and setup. Full-page PNGs show content beyond the fold at the specified viewport width. The four capture projects use 1440 × 900 and 390 × 844 Chromium viewports in light and dark mode. The narrow viewport tests CSS layout and keyboard operation in Chromium, not touch or a physical device. English is the baseline; one narrow dark capture also shows German and compact density.

From a clean checkout of the capture commit, use the Node version from `.nvmrc` and run:

```sh
npm ci
npx playwright install --with-deps chromium
npx playwright test --config playwright.ui-audit.config.ts
```

Find the PNGs and JSON under `dist/ui-audit/`. The command starts its own loopback server and requires port 4200 to be free: the application's preview sign-in is restricted to that origin. Requests use the existing synthetic browser responses (including the preview OIDC exchange); unmatched API requests do not reach the dev proxy. The access fields are empty in the captures. The OIDC entry shows Angular's sign-in button; it does not show a live Keycloak login page. The branch-only Actions job publishes the bundle for 90 days and is separate from the required checks.

| Area and route | Evidence (PNG basename) |
| --- | --- |
| Workspace `/` and Article search `/search` | `workspace-global-prompt` (Tab focus on **Continue**), `search-from-global-prompt` (scoped match), `search-empty`, `search-denied` |
| Classic Master data navigation and lookup `/products` | `master-data-navigation` (expanded Catalog); `preferences-german-compact` (German/dark/compact at 390px) |
| Article lookup and detail `/products` → `/products/:id` | `article-error`, `article-loading` (keyboard retry), `article-detail` |
| Sales `/sales/orders` | `sales-dense-table` (six orders, six columns, alternating draft/confirmed actions), `sales-confirmation-review` (before confirmation) |
| Procurement `/purchase-drafts` → `/purchase-drafts/:id`; `/supplier-confirmations` | `procurement-draft-review`, `procurement-saved-draft`, `supplier-confirmation-review`, `supplier-confirmation-recorded` |
| Material shortages `/material-shortages` | `material-shortages-and-allocation` (frozen requirements, expanded assembly paths and separate observed allocation) |
| Diagnostics `/administration` | `diagnostics-health`, `diagnostics-runtime` (separate simulated application and runtime observations) |
| Local access `/local-access` | `local-demo-access` and `oidc-sign-in-entry` with a synthetic preview configuration |

## Findings and design direction

- **Typography and spacing.** Inter, bold page headings, quieter supporting text and neutral card surfaces make workspace, Sales and Article detail feel related. Article detail uses monospace for technical IDs; Sales puts long IDs under each customer and supplier review repeats them in prose and labeled fields. Use a shared hierarchy for outcome, record label and technical provenance, with a consistent section rhythm. Keep exact values and IDs available.
- **Color and component states.** The same teal primary and focus treatment work across light and dark surfaces. Text distinguishes no results, denied access, temporary failure and success; color reinforces the message. Keep the existing semantic tokens and align the result/status components so severity, scope and recovery action appear in predictable places. The visible focus ring on workspace **Continue** and the Article retry's transfer of focus to status are useful interaction patterns to preserve.
- **Hierarchy and evidence.** The purchase draft calls out the unresolved supplier and price, and confirmation separates preview from recording the date. But the supplier outcome and next step sit below the full input excerpt, its example, IDs and extracted lines. Sales likewise appends confirmation review below its list. Material shortages clearly separates 12 frozen uncovered from 6 currently missing, but places the source IDs and assembly paths between those quantities. Bring a short decision summary into view after preview or review, then show source evidence and the explicit permitted action. Preserve distinctions such as requested date unknown vs. confirmed date unrecorded, and frozen vs. observed.
- **Intent-first and classic navigation.** The workspace prompt offers scoped examples and opens the same search route as the direct link. Classic Master data offers a module rail, Catalog and breadcrumbs. The global shortcut row competes with the prompt and mixes business actions with language, theme, density and access. Keep the prompt and organization easy to find, move less frequent preferences into a labeled utility area and keep direct routes and module navigation as first-class paths.
- **Responsive layout.** At 390px the workspace cards stack and the module rail becomes a horizontal row; the workspace heading starts about halfway down the first viewport after the wrapped header and prompt. The Sales page stays within 390px at the document level, but the table compresses headings, customer names and IDs into near-single-character columns. Locally, six orders fill an 8,050px-tall capture, and the 355px-wide table container has 399px of scrollable width. The narrower two-column diagnostics tables remain readable. Preserve real column headings and row relationships, and choose a shared table pattern that keeps values and actions usable at narrow widths.
- **Accessibility.** The narrow Catalog toggle moves focus into the expanded navigation; Escape returns it to the toggle. Search from the prompt moves focus to the result page's main region. Preserve these behaviors and verify that users can reach and read every dense-table column and action with a keyboard and at zoom. Existing axe assertions exercise selected fixture flows; these captures are not a WCAG conformance assessment or a screen-reader review.

### Priorities for review

1. **Make dense Sales rows readable at narrow widths.** Prototype a shared responsive table with a readable minimum column width, a labeled, keyboard-reachable scroll region, and a visible cue that more columns are available. At 390px and 200% zoom, verify that a sales operator can read the amount and status and reach the correct row action while retaining the customer context.
2. **Bring the decision into view.** Pilot one shared answer, evidence and explicit-action pattern on supplier confirmation. After preview, a buyer should see the exact line, quantity and proposed date before the supporting excerpt; the write still requires separate confirmation. Apply the same hierarchy to Sales review and the historical/observed distinction in shortages after review.
3. **Simplify the shell and align states.** Use the existing Angular page heading, feedback primitives and brand tokens for a common type scale, spacing rhythm and status vocabulary. Test the scope-aware prompt and module navigation together, with English/German, both themes, keyboard focus and compact/comfortable density. Keep a direct route and a clear recovery action where one is available.
