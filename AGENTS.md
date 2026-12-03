# Coding in erp4us-ui

Read the [central engineering workflow](https://github.com/erp4us-org/erp4us/blob/dcb9bb8963594d25c5d6794d4a40a416c2d07c89/AGENTS.md), [frontend standard](https://github.com/erp4us-org/erp4us/blob/dcb9bb8963594d25c5d6794d4a40a416c2d07c89/docs/engineering/frontend.md), [Angular skill](.agents/skills/erp4us-angular/SKILL.md) and [UI patterns](README.md) before changes. Central requirements, architecture and RFCs remain in [erp4us](https://github.com/erp4us-org/erp4us); migration is tracked in [#190](https://github.com/erp4us-org/erp4us/issues/190).

Keep strict TypeScript and template typing, Signals, Reactive Forms, translated labels with icons, accessibility and existing design tokens. Start with the actor's decision; UI must never grant authorization, invent evidence or perform an implicit write. Preserve direct navigation, verified scope and error/denied/stale distinctions. Use synthetic data, no credentials. Keep English project materials.

Run the standalone checks in README and the relevant pinned backend tests for contract changes; report exact commands, outcomes and remaining gaps. Never treat browser fixtures as real backend evidence. Do not remove legacy upstream gates or paths during staging. Follow [CONTRIBUTING.md](CONTRIBUTING.md).

Use the local [engineering](.agents/skills/erp4us-engineering/SKILL.md) and [code review](.agents/skills/erp4us-code-review/SKILL.md) skills for non-trivial changes, and [security](.agents/skills/erp4us-security/SKILL.md) and [testing](.agents/skills/erp4us-testing/SKILL.md) for the corresponding boundaries. Canonical engineering documents remain in the main repository; local checks and security reporting follow this repository.
