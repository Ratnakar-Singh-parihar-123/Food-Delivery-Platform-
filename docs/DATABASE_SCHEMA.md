# Database schema

MongoDB models are Mongoose schemas in `server/models/`. This overview focuses on important relationships and fields; the source schema is authoritative for defaults, validators, and full index definitions.

## Core relationships

```mermaid
erDiagram
  CUSTOMER ||--o{ PARENT_ORDER : places
  PARENT_ORDER ||--|{ ORDER : groups
  CUSTOMER ||--o{ ORDER : owns
  VENDOR ||--o{ ORDER : receives
  RIDER o|--o{ ORDER : delivers
  PAYMENT ||--o{ REFUND : has
  ORDER ||--o{ FINANCIAL_LEDGER : snapshots
  ORDER ||--o| VENDOR_SETTLEMENT : pays
  CUSTOMER ||--o{ RESTAURANT_BOOKING : makes
  VENDOR ||--o{ RESTAURANT_BOOKING : hosts
  VENDOR ||--o{ RESTAURANT_BOOKING_SLOT : configures
  CUSTOMER ||--o{ EVENT_BOOKING : requests
  VENDOR ||--o{ EVENT_BOOKING : hosts
  EVENT_BOOKING ||--o| EVENT_SETTLEMENT : settles
  VENDOR ||--o{ FEATURE_SUBSCRIPTION : purchases
  VENDOR ||--o{ MENU_ITEM : offers
  VENDOR ||--o{ VENDOR_CATEGORY : organizes
  TIFFIN_HOUSE ||--o{ TIFFIN : offers
  RIDER ||--o{ RIDER_EARNING : earns
```

## Main model families

| Domain | Models | Important data |
|---|---|---|
| Identity | `admin.js`, `customer.js`, `vendor.js`, `rider.js`, `TiffinHouse.js` | Role-specific identity and approval/profile state. Vendor contains address GeoJSON, gallery moderation, table/event feature configuration, and commission overrides. |
| Food/catalog | `MenuItem.js`, `FoodCategory.js`, `VendorCategory.js`, `ExploreCategory.js`, `RestaurantMenuItem.js`, `BakeryProduct.js`, `PopularFood.js`, `Tiffin.js`, `TiffinPlan.js`, `DailyMenu.js`, `SubscriptionPlan.js`, `VendorMenuImport.js` | Vendor/product/category associations, image paths, dietary/menu and plan data. |
| Ordering | `ParentOrder.js`, `order.js`, `Delivery.js`, `DeliveryCharge.js`, `custumerAddress.js` | Parent/sub-order relationship, vendor/rider ownership, embedded items and delivery-address snapshot, status and pricing. |
| Payments/finance | `payment.js`, `FinancialLedger.js`, `FinancialLedgerEntry.js`, `VendorSettlement.js`, `EventSettlement.js`, `Refund.js`, `Transaction.js`, `Payout.js`, `RiderEarning.js`, `RiderPayout.js`, `RiderCashCollection.js`, `RiderCashRemittance.js`, `FinancialConfiguration.js`, `FeatureSubscription.js`, `RazorpayWebhookEvent.js` | Provider references, snapshots, append-only paise journal, payout/settlement state, effective-dated config, and retry/idempotency history. |
| Bookings | `RestaurantBooking.js`, `EventBooking.js` | Customer/vendor references, capacity/slot snapshots, quote/payment and lifecycle statuses. |
| Engagement/operations | `Review.js`, `notification.js`, `notificationRead.js`, `banner.js`, `coupon.js`, `icons.js`, `serviceArea.js`, `supportTicket.js`, `auditLog.js`, `RiderDocument.js` | Reviews, communication, promo, service-area, support, audit, and rider verification data. |

The repository currently includes these 49 model files: `BakeryProduct`, `DailyMenu`, `Delivery`, `DeliveryCharge`, `EventBooking`, `EventSettlement`, `ExploreCategory`, `FeatureSubscription`, `FinancialConfiguration`, `FinancialLedger`, `FinancialLedgerEntry`, `FoodCategory`, `MenuItem`, `ParentOrder`, `Payout`, `PopularFood`, `RazorpayWebhookEvent`, `Refund`, `RestaurantBooking`, `RestaurantMenuItem`, `Review`, `RiderCashCollection`, `RiderCashRemittance`, `RiderDocument`, `RiderEarning`, `RiderPayout`, `SubscriptionPlan`, `Tiffin`, `TiffinHouse`, `TiffinPlan`, `Transaction`, `VendorCategory`, `VendorMenuImport`, `VendorSettlement`, `admin`, `auditLog`, `banner`, `coupon`, `customer`, `custumerAddress`, `icons`, `notification`, `notificationRead`, `order`, `payment`, `rider`, `serviceArea`, `supportTicket`, and `vendor`.

## Financial fields and immutability

- Fields suffixed `Paise` in the newer order/event financial snapshots and event settlement ledger represent integer paise.
- Some legacy order/payment/settlement properties remain rupee-valued numbers. Do not assume every amount field uses paise; check the model/service at the call site.
- `Order.financialAllocation`, parent allocation snapshots, event financial snapshots, and event settlement snapshots preserve calculation inputs/results for historical records.
- `FinancialConfiguration` is effective-dated. `FeatureSubscription` records feature, plan, activation mode, status, and validity.
- `FinancialLedgerEntry` is an append-only, idempotency-keyed journal; existing `FinancialLedger` remains the mutable per-order summary.
- Food payment and settlement amounts are recorded as integer paise in new fields. Legacy rupee-valued fields remain for existing screens and compatibility.

## Key indexes and constraints

- `ParentOrder` uses a partial unique index on customer plus idempotency key.
- `RestaurantBooking` has an active-slot uniqueness constraint and `RestaurantBookingSlot` has a unique vendor/date/slot key.
- `EventBookingDayLock` serializes same-vendor/date capacity changes; event settlement has unique booking/payment keys.
- Gallery is embedded in `Vendor.gallery`; it does not have a separate image collection. Each subdocument records `url`, category, order, cover flag, moderation status/reason, reviewer, and upload time.
- Geospatial indexes are defined on location-bearing models; coordinates use GeoJSON `[longitude, latitude]`.

See the individual schemas in `server/models/` and lifecycle/business rules in `server/services/` and `server/controllers/`.
