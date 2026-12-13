# Article documents — running Workspace evidence (#270)

Captured the Angular `mock` build at `85c277161fdd16fecba7cf6663918db50f7762c7`
with Playwright Chromium 1.65.1 and the shared NovaMotion simulator. Both
captures start at `/products/00000000-0000-4000-8000-000000000002`, with the
verified NovaMotion Assembly and Distribution scope and comfortable density.
The history view appends a scoped bookmark for the published document.

| View | Setup | Capture |
| --- | --- | --- |
| PDF stored, awaiting explicit publication | English, light, 1440 × 900 | [Desktop](desktop-publish.png) |
| Latest and original versions with separate file downloads | German, dark, 390 × 844 | [Mobile](mobile-history.png) |

1. Sign in through **Local demo access** and enter `Find article NM-MOTOR-24`
   in the global goal. Open **Drive motor 24 V, 250 W**.
2. In **Linked documents**, choose **Add PDF datasheet** with the keyboard.
   The title receives focus. Fill it in and choose a synthetic PDF. **Upload
   PDF** verifies and stores the file. The document list remains empty until
   **Publish version**.
3. Use **Add PDF version** on the saved document. The file picker receives
   focus, and the form identifies the base version. Upload a different PDF
   and publish it. The history shows the latest version first and retains the
   original. Both have distinct, labeled download controls.

The [object-detail reference](../../design/page-patterns/object-detail.svg)
leads with the Article, then its facts and related evidence. This workflow
uses the existing Article heading and a shared section for the documents,
with publication beside the upload state and download beside each version.
The history stacks file facts and controls on narrow screens. There is no
additional search or filter for the Article's document list.

These captures show the simulator journey. The [PR](https://github.com/erp4us-org/erp4us-ui/pull/271)
tracks the pinned owner browser proof and the separate Platform ingress and
HTTPS/OIDC gaps.
