# erp4us Workspace

The browser UI for [erp4us](https://github.com/erp4us-org/erp4us). Use the assistant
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
for a working stack with the business services.

See [Using erp4us](https://erp4us-org.github.io/docs/using-erp4us/),
[Workspace patterns](docs/design/README.md), [HTTPS configuration](docs/workspace-https-runtime.md)
and [Contributing](CONTRIBUTING.md).
