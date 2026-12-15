# Vendor Payment Preferences

Approved vendors can select **Per order** or **Weekly** settlement in the Vendor App's Earnings screen. The current effective mode and next weekly cutoff are returned by the authenticated vendor settlement API. Admins can view and change a vendor's preference and next weekly cutoff in Admin → Vendor Settlements; a reason is required and the change is audit logged.

## Persistence and effective date

- The preference and its effective timestamp are saved on the vendor record.
- A preference is snapshotted into each new vendor settlement record. Changing the preference affects future settlement records only; it does not rewrite existing settlements or batches.
- Admin configuration controls the global default, enabled modes, weekday, cutoff time, timezone, and minimum payout.
- An unavailable mode cannot be selected. Admin configuration validation requires at least one enabled mode and an enabled default.

## API

All routes require their existing role authentication and authorization:

- `GET /api/2026/vendors/panel/operations/preferences` — vendor's effective preference and allowed modes.
- `PATCH /api/2026/vendors/panel/operations/settlement-preference` — update the authenticated vendor's own preference.
- `GET /api/2026/vendors/panel/settlements` — that vendor's settlement summary and history.
- `GET /api/2026/admin/payments/vendor-settlement-preferences` — Admin preference listing and global defaults.
- `PATCH /api/2026/admin/payments/vendor-settlement-preferences/:vendorId` — Admin preference update; requires payment-management permission and a reason.
- `GET /api/2026/admin/financial-config` and `PUT /api/2026/admin/financial-config` — Admin financial settings; require financial read/write permissions.

## Verification

The Vendor App Jest suite passed: 7 suites, 18 tests. The backend isolated replica-set suite, including weekly aggregation and payout-state integration tests, passed. See [VENDOR_SETTLEMENT_FREQUENCY.md](./VENDOR_SETTLEMENT_FREQUENCY.md) for commands, settlement rules, and provider limitations.
