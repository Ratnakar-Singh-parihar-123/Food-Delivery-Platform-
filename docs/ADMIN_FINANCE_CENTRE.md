# Admin Finance Centre

## Overview

The Admin Finance Centre adds a read-only, date-filtered view over existing payment, settlement, ledger, refund, and rider COD records. It reuses the established financial models and services; it does not create transactions, change payment calculations, approve deposits, or mark transfers paid.

The Admin Panel screen is available at `/admin/finance`. Existing vendor settlement, refund, and rider COD verification workflows remain in their current screens and are linked from the overview.

## Metrics and reconciliation rules

All new API amount fields ending in `Paise` are integer paise.

- **Captured online payments:** only `captured`, `partially_refunded`, and `refunded` payment records are aggregated. Failed and pending payments are reported separately and are not included in captured totals.
- **Vendor liabilities:** pending liability includes settlements in `pending`, `eligible`, `processing`, and `held`; paid settlements are shown separately. Failed settlements are excluded.
- **Commission:** uses persisted `FinancialLedger` commission values, not a second commission formula. Net commission reflects the stored platform-fee/refund adjustments.
- **Gateway / Route fees:** gateway fees and Route transfer fees/taxes are separate. Gateway fee figures are sourced from payment records; fee tax is included where the provider fee field includes it.
- **Refunds:** only completed refunds are included in completed-refund totals.
- **Rider COD:** period collection/deposit flows are distinct from current outstanding/reserved balance snapshots. None of these are platform revenue.
- **Reconciliation:** compares existing internal payment and ledger/settlement references. Findings are read-only samples capped at 100 per category. A sample count is not an authoritative total issue count.

Legacy records may omit paise values, fee fields, provider references, or capture timestamps. Where implemented, amount/date fallbacks use existing rupee values or creation timestamps. Missing fee or reference values are surfaced rather than invented.

## APIs

All endpoints are under `/api/2026/admin/payments` and require `protectAdmin` plus the `payments:read` permission.

| Method and path | Purpose |
| --- | --- |
| `GET /finance/overview` | Period metrics for payments, settlements, fees, commission, refunds, COD, and a payment-ledger comparison. |
| `GET /finance/payments` | Paginated online payment records. Supports `startDate`, `endDate`, `vendorId`, `status`, `paymentMethod`, `orderId`, `page`, and `limit`. |
| `GET /finance/commission` | Paginated stored commission breakdown and summary; supports date range, vendor/order filters, page, and limit. |
| `GET /finance/reconciliation` | Read-only sampled payment/ledger, provider-reference, duplicate-reference, and vendor-transfer findings. |
| `GET /finance/reports` | Authorized report data or download. Accepts `type`, `format`, `startDate`, and `endDate`. |

Supported report types: `daily`, `monthly`, `payments`, `vendor-settlements`, `commission`, `rider-cod`, `refunds`, and `reconciliation`. Formats are `json`, `csv`, and `pdf`. File exports are capped at 5,000 rows and CSV formula-like cells are escaped.

Existing APIs continue to own operational workflows:

- Vendor settlements and provider status reconciliation: `GET /vendor-settlements`, `POST /vendor-settlements/:settlementId/process`, `POST /vendor-settlements/:settlementId/reconcile`.
- Rider COD and deposits: `GET /rider-cod/report`, `GET /rider-cash-remittances`, `POST /rider-cash-remittances/:remittanceId/confirm`, `POST /rider-cash-remittances/:remittanceId/reject`.
- Refund requests: existing `/refunds` endpoints.

Mutation APIs continue to require `payments:manage`. Deposit verification remains in the existing authorized workflow and is not duplicated here. Export requests are recorded in the existing admin audit log.

## UI

The Finance Centre provides overview metrics, searchable/filterable paginated online payments, persisted commission reporting, read-only reconciliation samples, and CSV/PDF report downloads. It links to the existing settlement, refund, and COD/deposit verification screens rather than duplicating their state transitions.

## Database, deployment, and dependencies

No schema migrations, new models, or dependencies were added. The new endpoints read existing MongoDB collections and aggregate in integer paise where source values are already paise. Existing legacy rupee fields are converted to paise for presentation and aggregation.

No new environment variables are required. MongoDB connectivity and the existing Admin authentication/permission configuration are required as for the rest of the Admin API.

## Known limitations

- Provider settlement reconciliation remains subject to authoritative provider status through the existing reconciliation action; the new finance page never marks a transfer paid.
- Reconciliation findings are diagnostic and sampled, not a full provider-side reconciliation import or a complete count of all historical anomalies.
- PDF files are generated by the existing small dependency-free renderer and are text-oriented, not a paginated, branded statement layout.
- The overview shows current rider COD balances as snapshots alongside the selected period's COD flows.
- Access is gated by the existing `payments:read` permission; the application does not currently define a separate read-only cashier permission for this screen.
- Automated tests validate metric separation, date boundaries, CSV escaping, and PDF structure. Live database aggregation and provider reconciliation require deployment-environment validation.
