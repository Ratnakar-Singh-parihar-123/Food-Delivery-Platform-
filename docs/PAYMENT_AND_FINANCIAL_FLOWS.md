# Payment and financial flows

## Food-order payments

1. The customer creates or selects a checkout; server pricing snapshots are stored in the `Order`/`ParentOrder`.
2. `POST /api/2026/payments/create-order` calls server-side Razorpay order creation. Existing order IDs are reused only after provider amount/currency checks.
3. The client returns the Razorpay order/payment/signature values to `POST /api/2026/payments/verify`.
4. The backend verifies HMAC using the server secret, ties the order to the authenticated customer, and records the payment through payment services.
5. Webhooks are signature-checked against the raw body and update captured/failed/refund/transfer state. Event IDs are idempotent and failed/expired processing leases can be retried.

The client payment callback is not authoritative. Never activate a payment-dependent operation solely from a frontend success callback.

## Commission snapshots

- Global commission rules are stored in effective-dated `FinancialConfiguration`.
- Vendor overrides can specify enabled state, percentage basis points, or fixed paise for food orders, table reservations, and event bookings where implemented.
- Tiffin House food commissions have a dedicated override with global Tiffin fallback.
- At payment/order capture, the applicable configuration version, commission type/rate/fixed amount, commission, and vendor payable are saved into the transaction snapshot.
- Later configuration changes must not rewrite historical snapshots.

## Food-order settlement

Food delivery settlement eligibility is based on food order lifecycle/delivery state. `VendorSettlement` and `FinancialLedger` hold order-associated records, and `FinancialLedgerEntry` is the append-only paise journal. Production Route settlement details, activation gate, and reconciliation are documented in [Vendor settlements](./VENDOR_SETTLEMENTS.md). Event advances remain a separate flow.

## Event advance settlement

Event advance settlements use a separate `EventSettlement` record keyed to the event booking/payment.

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> approved: Admin after event completion
  approved --> processing: transfer claimed
  processing --> approved: partial transfer confirmed
  processing --> completed: remaining balance transferred
  processing --> failed: provider failure
  failed --> approved: Admin re-approval
  pending --> cancelled: Admin cancels before transfer
  approved --> cancelled: Admin cancels before transfer
```

The record stores gross advance, commission snapshot, vendor payable, refund amounts, settled amount, remaining balance, provider references, idempotency key per attempt, and audit history. Values suffixed `Paise` remain integer paise in storage/API and are converted once for UI display. Refund deductions reduce vendor payable; settlement cannot exceed the remaining payable amount. An ambiguous transfer response remains processing for reconciliation rather than risking duplicate payout.

## Refunds and limitations

- Food refunds are requested against an order/sub-order, reviewed by Admin, and updated from provider events. Refund status is distinct from payment status.
- Event booking includes a late payment/capacity-hold-expiry refund path. A general customer event cancellation/refund endpoint is not present in the inspected route set.
- Table reservations currently use `not_required` payment and zero booking fee; no paid reservation workflow is active.
- Admin approval creates an approved Rider payout record, but processing it currently returns HTTP 503 with an explicit "bank payout integration is not configured" response; do not describe it as a completed bank payout.

## Verification status

The implementation has not been enabled against a live provider account. `RAZORPAY_ROUTE_ENABLED` defaults to false. No live Route eligibility or merchant activation can be established from repository configuration. Mocked local lifecycle tests do not prove a provider transfer was sent. See [Payment flow](./PAYMENT_FLOW.md), [Vendor settlements](./VENDOR_SETTLEMENTS.md), and [Testing and known issues](./TESTING_AND_KNOWN_ISSUES.md).
