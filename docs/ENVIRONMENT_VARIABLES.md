# Environment variables

Copy `server/.env.example` to `server/.env`. Values below are names and purpose only; never store real secrets in documentation.

## Core

| Variable | Purpose |
|---|---|
| `PORT` | API listener port; default in code is 9000 |
| `MONGODB_URI` | MongoDB connection string |
| `NODE_ENV` | `development` or `production` behavior |
| `CLIENT_URL` | Comma-separated CORS origins |
| `REDIS_URL` | Optional Redis cache URL |
| `CACHE_KEY_SECRET` | Optional cache key HMAC secret |

## Authentication

`JWT_ADMIN_SECRET`, `JWT_VENDOR_SECRET`, `JWT_CUSTOMER_SECRET`, `JWT_RIDER_SECRET`, `JWT_HOUSE_TIFFIN_SECRET`, plus optional expiry variables consumed by `generateToken.js` (`JWT_*_EXPIRES_IN`).

## Payments

`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_ROUTE_ENABLED`. Route remains an explicit opt-in even with credentials configured.

## Integrations

`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`,
`GOOGLE_MAPS_API_KEY`, SMTP variables, and Twilio variables. Twilio also
supports `TWILIO_API_KEY_SID` and `TWILIO_API_KEY_SECRET` where configured.

## Delivery routing

| Variable | Purpose |
|---|---|
| `ROUTING_PROVIDER` | Set to `google`; delivery quotes do not fall back to OSRM or another provider |
| `GOOGLE_MAPS_API_KEY` | Backend key authorized for Google Routes API; shared variable is also used by existing Google integrations |

The backend startup log reports only the selected provider, whether the API
key is present, and whether configuration is valid. It never logs the key.
Startup validation does not test Google connectivity; use the authorized
Admin routing diagnostic for that. Deployment secret stores must set these
variables explicitly; the local `.env` file is not a production configuration
source.

## Bank encryption

`BANK_DETAILS_ENCRYPTION_KEY` must be exactly 64 hexadecimal characters when encryption migration is applied.

## Banner image storage

| Variable | Required when | Purpose |
|---|---|---|
| `BANNER_STORAGE_DRIVER` | Always in production | `local` for a mounted persistent disk or `s3` for S3-compatible object storage. Development defaults to local. |
| `BANNER_STORAGE_DIR` | Production local storage | Absolute path to the persistent disk mount's banner directory. |
| `BANNER_PUBLIC_URL_BASE` | Production; optional in development | Public backend origin for local files or public CDN/object URL prefix for S3. Do not include `/api/2026`. |
| `BANNER_S3_BUCKET` | S3 storage | Bucket name. |
| `BANNER_S3_REGION` or `AWS_REGION` | S3 storage | Bucket region. |
| `BANNER_S3_ENDPOINT` | S3-compatible services other than AWS | Provider endpoint. |
| `BANNER_S3_FORCE_PATH_STYLE` | Optional | Set to `true` for providers requiring path-style addressing. |
| `BANNER_S3_ACCESS_KEY_ID`, `BANNER_S3_SECRET_ACCESS_KEY` | Optional pair | Explicit object-store credentials; omit both to use the AWS SDK credential provider chain. |

Development uses the existing `server/uploads/banners` directory by default.
Production refuses to start without an explicit storage driver and its required
durable-storage configuration; it never falls back to container-local disk.
For local production storage, mount the persistent disk at `BANNER_STORAGE_DIR`
and set `BANNER_PUBLIC_URL_BASE` to the public backend origin. For S3, configure
a public-read/CDN URL in `BANNER_PUBLIC_URL_BASE`; keep the bucket credentials
in the deployment's secret store. Existing relative `/uploads/banners/...`
records remain supported for legacy images.

## Optional behavior

`MAX_FILE_SIZE` overrides the Multer upload size default. `SHOW_TEST_OTP` enables development OTP display only outside production and only in development. `TIFFIN_DISCOVERY_MAX_RADIUS_KM` caps discovery radius. `TIFFIN_DISCOVERY_DIAGNOSTICS` enables optional production-safe diagnostics.

## Client configuration

Inspect each app's API configuration rather than assuming a root `.env`:

- `customerApp/src/config/api.js`
- `riderApp/src/api/riderApi.js`
- `vendorApp/src/config/environment.ts`
- `web-panel/src/config/serverUrls.js`
- `FoodMitraHouseTiffin/src/api/tiffinHouseApi.js`
