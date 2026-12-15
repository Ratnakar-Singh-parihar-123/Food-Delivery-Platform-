# Database relationships

MongoDB collections are modeled with Mongoose. ObjectId references and GeoJSON locations are common.

```mermaid
erDiagram
  CUSTOMER ||--o{ PARENT_ORDER : places
  PARENT_ORDER ||--|{ ORDER : contains
  CUSTOMER ||--o{ ORDER : owns
  VENDOR ||--o{ ORDER : fulfills
  RIDER o|--o{ ORDER : delivers
  PAYMENT ||--o{ REFUND : has
  ORDER ||--o{ FINANCIAL_LEDGER : snapshots
  ORDER ||--o| VENDOR_SETTLEMENT : settles
  CUSTOMER ||--o{ RESTAURANT_BOOKING : makes
  VENDOR ||--o{ RESTAURANT_BOOKING : hosts
  CUSTOMER ||--o{ EVENT_BOOKING : requests
  VENDOR ||--o{ EVENT_BOOKING : hosts
  EVENT_BOOKING ||--o| EVENT_SETTLEMENT : settles
  VENDOR ||--o{ MENU_ITEM : offers
  TIFFIN_HOUSE ||--o{ TIFFIN : offers
  RIDER ||--o{ RIDER_CASH_COLLECTION : collects
  RIDER ||--o{ RIDER_CASH_REMITTANCE : submits
```

## Core ownership

- `Customer` owns orders, addresses, bookings, and profile data.
- `Vendor` owns menus, categories, products, gallery images, service/location data, and vendor settlements.
- `Rider` owns assignments, earnings, COD collections, cash remittances, documents, and bank details.
- `TiffinHouse` is a separate vendor-like identity with its own model, plans, menus, earnings, and settlements.
- `ParentOrder` groups sub-orders for a multi-vendor checkout. `Order` is the fulfillment unit.
- `Payment` represents gateway or COD state. `Refund` represents refund requests and provider lifecycle.
- `FinancialLedger` is an order/payment summary; `FinancialLedgerEntry` is append-only journal detail.

## Relationship rules

- `VendorSettlement` and `RiderCashCollection` use unique order constraints to prevent duplicate records.
- `FinancialLedger` uses a unique `{ orderId, paymentId }` index.
- `FinancialLedgerEntry` uses a unique idempotency key.
- `RiderCashRemittance` allocations reference individual cash collections and are tied to a rider/idempotency key.
- `financialSnapshot` and `financialAllocation` fields preserve historic settings and must not be rewritten by later configuration changes.

See [database schema](./DATABASE_SCHEMA.md) and [financial architecture](./finance/FINANCIAL_ARCHITECTURE.md).
