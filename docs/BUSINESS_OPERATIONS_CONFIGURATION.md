# Business Operations Configuration

Phase 13 reuses the existing versioned FinancialConfiguration record for COD and settlement policy. Admin changes create a new effective configuration and audit entry.

Key settings:
- `codEnabled`
- `codMaximumOrderPaise`
- `codRequireServiceArea`
- `weeklySettlementEnabled`
- `perOrderSettlementEnabled`
- `defaultSettlementFrequency`
- `weeklySettlementDay`
- `settlementCutoffHour`
- `minimumVendorPayoutPaise`

Vendor overrides are stored only on the vendor record and cannot change platform-wide behavior.
