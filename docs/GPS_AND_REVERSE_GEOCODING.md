# GPS and Reverse Geocoding

## Coordinate contract

All location coordinates use GeoJSON:

```json
{
  "type": "Point",
  "coordinates": [77.4126, 23.2599]
}
```

The coordinates array is always `[longitude, latitude]`. Latitude must be between -90 and 90. Longitude must be between -180 and 180. `[0, 0]` is rejected.

## Address contract

Vendor and customer addresses should include:

- `formattedAddress`
- `locality`
- `city`
- `state`
- `postalCode`
- `country`
- `location`

Existing `addressLine`, `landmark`, `pincode`, and `pincode`/`postalCode` fields remain supported for backward compatibility.

## Vendor flow

1. Vendor registration or map pin selection sends latitude and longitude.
2. The backend validates coordinates.
3. Google or OpenStreetMap reverse geocoding is attempted.
4. Reverse-geocoded values fill only missing address fields.
5. Manual address values are preserved.
6. The backend stores `[longitude, latitude]`.
7. If geocoding fails, coordinates remain stored and the vendor can enter or confirm a readable address manually.

## Customer flow

Customer saved addresses accept coordinates from either a GeoJSON `location` or `latitude`/`longitude` fields. Invalid coordinates are rejected.

The selected customer address is the source for:

- Home and search vendor lists
- Vendor details and checkout
- Multi-vendor and single-vendor order validation

## Vendor discovery and checkout

Nearby vendor discovery validates the selected coordinates and filters candidate vendors through `isVendorServiceable`.

Serviceability checks:

1. Validate delivery GeoJSON.
2. Match vendor-specific PIN codes or localities when configured.
3. Match vendor-specific or global service-area radius.
4. Revalidate the vendor location and delivery location during checkout.
5. Return an unavailable response instead of silently creating an out-of-area order.

## Database indexes

Vendor and service-area location fields use GeoJSON `2dsphere` indexes. Vendor-specific service areas may use `vendorId` in addition to location.
