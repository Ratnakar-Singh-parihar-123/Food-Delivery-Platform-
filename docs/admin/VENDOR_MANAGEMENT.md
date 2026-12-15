# Vendor management

## List and review

- `GET /api/2026/admin/vendors/stats`
- `GET /api/2026/admin/vendors/pending`
- `GET /api/2026/admin/vendors`
- `GET /api/2026/admin/vendors/:vendorId`
- `GET /api/2026/admin/vendors/:vendorId/registration-documents/:field`

## Approval actions

Use the following PATCH routes after Admin authentication:

- `/:vendorId/approve`
- `/:vendorId/reject`
- `/:vendorId/block`
- `/:vendorId/unblock`
- `/:vendorId/status`

Approval changes invalidate relevant public/vendor cache entries.

## Commission and bank

Commission mutations require `financial:write`. Bank verification and linked-account association also require `financial:write`. The backend validates provider linked-account state; a UI verification checkbox is not enough.
