# Admin panel

Admin routes are declared in `web-panel/src/App.jsx`; API calls are under `web-panel/src/api/`. Backend Admin routers generally require `protectAdmin`; sensitive groups additionally require named permissions from `server/middleware/adminAuth.js`.

| Module | Purpose/actions | Main API and permission | Implementation notes |
|---|---|---|---|
| Dashboard | Summary cards and operational activity | `/api/2026/admin/dashboard/*`, Admin auth | Aggregates current backend metrics; check controllers for each widget's source. |
| Vendor management | Search, review, approve/reject, block/unblock and status changes | `/api/2026/admin/vendors/*`, Admin auth | Vendor status/approval is separate from feature activation. |
| Restaurant/Tiffin House management | Inspect Houses, correct status/address/GPS and financial settings | `/admin/vendors/tiffin-houses/*`; location actions require Admin, commission rules require `financial:write` | Tiffin House and Vendor models are distinct. |
| Customer management | List and inspect customers | `/api/2026/admin/customers/*` | Customer privacy and ownership remain backend responsibilities. |
| Rider management | Approvals, status, documents, locations and cash records | `/api/2026/admin/riders/*`, Admin auth and route-level permissions | Rider financial/payout operations are under Admin payments. |
| Orders | Browse/live orders, details, assign rider, status and cancellation | `/api/2026/admin/orders/*` | Operational order status is independent of payment/refund status. |
| Catalog | Global categories, vendor categories, menu, popular foods | `/api/2026/admin/global-categories/*`, `/food/categories/*`, `/menu/items`, `/popular/foods/*` | Admin screens exist; route aliases preserve older category contracts. |
| Table reservations | Search bookings and manage vendor table-booking feature | `/api/2026/table-bookings/admin`, `/admin/vendors/:vendorId/feature`; `features:manage` | Current booking fee is zero; paid table-booking checkout is not implemented. |
| Event bookings | Review/adjust event requests and toggle vendor feature | `/api/2026/event-bookings/admin*`; `features:manage` | Feature is vendor-scoped and date/expiry controlled. |
| Gallery moderation | Review individual uploaded images and approve/reject with reason | `GET /api/2026/admin/vendors/gallery/review`, `PATCH /api/2026/admin/vendors/:vendorId/gallery/:imageId/moderation`; `gallery:moderate` | Customer output filters to approved images. Local image URL preview was verified; full authenticated upload-to-moderation E2E is still pending. |
| Payments and settlements | Review refunds, food vendor settlements, event settlements, rider earnings and remittances | `/api/2026/admin/payments/*`; reads require `payments:read`, mutations also `payments:manage` | Food and event settlements are separate. See [Payment and financial flows](./PAYMENT_AND_FINANCIAL_FLOWS.md). |
| Commission settings | Effective-dated global rules and vendor/Tiffin overrides | `/api/2026/admin/financial-config`, `/api/2026/admin/vendors/*/commission-rules`; `financial:read/write` | Historical snapshots are not recalculated by changing current rules. |
| Feature subscriptions | Manual or payment-based access plans and history | `/api/2026/feature-subscriptions/admin*`; `features:manage` | Backend verifies payment signature before paid activation. |
| Analytics/reports | Revenue, order, vendor, rider, customer and Tiffin metrics | `/api/2026/admin/analytics/*` and payment analytics | Database-backed report filters have not been integration-tested in this verification. |
| Notifications/audit | Send/read notifications and inspect audit records | `/api/2026/admin/notifications/*`, `/api/2026/admin/audit/logs/*` | Mutations write audit records where implemented. |
| Settings/service areas | Service coverage and other platform configuration | `/api/2026/admin/service/areas/*`, financial settings routes | Route-backed areas vary. |

## Access control

- Admin authentication is enforced by `protectAdmin`.
- Financial configuration uses `financial:read` / `financial:write`.
- Payment data uses `payments:read`; transfer/refund mutations require `payments:manage`.
- Gallery moderation uses `gallery:moderate`.
- Table/event feature and booking management uses `features:manage`.
- A visible page is not proof that its backend operation is fully implemented. Some routes in `web-panel/src/App.jsx` explicitly point to placeholders or unavailable backend functionality; see [Testing and known issues](./TESTING_AND_KNOWN_ISSUES.md).

Relevant files: `web-panel/src/App.jsx`, `web-panel/src/layouts/AdminLayout.jsx`, `web-panel/src/context/AdminContext.jsx`, `web-panel/adminPanel/pages/`, `server/routes/adminRoutes.js`, `server/routes/adminVendorRoutes.js`, `server/routes/adminPaymentRoutes.js`, and `server/middleware/adminAuth.js`.
