# Workspace navigation and sign-in — UI #282

## Running browser evidence

Chromium on the [NovaMotion mock sandbox](../../../README.md#mock-first-ui-development),
`kanban` scenario, English, with disposable synthetic data. The screenshots
show the compiled Angular app. The sandbox simulates the provider and owners.

| Running view | Viewport / theme | What to check |
| --- | --- | --- |
| [Warehouse before](baseline-warehouse-detail-desktop.png) | 1440 × 900 / light | The original warehouse at `bc09a3771d128d4ba7f8042707abd4b56fcb32e8`. |
| [Warehouse after](warehouse-detail-desktop.png) | 1440 × 900 / light | Name and code first, verified scope, section links and compact view reload. |
| [Recorded stock](warehouse-stock-desktop.png) | 1440 × 900 / light | Find the ferrule by name, then read the stock. Physical, held and free quantities are separate. Movement preparation opens on demand. |
| [Movement journal](warehouse-journal-mobile-dark.png) | 390 × 844 / dark | Keyboard activation focuses the chosen section while keeping the header and footer usable. |
| [Foreign selection](warehouse-foreign-selection-mobile-dark.png) | 390 × 844 / dark | Switching to VectorDrive clears NovaMotion's warehouse evidence and requests the linked scope. |
| [Article search](article-search-mobile-dark.png) | 390 × 844 / dark | `motoren suchen` returns the seeded drive motor through the same scoped catalog as `motor`. |
| [Article detail](article-detail-mobile-dark.png) · [desktop](article-detail-desktop-light.png) | 390 × 844 / dark; 1440 × 900 / light | The same exact Article, with its readable name and SKU first. |

The after screenshots use UI source `838089d2d0ec64659672bc1480acf5a65e3c1b66`.
Open `/local-access` and choose **Sign in with Keycloak** to start the
simulated sign-in. Under the NovaMotion scope, submit `Find warehouses CENTRAL`
and open **Central stores · CENTRAL**. The resulting path is
`/warehouses/10278000-0000-4000-8000-000000000001` with the verified `tenant`
and `organization` selectors. Layout, stock and journal links retain both
selectors and add `#warehouse-layout`, `#warehouse-stock` or
`#warehouse-journal`. On the baseline, the actual Layout link resolved to
`/#warehouse-layout` and the page load dropped in-memory access. On the
candidate, Back/Forward retains the active section and normal sign-in after a
reload restores the scoped journal URL. Switching scopes hides the previous
evidence. The pinned Inventory browser lane separately verifies owner access
and denial with synthetic signed accounts.

The warehouse follows the [object detail](../../design/page-patterns/object-detail.svg)
pattern: reference, scope, decision facts and contextual actions before
technical details. Section links use normal browser navigation within the
scoped route. Revisions and source links are available in the record details;
forms for review and posting need explicit action. Stock quantities appear
only after an Inventory read for a chosen item. No warehouse-wide stock
summary is inferred.

The [mocked OIDC browser test](../../../tests/shell.spec.ts) advances the browser
clock through access-token renewal, provider outage, expiry, successful
resumption and provider rejection. It does not establish a deployed Keycloak
idle timeout. The existing pinned HTTPS/OIDC lanes exercise the real login,
callback and scoped Article path and capture the current login form for the
[branded sign-in proposal](../../design/keycloak-sign-in.md); see the draft PR
for their status.
