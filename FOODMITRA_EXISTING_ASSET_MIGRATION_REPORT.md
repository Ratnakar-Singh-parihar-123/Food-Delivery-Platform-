# FoodMitra Existing Asset Migration Report

## Status: inventory only; migration not applied

No database or object-store write was made. The configured MongoDB endpoint is
`cluster0.isxmu3j.mongodb.net`, database `food_delivery`, but its environment
identity and ownership could not be established. This blocks production
migration and destructive cleanup.

## Read-only findings

- Current migration utility dry run: **656 scanned, 643 legacy values, 73
  skipped, 0 migrated, 0 errors**.
- Separate asset scan: **455 local-upload URL occurrences**, representing
  **295 distinct record/field/path references**. **164** matching files were
  found in the workspace; **131** were not.
- **30 RiderDocument** records contain legacy `/uploads/riders/document-…`
  URLs; none has a `fileKey` or provider metadata, and the files were not found
  locally.
- Five unclassified image URLs were on `images.unsplash.com`, `example.com`
  (three), and `share.google`. These URLs were not fetched and their
  ownership/reachability is unknown.

The migration dry-run count is field-candidate-based; the separate local scan
deduplicates record/field/path references. These totals have not been
reconciled. The dry run does not inspect source file existence or content.

## Code correction

The migration utility previously inventoried `RiderDocument.fileKey` but not
the legacy `fileUrl` field used by the inspected records. It now selects the
existing non-empty source (`fileKey` first, otherwise `fileUrl`) and associates
successful private migration with the model's `storageProvider`,
`storageBucket`, and `storageKey` metadata. A focused regression test covers
both legacy URL inventory and current-key precedence.

The migration was not run with `--apply`; destination files and MongoDB
metadata have not been modified.

## Safe next steps

1. Confirm which team owns the target MongoDB cluster and whether it is
   production, staging, or development; take and verify a backup.
2. Recover the 131 missing local sources and Rider KYC documents from their
   authoritative source. Confirm record-to-file ownership before migration.
3. Review each dry-run candidate and reconcile candidate counts with
   distinct paths, including old external URLs.
4. Verify destination configuration and private bucket policy using
   non-production test objects.
5. Execute bounded, retryable migration batches only after approval. Keep the
   script's checksum verification and conditional MongoDB update; do not
   delete source files or old provider objects as part of this phase.
6. Verify all old public and private links, admin previews, authorization,
   re-upload, and deletion after migration.

No data deletion is authorized or recommended by this report.
