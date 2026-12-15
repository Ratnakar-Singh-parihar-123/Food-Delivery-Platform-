# Vendor Settlement Frequency

The settlement system supports `per_order` and `weekly` for vendor orders. The existing per-order Razorpay Route flow remains separate and unchanged in payment rail. Weekly batch records use a separately gated RazorpayX bank-payout path; a preference or batch record is not evidence that a payout was initiated or credited.

## Eligibility, ledger, and idempotency

- A new eligible vendor settlement snapshots its effective preference, preference timestamp, and eligibility timestamp.
- Only delivered orders with eligible source settlements and immutable ledger evidence can enter a batch. Cancelled or rejected orders are excluded.
- Payable is derived in paise from `vendor_payable` ledger credits, less vendor refund deductions, plus signed authorized adjustments. Commission is already reflected in the vendor payable ledger amount and is not subtracted twice.
- A batch is held for ledger/snapshot mismatch or a negative order payable. COD orders remain out of a batch until rider remittance/admin receipt is reconciled with no outstanding, short, or excess amount.
- Each vendor and weekly period has a unique batch key. Source settlements are atomically claimed and linked to at most one batch. Per-order processing rejects weekly snapshots.
- Provider payout attempts have distinct references and idempotency keys. A late callback from an earlier failed attempt cannot change the status of a later retry. Paid is recorded only after a provider `processed` response or verified webhook; provider lookup is available for reconciliation when a payout ID is known.
- A network timeout/ambiguous provider response remains processing to prevent accidental duplicate transfers. If RazorpayX accepted a request but did not return a payout ID, reconcile in the provider dashboard or wait for its signed webhook.
- Refunds/adjustments posted after batch creation block initiation and require reconciliation. Failed provider payouts stay visible and can be retried with a new attempt key. A batch below the configured minimum remains unbatched so eligible balance can carry forward.

## API

All Admin payment routes are mounted at `/api/2026/admin/payments`; the router requires Admin authentication and payment-read permission, and mutation routes additionally require payment-management permission.

- `GET /vendor-settlements` — per-order history and statuses.
- `GET /weekly-vendor-settlements` — weekly batches and order-level breakdown.
- `POST /weekly-vendor-settlements/generate` — generate due batches; does not initiate a payout.
- `POST /weekly-vendor-settlements/:settlementId/process` — submit an eligible payout to RazorpayX.
- `POST /weekly-vendor-settlements/:settlementId/reconcile` — fetch provider status by payout ID.
- `GET /weekly-vendor-settlements/:settlementId/report` — download the order-level CSV report.

The authenticated Vendor endpoint `GET /api/2026/vendors/panel/settlements` returns the vendor's own summary, order history, weekly batches, and expected next cutoff. `PATCH /api/2026/vendors/panel/operations/settlement-preference` updates only the authenticated vendor's preference.

## Configuration and payout lifecycle

Global settings are stored as versioned `FinancialConfiguration` records. They include enabled modes, default mode, weekly day, cutoff hour/minute, IANA timezone, minimum payout in paise, and commission rules. Admin updates are validated, effective-dated, and audit logged.

Weekly payouts are disabled by default (`RAZORPAYX_PAYOUTS_ENABLED=false`). Before enabling, configure RazorpayX payout permissions, server-side Razorpay credentials, the source account number, an approved payout mode, bank-detail encryption, verified vendor bank details, webhook subscriptions/secret, and provider operational controls. Never enable this path merely to test UI behavior.

Lifecycle distinctions:

1. **Batch created** — eligible ledger rows were frozen into a weekly settlement record.
2. **Payout initiated** — RazorpayX accepted the payout request or returned an in-progress state.
3. **Provider confirmed** — RazorpayX reports `processed` through its response or authenticated webhook.
4. **Bank credited** — requires external bank/provider evidence; it is not asserted by application tests.

No live provider payout or bank credit was performed in this verification.

## Verification evidence

Commands run from `server/`:

- `npm run test:weekly-schedule` — passed.
- `npm run test:isolated` — passed the full backend unit suite and MongoDB replica-set event and weekly settlement integration tests. The runner creates an ephemeral `foodmitra_test_phase132` replica set database, drops it before/after, and does not use a production or shared development database.

The weekly integration tests exercise preference switching without rewriting old snapshots, ledger aggregation, commission/refund/adjustment accounting, cancelled-order exclusion, unreconciled and later-reconciled COD, minimum-threshold carry-forward, period duplicate prevention, concurrent payout claims, duplicate callback idempotency, failed payout retry with a new key, stale callback isolation, and rejection of unverified bank details. The provider is injected in tests; no external transfer occurs.

The Vendor App tests passed (7 suites, 18 tests). Targeted Admin Panel ESLint passed and `npm run build` passed; Vite reported its existing large-chunk advisory. RazorpayX production configuration and real payout confirmation remain external verification blockers.
