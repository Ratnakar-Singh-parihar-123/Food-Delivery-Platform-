# Commission calculation

## Applicable configuration

Global effective-dated configuration is in `FinancialConfiguration`. Food commission supports:

- `enabled`
- `type`: `percentage` or `fixed`
- `rateBps`
- `fixedPaise`

Vendor override rules can apply to food, table, event, and room contexts where implemented. Tiffin has a dedicated commission fallback/override.

## Formula

For percentage commission:

`commissionPaise = floor(commissionBasePaise * rateBps / 10000)` (backend money utilities should be the implementation authority).

For fixed commission:

`commissionPaise = fixedPaise`, subject to backend limits/caps.

## Vendor payable

The financial snapshot captures commission inputs and vendor payable at capture. Later configuration edits do not rewrite history.

No repository-wide default commission rate should be invented. Inspect `FinancialConfiguration` seed or Admin configuration for the active deployed values.
