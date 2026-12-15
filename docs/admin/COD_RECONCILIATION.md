# COD reconciliation

## Admin view

Use the Payments/Cash management APIs and the finance admin controller to inspect:

- Rider outstanding COD
- Rider reserved COD
- Cash remittances
- Confirmed/rejected handovers

## Confirm handover

The remittance route is `POST /api/2026/admin/payments/rider-cash-remittances/:remittanceId/confirm`, restricted to Admin plus `payments:manage`.

Confirm only after physical cash verification. If rejected, preserve the failure reason and amount discrepancy.

## Partial handover

The backend supports a remittance allocation list and partial remitted amount in rider cash collections. A remittance is not duplicate-confirmed by a unique/remittance lifecycle check. Admin UI must not mark full outstanding cash collected from an amount that only partially reconciles.
