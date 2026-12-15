# Audit logs

## Routes

- `GET /api/2026/admin/audit/logs/stats`
- `GET /api/2026/admin/audit/logs`
- `GET /api/2026/admin/audit/logs/:logId`

All require Admin authentication.

## Fields

`auditLog` entries contain actor, role, action, target collection/document, changes, request metadata, IP/user agent, and timestamp according to the implemented controller/model.

## Investigation

Filter by actor or target, open the full entry, and compare it to the before/after values. Export only through an approved support process; do not expose customer secrets or bank details.

The Admin web table opens a detail panel by clicking the row or pressing Enter/Space when the row is keyboard focused. The eye button remains available for pointer users.
