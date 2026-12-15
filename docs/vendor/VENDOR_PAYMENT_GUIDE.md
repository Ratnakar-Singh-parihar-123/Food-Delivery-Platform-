# Vendor payment guide

## Implemented balances

- `VendorSettlement`: gross amount, commission, refunds, net payable, status, provider transfer/attempt fields.
- `FinancialLedger`: order/payment snapshot and platform commission.
- Rider/food COD is separate from a vendor settlement and becomes relevant after collection/remittance rules apply.

## Transfer status

Settlement status includes pending, eligible, processing, paid, failed, held, reversed, and partially reversed depending on model. A vendor should not treat a provider "processing" or "held" state as settled funds.

## Live payout

Razorpay Route transfer processing requires enabled Route support, verified linked account, verified bank details, a delivered order, and a captured/partially refunded payment. It is not a demonstration of live funds without provider activation.
