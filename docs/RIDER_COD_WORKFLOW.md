# Rider COD Collection and Deposit Workflow

## Overview

Cash-on-delivery (COD) collections, rider balances, and deposits are separate from online customer payments and vendor settlements. Amounts are stored as integer INR paise. Rider identity comes from the authenticated rider session; clients cannot choose a rider ID for collection or deposit operations.

MongoDB transactions are required for financial mutations. Deploy on a replica set or sharded cluster with transaction support. The application intentionally fails financial writes if a transaction cannot be started; it does not fall back to non-transactional balance updates.

## Collection and assignment

1. A COD order must still be unpaid (`payment.method === "cash"` and `payment.status === "pending"`).
2. Before assignment/acceptance, the backend atomically reserves the COD amount against a rider only when outstanding COD, existing reservations, and deposits awaiting verification are all zero. The amount must be positive and within `riderCashLimitPaise` in the active financial configuration.
3. This reservation check is shared by rider acceptance, manual admin assignment, and automatic assignment paths. Prepaid orders do not reserve cash and are not blocked by COD balances.
4. A COD collection is recorded only after the assigned rider completes delivery with a valid delivery OTP. In one transaction the order is marked paid, the reservation is converted to outstanding cash, and an append-only `rider_cod_collection` ledger entry is written. Unique order-level collection records and conditional updates make retries idempotent.
5. Cancellation/reassignment releases a reservation. The backend checks the current reservation and supports legacy reservations that had already been included in the outstanding counter.

Riders with outstanding cash, a COD reservation, or a deposit pending verification cannot receive a new COD-eligible order. The atomic rider update prevents two concurrent COD assignments from both passing the eligibility check.

## Rider APIs

All routes below require a valid authenticated rider session:

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/rider/earnings?page=1&limit=25` | Rider earnings plus COD balances, today's collections, order-wise collections, and recent deposits |
| `POST` | `/rider/cash/remittances` | Submit a deposit for admin verification |

Deposit requests accept `amountPaise` (positive safe integer), optional `reference` and `notes`, and an idempotency key (body field or `Idempotency-Key` header). The key must be 8–128 permitted characters and reuse with different request data returns a conflict. The service reserves the requested amount from available collected cash so duplicate/pending requests cannot exceed the rider's balance.

## Admin and cashier workflow

Admin/cashier routes are mounted under `/admin/payments` and require the existing admin role guard:

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/admin/payments/rider-cash-remittances` | Paginated deposits and rider details, with status filters |
| `POST` | `/admin/payments/rider-cash-remittances/:remittanceId/confirm` | Verify a pending deposit |
| `POST` | `/admin/payments/rider-cash-remittances/:remittanceId/reject` | Reject a pending deposit; a reason is required |
| `GET` | `/admin/payments/rider-cod/report` | Filtered rider totals, order collections, deposits, and daily reconciliation |

A rider cannot call verification endpoints. Confirmation conditionally claims only pending deposits and transactionally reduces outstanding, collected, and pending-deposit balances, allocates verified cash to oldest outstanding order collections, appends a `rider_cash_deposit` ledger entry, and records the verifier and timestamp. Rejection releases only the pending-deposit reservation; outstanding COD remains. Both operations preserve history and reject duplicate processing.

## Legacy allocation rollout

Older confirmed deposits may not have per-order allocations, and historical collection rows may not have `remittedAmountPaise`. Backfill these before enabling the new workflow so new deposits do not allocate against cash already deposited:

1. Back up the database and deploy the schema/service changes.
2. Ensure MongoDB transactions are available.
3. Run `cd server && npm run migrate:rider-cod-allocations` to inspect and print the proposed allocations without writes.
4. Investigate any rider reported as having more confirmed deposits than recorded collections. The script aborts that rider's transaction rather than fabricating order allocations.
5. After review, run `cd server && npm run migrate:rider-cod-allocations -- --apply`.
6. Rerun the dry run; it should report zero remaining legacy confirmed deposits.

The migration allocates each legacy confirmed deposit to oldest collected orders, preserves existing partial allocation amounts, marks fully allocated collections remitted, and is safe to rerun. It does not alter aggregate rider balances; reconcile those separately against verified cash/deposit evidence before reopening COD assignment.

## Ledger and audit

`FinancialLedgerEntry` is append-only and uses unique idempotency keys:

- `rider_cod_collection` (debit): cash collected by the rider for a delivered order.
- `rider_cash_deposit` (credit): cash verified by an authorized admin/cashier.

Entries include the rider and order/collection or remittance references where applicable. Admin confirmation and rejection are also written to the existing audit log. Legacy confirmed remittances are backfilled to collection allocations by the migration above; no historical ledger entries are invented by that migration.

## Reporting, errors, and operational notes

The Admin Rider Finance view and `GET /admin/payments/rider-cod/report` provide rider/date/order filters, pagination, order-level remaining cash, pending/verified/rejected deposit totals, and date-grouped reconciliation. Rider earnings exposes balance, today's COD collections, available-to-deposit cash, collection history, and deposit status.

Invalid amounts, oversized deposits, invalid idempotency keys, unmatched order balances, stale deposit state, or insufficient rider counters return an error and do not clear balances. Transaction support, unique indexes on collection order IDs and rider/idempotency keys, and the ledger idempotency index are required. Provider cash-deposit confirmation remains a physical cash verification by authorized staff; no bank or payment provider is simulated.

## Verification limits

The automated COD service tests use mocked model calls. They verify the reservation gate and FIFO partial deposit allocation but do not replace replica-set concurrency/integration testing. No live deposit, cashier verification, or production MongoDB transaction was performed.
