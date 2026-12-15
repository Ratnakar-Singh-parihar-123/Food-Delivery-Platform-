# Financial reconciliation report

## State separation

The implementation separates these financial states:

1. **Rider custody** — `RiderCashCollection` and rider `cashOutstandingPaise`.
2. **Rider handover pending** — `RiderCashRemittance.status=pending`.
3. **Physical/Admin receipt** — `RiderCashRemittance.status=confirmed` and `physicallyReceivedPaise`.
4. **Vendor COD attribution** — `VendorCodLedger`.
5. **Vendor payable** — effective order snapshot and `VendorSettlement.netPayablePaise`.
6. **Vendor settled** — provider-confirmed `VendorSettlement.status=paid` and ledger entry.

Receiving a remittance does not settle the vendor automatically.

## COD workflow

- COD reservation increments rider reserved cash.
- OTP-verified delivery creates the cash collection and vendor ledger attribution.
- A remittance is pending until Admin physical verification or provider capture.
- Partial remittances allocate to the oldest outstanding collections.
- Short receipts keep the unreconciled amount in outstanding custody.
- Excess receipts are recorded as a remittance discrepancy.
- Duplicate remittance idempotency keys prevent duplicate submissions.
- Admin confirmation can record `physicallyReceivedPaise`.

Key files:

- `server/services/riderFinancialService.js`
- `server/models/VendorCodLedger.js`
- `server/models/RiderCashCollection.js`
- `server/models/RiderCashRemittance.js`
- `server/controllers/adminPaymentController.js`
- `server/controllers/vendorCodController.js`

## Registration fees

Registration fee payment verification:

1. Creates an idempotent registration payment record.
2. Creates a Razorpay order.
3. Verifies callback HMAC.
4. Fetches Razorpay payment state.
5. Requires `captured`, exact paise amount, INR, and matching order ID.
6. Records webhook-captured or failed provider state.

Manual screenshots are not verification. Live provider verification remains pending.

## Event refunds

The event model stores cancellation eligibility, refund status and provider refund reference. Refund creation is idempotency-keyed by booking ID. A provider refund webhook updates the existing refund and event booking. Duplicate webhook event IDs are handled by `RazorpayWebhookEvent`.

Live gateway refund evidence is pending.

## Vendor settlement

Vendor settlement remains separate from COD remittance. Route processing requires:

- Delivered order
- Captured/partially refunded payment
- Verified linked account
- Verified bank details
- Enabled Route configuration
- Unambiguous provider transfer reference

No settlement is marked paid by the UI callback alone.
