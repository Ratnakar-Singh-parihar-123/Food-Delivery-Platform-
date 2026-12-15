# Service area guide

## Location updates

Use the vendor location routes for address and reverse geocoding:

- `PUT /api/2026/vendors/location/address`
- `POST /api/2026/vendors/location/reverse/geocode`
- `POST /api/2026/vendors/reverse/geocode`

## Discovery

Discovery uses coordinates and backend serviceability rules. `TIFFIN_DISCOVERY_MAX_RADIUS_KM` caps Tiffin House discovery. Redis cache entries may require invalidation after location changes.

## Accuracy

Store [longitude, latitude] GeoJSON coordinates. Do not reverse this pair. Verify addresses with Google Maps or the configured reverse-geocoding service when available.

Approved vendors can submit PIN/locality/radius requests through `GET/POST /api/2026/vendors/service-areas`. Requests remain pending until Admin review. Platform radius is capped at 50 km; approved requests are created as active `ServiceArea` records and used by discovery.
