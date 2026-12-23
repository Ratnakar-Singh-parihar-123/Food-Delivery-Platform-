# FoodMitra R2 Migration and Rollback

## Intended transition

New production writes should use ImageKit for public images and Supabase
Storage for private documents. The backend retains legacy R2 read/delete
support so records already pointing to R2 can remain accessible during the
transition. Private objects must stay in the private R2 bucket until their
verified replacement is available.

## Migration steps

1. Back up MongoDB and both R2 buckets.
2. Set `NODE_ENV=production` and configure the ImageKit and private Supabase
   variables from
   [FOODMITRA_ENV_VARIABLE_REFERENCE.md](./FOODMITRA_ENV_VARIABLE_REFERENCE.md).
3. Keep all required legacy R2 variables present while the source still
   contains R2 references:
   `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`,
   `R2_ENDPOINT`, `R2_REGION`, `R2_PUBLIC_BUCKET`, `R2_PRIVATE_BUCKET`, and
   `R2_PUBLIC_BASE_URL`.
4. Run a dry-run inventory:

   ```bash
   npm --prefix server run migrate:uploads
   ```

5. Review inventory counts and every warning/error. Test a capped migration:

   ```bash
   npm --prefix server run migrate:uploads -- --apply --limit=100
   ```

6. Verify checksums, public image URLs, and private document previews, then
   proceed with:

   ```bash
   npm --prefix server run migrate:uploads -- --apply
   ```

The script updates references conditionally and records progress in MongoDB's
`foodmitra_upload_migrations` collection. It does not delete source R2
objects. Local legacy uploads can be read during migration when
`UPLOAD_STORAGE_DIR` points to the mounted source directory.

## Database-pointer rollback

```bash
npm --prefix server run migrate:uploads -- --rollback
```

Rollback restores a source pointer only if the database field still contains
the migration's destination pointer. Changed records are marked as rollback
conflicts rather than overwritten. Destination objects are not deleted.

## Application rollback to R2

The legacy R2 app mode is selected by setting
`UPLOAD_STORAGE_DRIVER=s3` and leaving both
`PUBLIC_UPLOAD_STORAGE_DRIVER` and `PRIVATE_UPLOAD_STORAGE_DRIVER` unset. Set
all required R2 variables. Before switching, pause uploads and confirm that
all post-migration writes also exist in R2; otherwise those new objects will
not resolve after rollback. Revert database pointers or deployment code only
after a consistent source/destination snapshot exists.

Do not delete either bucket until all application versions, database records,
and private document previews have been verified through a restart and an
authorized-access test. No live R2/Supabase migration or rollback was executed
in this audit because provider credentials and dashboard access were
unavailable.

See also [FOODMITRA_STORAGE_MIGRATION.md](./FOODMITRA_STORAGE_MIGRATION.md).
