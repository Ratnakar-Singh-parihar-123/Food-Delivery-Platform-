# Vendor payable calculation

## Stored fields

`VendorSettlement` stores:

- `grossAmount` / `grossAmountPaise`
- `commission`
- commission type/rate/fixed values
- tax/additional/gateway values
- refund and vendor refund amounts
- `netPayable` / `netPayablePaise`

## Calculation concept

Vendor payable is derived from the order's vendor food subtotal and the captured commission/refund snapshot. Refund deductions reduce the vendor share according to backend allocation. Do not calculate it from live configuration.

## Example

If a sub-order subtotal is ₹1,000 and the captured commission is ₹150, the gross payable before refund is ₹850.00. If a ₹100 vendor refund share is recorded, net payable becomes ₹750.00. These values do not establish a default commission; they are a formula example only.
