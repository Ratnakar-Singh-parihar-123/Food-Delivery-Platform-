# Fourth-Phase Security Regression Report

## Executive Status

This is a code-level and local HTTP security regression audit. It does not establish live production security because Twilio, Render credentials, S3 credentials, live admin/vendor sessions and a production signing key were not available.

## Security Findings

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | HIGH | server/routes/adminRiderRoutes.js | 27-63 | Unrestricted rider mutation routes could allow restricted admins to approve, reject or suspend riders | 10/10 |
| 2 | HIGH | server/routes/adminVendorRoutes.js | 46-54 | Vendor KYC download lacked role permission | 9/10 |
| 3 | HIGH | server/app.js; server/middleware/upload.js | 268-279; 87-103 | Private rider/vendor documents were accessible through public `/uploads` routes | 9/10 |
| 4 | HIGH | server/.env | 21, 47 | Repository environment still contained development mode and OTP test configuration, requiring deployment separation | 10/10 |

## Finding 1: Rider document authorization

### Root cause

Rider document file retrieval was previously potentially exposed by public static storage. Rider document IDs could be guessed or discovered from API/UI data without document-level ownership checks.

### Fix

- Added authenticated Rider file endpoint:
  `GET /api/2026/rider/documents/:documentId/file`
- Added ownership query:
  `{ _id: documentId, riderId: req.user._id }`
- Added authenticated Admin file endpoint:
  `GET /api/2026/admin/riders/:riderId/documents/:documentId/file`
- Added `riders:read` for Admin document preview.
- Added `riders:manage` for document verify/reject.
- Set `Cache-Control: private, no-store`.

### Reproduction and test result

Unauthenticated requests to:

```text
/api/2026/rider/documents/<id>/file
/api/2026/admin/riders/<rider>/documents/<document>/file
```

returned HTTP 401 in the local HTTP regression test.

Cross-rider and customer access are denied by the protected Rider route plus the rider ownership filter. This was code-verified; it was not verified against a live MongoDB session.

Remaining risk:

- Live JWT sessions and live MongoDB ownership were not tested.

## Finding 2: Public private prefixes

### Root cause

The generic `express.static("/uploads")` handler could serve files under private upload prefixes.

### Fix

Private prefixes now return HTTP 404 before the generic static handler:

- `/uploads/documents`
- `/uploads/riders/documents`
- `/uploads/private`
- `/uploads/vendors/documents`

The private static responses use `Cache-Control: private, no-store`.

### Test result

Automated HTTP fetches for all four private prefixes returned HTTP 404.

Remaining risk:

- Legacy database URLs outside the explicitly blocked prefixes must be migrated or removed.

## Finding 3: Admin RBAC

### Root cause

Rider mutations used only `protectAdmin`; vendor KYC download used only `protectAdmin`.

### Fix

- Rider read routes require `riders:read`.
- Rider mutations require `riders:manage`.
- Rider document verify/reject require `riders:manage`.
- Vendor registration documents require `vendors:documents:read`.
- Operations admin can receive rider/document and vendor document permissions.
- Support admin has no rider or vendor-document permission.
- Super admin retains wildcard permission.

### Test result

The fourth-phase permission test passed for:

- Super admin
- Operations admin
- Support/restricted admin
- Rider and Vendor document permission names

Live JWT role tokens were not available, so frontend-to-backend live RBAC was not tested.

## Finding 4: Vendor KYC isolation

### Root cause

Private vendor KYC files require a permission check before reading the vendor and resolving the local file.

### Fix

- Admin route now requires `vendors:documents:read`.
- Vendor registration document fields remain allowlisted.
- Vendor document paths are resolved by exact filenames and reject traversal.
- Private vendor document responses use `private, no-store`.

### Test result

Unauthenticated vendor document endpoint returned HTTP 401.

`vendorRouteAuthorization.test.js` and `vendorRegistrationDocuments.test.js` passed.

Remaining risk:

- Live vendor ownership and restricted-admin browser downloads were not executed.

## Finding 5: S3 signed URL security

### Fix

- S3 private uploads use `private, no-store`.
- Signed document read URLs default to 300-second expiration.
- Signed URLs require the authenticated Rider or Admin endpoint first.
- Public `PUBLIC_UPLOAD_URL_BASE` does not receive private rider keys.

### Test result

Code constants and cache behavior passed local tests.

Live S3 signed URL generation was not executed because credentials and bucket were unavailable.

## Finding 6: Render environment

### Root cause

`server/config/loadEnvironment.js` loads `server/.env` with `override: false`.

This means:

- Render environment variables take precedence.
- Repository `NODE_ENV=development` is loaded only when Render does not set `NODE_ENV`.
- The live service reported `development`, proving Render had not set `NODE_ENV=production`.
- `server/scripts/runServices.js` passes `process.env` unchanged to `server.js`.
- `server/app.js` derives the health response directly from `process.env.NODE_ENV`.

### Exact Render correction

Set in the Render service environment:

```env
NODE_ENV=production
RIDER_DEV_OTP_FALLBACK_ENABLED=false
SHOW_TEST_OTP=false
RIDER_DEV_OTP_PHONES=
TRUST_PROXY_HOPS=1
```

Then redeploy the service and verify:

```text
GET /api/2026/health
```

The response must contain:

```json
{
  "environment": "production"
}
```

Do not modify the health endpoint to force production.

### Startup guard added

`server/server.js` now refuses to start in production when:

- Rider OTP fallback is enabled.
- `SHOW_TEST_OTP=true`.
- Upload storage configuration is missing or invalid.
- `TRUST_PROXY_HOPS` is invalid.

Test result:

- Live health remains `development`: FAIL / live configuration issue.
- Code environment loading and startup guard: PASS.

## Test Results

| Test | Status |
|---|---|
| Private static prefixes return 404 | PASS |
| Unauthenticated Rider document file returns 401 | PASS |
| Unauthenticated Admin Rider document file returns 401 | PASS |
| Unauthenticated Vendor KYC document returns 401 | PASS |
| Super admin permissions | PASS |
| Operations admin permissions | PASS |
| Support/restricted admin permissions denied | PASS |
| Rider document verification workflow | PASS |
| Local upload save/delete | PASS |
| Vendor registration document path safety | PASS |
| Vendor cross-vendor ownership helper | PASS |
| Rider App Jest suite | PASS |
| Web/Vite production build | PASS |
| Live Render `NODE_ENV=production` | FAIL — Render still reports development |
| Live cross-rider MongoDB test | BLOCKED |
| Live customer/cross-rider document access | BLOCKED |
| Live authorized Admin/Super Admin role test | BLOCKED |
| Live S3 signed URL | BLOCKED |
| Live S3 private cache behavior | BLOCKED |
| Live Render disk restart | BLOCKED |
| Live Twilio OTP delivery | BLOCKED |

## Remaining Deployment Requirements

1. Set `NODE_ENV=production` on Render.
2. Redeploy the backend.
3. Set `RIDER_DEV_OTP_FALLBACK_ENABLED=false`.
4. Set `SHOW_TEST_OTP=false`.
5. Configure and verify a Render persistent disk or S3.
6. Set valid HTTPS `PUBLIC_UPLOAD_URL_BASE`.
7. Set valid `TRUST_PROXY_HOPS`.
8. Rotate repository credentials and secrets.
9. Test live cross-rider document access with real JWT sessions.
10. Test live Admin role escalation with real role accounts.
11. Test live vendor KYC access with real vendor/admin sessions.
12. Configure production Twilio and Firebase credentials.
