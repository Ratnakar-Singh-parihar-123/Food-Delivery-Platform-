# Bakery packages

## Implementation

Vendor bakery products are managed through `/api/2026/vendors/bakery`:

- `GET /`
- `POST /`
- `PUT /:productId`
- `DELETE /:productId`

Authentication is Vendor role; approved status may be required by the route/controller combination.

## Fields

Use fields declared by `BakeryProduct` and `vendorBakeryController`; typical package behavior includes name, description, price, image, category, availability, and vendor ownership. Do not assume unimplemented celebration/event fields belong to bakery product unless they are in the model.
