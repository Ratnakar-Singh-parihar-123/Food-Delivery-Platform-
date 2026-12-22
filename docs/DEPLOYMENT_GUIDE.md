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
7. Configure permanent banner storage before starting the API:
   - Development: `BANNER_STORAGE_DRIVER=local` stores banners in
     `server/uploads/banners` by default.
   - Production on Render or any ephemeral-filesystem host: set
     `BANNER_STORAGE_DRIVER=s3` and configure `BANNER_S3_BUCKET`,
     `BANNER_S3_REGION` (or `AWS_REGION`), and `BANNER_PUBLIC_URL_BASE` for
     the public bucket/CDN URL. Configure `BANNER_S3_ENDPOINT` and the optional
     credential pair only when required by the S3-compatible provider.
   - Production with a persistent disk: set `BANNER_STORAGE_DRIVER=local`,
     `BANNER_STORAGE_DIR` to the mounted persistent disk's banner directory,
     and `BANNER_PUBLIC_URL_BASE` to the public backend origin. A regular
     container filesystem is not a persistent disk.
   - Restart the API and confirm startup succeeds. Missing production storage
     configuration is a startup error; the application does not fall back to
     ephemeral local storage.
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

## Banner persistence deployment verification

### Migrating legacy local banner URLs

Before moving existing banners to a different storage provider, keep the old
upload directory available and configure the destination storage plus
`MONGODB_URI`. Back up MongoDB first, then run:

```sh
cd server
npm ci
npm run migrate:banner-images
```

The migration reads only legacy `/uploads/banners/...` records, verifies file
signatures, writes each image to the configured destination, and updates only
the MongoDB `image` field (preserving IDs, other metadata, and timestamps).
Old local files are not deleted. The command reports missing/invalid files by
banner ID and exits non-zero if any record could not be migrated. A record
whose old file is already gone cannot be reconstructed by this migration;
restore it from a backup if available. Do not remove the old directory until
the report is clean and the new URLs have been verified.

After deployment, create a banner in the Admin Panel and record the returned
`data.banner._id` and `data.banner.image`. Then verify:

1. `GET /api/2026/banners/customer` (or the chosen target) returns the same
   active banner and image URL.
2. Request the returned image URL directly and confirm HTTP 200 and an image
   content type.
3. Refresh the Admin Panel and confirm the banner still renders from the saved
   URL.
4. Restart/redeploy the backend, repeat the image request, and confirm the URL
   and image content are unchanged.

For S3, use the public URL configured by `BANNER_PUBLIC_URL_BASE`; ensure the
bucket/CDN policy allows image reads while keeping write credentials private.
For local production storage, verify `BANNER_STORAGE_DIR` is mounted as the
platform's persistent disk and is mounted at the same path after redeploy.

The following commands exercise the public API and image URL (replace the
example values locally; keep the admin token out of shell history and logs):

```sh
export API_ORIGIN="https://your-backend.example.com"
printf 'Admin token: '
read -s ADMIN_TOKEN
printf '\n'
export ADMIN_TOKEN
curl -fS "$API_ORIGIN/api/2026/health"
curl -fS -H "Authorization: Bearer $ADMIN_TOKEN" \
  -F "title=Persistence check" \
  -F "target=customer" \
  -F "image=@/absolute/path/to/valid-banner.webp" \
  "$API_ORIGIN/api/2026/admin/banners"
```

Copy the returned banner ID and image URL, then run:

```sh
export BANNER_ID="id-from-create-response"
export IMAGE_URL="image-url-from-create-response"
curl -fS "$API_ORIGIN/api/2026/admin/banners/$BANNER_ID"
curl -fS "$API_ORIGIN/api/2026/banners/customer"
curl -fS -o /dev/null -w '%{http_code} %{content_type}\n' "$IMAGE_URL"
```

Restart or redeploy the backend in the hosting dashboard, then repeat the
image `curl`. A production persistence verification requires this deployment
test against the configured persistent disk or object store.
