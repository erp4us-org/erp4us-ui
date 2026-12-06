# Buyer confirmation pilot

The buyer needs to decide whether one supplier acknowledgment supports recording a date on one issued line. The pilot uses 14 synthetic examples for [UI #62](https://github.com/erp4us-org/erp4us-ui/issues/62) and exercises the existing Procurement contract: [v2 read-only preview and exact line GET](https://github.com/erp4us-org/erp4us/blob/8a4e0c15dfb205e547fd6530769a40a1453aed0b/contracts/openapi/procurement-v2.yaml), then the [explicit revision-bound v1 apply](https://github.com/erp4us-org/erp4us/blob/8a4e0c15dfb205e547fd6530769a40a1453aed0b/contracts/openapi/procurement-v1.yaml). It uses the same browser fixtures as the confirmation regression suite. It runs locally against Chromium and the Angular workspace with intercepted owner calls.

## Run and read the measurements

After the [standalone setup](../README.md#standalone-local-checks), run:

```sh
npm run test:e2e -- tests/buyer-confirmation-pilot.spec.ts --workers=1
```

Add `--reporter=json` to collect the `buyer-confirmation-pilot` JSON attachments (Playwright encodes attachment bodies in base64 in its JSON report). The scenario inputs and expected dispositions are in [the executable set](../tests/buyer-confirmation-pilot.spec.ts). Each example starts with an isolated fixture at confirmation revision 1. In the stale example an independent update advances the fixture to revision 2 before rejection. In the replay example the fixture records the first request before losing its response; the retry must send the same bytes and leave a single confirmation revision.

- **Scripted elapsed** starts after synthetic sign-in and locale setup and ends when the UI shows the recorded or stopped outcome. The issued-link example starts with the deep link already open for sign-in; the other examples include the entry navigation. The timer includes automation, rendering, assertions and waits. It is not a measure of active buyer handling time.
- **Corrections** count post-preview edits of the evidence before re-preview. The wrong-supplier recovery uses a separately verified replacement excerpt; the browser never guesses a replacement. Retry and rejection do not count as evidence edits. Report acceptance without correction both across all examples and among examples that record a date.
- **Writes** distinguish apply attempts, buyer changes recorded in fixture state and duplicate effects. A wrong write attempt is a premature or unexpected Procurement operation, or an apply with incorrect scope, target, revision or body. The fixture rejects it and the test fails. The suite also asserts final revision, confirmed date and original requested evidence. These are fixture observations; the pinned live lane separately verifies owner authorization, persistence and exact replay.

## Observed browser fixture run

On 2026-12-06, all 14 scenarios passed on Linux with Node 24.22.3 and Playwright 1.65.1 Chromium, running one worker. The median scripted elapsed time was **402.5 ms** across all 14 and **458 ms** across the seven that recorded a confirmation. Six were accepted without correction (6/14 overall, 6/7 among recorded cases). One evidence correction, ten apply attempts and seven recorded changes were observed, with **zero wrong write attempts, wrong recorded changes, or duplicate changes**. The stale example's newer date came from an independent fixture update, outside the buyer change count.

| Scenario | Observed outcome | Scripted ms | Corrections | Apply attempts | Buyer changes |
| --- | --- | ---: | ---: | ---: | ---: |
| Header paste | Recorded | 438 | 0 | 1 | 1 |
| Phone acknowledgment | Recorded | 555 | 0 | 1 | 1 |
| Issued-line deep link | Recorded | 415 | 0 | 1 | 1 |
| Workspace EN | Recorded | 609 | 0 | 1 | 1 |
| Workspace DE | Recorded | 481 | 0 | 1 | 1 |
| Ambiguous date | Stopped: competing dates | 224 | 0 | 0 | 0 |
| No date | Stopped: date missing | 225 | 0 | 0 | 0 |
| Wrong supplier | Recorded after verified replacement | 458 | 1 | 1 | 1 |
| Wrong line | Stopped: no match | 185 | 0 | 0 | 0 |
| Quantity mismatch | Stopped: quantities differ | 224 | 0 | 0 | 0 |
| Missing write grant | Review only | 307 | 0 | 0 | 0 |
| Owner permission denial | Apply denied | 370 | 0 | 1 | 0 |
| Stale revision | Conflict; newer date retained | 390 | 0 | 1 | 0 |
| Lost response and exact replay | Original result recovered | 424 | 0 | 2 | 1 |

## Entry decision

On the starting revision (`6cf3758`), both bare EN/DE goals opened the form but the parser rejected the same goal followed by an exact plan/order/line tuple. The issued-line link already prefilled those references. With the optional tuple, the workspace goal now opens the same form in direct mode and passes the three references once, through the existing scope-bound in-memory handoff. The buyer supplies the remaining evidence and triggers preview. The pilot asserts the same supplier, dates, variance, quantities and exact references for both entry paths, with no owner call on navigation and no change before explicit confirmation. Classic links, phone entry and paste use the existing review.

## Human evaluation

Use the same examples for a paired comparison with buyers' current process and the assisted workflow. For each example, record active handling from reading the acknowledgment through verified recording or documented exception disposition, pausing for interruptions or time waiting on external information. Record corrections, accepted-without-correction counts, wrong or duplicate committed changes and how each exception was handled. Report the two medians, sample sizes and denominators before assessing a time-saving target. Human active handling and the current-process baseline remain unmeasured.
