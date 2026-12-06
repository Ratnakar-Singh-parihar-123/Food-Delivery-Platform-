# Bakery birthday packages and menu add-ons

Birthday products use the existing `MenuItem` and normal food-order checkout. This extends the menu/order system; it does not introduce a separate cake checkout, payment calculation, or order lifecycle.

## Vendor setup

In the existing Vendor Menu editor, a vendor can configure:

- Add-on name and price, availability, required/optional selection, and maximum quantity.
- Birthday-package enablement and whether a custom message is accepted.
- A maximum custom-message length.
- The product's normal menu image and availability.

The product and add-ons are managed through the existing vendor menu create/update APIs. Authorization derives the vendor from the authenticated session; a client cannot edit another vendor's item. Add-ons and birthday-package settings are fields on the existing `MenuItem` document:

```text
addOns[]: { _id, name, price, required, maxQuantity, isAvailable }
birthdayPackage: { enabled, allowCustomMessage, maxCustomMessageLength }
```

Add-on prices use the existing menu price representation in INR. Checkout converts selected amounts to integer paise for calculation.

## Customer selection and pricing

The existing item-detail UI shows available add-ons and custom-message entry when enabled. Cart identity includes the selected add-on set and message so distinct cake customizations do not collapse into one line.

The order quote and order creation paths both resolve add-on IDs and prices against the current vendor-owned `MenuItem`. Client-supplied names/prices are not trusted as a source of price. The server validates that:

- Each selected add-on exists and is available.
- The same option is not submitted more than once.
- Quantity is within the configured maximum.
- Every available required add-on is selected.
- Custom messages are permitted and within the configured length.

The quoted line total includes item quantity, selected add-on quantity, and server-side add-on prices. At order creation the same validation and pricing is repeated. The order item stores a snapshot of add-on IDs, names, prices, quantities, and the custom message; later menu edits do not change the historical order.

Existing product images remain optional and can be uploaded/changed through the existing menu image flow. No generated food images are used.

## APIs and storage

No separate bakery API or collection is added. Use the existing vendor menu item create/update endpoints for configuration and existing order quote/create endpoints for purchase. The relevant schemas are `MenuItem` and `Order`; the add-on snapshot is embedded in the order item.

No new environment variables, dependencies, or database migration scripts are required. MongoDB applies the added menu/order schema fields when documents are read or written. Existing products without add-ons continue to use an empty add-on list.

## Limitations

- Scheduled cake delivery date/time is not supported. The current delivery dispatch and order lifecycle do not support scheduled dispatch, so the UI/API do not accept a date/time and do not imply that a cake can be delivered at a requested future time.
- Bundled pricing is not implemented as a separate pricing rule; vendors can represent a fixed package price through the existing product price and add optional priced add-ons.
- Add-on choices are modeled as a flat list, not nested variant groups.
- There is no standalone bakery package catalogue or separate booking/payment workflow.

These constraints preserve the existing order and delivery lifecycle. Do not present scheduled delivery or unimplemented package behavior as available until the underlying scheduling and price semantics are implemented and tested.
