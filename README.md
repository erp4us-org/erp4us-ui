# NABS Workspace

The Angular workspace for [NABS (Not Another Business System)](https://github.com/erp4us-org/erp4us). Use the assistant
to find records, ask questions and prepare actions. You review and confirm changes.

## Mock-first UI development

Use the runtime version in `.nvmrc`. From this directory:

```sh
npm ci
npm run start:mock
```

Open <http://127.0.0.1:4200/local-access>. The mock signs you in with synthetic data.
Try `motor` in the top search. Open **NovaMotion simulation** to change the scenario
or reset it. Changes are in memory. Stop with Ctrl+C.

For a purchasing walkthrough, choose `order-purchasing`. **Today** shows two
overdue orders and two awaiting confirmation. `PO-00000802` is in both lists.
Ask `Check supplier confirmation for PO-00000802` in the central search.
Compare the date, quantity and unit price. **Discard** leaves the order as it
was. **Confirm** updates it and refreshes both counts.

In `stock-runs`, open **Warehouses** and select `WORKSHOP`. In the layout,
edit `CELL-01` to change or clear the capacity. An empty limit means no limit
was set. Usage requires permission to read the stock directory.

## UI patterns

Use the [Workspace patterns](docs/design/README.md), including
[Spartan first](docs/design/README.md#spartan-first) and the
[shared Angular components](DEVELOPMENT.md#ui-patterns). Keep direct routes
available without the assistant. The owning service verifies each action.

## Standalone local checks

```sh
npm run build
npm run lint
npm run typecheck:tests
python3 scripts/quality/check-ui-format.py
npx playwright install chromium
npm run test:e2e -- --grep-invert 'real API:'
```

The last command runs browser fixtures. Use [Platform](https://github.com/erp4us-org/erp4us-platform)
for a working stack with the business services. See the
[development reference](DEVELOPMENT.md#standalone-local-checks) for focused checks,
[pinned backend compatibility](DEVELOPMENT.md#pinned-backend-integration-transition)
and the distinction between fixture and live evidence.

See [Using NABS](https://notbs.org/docs/using-nabs/),
[Workspace patterns](docs/design/README.md), [HTTPS configuration](docs/workspace-https-runtime.md)
and [Contributing](CONTRIBUTING.md).
