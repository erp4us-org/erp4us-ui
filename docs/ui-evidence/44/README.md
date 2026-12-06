# Assembly-path browser evidence

Refs [#44](https://github.com/erp4us-org/erp4us-ui/issues/44).

| Viewport and theme | Before | After |
| --- | --- | --- |
| 1440 × 900, light | [Desktop](desktop-before.png) | [Desktop](desktop-after.png) |
| 390 × 844, dark | [Mobile](mobile-before.png) | [Mobile](mobile-after.png) |

These are full-page captures of `/material-shortages` from the running Angular
app in Chromium 159.0.8154.6, English, comfortable density. In both revisions,
the same synthetic NovaMotion fixture opens the exact plan through the workspace
goal, reads issued purchase evidence and expands the alternative path using the
keyboard. No live owner is involved.

- **Before:** `585fd2dbf0e4712edcd6d2b76ec214266c2a9697` uses the UI from
  `5b63c4960b62849a05e8e198003787fdfa16ff13`. The alternative is a separate
  ordered path and repeats the shared root.
- **After:** `4dafd459262170d661facb4990ff67712e9d1025`. The root is shared.
  The first branch starts open, and the alternative branch expands to a
  reference to the same shortage component. The component still has one frozen
  quantity row (20 required, 8 held, 12 missing), with current allocation and
  purchase evidence separate. **Read paths in order** opens the equivalent
  linear lists.

To reproduce either capture, use the corresponding commit, the pinned Node
version and Playwright Chromium:

```sh
npx playwright test --config playwright.ui-audit.config.ts --grep 'capture material shortage comparison with issued supply' --workers=1
```

The audit writes each capture and its JSON provenance under `dist/ui-audit/`.
The comparison above uses `shortages-with-issued-supply.png` from the two
indicated viewport/theme combinations.
