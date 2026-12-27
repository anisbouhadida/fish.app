# Fish.app · Related balances · Milestone 2

Implemented locally. This extends the [ledger](../tasks/balances-ledger-plan.md), [V1 balance rules](fish-app-v1.md) and [write model](fish-app-technical-design.md#data-and-write-model).

## One decision at the point of editing

Start from any affected holding. For an ordinary Add, Update or Close, keep the existing fields, keyboard behavior, validation and independent save. The only addition is **+ Include another balance**. A lost asset can still be closed on its own. Paying a debt down to zero keeps it open unless the user chooses Close.

Open a searchable picker in the selected currency. Include namesake references, category, institution, amount and valuation date, plus **New asset** and **New liability**. Omit duplicates. Dismissing the picker preserves focus, scroll position and all typed values. Selecting a second holding opens the related editor within Balances. Keep the ledger typography, aligned amounts and visible action labels. Stack rows on phones. Give each control a unique ID and a holding-specific accessible name.

All writes share one effective date and one currency. Changing the date refreshes every dated balance, eligibility and preview. Retain deliberate inputs, flag invalid choices and reset confirmations. Require separate saves for different write dates or currencies. No currency conversion, matching by coincidence, compulsory reason or automatic adjustment of another account.

| Choice | User supplies | Effect |
| --- | --- | --- |
| Update | Full resulting value or amount owed | Append one dated valuation. A missing first balance can be entered here. |
| Close | Date shared by the group and final balance, zero for debt | Record the final value for history. Exclude the holding from that date. No automatic proceeds or payoff. |
| New asset or New liability | Usual details and opening value | Create the holding and its first dated valuation together. |
| Already updated | Explicit selection of one saved entry with date, save time and value | Link that exact entry for context. Leave its balance, date and original receipt untouched. |
| Exclude | Nothing | Remove the row from this draft only. |

Offer **Already updated** for an entry on or after the effective date through today, including an existing closure. Offer the winning entry on each date, with same-day ties resolved by save order. A later record gets a clear label such as “Saved 14 Nov. September’s balance won’t change.” Never backfill from it. If the user knows the earlier balance, they can choose Update for that date instead. A closed holding permits a correction strictly before closure or a valid reference. It cannot be closed twice.

Keep typed values when switching actions. Send only fields for the selected action. Require at least two distinct participants and one write. A single write with references stays grouped. One write alone returns to the original single editor with its values. Preserve group-only notes in the draft if the group is rebuilt. A reference alone cannot be saved.

## Review before saving

Show the optional note, write and reference counts, then **Recorded net worth**, **Change from this save** and **Net worth after saving**. Use the selected currency across all holdings. A reference is already included wherever its recorded date makes it eligible. Its contribution to the adjustment is zero. Do not label the adjustment as profit, loss, income or saving.

For backdated saves show two clearly dated comparisons, the selected day and today. Use the last eligible entry for each holding independently at each date. Show “No earlier balance” for a missing value. If the currency has no prior position, show only the resulting total. A recorded zero is a valid starting point. Preserve later valuations. A historical correction may affect later daily points until the next valuation of that holding.

List closures by name with their final balances and require an explicit confirmation covering those rows. Reject a closure before any later valuation or in or before the last recorded savings month. Warn when an update or closure would cause a previously eligible emergency reserve portion to be excluded, and show the amount. Keep the designation for review in Emergency fund. Do not create, move or edit budget actuals, savings activity or reserve portions.

Use one **Save together** action. Enter in a field never submits the group. Focus the first invalid field and announce the error. Keep the draft protected across picker dismissal, refresh, navigation and date rollover. After success announce what was saved, refresh ledger, history and affected summaries, and restore focus to the starting row or archive summary. If the starting row was excluded, focus the first saved row or its archive.

## Write and recovery contract

Keep `save_holding`, `cancel_holding_save`, legacy `save_review` and their existing responses compatible. Add one authenticated `save_balance_group(p_request_id uuid, p_group jsonb, p_today date)` and a matching `cancel_balance_group_save(p_request_id uuid)`. Use one database transaction and the same owner transaction lock as individual saves, legacy reviews, savings and reserve edits. Resolve the request before rechecking the ledger. Never loop over the public single-save operation. Its intermediate totals, individual comparisons and individual retries would make the result order-dependent. [PostgreSQL transactions](https://www.postgresql.org/docs/current/tutorial-transactions.html) and [transaction locks](https://www.postgresql.org/docs/current/explicit-locking.html#ADVISORY-LOCKS).

1. **Intent.** Freeze one request UUID and the submitted body. Include the date, currency, optional note, preview date, expected current and dated totals including null, and ordered rows with stable client IDs. Each existing row includes its holding ID and both expected entry IDs, current and as of the date, with explicit null for missing. A reference also supplies the exact entry ID. A new row carries the usual creation fields. Carry applicable confirmations and the reserve consequences reviewed by the user. Use integer minor units and integer milligrams. Check signed differences with exact arithmetic.
2. **Validate under the lock.** Derive ownership from the session. Check action-specific fields, unique client IDs and holdings, date, currency, current and dated versions, reference ownership, membership and winning entry on its own day. Reject stale versions even when amounts match. Recompute both preview baselines and reserve consequences to catch edits outside the selected rows. Require a fresh review for a changed preview day on a first submission. Reuse the single-save classification, amount, due, gold, unchanged confirmation, closure and savings rules. Fail the entire group on an invalid row.
3. **Apply as a unit.** Capture both starting totals before any row changes. Create new holdings and append one entry per write with the selected day's prior amount. Apply closures. Validate supported asset and liability totals on every affected day against the complete result, including subsequent carried values. Capture both resulting totals. Roll back all rows, links, closures and the receipt together on any error.
4. **Receipt.** Use the owner and request UUID as the group key. Store one immutable request and result in `finance.balance_groups` and one member per holding in `finance.balance_group_items`. Enforce owner-scoped keys to the group and exact holding and entry, distinct holding and client IDs per group, and at most one originating group per written entry. A saved entry may be referenced many times. Index entry lookups. Apply owner-only RLS, restricted grants and caller privileges with a fixed search path. No browser access to private tables outside the existing API model. [Supabase row security](https://supabase.com/docs/guides/database/postgres/row-level-security).
5. **Result.** Return the group ID, saved time, currency, effective and preview dates, frozen dated and current before/after totals, whether the group affected the current position and each client ID mapped to its action, holding ID, entry ID and current effect. Validate the response in the Angular service. Never derive an original receipt from a later snapshot.
6. **Retry or cancel.** A concurrent duplicate waits for the first outcome. Replay an identical committed request before date or version checks, including after midnight. Reject different content under the same key. Cancellation under the same lock returns the committed receipt or persists a cancellation marker that blocks a late save. On timeout, malformed response or failed reload, freeze the submitted draft and retry or reconcile with that same key. Do not permit ordinary navigation to silently discard an uncertain save. Clear private UI state on sign-out or owner change.
7. **Conflict.** Return a stable reason and relevant client row ID for validation or stale data without exposing another owner's details. Preserve all input, highlight affected rows, hide obsolete comparisons and refresh versions, references and both totals. Never substitute a different reference automatically. Require review and a fresh request ID after a definite rejection. Never resubmit automatically.

## History and corrections

- One group is one comparison. Use the last write order in the group to order it against individual saves and legacy reviews. A group affects the current comparison if any write becomes current, even when the net change is zero. A history-only group preserves the previous current comparison. Ignore references for ordering, cutover, added holdings and valuation history.
- Include group writes in the independent tracking cutoff, daily positions and `finance.was_carried`. Ensure `daily_net_worth` excludes these writes from legacy attribution, keeps one closing point per currency/day and skips superseded comparisons. Preserve compatibility for existing readers. Support multiple new holdings in the Angular history model, which currently has one `addedHolding` slot.
- Expose stable entry IDs and linked group IDs in paged holding history. Open the same receipt from any written or referenced entry, including a closure in Closed holdings. Show **Saved together** and **Already updated** separately. A reference never creates another valuation. Keep earlier unlinked entries and frozen reviews intact.
- Correct an amount by appending an independent or grouped valuation on the intended date. The later save wins a same-day tie. Keep the original receipt, links, amounts and note intact. Show when an entry has since been superseded on its date. Never replay the other rows, reopen a holding or alter its final closure. Undoing a closure, editing receipts, linking only past entries and cross-currency groups are deferred.

## Acceptance cases

All examples use EUR. Amounts below are shown in major units.

| Scenario | Expected result |
| --- | --- |
| House 250,000, checking 10,000 and mortgage 100,000 | Close house and mortgage, set checking to 155,000. From any starting row, three writes produce 160,000 → 155,000, change −5,000. |
| Checking already saved at 155,000 | Two closures and one link produce 305,000 → 155,000, change −150,000. Checking history gains no valuation. |
| September sale, checking now 158,000 in November | If checking was 10,000 in September, a November link alone leaves September checking at 10,000. Entering 155,000 explicitly for September gives September net 155,000. Both paths retain November checking and result in current net 158,000. |
| Old phone 300, checking 1,000 | Close phone, create replacement at 900, update checking to 400. Net stays 1,300. A retry creates no second phone. |
| Pay off a 100,000 loan from 120,000 cash | Close loan at zero and set cash to 20,000. Net stays 20,000. A further 50 paid reduces net by 50. |
| Split 1,000 across two new accounts | Set source to zero, create 400 and 600. Net stays 1,000. Both new accounts are identified. Reversing input order gives the same total. |
| Partial sale, lost asset, last closure | A partial sale can update two open holdings. A lost asset can close alone. Closing the last position records zero. |

Verify first position versus recorded zero, mixed current and historical effects, same-day corrections, gold weight, missing debt portion, savings month conflicts and reserve exclusions. Exercise invalid last row rollback, simultaneous single and grouped writes, changed references, double submit, cancellation races, lost responses, rollover, anonymous and second-owner attempts, migration from existing data, export and restore with links and cancellation markers. Update generated types, API checks, synthetic cleanup and recovery scripts. Run the [handoff checks](next-iteration-handoff.md#verification-commands) and the full Milestone 1 regression set before release.
