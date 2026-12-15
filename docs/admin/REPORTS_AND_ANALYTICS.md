# Reports and analytics

## Dashboards

- `/api/2026/admin/dashboard/*`
- `/api/2026/admin/analytics/*`

Examples include overview stats, revenue, orders, vendors, riders, customers, payments, Tiffin data, products, comparisons, and recent activity.

## Financial reports

The Admin finance centre exposes payments, settlements, refunds, reconciliation, and analytics through `/api/2026/admin/payments`. Exact values should come from server aggregates and ledger records, not UI arithmetic.

## Limitations

Report output may include no live-provider fields unless provider reconciliation succeeds. Automated test status does not prove live financial accuracy.
