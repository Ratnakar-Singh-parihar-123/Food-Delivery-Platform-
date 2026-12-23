# Upload Storage and Development Startup Fix Report

## Status

Verified locally:

- `npm run dev` starts successfully.
- Firebase Admin initializes.
- MongoDB connects.
- Vendor menu import worker connects.
- Local upload storage initializes.
- HTTP server listens on port 9000.
- `/api/2026/health` reports `environment: "development"`.

## Root Cause

The repository `server/.env` contained duplicate environment keys:

```env
NODE_ENV=development
NODE_ENV=production
```

The latter `NODE_ENV=production` made dotenv resolve the backend as production. The startup error was therefore not only a missing `UPLOAD_STORAGE_DIR`.

The `.env.example` also used conflicting names:

```env
UPLOAD_LOCAL_ROOT=./uploads
```

while the implementation reads:

```env
UPLOAD_STORAGE_DIR
```

This caused configuration duplication and drift.

## Additional Startup Root Cause

`server/scripts/runServices.js` launched the API and worker but did not explicitly enforce development mode for `npm run dev`.

Environment loading happened through `server/config/loadEnvironment.js` using `dotenv.config({ override: false })`. Existing process environment values take precedence over `.env`.

When a stale or duplicated environment value resolved to production, `server/server.js` invoked production upload validation and required `UPLOAD_STORAGE_DIR`.

## Fixes Implemented

### 1. Development launcher

`server/scripts/runServices.js` now sets:

```js
process.env.NODE_ENV = "development";
```

when started with `--dev`.

This makes `npm run dev` unambiguously development mode.

### 2. Environment loader

`server/config/loadEnvironment.js` now defaults `NODE_ENV` to `development` if it remains unset after dotenv loading.

### 3. Duplicate environment cleanup

`server/.env` now contains one development setting:

```env
NODE_ENV=development
RIDER_DEV_OTP_FALLBACK_ENABLED=false
SHOW_TEST_OTP=false
RIDER_DEV_OTP_PHONES=
TRUST_PROXY_HOPS=1
UPLOAD_STORAGE_DRIVER=local
UPLOAD_STORAGE_DIR=./uploads
```

The conflicting `NODE_ENV=production` and `UPLOAD_LOCAL_ROOT` entries were removed.

### 4. `.env.example`

The example now uses the implemented variable consistently:

```env
NODE_ENV=development
UPLOAD_STORAGE_DRIVER=local
UPLOAD_STORAGE_DIR=./uploads
```

### 5. Upload storage initialization

`server/services/uploadStorage.js` now:

- Normalizes `NODE_ENV` case.
- Defaults development storage to `server/uploads`.
- Resolves relative `UPLOAD_STORAGE_DIR` paths from the server directory.
- Creates local upload directories automatically.
- Validates local directory read/write access.
- Preserves production local-disk validation.
- Preserves S3 validation.

The server startup calls storage initialization before database connection and HTTP listen.

### 6. Production security preserved

Production still:

- Rejects missing `UPLOAD_STORAGE_DIR` for local storage.
- Rejects HTTP `PUBLIC_UPLOAD_URL_BASE`.
- Requires S3 bucket, region and public URL.
- Rejects production OTP fallback configuration.
- Rejects development OTP flags in production.

## Upload Integration Assessment

Existing upload paths continue to use:

- Generic upload middleware: configurable upload abstraction.
- Banner storage: existing dedicated banner storage.
- Rider KYC: private document handling and authenticated endpoints.
- Vendor registration: private registration-document handling.
- Customer/vendor images: existing route-specific Multer middleware.

Private `/uploads/documents`, `/uploads/riders/documents`, `/uploads/private` and vendor document prefixes remain blocked from public static serving.

## Regression Tests

The following storage cases pass:

- Development + local storage.
- Development + omitted storage directory.
- Production + local storage without persistent path: correctly rejected.
- Production + local storage with persistent path: accepted.
- Production S3 configuration: accepted.
- Production S3 missing public URL: rejected.
- Invalid storage driver: rejected.
- Directory creation.
- File save and delete.
- Private document static-prefix protection.
- Unauthenticated document API protection.

Command:

```bash
cd server
npm run test:upload-storage
```

## Actual Startup Verification

The first verification run reached the application successfully but port 9000 was occupied by a stale process.

The stale listener PID was `77997`. It was stopped and the port was verified free.

A clean second run produced:

```text
Firebase Admin initialized successfully
MongoDB Connected
Vendor menu import worker connected to MongoDB
Database connected successfully
Server running on port 9000
Socket.IO ready
Environment: development
```

Health verification:

```text
GET http://127.0.0.1:9000/api/2026/health
HTTP 200
environment: development
mongodb: connected
redis: disabled
```

Upload directory verification:

```text
server/uploads
```

## Remaining Blockers

- Render must set `NODE_ENV=production` explicitly.
- Render must set `UPLOAD_STORAGE_DIR` to a mounted persistent disk, or use S3 variables.
- Production Twilio, Firebase and S3 values must be supplied externally.
- Live file persistence across Render restart/redeployment was not performed.

## Latest Verification

- `npm run dev` was started without shell environment overrides.
- It reported `NODE_ENV=development`.
- It initialized Firebase, MongoDB and the vendor menu import worker.
- It started the HTTP server and Socket.IO on port 9000.
- Local health returned HTTP 200 with MongoDB connected.
- A local upload was written and read successfully.
- The same upload remained accessible after backend restart.
- Production storage matrix rejects local production storage without `UPLOAD_STORAGE_DIR`.
- Private static prefixes returned HTTP 404.
- Live Render still reports `environment: "development"` and therefore deployment configuration is not verified.
