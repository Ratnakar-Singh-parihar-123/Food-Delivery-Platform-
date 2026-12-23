# FoodMitra ImageKit and Supabase Storage Implementation

## Architecture

- `PUBLIC_UPLOAD_STORAGE_DRIVER=imagekit` stores public product, profile,
  category, banner, and gallery assets in ImageKit.
- `PRIVATE_UPLOAD_STORAGE_DRIVER=supabase` stores confidential documents in a
  private Supabase bucket. The service-role key remains server-only.
- Development defaults to local storage under `UPLOAD_STORAGE_DIR` (default
  `server/uploads`) with restrictive private directory/file permissions.
- Existing unresolved external URLs remain stored as-is and are not read or
  deleted through an alternate provider adapter.
- Production startup rejects local drivers and validates the configured
  production storage drivers. Supabase initialization checks the bucket is
  private.
- Upload content signatures and filename extensions are checked against the
  declared MIME type. Private signed reads are capped at 900 seconds, default
  to 300 seconds, and use private/no-store caching.

## Root causes fixed in this pass

1. A cloud-target migration could not read old local `/uploads/...` files
   because the reader only enabled filesystem reads when local was the active
   runtime storage driver. The reader now safely resolves legacy local paths
   under `UPLOAD_STORAGE_DIR`, including full URLs whose path is `/uploads/`,
   and rejects traversal.
2. Private local files can be read for migration only when their original
   mounted directory is explicitly configured. Unavailable remote sources are
   not reconstructed or replaced.
3. Migration rollback could overwrite a pointer changed after migration.
   Rollback now restores only when the field still equals the recorded
   destination pointer and records conflicts without overwriting newer data.
4. The migration inventory omitted Tiffin House KYC references. PAN, Aadhaar,
   and business-license paths are now classified as private migration targets.
5. Tiffin House admin list responses included KYC document references without
   a document-read permission gate. Responses now expose availability only;
   preview uses a protected backend endpoint and authorized blob fetch.
6. Vendor gallery cleanup called `createUploadStorage` without importing it,
   causing duplicate-upload cleanup to mask the intended 409 error. The import
   is fixed and its regression test passes.
7. The Rider Babel public-env plugin did not inline
   `EXPO_PUBLIC_RIDER_DEV_OTP_FALLBACK_ENABLED`, even though the app and
   environment examples used it. The plugin now inlines it, and a bundle
   transform test covers the flag.
8. Banner uploads now use the same local/ImageKit storage abstraction as other
   public media; dedicated provider configuration is not used.

## Files changed in the resumed implementation

- Storage and migration: `server/services/uploadStorage.js`,
  `server/scripts/migrateUploadsToImageKitSupabase.js`,
  `server/services/bannerStorage.js`, `server/utils/uploadPaths.js`,
  `server/services/menuImageStorage.js`, `server/services/menuImportStorage.js`,
  `server/services/vendorMenuImportProcessor.js`.
- Upload integrations/controllers: `server/middleware/upload.js`,
  `server/middleware/customerUpload.js`, `server/middleware/riderUpload.js`,
  `server/middleware/vendorUpload.js`, `server/middleware/menuImportUpload.js`,
  `server/controllers/{adminController,adminGlobalCategoryController,adminRiderController,adminVendorController,customerController,houseTiffinController,iconController,riderController,roomReservationController,vendorController,vendorMenuController,vendorMenuImportController}.js`.
- Models/config: `server/models/RiderDocument.js`,
  `server/models/vendor.js`, `server/config/environment.js`,
  `server/config/loadEnvironment.js`, `server/scripts/runServices.js`,
  `server/server.js`, `server/.env.example` and environment examples.
- Tests: `server/tests/uploadStorage.test.js`,
  `server/tests/environmentConfiguration.test.js`,
  `server/tests/bannerStorage.test.js`,
  `server/tests/bannerControllerPersistence.test.js`,
  `server/tests/bannerStaticServing.test.js`,
  `server/tests/houseTiffinContracts.test.js`,
  `server/tests/tiffinKycDocument.test.js`,
  `server/tests/vendorGallery.test.js`, and `server/package.json`.
- Web/mobile configuration and UI: `web-panel/.env.production.example`,
  `web-panel/src/api/adminApi.js`,
  `web-panel/adminPanel/components/PrivateTiffinDocumentButton.jsx`,
  Tiffin House admin approval/details pages,
  `riderApp/babel-plugin-public-env.js`, and
  `riderApp/__tests__/developmentOtp.test.js`.

The worktree already contained other uncommitted changes from earlier phases;
the list above includes the relevant storage, environment, KYC, and test files
identified during this continuation. No new dependencies were installed.

## Verification

**PASS — automated:** backend full suite, storage/security regression suite,
environment tests, customer tests (38 suites/183 tests), Rider tests (2
suites/4 tests), web tests (4 tests), Vite production build, and both Android
`assembleRelease` builds.

**PASS — local storage tests:** local directory creation, restrictive
permissions, file writes/deletes, reads of mounted legacy local files, signed
URL expiry checks, invalid drivers, and content validation.

**BLOCKED — live storage:** no live ImageKit/Supabase verification was
performed. Bucket configuration, real upload/delete,
cross-restart persistence, and full migration remain unverified.

**BLOCKED — local API command:** `npm run dev` reached Firebase Admin,
MongoDB, and menu-import worker initialization, but the API could not bind
because port 9000 was already occupied. The already-running API returned a
development health response; this does not prove a fresh process starts.

## Important remaining limitation

Tiffin House KYC preview is now protected, but the current Tiffin House
`/kyc` submission endpoint still accepts document references as request-body
strings and no client upload workflow was found. New submissions are not
verified to use the private storage adapter. Implement a multipart private
upload/re-upload flow before claiming all confidential document workflows are
complete.

## Recommended production environment

Use the ImageKit/Supabase variables and access controls in
[FOODMITRA_ENV_VARIABLE_REFERENCE.md](./FOODMITRA_ENV_VARIABLE_REFERENCE.md).
Set `NODE_ENV=production` in Render, use `npm start`, configure a paid
production-capable backend plan, and migrate only recoverable local files
after a checksum-verified migration and rollback rehearsal.
