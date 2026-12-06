# API reference

The backend is Express, mounted under `/api/2026` in `server/app.js`. This is a route inventory, not a promise that every optional external integration is configured. Query/body schemas and response shapes are defined by the controller/service. Use the source links named below when changing a contract.

## Conventions

- `:id` denotes a path parameter.
- **Public** means the route has no authentication middleware.
- **User**, **Customer**, **Vendor**, **Approved vendor**, **TiffinHouse**, and **Admin** refer to the authentication middleware configured by each router.
- `Perm(name)` means `requireAdminPermission(name)` after Admin authentication.
- `Upload` notes a route-specific Multer middleware.
- Unless stated otherwise, routes below are relative to the group mount shown.

## Health and static files

| Method/path | Access | Behavior |
|---|---|---|
| `GET /api/2026/health` | Public | Health response with environment and timestamp. |
| `GET /uploads/*` | Public static | Serves files from `server/uploads`; not an API router. |

## Admin routers

### Analytics — `/admin/analytics`

Admin: `GET /overview`, `/revenue`, `/orders`, `/vendors`, `/riders`, `/customers`, `/payments`, `/tiffin`, `/products`, `/revenue/comparison`, `/debug/order-schema`.

Source: `server/routes/adminAnalyticsRoutes.js` → `server/controllers/adminAnalyticsController.js`.

### Dashboard — `/admin/dashboard`

Admin: `GET /stats`, `/orders/overview`, `/revenue/breakdown`, `/active/orders`, `/rider/status`, `/recent/orders`, `/top/vendors`, `/pending/vendors`, `/pending/riders`, `/support/tickets`, `/service/areas`.

Source: `server/routes/adminDashboardRoutes.js` → `server/controllers/adminDashboardController.js`.

### Vendor management, gallery, location, and commissions — `/admin/vendors`

| Method/path | Access |
|---|---|
| `GET /stats`, `/pending`, `/tiffin-houses`, `/tiffin-houses/:tiffinHouseId`, `/`, `/:vendorId` | Admin |
| `POST /tiffin-houses/location/reverse-geocode` | Admin |
| `PATCH /tiffin-houses/:tiffinHouseId/status`, `/tiffin-houses/:tiffinHouseId/location` | Admin |
| `GET /gallery/review` | Admin + `Perm(gallery:moderate)` |
| `PATCH /:vendorId/gallery/:imageId/moderation` | Admin + `Perm(gallery:moderate)` |
| `GET /:vendorId/linked-account` | Admin + `Perm(financial:read)` |
| `PATCH /tiffin-houses/:tiffinHouseId/commission-rules`, `/:vendorId/commission`, `/:vendorId/commission-rules`, `/:vendorId/bank/verification`, `/:vendorId/linked-account` | Admin + `Perm(financial:write)` |
| `PATCH /:vendorId/approve`, `/reject`, `/block`, `/unblock`, `/status`, `/top` | Admin |

Source: `server/routes/adminVendorRoutes.js` → `server/controllers/adminVendorController.js`.

### Payments and settlements — `/admin/payments`

Admin + `Perm(payments:read)`: `GET /overview`, `/event-settlements`, `/vendor-settlements`, `/rider-earnings`, `/rider-payouts`, `/rider-cash-remittances`, `/refunds`, `/reconciliation`, `/analytics`.

Admin + `Perm(payments:read)` and `Perm(payments:manage)` for mutations:

- `POST /event-settlements/:settlementId/approve`, `/process`, `/cancel`
- `POST /vendor-settlements/:settlementId/process`
- `POST /vendor-settlements/:settlementId/reconcile`
- `POST /rider-payouts/:payoutId/approve`, `/process`
- `POST /rider-cash-remittances/:remittanceId/confirm`, `/reject`
- `POST /refunds/:refundId/approve`, `/reject`

Sources: `server/routes/adminPaymentRoutes.js` → `server/controllers/adminPaymentController.js`, `server/controllers/eventSettlementController.js`.

Food settlement processing uses Razorpay Route payment-bound transfers and requires explicit Route activation. Reconciliation fetches the transfer list for the captured payment; it never retries an ambiguous transfer.

Under `/admin/vendors`, `PATCH /:vendorId/linked-account` (or `?entityType=tiffinHouse`) associates and fetches the Razorpay account to verify the provider reference, Route activation, settlement account, and bank verification. A frontend-supplied verification boolean is not accepted.

### Financial configuration — `/admin/financial-config`

- Admin + `Perm(financial:read)`: `GET /`
- Admin + `Perm(financial:write)`: `PUT /`

Source: `server/routes/adminFinancialConfigurationRoutes.js` → `server/controllers/adminFinancialConfigurationController.js`.

### Other Admin routers

| Mount | Methods and relative paths | Access | Source |
|---|---|---|---|
| `/admin` | `POST /register`, `/login`, `/forgot/password`; `PATCH /reset/password/:token` | Public | `adminRoutes.js` → `adminController.js` |
| `/admin` | `POST /logout`; `GET /profile`, `/tiffin/subscription-data`, `/explore`, `/explore/suggestions`, `/vendors`, `/menu/items`, `/popular/foods`, `/service/areas`, `/service/areas/:areaId`, `/orders`, `/orders/live`, `/orders/recent`, `/orders/:orderId`, `/global-categories`, `/global-categories/:id`, `/food/categories`, `/categories`, `/vendors/:vendorId`; profile/email/password writes; explore/category/service-area/popular-food CRUD; vendor approve/reject/block/unblock; order assignment and other operations listed below | Admin | `adminRoutes.js` → controllers listed below |
| `/admin` | `GET /tiffin/financials` | Admin + `Perm(financial:read)` | `adminRoutes.js` → `adminTiffinFinancialController.js` |
| `/admin` | `PUT /orders/:orderId/status` | Admin + `Perm(orders:manage)` | `adminRoutes.js` → `orderController.js` |
| `/admin` | `PUT /orders/:orderId/cancel` | Admin + `Perm(orders:exception_cancel)` | `adminRoutes.js` → `orderController.js` |
| `/admin` | `GET /locations`, `/:riderId/location`, `/vendors/:vendorId/location`, `/orders/:orderId/tracking`, `/vendors/pending`; other protected GETs as declared | Admin | `adminRoutes.js` |
| `/admin/notifications` | `GET /unread-count`, `/inbox`, `/`; `PATCH /read-all`, `/:notificationId/read`; `POST /` | Admin | `adminNotificationRoutes.js` → `adminNotificationController.js` |
| `/admin/customers` | `GET /stats`, `/recent`, `/`, `/:customerId`; `PATCH /:customerId/block`, `/unblock`, `/status` | Admin | `adminCustomerRoutes.js` → `adminCustomerController.js` |
| `/admin/riders` | `GET /stats`, `/pending`, `/`, `/:riderId`; `POST /`; `PATCH /:riderId/approve`, `/reject`, `/block`, `/unblock`, `/status` | Admin; upload on create | `adminRiderRoutes.js` → `adminRiderController.js` |
| `/admin/banners` | `GET /`, `/:bannerId`; `POST /`; `PATCH /:bannerId`, `/:bannerId/toggle`; `DELETE /:bannerId` | Admin; image upload on create/update | `adminBannerRoutes.js` → `bannerController.js` |
| `/admin/coupons` | `GET /`, `/:couponId`; `POST /`; `PATCH /:couponId`, `/:couponId/toggle`; `DELETE /:couponId` | Admin | `adminCouponRoutes.js` → `couponController.js` |
| `/admin/audit/logs` | `GET /stats`, `/`, `/:logId` | Admin | `auditLogRoutes.js` → `auditLogController.js` |

`adminRoutes.js` also contains profile image upload/delete, explore category CRUD, service area CRUD/toggle, global and food category CRUD/status, popular food CRUD/toggle, vendor status operations, rider/vendor location reads, order list/detail/live/recent, and rider assignment. Check the router file for exact `PUT`/`PATCH` distinctions and per-route middleware. Its generic `/vendors/:vendorId` paths are mounted after specific Admin routers.

## Customer-facing routers

### Customers — `/customers`

| Method/path | Access |
|---|---|
| `POST /register`, `/phone/login`, `/verify-email`, `/resend-otp`, `/login`, `/forgot-password`, `/verify-reset-otp`; `PATCH /reset/password` | Public |
| `GET /explore`, `/explore/:id`, `/categories`, `/fast/delivery`, `/vendors`, `/dishes` | Public |
| `POST /logout`; `GET /profile`, `/search`, `/popular/foods/nearby`, `/addresses` | Customer |
| `PATCH /profile`, `/change/password`, `/profile/image`, `/profile/skip`, `/addresses/:addressId`, `/addresses/:addressId/default`; `DELETE /profile/image`, `/addresses/:addressId`; `POST /addresses` | Customer; profile image uses upload middleware |

Source: `server/routes/customerRoutes.js` → `customerController.js`, `exploreController.js`, `searchController.js`, `popularFoodController.js`.

### Orders — `/orders`

User-authenticated: `POST /quote`, `/`; `GET /customer`, `/:orderId`; `PATCH /:orderId/cancel`; legacy `PUT /:orderId/cancel`; `PUT /:parentOrderId/sub-orders/:subOrderId/cancel`; `POST /:orderId/reorder`.

Only active declarations are listed; earlier route declarations in `server/routes/orderRoutes.js` are commented out. Controller: `server/controllers/orderController.js`.

### Payments — `/payments`

| Method/path | Access |
|---|---|
| `POST /webhook/razorpay` | Public endpoint; validates provider webhook signature |
| `POST /create-order`, `/verify`, `/refunds`; `GET /refunds`, `/:paymentId` | Authenticated user |

Source: `server/routes/paymentRoutes.js` → `paymentController.js`, `webhookController.js`.

### Coupons, banners, notifications

| Mount | Method/path | Access | Source |
|---|---|---|---|
| `/coupons` | `POST /validate` | Customer | `couponRoutes.js` → `couponController.js` |
| `/banners` | `GET /:target` | Public | `bannerRoutes.js` → `bannerController.js` |
| `/notifications` | `GET /`; `PATCH /read-all`, `/:notificationId/read` | User | `notificationRoutes.js` → `notificationController.js` |

### Table bookings — `/table-bookings`

| Method/path | Access |
|---|---|
| `GET /vendors/:vendorId/options` | Public |
| `POST /`, `GET /mine`, `PATCH /:bookingId/cancel` | Customer |
| `GET`, `PATCH /vendor/schedule`; `GET /vendor/bookings`; `PATCH /vendor/bookings/:bookingId/status` | Approved vendor |
| `GET /admin`; `PATCH /admin/vendors/:vendorId/feature` | Admin + `Perm(features:manage)` |

Source: `server/routes/restaurantBookingRoutes.js` → `restaurantBookingController.js`.

### Event bookings — `/event-bookings`

| Method/path | Access |
|---|---|
| `GET /vendors/:vendorId/options` | Public |
| `POST /`, `GET /mine`, `PATCH /:bookingId/quote/approve`, `POST /:bookingId/payment/order`, `/:bookingId/payment/verify` | Customer |
| `GET /vendor/config`, `/vendor/bookings`; `PATCH /vendor/config`, `/vendor/bookings/:bookingId` | Approved vendor |
| `GET /admin`; `PATCH /admin/:bookingId`, `/admin/vendors/:vendorId/feature` | Admin + `Perm(features:manage)` |

Source: `server/routes/eventBookingRoutes.js` → `eventBookingController.js`.

### Feature subscriptions — `/feature-subscriptions`

- Admin + `Perm(features:manage)`: `GET /admin`, `POST /admin/vendors/:vendorId`.
- Approved vendor: `GET /vendor`, `POST /vendor/:subscriptionId/payment/order`, `/vendor/:subscriptionId/payment/verify`.

Source: `server/routes/featureSubscriptionRoutes.js` → `featureSubscriptionController.js`.

## Vendor routers

### Vendor account and operations — `/vendors`

**Public:** `GET /global/categories`, `/global-categories`, `/nearby`, `/vendors/top`, `/:vendorId/menu/items`, `/:vendorId`; `GET /:vendorId/items` is registered directly in `app.js`.

**Vendor-authenticated:** registration/authentication (`POST /register`, `/verify/email`, `/resend/otp`, `/login`, `/forgot/password`; `PATCH /reset/password`); profile/business (`POST /logout`, `GET /profile`, `PATCH /profile`, `/business`, `/address`, `/timings`, `/bank`, `/profile/image`, `/profile/gallery`, `/change/password`, `DELETE /profile/image`); categories (`GET/POST /global-categories`, `GET/POST /my-categories`, `PUT/PATCH /my-categories/reorder`, `PATCH /my-categories/:id/status`, `DELETE /my-categories/:id`); popular foods (`POST/GET /popular/foods`, `DELETE /popular/foods/:popularFoodId`); `POST /reverse/geocode`.

**Approved vendor only:** `PATCH /online/status`; `GET /dashboard`, `/orders`, `/orders/live`, `/orders/:orderId`, `/customers`; `PATCH /orders/:orderId/accept`, `/reject`, `/status`; category CRUD at `/:vendorId/categories`; menu routes `POST /:vendorId/menu/items`, `PUT /:vendorId/menu/items/:itemId`, `DELETE /:vendorId/menu/items/:itemId`, `PUT /:vendorId/items/:itemId`. Direct `POST /:vendorId/items` is mounted in `app.js`, uses `protectVendor`, `requireApprovedVendor`, and menu upload middleware.

Source: `server/routes/vendorRoutes.js` → vendor, category, menu, order, dashboard, and customer controllers. Check specific route middleware before relying on an operation; registration/profile routes are not all approval-gated.

### Dedicated Vendor mounts

| Mount | Routes | Access | Source |
|---|---|---|---|
| `/vendors/panel` | `GET /dashboard`, `/settlements`, `/settlements/events`, `/orders`, `/orders/live`, `/orders/:orderId`, `/customers`; `PATCH /orders/:orderId/accept`, `/reject`, `/status` | Approved vendor | `vendorPanelRoutes.js` → dashboard/order/customer controllers and Admin/event settlement read handlers |
| `/vendors/notifications` | `GET /`; `POST /` | Approved vendor | `vendorNotificationRoutes.js` → `vendorNotificationController.js` |
| `/vendors/menu` | `GET /`, `/:itemId`; `POST /`, `PUT /:itemId`, `DELETE /:itemId` | Reads public; writes approved vendor; menu upload on writes | `vendorMenuRoutes.js` → `vendorMenuController.js` |
| `/vendors/:vendorId/categories/:categoryId/items` | `GET /`, `/:itemId`; `POST /`, `PUT /:itemId`, `DELETE /:itemId` | Approved vendor; upload on writes | `vendorMenuItemRoutes.js` → `vendorMenuController.js` |
| `/vendors/tiffin` | `GET/POST /plans`; `PUT/DELETE /plans/:planId`; `GET/POST /daily`; `DELETE /daily/:date` | Vendor-authenticated | `vendorTiffinRoutes.js` → `vendorTiffinController.js` |
| `/vendors/bakery` | `GET/POST /`; `PUT/DELETE /:productId` | Vendor-authenticated | `vendorBakeryRoutes.js` → `vendorBakeryController.js` |
| `/vendors/location` | `PUT /address`; `POST /reverse/geocode` | Vendor-authenticated | `vendorLocationRoutes.js` → `vendorLocationController.js` |
| `/vendors` and `/vendor` | `GET /global-categories`, `GET/POST /my-categories`, `PUT/PATCH /my-categories/reorder`, `PATCH /my-categories/:id/status`, `DELETE /my-categories/:id` | Vendor-authenticated per route | `vendorCategoryRoutes.js` → `vendorCategoryController.js` |
| `/icons` | `GET /`, `POST /`, `PUT /:iconId`, `DELETE /:iconId` | Approved vendor | `iconRoutes.js` → `iconController.js` |

## Rider routers — `/rider` and `/riders`

Both mounts use `server/routes/riderRoutes.js`.

- Public: `POST /send/otp`, `/verify/otp`, `/register`, `/login`.
- Rider-authenticated: `GET /profile`, `/earnings`, `/bank-details`, `/documents`, `/orders`, `/orderDetails/:orderId`, `/orders/nearby`, `/nearby/orders`; `POST /profile/complete`, `/cash/remittances`, `/withdraw`, `/bank-details`, `/documents/upload`, `/documents/submit`, `/orders/accept`, `/orders/reject`, `/orders/complete`; `PATCH /profile`, `/change-password`, `/orders/:orderId/status`; `PUT /location`, `/online`.
- Admin-only: `PUT /admin/status`.

Source: `riderRoutes.js` → `riderController.js`, `riderFinancialController.js`, and `orderController.js`.

## House Tiffin router — `/house/tiffin`

Source: `server/routes/houseTiffinRoutes.js` → `houseTiffinController.js`.

- Public: `GET /nearby`, `/public/:id`; `POST /send-otp`, `/verify-otp`, `/resend-otp`.
- Authenticated TiffinHouse: profile/location/address, KYC, kitchen, menu, online status, orders, plan, earnings, transactions, settlement, payout, review/rating, notification, and dashboard route families.
- `GET`: `/profile`, `/location`, `/address`, `/kyc`, `/kitchen`, `/tiffins`, `/tiffins/:id`, `/daily-menu`, `/bank-details`, `/online-status`, `/orders/new`, `/orders`, `/orders/:id`, `/subscription-plans`, `/earnings/today`, `/earnings/weekly`, `/earnings/monthly`, `/earnings/total`, `/transactions`, `/settlements`, `/payouts`, `/payouts/pending`, `/reviews`, `/rating`, `/notifications`, `/dashboard`.
- `POST`: `/logout`, `/profile`, `/profile/image`, `/kyc`, `/kitchen`, `/tiffins`, `/daily-menu`, `/bank-details`, `/subscription-plans`, `/payouts`.
- `PUT`: `/profile`, `/location`, `/address`, `/kyc`, `/kitchen`, `/meal-timings`, `/weekly-availability`, `/bank-details`, `/tiffins/:id`, `/subscription-plans/:id`.
- `PATCH`: `/tiffins/:id/toggle`, `/online-status`, `/orders/:id/accept`, `/reject`, `/status`, `/cancel`, `/subscription/pause`, `/resume`, `/cancel`, `/notifications/:id/read`, `/notifications/read-all`.
- `DELETE`: `/profile/image`, `/tiffins/:id`, `/subscription-plans/:id`.
- Kitchen/menu/order/subscription/finance/review/notification/dashboard operations additionally require approved TiffinHouse status.

## Mount ordering and compatibility

`server/app.js` mounts specific Admin and Vendor routers before their generic routers to prevent dynamic `/:vendorId` routes from capturing paths such as `/panel` or `/notifications`. It also registers legacy aliases (`/vendor`, `/rider`, `/vendors/:vendorId/items`). Preserve these mount-order constraints when adding routes. Route declarations and middleware in source remain the final authority; this reference should be updated alongside API changes.
