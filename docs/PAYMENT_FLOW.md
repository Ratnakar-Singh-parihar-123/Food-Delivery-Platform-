# Payment flow and accounting

## Provider and scope

FoodMitra currently uses Razorpay for customer food-order payments. Payment amounts and commission/payable calculations remain server-owned and use existing order financial-allocation snapshots. This implementation does not change order lifecycle, payment calculation, refunds initiation, or rider COD.

The payment gateway remains the authoritative source for captured, failed, refunded, and transfer states. Frontend callbacks and supplied amounts are not authoritative. Customer payment and webhook secrets are server-only.

## Lifecycle

1. The backend creates or reuses a Razorpay order only after checking the stored checkout total and currency.
2. The backend verifies the payment signature and fetches the payment from Razorpay before recording capture.
3. Capture requires provider status `captured`, the expected Razorpay order ID, the stored INR amount, and an exact paise total.
4. The captured payment stores provider `fee` and `tax` in paise when returned. Razorpay's `fee` includes GST; `tax` is a breakdown of that fee, not an additional amount to subtract. Missing total fee data is not assumed to be zero for settlement; the settlement is held until reconciled.
5. Payment status is synchronized from provider API responses and signed webhooks. A client callback alone cannot set payment to paid.
6. Refund confirmation is recorded only on the provider's `refund.processed` event. Partial and full refunds update payment/order state and add idempotent refund and allocation-reversal journal entries.

Current payment states in `Payment` include created, pending, authorized, processing, captured, failed, refunded, partially refunded, and reversed. New provider states are mapped only after provider evidence.

## Webhooks

- Razorpay HMAC is checked against the exact raw request body.
- Event ID has a unique index. A two-minute processing lease prevents concurrent duplicate work; a failed/expired lease can be claimed again.
- Successful events become `processed`. Failed work returns an error so Razorpay retries; event details are not trusted if signature verification fails.
- Handled payment/refund events include `payment.captured`, `payment.failed`, `refund.processed`, and `refund.failed`.
- Transfer processing/failure/reversal events reconcile food vendor settlement records. Duplicate entries use stable idempotency keys.
- Configure the signed endpoint at `/api/2026/payments/webhook/razorpay`.

## Ledger and gateway fees

`FinancialLedger` remains the mutable per-order compatibility summary. `FinancialLedgerEntry` is the append-only, paise-denominated journal for customer payment, item subtotal, delivery, tax, discount, platform fee, commission, vendor payable, gateway charges, refunds, reversals, and vendor settlement.

Provider payment fees/tax and Route transfer fees/tax are platform expenses. The tax figure is a component of the provider fee, so it is broken out in the journal but never counted twice in available-balance checks or total fee reporting. These expenses are not deducted from the vendor payable snapshot. The user-confirmed policy is that the platform absorbs these fees. The ledger's unique idempotency key prevents duplicate journal entries and rejects a conflicting reuse.

## APIs and storage changes

- Existing payment create/verify and refund APIs are retained.
- Admin food-settlement APIs are documented in [Vendor settlements](./VENDOR_SETTLEMENTS.md).
- `Payment` stores optional `gatewayFeePaise` and `gatewayTaxPaise`.
- `VendorSettlement` stores paise breakdowns and transfer-attempt history.
- `FinancialLedgerEntry` is a new append-only collection.
- `RazorpayWebhookEvent` stores attempt and lease metadata.

See [API reference](./API_REFERENCE.md) for route mounts and permissions.

## Environment and deployment

Required existing server-only variables:

- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`

New gate:

- `RAZORPAY_ROUTE_ENABLED=false` by default. Change to `true` only after Razorpay confirms Route product access, the account is eligible, and webhook/transfer setup is complete for this merchant.

MongoDB must be available for unique indexes and webhook idempotency. Configure the transfer status/reversal events in the Razorpay dashboard. Never put the key secret or webhook secret in a mobile or web bundle.

## Limitations

Repository code cannot establish that this merchant account is currently eligible for or activated on Razorpay Route. The local gate must remain false until confirmed with Razorpay. No live or test-account Route request is asserted by these code changes. Existing event-booking settlements are a separate provider flow and are not converted by this change.
