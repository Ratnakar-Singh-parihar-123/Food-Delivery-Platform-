# Online and offline management

## Route

`PATCH /api/2026/vendors/online/status`

The route is Vendor-protected and requires the vendor status rules implemented by `updateVendorOnlineStatus`.

## Behavior

- Change status only through the authenticated vendor panel.
- Public discovery should reflect online/serviceability rules after cache invalidation.
- Redis may cache discovery responses; successful status updates invalidate vendor/public discovery entries.
- Offline status does not retroactively change previously placed orders.
