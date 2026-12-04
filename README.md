# Workspace UI

This is the staged Angular extraction for [erp4us#190](https://github.com/erp4us-org/erp4us/issues/190), not a production distribution.

## Standalone local checks

Use Node from `.nvmrc` and Python 3. From this repository root:

```sh
npm ci
npm audit --audit-level=high
python3 scripts/quality/check-ui-format.py
npm run lint
npm run typecheck:tests
npm run build
npx playwright install chromium
npm run test:e2e -- --grep-invert 'real API:'
```

The last command runs browser fixtures; existing opt-in Manufacturing, Sales and real OIDC tests remain skipped when their environment flags are absent. The real Article registration test is deliberately excluded from this **fixture-only** command, not deleted. The unfiltered `npm run test:e2e` continues to require a running backend. Use `npm start` for the local UI; the development proxy targets loopback only.

## Pinned backend integration (transition)

Backend reference: [dcb9bb8963594d25c5d6794d4a40a416c2d07c89](https://github.com/erp4us-org/erp4us/blob/dcb9bb8963594d25c5d6794d4a40a416c2d07c89/README.md#try-the-local-angular-workspace). The legacy test helpers resolve the backend relative to the UI directory; for a disposable integration rehearsal, check out that exact backend commit, retain its Compose and integration fixtures, and place the candidate UI tree at its `ui/` path in that disposable checkout (not the original working tree). Follow its Compose/OIDC CI setup; run the unfiltered suite there with the existing environment flags. The separate CI job `pinned-article` checks out this exact backend source into `backend/` and the candidate UI into `backend/ui-candidate/`, builds Master Data locally, initializes synthetic identity, checks readiness, runs the real Article browser test, and tears down its disposable Compose stack. This is a source-pinned rehearsal, not a published immutable image distribution. Sales, Manufacturing, Procurement and real OIDC remain separate upstream integration obligations until equivalent cross-repository gates are verified. No backend build is triggered by the standalone fixture job. Do not report a live test pass until a pinned combination has actually run.

## UI patterns

| Pattern | Example | Usage |
|---|---|---|
| Page frame | `/products` | Use `erp-page-heading` with translated title, summary and typed breadcrumb keys. Project toolbar links and buttons. |
| Buttons, controls and fields | `/products/new` | Use native buttons, selects and inputs. Use `.button` for action links, `.primary` for the one primary action, and give decorative Lucide icons `aria-hidden`. Pair inputs with labels, required state and error descriptions. |
| Forms and sections | `/products/new` | Use typed Reactive Forms, explicit fieldsets and legends. `erp-feedback` provides a text status; return focus to the invalid field and preserve form data on service errors. |
| Lookup, empty and error states | `/products` and `/products/:id` | Use `erp-section` and `erp-feedback`. Treat unsupported lists differently from real empty results. `ListQuery` and `ListPage` are extension contracts, not an implemented data grid. |
| Entity details | `/products/:id` | Use the page frame and an `erp-section` with a definition list for read-only properties. Keep revision separate from the business identifier. Do not invent lifecycle or tabs when no service data supports them. |
| Contextual panel | **View help** in the Products area | Register an ID, localized title and approved component; choose it through route metadata. Add permission requirements when the service/session interface exists. The panel stacks instead of overlaying small screens. |

## Design and locale

Canonical assets and tokens live in [`public/brand`](public/brand). Inter and JetBrains Mono (SIL Open Font License) are bundled locally for the initial Latin locales. Site CSS may use the system fallback. Use `--ink`/`--muted` on surfaces, `--on-accent` on a primary fill, and `--edge-strong` for control boundaries. Don't use the decorative `--edge` as the only control boundary. The adjusted light primary and muted text improve contrast; semantic colors always accompany text or an accessible label. Breakpoints are 760px for navigation and 1080px for the contextual panel, expressed in media queries because CSS custom properties cannot be used there. Use logical properties and test long strings.

Keep new strings in `src/messages.ts`; English is the source and fallback and German must provide the same keys. For new business formats pass the locale to `Intl`, with explicit currency and time zone where relevant; money and quantities are exact strings on the wire. Share only public resources with optional localization tooling. No translation or AI provider is used at runtime.

Storybook can help validate interactive component variants independently once a second module needs shared complex controls. For now the runnable routes and Playwright baselines cover actual use without a second build pipeline. Defer autocomplete, dates/decimal/currency widgets, tabs, dialogs, grids, timelines and other complex patterns until they have an API-backed consumer. Prefer native controls or CDK primitives when they arrive.

## Visual tests

Playwright compares Linux Chromium baselines for the light workspace and desktop/mobile Products pages and runs axe checks on the same screens. Run in the pinned Node version. Review intentional visual changes with `npx playwright test tests/shell.spec.ts --update-snapshots` on Linux. Automated rules do not certify WCAG conformance.
