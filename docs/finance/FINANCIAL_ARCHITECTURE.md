# Financial architecture

## Table of contents

1. Money states
2. Snapshot and ledger
3. Payment flow
4. COD custody
5. Settlement

## Money states

1. Customer collected: online capture or COD marked paid.
2. Rider held: rider cash outstanding/reserved.
3. Admin physically received: only after confirmed handover.
4. Vendor payable: server-calculated settlement less commission/refund.
5. FoodMitra earned: configured commission/platform earnings, not customer gross.
6. Vendor settled: provider transfer/Admin status confirmed paid.

## Data model

- `Payment`: provider lifecycle.
- `FinancialLedger`: per-order summary.
- `FinancialLedgerEntry`: append-only paise journal.
- `VendorSettlement`: per-order vendor payable and provider attempt state.
- `RiderCashCollection/Remittance`: COD custody/handover.
- `FinancialConfiguration`: effective-dated settings.

## Paise rule

New financial fields suffixed `Paise` are integers. Legacy fields may remain rupee-valued numbers. Convert between paise and display currency only at the boundary.
