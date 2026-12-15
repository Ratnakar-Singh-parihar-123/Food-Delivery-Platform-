# Service area management

Service areas are stored in the `serviceArea` collection. Admin routes and dashboard routes expose service-area reads and CRUD operations in `adminRoutes.js` and `adminDashboardRoutes.js`.

## Operations

- Review areas and active status.
- Add or edit polygons/coordinates according to `server/models/serviceArea.js`.
- Toggle availability.
- Rerun discovery/search tests after changing areas.

## Approval

Vendor service-area requests now use `/api/2026/vendors/service-areas` for approved vendors. Admin review is available at `/api/2026/admin/service-area-requests`. Approval promotes the request into the existing `ServiceArea` collection; rejection requires a reason.
