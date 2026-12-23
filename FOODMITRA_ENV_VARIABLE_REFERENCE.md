# FoodMitra Environment Variable Reference

Use the environment-specific examples as templates. Never copy a local `.env`
file into a deployment or put backend credentials in mobile/web bundles.

## Backend (`server`)

### Required application configuration

| Variable | Local | Production | Secret |
|---|---|---|---|
| `NODE_ENV` | `development` | `production` | No |
| `PORT` | `9000` | Render-provided (normally `10000`) | No |
| `MONGODB_URI` | Development database URI | Production database URI | Yes |
| `CLIENT_URL` | Local panel origins, comma-separated | Exact HTTPS panel origins, comma-separated | No |
| `JWT_ADMIN_SECRET` | Local-only secret | Unique stable secret | Yes |
| `JWT_VENDOR_SECRET` | Local-only secret | Unique stable secret | Yes |
| `JWT_CUSTOMER_SECRET` | Local-only secret | Unique stable secret | Yes |
| `JWT_RIDER_SECRET` | Local-only secret | Unique stable secret | Yes |
| `JWT_HOUSE_TIFFIN_SECRET` | Local-only secret | Unique stable secret | Yes |
| `BANK_DETAILS_ENCRYPTION_KEY` | 32-byte/64-hex local key | Stable 32-byte/64-hex secret | Yes |
| `TRUST_PROXY_HOPS` | `0` unless local proxy | Set to the actual trusted proxy hop count (Render commonly `1`) | No |

### Upload storage

Recommended production combination:

```env
PUBLIC_UPLOAD_STORAGE_DRIVER=imagekit
PRIVATE_UPLOAD_STORAGE_DRIVER=supabase
IMAGEKIT_PUBLIC_KEY=
IMAGEKIT_PRIVATE_KEY=
IMAGEKIT_URL_ENDPOINT=https://ik.imagekit.io/<imagekit-id>
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_PRIVATE_BUCKET=foodmitra-private
```

`IMAGEKIT_PRIVATE_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are backend-only.
The Supabase bucket must be private; startup checks this. Never use a permanent
public URL for rider, vendor, or Tiffin House KYC documents.

Local development:

```env
PUBLIC_UPLOAD_STORAGE_DRIVER=local
PRIVATE_UPLOAD_STORAGE_DRIVER=local
UPLOAD_STORAGE_DIR=./uploads
PUBLIC_UPLOAD_URL_BASE=
```

`npm run dev` sets development mode and defaults both storage drivers to local.
The production API rejects local storage; setting `UPLOAD_STORAGE_DIR` alone
does not make ephemeral storage persistent or production-safe.

Optional legacy R2 compatibility (used when both new driver variables are
unset and `UPLOAD_STORAGE_DRIVER=s3`):

```env
UPLOAD_STORAGE_DRIVER=s3
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
R2_REGION=auto
R2_PUBLIC_BUCKET=foodmitra-public
R2_PRIVATE_BUCKET=foodmitra-private
R2_PUBLIC_BASE_URL=https://<public-assets-domain>
```

R2 credentials are backend-only. Keep the private bucket private. R2 remains
available for compatibility and rollback; it is not the recommended new
production configuration.

For a one-time migration from a mounted legacy local directory, set
`UPLOAD_STORAGE_DIR` to the directory containing the old `uploads` tree while
running the migration. Do not select `local` drivers in production.

### OTP, messaging, payments, maps, and optional services

| Variable(s) | Use | Handling |
|---|---|---|
| `SHOW_TEST_OTP` | Legacy development-only OTP display | Keep `false`; production rejects `true` |
| `RIDER_DEV_OTP_FALLBACK_ENABLED`, `RIDER_DEV_OTP_PHONES` | Rider development fallback | Keep disabled/empty in production |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, `TWILIO_VERIFY_SERVICE_SID` | SMS/Verify | Backend secrets; live verification required |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`, `SMTP_FROM_NAME` | Email delivery | Backend secrets; verify provider egress |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Firebase Admin/push | Backend-only service account |
| `RAZORPAY_KEY_ID` | Payment public identifier | May be exposed to the client |
| `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Payment verification/webhooks | Backend-only secrets |
| `RAZORPAY_ROUTE_ENABLED`, `RAZORPAYX_PAYOUTS_ENABLED` | Gated payout capabilities | Leave false until account permissions are verified |
| `GOOGLE_MAPS_API_KEY`, `ROUTING_PROVIDER` | Server-side maps/routing | Restrict key by APIs and server origin |
| `OPENAI_API_KEY`, `OPENAI_MODEL`, `FOOD_ASSISTANT_TIMEOUT_MS`, `FOOD_ASSISTANT_RATE_LIMIT_MAX` | Optional Food Guide | Backend-only key; feature-specific |

## Web Panel (`web-panel`)

Set at build time:

```env
VITE_API_BASE_URL=https://<backend-host>/api/2026
VITE_API_ORIGIN=https://<backend-host>
VITE_STATIC_BASE=https://<backend-host>
```

`VITE_API_ORIGIN` and `VITE_STATIC_BASE` are required for existing panel
screens that build asset URLs directly. Do not put backend secrets in `VITE_*`
variables.

## Customer App (`customerApp`)

`react-native-config` variables:

```env
API_BASE_URL=https://<backend-host>/api/2026
SOCKET_URL=https://<backend-host>
GOOGLE_MAPS_API_KEY=<restricted-client-maps-key>
RAZORPAY_KEY_ID=<public-payment-key-id>
```

Restrict the client Maps key to the required Android/iOS applications and APIs.
Never add Razorpay secrets, JWT secrets, MongoDB credentials, or service-role
keys to this file.

## Rider App (`riderApp`)

These are inlined at bundle/build time by the app's public-environment Babel
plugin:

```env
EXPO_PUBLIC_API_BASE_URL=https://<backend-host>/api/2026
EXPO_PUBLIC_RIDER_DEV_OTP_FALLBACK_ENABLED=false
EXPO_PUBLIC_SHOW_TEST_OTP=false
```

Only the API base URL and explicit development flags are public. Keep both
OTP flags false and unset for release builds. The backend independently
rejects development fallback settings in production.

## Validation and release checks

- Production startup must use `NODE_ENV=production` and `npm start` from
  `server/`; the startup wrapper validates required variables before starting
  the API and worker.
- The live health endpoint must report `environment: "production"` after the
  Render configuration is corrected and redeployed.
- A non-empty environment variable is not proof that its provider credential
  works. Verify uploads, private-bucket visibility, SMS, push, maps, and
  payments independently before release.
