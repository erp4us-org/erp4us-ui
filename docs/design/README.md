# Workspace patterns

Start with the question the person needs to answer. For example, on a purchase
order, show what was ordered, what arrived and what is still open. Keep the
order reference and supplier visible. A receipt is a separate, confirmed action.

## Find the work

- Use the one search at the top for records, questions and the assistant.
  Lists register [their search context](../../src/page-search.ts) and structured filters
  there. A question, filter or link never changes a record.
- [The sidebar](../../src/shell-sidebar.ts) holds modules and their text entries.
  The folded rail opens a popover. On phones **Menu** opens the same tree in a
  drawer. Keep focus visible and return it to **Menu** when the drawer closes.
- Keep the breadcrumb below the header. Use links for destinations, tabs only for
  two to four views of one record. Match the company and organization to the
  verified session. Clear old results on a scope change.

## Review a record

Use [ProcessStrip](../../src/process-strip.ts) for the business process below
the breadcrumb. [RecordLayout](../../src/record-layout.ts) keeps the
[work steps](../../src/task-navigator.ts) beside the scrolling work when there is
space. In a narrow area they move above it. A visit never marks work complete.
See [Goods receipt](../../src/goods-receipt.ts) for expected quantities,
recorded receipts and remaining quantities.

Use **Article** and **Article no.** in English. Give tables named headers and
keyboard access to overflow. Show who did a step and when only if the service
supplies those facts. Keep unknown, denied, stale and empty results distinct.
The assistant can prepare an action; the user reviews and confirms it and the
owning service checks permission and revision.

## Give feedback once

Show record state inline with a warning mark on its step, a system-wide message
in one slim banner below the header, the result of your own action in a toast,
and later events in notifications linking to the record.

Use the [shared tokens](../../public/brand/tokens.css) and
[translated labels](../../src/messages.ts). Check both languages, themes, narrow
layouts, keyboard focus and the [mock](../../README.md#mock-first-ui-development).
Previous captures, recordings and sketches in this directory tree are historical
examples; use the running mock to review the current layout.
