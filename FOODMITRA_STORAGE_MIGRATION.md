# FoodMitra Storage Migration

The shared storage service writes public assets to ImageKit and private
documents to Supabase Storage. Local storage remains the development default.
R2 remains supported for legacy reads and a migration/rollback path.

## Pre-migration

1. Back up MongoDB and both object stores.
2. Configure production with `NODE_ENV=production`,
   `PUBLIC_UPLOAD_STORAGE_DRIVER=imagekit`,
   `PRIVATE_UPLOAD_STORAGE_DRIVER=supabase`, and verified ImageKit/Supabase
   credentials.
3. Ensure the private Supabase bucket is configured as private.
4. Keep R2 credentials if source objects still reside in R2.
5. If old files are on disk, mount the source volume at a path visible to the
   migration process and set `UPLOAD_STORAGE_DIR` to that old upload root.
6. Confirm the application database and source files are the intended
   production resources.

## Dry run and apply

Run from the repository root:

```bash
npm --prefix server run migrate:uploads
npm --prefix server run migrate:uploads -- --limit=100
npm --prefix server run migrate:uploads -- --apply --limit=100
npm --prefix server run migrate:uploads -- --apply
```

The first invocation performs a read-only inventory. `--apply` requires
`NODE_ENV=production`, complete production environment validation, and provider
credentials. It copies content, verifies size and SHA-256 checksum, updates
MongoDB pointers conditionally, and stores progress in the
`foodmitra_upload_migrations` collection. Review the inventory and perform a
small capped batch before an unrestricted run.

The inventory includes customer/admin/rider/vendor assets, menu/catalogue
images, vendor imports/gallery, banners/categories/icons, order image
snapshots, and Tiffin House profile/KYC references. Unsupported external
URLs or missing source objects are reported as migration errors; they must be
resolved individually.

## Rollback

```bash
npm --prefix server run migrate:uploads -- --rollback
```

Rollback restores source pointers only when the database field still contains
the migration's destination value. A changed field is recorded as a rollback
conflict and is not overwritten. Rollback does not delete destination objects;
review the ledger and remove orphaned objects only after verifying no database
record references them.

## Verification and release gate

- Compare dry-run inventory to the expected database counts and upload
  locations.
- Check every `errors` result; do not treat a zero process exit alone as
  complete migration.
- Verify public assets from the ImageKit URL.
- Verify private document access only through authenticated admin endpoints;
  test unauthenticated, customer, unrelated rider/vendor, and restricted-admin
  requests.
- Restart the API and worker, then verify migrated URLs and private document
  previews still load.
- Keep original R2/local objects until the post-migration verification window
  is complete and a rollback has been rehearsed.

No live provider migration was run in this audit because provider credentials
and deployment access were unavailable.
