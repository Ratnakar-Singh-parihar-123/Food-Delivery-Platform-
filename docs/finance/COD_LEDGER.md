# COD ledger

## Collection

At COD delivery, the backend creates/updates `RiderCashCollection` with `amountPaise`, changes it to `collected`, moves rider balance from reserved to outstanding, updates Order payment to `paid`, and appends a ledger entry.

## Handover

Rider submits `RiderCashRemittance` with amount and allocations. Admin confirms or rejects the remittance.

Partial remittances are supported by allocation amounts and remitted totals. Confirmation must reconcile only the submitted amount, not all outstanding cash unless full outstanding value is submitted.

## Vendor-wise attribution

`VendorCodLedger` stores one COD record per order and separates:

- collected amount held in rider custody
- remitted amount submitted to Admin
- physically received amount verified by Admin
- outstanding rider/admin-reconciliation amount
- vendor payable and vendor settled amounts

The Admin COD report adds `byVendor` totals. A rider remittance does not change vendor settlement status. Vendor settlement is tracked independently through `VendorSettlement`.

Admin confirmation accepts an optional positive integer `physicallyReceivedPaise`. If physical receipt is below the submitted amount, the remainder is recorded as short. If physical receipt is above the submitted amount, the excess is recorded in the remittance discrepancy fields and does not create an additional rider-to-vendor allocation.

## Example

Order grand total 480 INR:

- Customer collects none through provider.
- Rider holds 48,000 paise after delivery.
- Rider submits 30,000 paise.
- Admin confirms 30,000 paise.
- Rider outstanding becomes 18,000 paise.

Use integer paise for the calculation; this example is not a commission/value-rate rule.
