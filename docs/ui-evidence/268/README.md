# AI & Models — running Workspace evidence (#268)

The Angular `mock` build at `374923d7a7306eaafd612314be17caecf6016600`
ran against the shared NovaMotion simulator in Playwright Chromium 1.65.1.
Both captures use `/administration/ai-models` in the synthetic NovaMotion
scope and comfortable density.

| View | Setup | Capture |
| --- | --- | --- |
| Explicit save and saved/active comparison | English, light, 1440 × 900 | [Desktop](desktop.png) |
| Retired profile kept for review, with no active routes | German, dark, 390 × 844, `model-review` | [Mobile](mobile.png) |

1. Sign in through **Local demo access**, then use **Administration → AI &
   Models**. Compare the saved selection with the active roles.
2. Turn off **Enable assistant routing** and use **Save routing**. The saved
   profile selections remain visible; the active column shows **No route**.
   Enable routing again, choose another host profile, and save with the
   keyboard. Focus remains on Save and the owner response updates both columns.
3. Use the simulator's **Apply and reset** action with `model-review`. Reopen
   AI & Models. Routing stays off while the retired profile is shown for
   comparison. Choose an eligible profile to re-enable routing, or clear the
   retired choice and save with routing disabled. The desktop and mobile
   layouts use the same controls.

The section follows the [object detail](../../design/page-patterns/object-detail.svg)
pattern: state first, labeled evidence, technical revision in a disclosure,
then the permitted action. The compact table places saved and active routes
side by side even on mobile; the form controls stack below it. The shared
header and status footer remain accessible.

These are mock-first UI captures. The actual Registry and joined HTTPS/OIDC
evidence are tracked separately in [PR #269](https://github.com/erp4us-org/erp4us-ui/pull/269).
