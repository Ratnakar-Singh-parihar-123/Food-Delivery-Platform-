# Smart Menu Import

Smart Menu Import is a vendor-only workflow for extracting candidate menu items from PDFs and images. Uploaded documents and extracted items remain private to the authenticated vendor. Extraction does not publish menu items: a vendor must review and approve candidates before importing, and imported items start unavailable.

## Processing architecture

1. The Vendor Panel uploads up to 8 PDF, JPG/JPEG, PNG, or WEBP files in one request. Multer enforces the extension/MIME pairing and a 15 MiB per-file limit. The server verifies file signatures, hashes the contents, and stores them outside public uploads with restricted directory permissions.
2. The API creates a `VendorMenuImport` job in MongoDB and responds with HTTP 202. A unique `(vendorId, documentHash)` index makes document uploads idempotent for each vendor. Duplicate uploads reuse the existing job and discard the newly uploaded temporary copies.
3. `npm start` and `npm run dev` start the API and the menu-import worker as supervised child processes. The worker claims jobs with an expiring MongoDB lease, records status/progress, and retries processing up to three times. A worker is required for every queued upload to be processed.
4. `pdfjs-dist` extracts selectable text from every PDF page. Pages without usable text, plus uploaded images, are decoded and rendered locally to bounded PNG images with `@napi-rs/canvas`, then read with Tesseract.js and the bundled English model. No vendor documents are sent to a third-party OCR service.
5. Parsing uses conservative text heuristics for names, prices, descriptions, explicit dietary labels, variants/add-ons, and category headings. Ambiguous or incomplete candidates are flagged for vendor review. Category suggestions are matched against active global and vendor categories by normalized names and spelling similarity; suggestions are never a substitute for vendor approval.
6. The panel shows actual detected/saved/draft/skipped counts, skip reasons, duplicate/review flags, and source page numbers. Vendors can create manual drafts and edit candidates, including optional descriptions, prices, making times, images, dietary types, categories, variants, and add-ons. Incomplete candidates remain vendor-private drafts until the required price and category are provided. Import writes each item with stable import/item IDs and a unique partial index, making commit retries idempotent without requiring MongoDB transactions. Imported items are unavailable until the vendor enables them in Menu Management.
7. Source documents are retained privately for up to 30 days after upload. The worker removes expired files for terminal jobs during its periodic cleanup. The import record and review results remain available after source-file cleanup.

## Requirements and configuration

- Node.js 20.19 or newer (required by the pinned PDF.js 5.5 release).
- MongoDB configured through the existing `MONGODB_URI`.
- The API and worker must share the same MongoDB database and a durable, private filesystem location for source documents. `npm start`/`npm run dev` supervise both processes on the same host. If they run in separate containers or hosts, mount a shared private volume at the same path and start the worker with `npm run worker:menu-import`.
- Allow the worker process enough memory and CPU for local OCR; keep it separate from request handling so long documents do not block API requests.
- `MENU_IMPORT_STORAGE_DIR` (optional): absolute path for private source files. Defaults to `server/private/vendor-menu-imports`; must be outside `server/uploads` because that directory is publicly served.
- `MENU_IMPORT_TESSDATA_DIR` (optional): path to compatible Tesseract language data. Defaults to the bundled English model. The implementation currently recognizes English (`eng`) only.

For deployments that run the API and worker in separate services, use:

```sh
cd server
npm run start:api
```

In the worker service, run:

```sh
npm run worker:menu-import
```

Both processes must use the same MongoDB database and the same durable private source directory. When using `npm start` or `npm run dev`, do not start a second worker manually.

The worker can also be started independently for local diagnostics:

```sh
npm run worker:menu-import
```

Do not expose the private source directory through the web server or a static-file route.

## API

All routes below are mounted under `/api/2026/vendors/panel` and require `protectVendor` plus `requireApprovedVendor`. The server derives ownership from the authenticated vendor; request-supplied vendor IDs are not used for import access.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/menu-imports` | Upload documents (`documents`, repeated multipart field); rate limited to 10 upload requests per hour. Responds `202` for a new job or `200` for a duplicate document. |
| `POST` | `/menu-imports/manual` | Save an editable item draft from manually entered information; only the item name is required. |
| `GET` | `/menu-imports?limit=20` | List the authenticated vendor's recent imports. Limit is clamped to 1–50. |
| `GET` | `/menu-imports/:importId` | Get a vendor-owned job, candidates, and current images for imported menu items. |
| `POST` | `/menu-imports/categories` | Create or reuse an active vendor category by normalized name. |
| `PATCH` | `/menu-imports/:importId/items/:itemId` | Edit/select/approve a candidate or assign a category. |
| `PUT` | `/menu-imports/:importId/items/:itemId/image` | Upload or replace a candidate's JPG/PNG/WEBP image using the existing vendor menu image storage. |
| `PATCH` | `/menu-imports/:importId/items` | Bulk selection, approval, or category updates (up to 500 item IDs). |
| `DELETE` | `/menu-imports/:importId/items/:itemId` | Remove an unimported candidate from the review list. |
| `POST` | `/menu-imports/:importId/commit` | Import approved candidates in batches of up to 100 IDs. |
| `POST` | `/menu-imports/:importId/retry` | Requeue a failed job if all private source files are still available. |

Errors use the platform's standard API error response. Upload validation returns `400` for unsupported/mismatched file types and invalid requests, `413` for size/count limits, `401`/`403` for missing or unapproved vendor authentication, `404` for inaccessible vendor-owned jobs, `409` for duplicate/review conflicts, and `410` when a retry source has expired. Per-item image uploads use the existing private vendor authorization and public menu-image storage path, with JPG/PNG/WEBP MIME/extension and content-signature checks.

## Database changes

Mongoose creates the `VendorMenuImport` collection with embedded document metadata, processing state, and extracted candidate records. Each document's private `storagePath` is excluded from normal query results and API serialization. The schema declares:

- Unique `(vendorId, documentHash)` for document-level deduplication.
- `(status, leaseExpiresAt, createdAt)` for worker job claims.
- Unique partial `(vendorId, smartImportId, smartImportItemId)` on menu items for item-level retry protection.
- Unique partial `(vendorId, normalizedName)` on vendor categories to prevent equivalent import-created category names.

`MenuItem` also stores optional `variants`, `addOns`, `smartImportId`, and `smartImportItemId`. `VendorCategory.normalizedName` supports duplicate checks. No payment, COD, customer, or rider data models are changed by this feature.

Before deploying, ensure the declared indexes have been built in the target database. If production disables Mongoose automatic index creation, create/verify these indexes using the project's normal database migration/operations process before enabling imports; the unique indexes are required for safe retries and duplicate prevention. Existing duplicate data may need reconciliation before a unique category index can be built.

## Errors, retries, and security

- Document and per-item image type, extension, MIME, and file signature are validated; original names are sanitized for display, while document names are random UUIDs.
- Files are stored outside public uploads with restrictive directory/file modes. Rejected uploads and duplicate upload copies are removed. A worker cleanup pass runs hourly for expired source documents belonging to terminal jobs.
- Rate limiting applies to upload requests. Extraction enforces a 30-page PDF limit, a render pixel ceiling, and a 500-candidate limit.
- Worker leases and heartbeats prevent multiple workers from processing the same active job. Processing attempts are capped at three; vendors can explicitly retry a failed job while source files remain.
- API queries and writes include the authenticated vendor ID. Category IDs are validated against the specified category type and vendor ownership.
- Candidate approval is explicit. Candidates with missing prices, low confidence, or possible duplicates cannot be imported until corrected. Duplicate checks use normalized item name and price; vendors should still review flagged matches.
- Commit is item-idempotent, not a single all-or-nothing transaction. A partial failure can leave some approved items imported; retrying safely resumes the remaining items.

## Verification

Run the focused extractor/controller tests:

```sh
cd server
node tests/menuImport.test.js
```

The test generates a text PDF, a scanned PDF, and an image at runtime and exercises PDF text extraction, OCR, parsing, missing prices, duplicates, category suggestions, upload signatures, vendor scoping, document deduplication, and idempotent commit retries.

