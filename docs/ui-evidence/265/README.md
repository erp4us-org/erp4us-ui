# Extended Search — running UI evidence (#265)

Source: `05a5ad2c5ba26314e270f111c13677afc687737b`. Playwright Chromium 1.65.1, English, light theme, comfortable density. The running Angular `mock` build uses the shared synthetic NovaMotion simulation and its loopback sign-in. The sandbox ran out of memory while serving browser assets from `npm run start:mock`; the captures use `npm run build -- --configuration mock` with the same simulator and a loopback static server.

| View | Route | Capture |
| --- | --- | --- |
| Global `motor` preview | `/` | [1440 × 900](desktop-preview.png) |
| Extended Search across supported object types | `/search/results?q=motor` in NovaMotion Assembly and Distribution | [1440 × 900](desktop-extended.png) |
| Articles with Lifecycle = Active | `/search/results?q=motor&type=articles&lifecycle=active` in the same scope | [390 × 844](mobile-filtered.png) |
| Article directory | `/products` | [1440 × 900](desktop-article-directory.png) |

The actual search links include the verified company and organization identifiers.

1. Sign in through **Local demo access**, enter `motor` and press Enter. The preview gives scoped SKU/name links and **Show all results**. The drive motor link opens the product record directly; **Show all results** opens the same term in the main workspace.
2. Select **Articles**, apply **Lifecycle: Active**, and open `NM-MOTOR-24`. The filter excludes the phase-out servo motor. Browser Back returns to the applied filter and rereads the Article results. The header remains the place to edit the term.
3. Switch to VectorDrive in the header. The old scoped search asks for the company and organization in the link and removes the old results. Submit `motor` again in VectorDrive to see an empty Article result. In NovaMotion, **Master data → Products** still has the lifecycle filter, preferred part under **Additional filters**, and the owner sort and pagination.

The [transient suggestions](../../design/references/search-02-suggestions.svg) reference informs the centered popup and its direct links. The [list](../../design/page-patterns/list.svg) pattern supplies table hierarchy and a contextual filter row. Extended Search adds object-type links above the list and keeps the general search in the header. Controls wrap on mobile; the wider filtered table scrolls within its named region, and SKU references remain intact. The status footer stays available.

This is fixture evidence for discoverability, interaction, and layout. The pinned owner and HTTPS/OIDC checks are tracked separately in [PR #266](https://github.com/erp4us-org/erp4us-ui/pull/266).
