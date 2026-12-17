---
name: erp4us-angular
description: Implement or review Angular, TypeScript, templates, styling, translations and accessible Solution-First UI.
---

Required reading: [frontend](https://github.com/erp4us-org/erp4us/blob/dcb9bb8963594d25c5d6794d4a40a416c2d07c89/docs/engineering/frontend.md) and [UI patterns](../../../README.md).

1. Start with the actor's decision and owner operation. Before building UI, follow [Spartan first](../../../docs/design/README.md#spartan-first): check the [catalog](https://spartan.ng/components/), local Helm components and shared ERP4US compositions. Migrate touched equivalents incrementally and reuse translation keys.
2. Preserve verified scope, handle denied/error/stale results and use stable accessible labels and tokens.
3. Use the focused local checks and existing CI described in [AGENTS.md](../../../AGENTS.md). Validate affected browser workflows, keyboard behavior and accessibility with axe. Preserve the pinned integration path for backend contract changes.

Do not add frontend authority, unapproved runtime UI code or alternative business logic for the command bar. Label evidence fixture or live.
