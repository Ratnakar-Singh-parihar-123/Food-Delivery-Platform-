# Deployment guide

## Backend

1. Build/provision Node.js and MongoDB.
2. Set environment secrets through the platform secret store.
3. Set `NODE_ENV=production`, production CORS origins, JWT secrets, MongoDB, and payment variables.
4. Set `ROUTING_PROVIDER=google` and `GOOGLE_MAPS_API_KEY` in the backend
   runtime environment. Enable Google Routes API and billing in the key's
   Google Cloud project. Restrict its allowed APIs to Routes plus any existing
   backend Google APIs that use the same key, and apply the backend's
   server-side application restriction.
5. Start `npm start` or `npm run start:api` according to whether the menu-import worker is required.
6. Confirm startup reports the Google provider and `apiKeyPresent: true`, then
   call the authorized Admin routing diagnostic and create a development
   quote before enabling checkout.
7. Configure `/uploads` as durable storage or replace local storage with approved object storage.
8. Configure the Razorpay webhook URL:
   `/api/2026/payments/webhook/razorpay`
9. Subscribe to required provider events and set the raw-body-compatible webhook secret.

## Web panel

Run `npm install && npm run build` in `web-panel/`, then deploy `dist/` to the static host. Set the production API URL in `src/config/serverUrls.js` or environment conventions used by the build.

## Mobile apps

Run each app's Expo build workflow from its own directory. Set production API URLs and provider public keys in client configuration. Do not include private provider keys or MongoDB credentials.

## Backup

- Back up MongoDB consistently, including financial, payment, settlement, and audit collections.
- Back up uploaded files or verify their external storage policy.
- Back up environment secret metadata without exporting secret values into source control or tickets.
- Test restore to a non-production environment before relying on the procedure.

## Monitoring

Monitor API health, MongoDB connectivity, webhook failures, Redis availability, disk capacity for uploads, and provider Route status. Health endpoint: `GET /api/2026/health`.
