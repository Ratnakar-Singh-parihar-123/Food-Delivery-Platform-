# Vendor Web Panel

## Application structure

- `web-panel/src/layouts/VendorLayout.jsx` provides the authenticated shell and responsive layout.
- `web-panel/src/context/VendorContext.jsx` restores the vendor session, refreshes the profile, and handles logout.
- `web-panel/src/api/vendorApi.js` owns the authenticated API client and vendor endpoint wrappers.
- `web-panel/vendorPanel/components/VendorSidebar.jsx` groups implemented routes and renders unimplemented phase items as disabled "Planned" entries.
- `web-panel/vendorPanel/components/VendorTopbar.jsx` provides store availability, notification navigation, and account actions.
- `web-panel/vendorPanel/components/VendorUI.jsx` contains shared headers, surfaces, metric cards, loading and empty states, buttons, and status badges.
- `web-panel/vendorPanel/pages/VendorDashboard.jsx` renders real order, revenue, catalog demand, reputation, booking, and settlement data.
- `web-panel/vendorPanel/pages/VendorDashboard.css` defines responsive dashboard styles and skeleton states.
- `web-panel/vendorPanel/components/vendor-shell.css` applies shared shell styling, focus states, and reduced-motion behavior.

The web panel uses React, Vite, existing Tailwind utilities, custom CSS, Recharts, Lucide icons, Framer Motion, Axios, and React Hot Toast. No dependencies were added. Vendor identity is read from the protected API session; dashboard and finance endpoints scope their queries to the authenticated vendor.

## Dashboard data

The dashboard refreshes its primary data every 30 seconds and supports manual refresh.

| Display | Data source |
|---|---|
| Orders today, pending, preparing, completed, cancelled | Vendor dashboard API |
| Today, rolling seven-day, and current-month delivered revenue | Vendor dashboard API |
| Popular menu items | Delivered order-item snapshots in the current month |
| Live/recent orders | Existing vendor dashboard and live-order APIs |
| Rating and rating count | Authenticated vendor profile |
| Table and event booking summary | Vendor dashboard API |
| Pending vendor settlement and recent settlement activity | Existing vendor settlement-summary API |
| Store availability | Authenticated vendor profile and existing store-status control |

Financial amounts are presentation values returned by existing server calculations. The web panel does not calculate commissions, transfers, or payouts.

COD collection is rider-owned in the current data model; there is no vendor COD balance endpoint. The dashboard states this rather than showing an invented value.

## Vendor navigation

Implemented screens link to their existing routes: dashboard, orders, menu, categories, popular items, table bookings, event/birthday packages, earnings/settlements, feature plans, reviews, notifications, payout account, store profile/location, settings, and support.

Smart menu import, vendor service areas, room management, vendor COD reconciliation, reports, and offers are displayed as disabled planned entries. They are not wired to fake routes or represented as complete functionality.

The existing app router remains in `web-panel/src/App.jsx`; this phase adds no new route or endpoint.

## API changes

No route or request contract changed. The existing authenticated `GET /api/2026/vendors/dashboard` response was extended with:

- `stats.weeklyRevenue`: delivered-order revenue over the rolling seven-day window, grouped by delivery date.
- `stats.monthlyRevenue`, `stats.monthlyVendorEarning`, `stats.monthlyPlatformCommission`: delivered order totals for the current month.
- `revenueTrends`: daily delivered-order revenue values for the same rolling seven-day window.
- `popularItems`: up to five delivered order-item snapshots, sorted by quantity and revenue.
- `bookingSummary.tableBookings` and `bookingSummary.eventBookings`: active vendor-scoped booking counts.

The response retains its existing fields for compatibility. Settlement history continues to use the existing protected `GET /api/2026/vendors/panel/settlements` endpoint; existing table/event booking and vendor profile APIs were not duplicated or changed.

## Verification

Run the web-panel production build with:

```sh
cd web-panel && npm run build
```

Run the server regression suite with:

```sh
cd server && npm test
```

Phase 2 does not modify payment calculations, settlement processing, customer/rider applications, order lifecycle transitions, or Phase 1 location/serviceability behavior.
