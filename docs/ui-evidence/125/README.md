# Mobile Workspace status

Refs [#125](https://github.com/erp4us-org/erp4us-ui/issues/125).

| Viewport and language | Before | After, details closed | Footer height |
| --- | --- | --- | --- |
| 320 × 720, German | [Before](320-de-before.png) | [After](320-de-after.png) | 149 → 101 CSS px |
| 375 × 720, English | [Before](375-en-before.png) | [After](375-en-after.png) | 106 → 83 CSS px |
| 390 × 720, English | [Before](390-en-before.png) | [After](390-en-after.png) | 106 → 83 CSS px |

[Expanded status details at 320 × 720](320-de-expanded.png) show the metadata,
background activity and notification entry in a separate footer row.

The captures show `/` in Chromium 159.0.8154.6 in the light theme at comfortable
density, using a local build and the same synthetic sign-in, verified scope and
diagnostics response (one unready probe and a stale relay heartbeat). The before
build is from `3f1906b8289297f183387db921306be91c9d1d91`. These captures establish
fixture presentation only.
