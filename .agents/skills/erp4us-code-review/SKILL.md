---
name: erp4us-code-review
description: Perform the final erp4us diff review and record findings and evidence before handoff.
---

Required reading: [review checklist](https://github.com/erp4us-org/erp4us/blob/main/docs/engineering/review-checklist.md) and [Definition of Done](https://github.com/erp4us-org/erp4us/blob/main/docs/engineering/agent-workflow.md#definition-of-done).

1. Compare the actual diff to the requested outcome, applicable standards and existing implementations.
2. Look for duplicated logic, broken ownership or trust, complexity, changed contracts and missing failure cases.
   For UI changes, apply [Spartan first](../../../docs/design/README.md#spartan-first). Compare new or changed custom controls with the [catalog](https://spartan.ng/components/) and local Helm equivalents. Flag avoidable duplicates and check that migrated controls preserve semantics, keyboard focus and mobile behavior.
3. Check executed evidence and classify actionable findings with path, consequence and a fix or proof.

Do not claim unrun checks, ignore failures, or replace required human approval with agent review.

**Done:** relevant findings are resolved or tracked with a decision, and the handoff lists real results and blockers.
