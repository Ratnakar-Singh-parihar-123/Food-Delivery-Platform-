# Vendor food-order settlements

## Provider capability and activation

Razorpay Route supports linked accounts and payment-bound transfers in India subject to merchant eligibility and provider activation. Storing vendor bank details is not provider onboarding. A Razorpay linked account must have a matching vendor reference, active Route product configuration, a provider-verified settlement account, and locally verified bank details. The documented cooling period is 24 hours after linked-account creation.

The repository cannot confirm Route activation or regulatory/merchant eligibility for the current business account. `RAZORPAY_ROUTE_ENABLED` therefore defaults to `false`; it must only be enabled after provider confirmation. When disabled, settlement attempts are held and no transfer API is called.

## Settlement lifecycle

Food settlement records remain one-per-order, use the existing server-calculated financial snapshot, and require delivery confirmation. Eligible vendor net payable is transferred from the captured customer payment using Razorpay Route `payments.transfer`; the old platform-balance `transfers.create` method is no longer used for food-order settlement.

Settlement statuses include pending, eligible, processing, paid, failed, held, reversed, and partially reversed.

- `held`: Route is disabled, provider account/bank verification is incomplete, the 24-hour cooling period remains, payment fee data is missing, or the captured balance/allocation does not safely cover the transfer.
- `processing`: a provider request was accepted or its outcome is ambiguous. It is not safe to start another transfer.
- `paid`: only an authoritative provider `processed` response/event matching payment, recipient, amount, and INR currency can confirm payment.
- `failed`: provider has confirmed failure. Admin may retry this state; each retry creates a new attempt.
- `reversed` / `partially_reversed`: provider-confirmed reverse amounts are journaled by incremental paise amount.

An API timeout or ambiguous result intentionally remains `processing`; it is not automatically retried. Admins must reconcile it with Razorpay before taking any further action. A transfer response not found in reconciliation does not mark a settlement failed and does not make it retryable.

A refund recorded after a vendor transfer has started or completed does not trigger an automatic debit from the vendor's bank account. The refund and vendor-payable deduction are journaled, while the existing transfer remains processing/paid until provider evidence changes it. Reconcile the vendor balance before initiating any new settlement; do not treat a customer refund as proof that an existing vendor transfer was reversed.

## Financial breakdown and fee policy

The vendor's payable continues to use the existing immutable server snapshot. Payment and Route transfer fees/tax are recorded in separate paise journal entries and absorbed by the platform; they are not subtracted from vendor payable. Razorpay `fee` includes GST and `tax` is a component breakdown, so the tax amount is not double-counted against available payment balance. For multi-vendor parent orders, captured-payment fees are apportioned by each suborder's captured amount using integer paise allocation.

`VendorSettlement` preserves rupee fields for existing clients and adds paise totals, gateway fee allocations, and provider attempt history. `FinancialLedgerEntry` records idempotent payment, payable, commission, fee, refund, settlement, and reversal entries. Existing `FinancialLedger` remains the compatibility summary.

## Linked-account association and verification

Admin endpoints under `/api/2026/admin/vendors`:

- `GET /:vendorId/linked-account` returns account-configured, provider verification, bank verification, and Route status only; it does not return bank account data or the linked-account ID.
- `PATCH /:vendorId/linked-account` accepts `accountId`, `reason`, and optional `entityType=tiffinHouse`. It fetches the account from Razorpay and checks its Route type/reference, product activation, settlement-account verification, and creation time. A frontend `providerVerified` boolean is not accepted. Admins can explicitly remove an association with `{ "clearAccount": true, "accountId": "", "reason": "..." }`; this disables future transfers and does not reverse transfers already in flight or completed.
- `PATCH /:vendorId/bank/verification` remains the admin bank-verification control. Changing vendor/Tiffin House bank details clears the prior linked account and requires re-association.

## Processing and reconciliation APIs

Admin + `payments:manage`:

- `POST /api/2026/admin/payments/vendor-settlements/:settlementId/process` claims an eligible, failed, or held record and attempts a Route transfer only after all guards pass.
- `POST /api/2026/admin/payments/vendor-settlements/:settlementId/reconcile` fetches transfers for the captured payment, matches only known attempt IDs/references, and applies provider-confirmed outcomes. It never initiates a transfer.

Vendor settlement history remains restricted to the authenticated vendor. Bank details and provider linked-account IDs are not included in vendor history responses. Earnings reports gateway payment fees and Route transfer fees separately; these fees are absorbed by the platform and do not reduce vendor payable. Admin settlement history includes provider references for authorized reconciliation.

## Retry and duplicate protection

- A conditional database update claims a settlement once; concurrent process requests cannot both start transfers.
- A new transfer attempt is created only after the previous attempt has an authoritative failed state. Ambiguous transfers remain processing.
- Cumulative prior transfers are checked against captured payment balance after gateway fees.
- Webhook event IDs, attempt IDs, provider transfer IDs, and append-only journal idempotency keys prevent duplicate state changes/entries.
- Bank account changes invalidate the old provider association.

## Deployment and environment

Set the existing Razorpay server credentials and signed webhook secret as documented in [Payment flow](./PAYMENT_FLOW.md). Set `RAZORPAY_ROUTE_ENABLED=true` only after Route enablement is confirmed by Razorpay. Ensure the MongoDB indexes are created before serving settlement/webhook traffic. Subscribe to payment, refund, and transfer processed/failed/reversed events and retain webhook delivery retries.

No automatic payouts are fabricated. No live provider eligibility, linked-account onboarding, test transfer, or production payout has been claimed.
