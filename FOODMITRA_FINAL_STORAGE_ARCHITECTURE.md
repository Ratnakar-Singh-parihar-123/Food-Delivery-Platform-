# FoodMitra Final Storage Architecture

## Status

**Implemented in the active codebase; live provider and deployment verification
remain blocked.** Active uploads use ImageKit for public files, Supabase Storage
for private files, MongoDB for application data/metadata, and local filesystem
storage in development and tests. The backend no longer contains an S3
adapter, provider fallback, or related SDK dependency.

## Providers

| Data | Provider | Stored in MongoDB |
|---|---|---|
| Application records | MongoDB | User, vendor, order, booking, rider, and verification records |
| Public media | ImageKit | Permanent URL, provider identifier, and upload metadata |
| Sensitive documents | Supabase Storage, private bucket `foodmitra-private` | Provider, bucket, object key, and verification status |
| Development/test files | Local filesystem | Local path metadata where required; never file binaries |

File binaries are not stored in MongoDB. Public upload requests validate content
and use generated object paths. Private file access is authorized by the
backend before a short-lived signed URL is issued. Do not expose private
documents through public static `/uploads`.

## Production environment

```env
NODE_ENV=production
PUBLIC_UPLOAD_STORAGE_DRIVER=imagekit
PRIVATE_UPLOAD_STORAGE_DRIVER=supabase
IMAGEKIT_PUBLIC_KEY=
IMAGEKIT_PRIVATE_KEY=
IMAGEKIT_URL_ENDPOINT=https://ik.imagekit.io/<imagekit-id>
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_PRIVATE_BUCKET=foodmitra-private
MONGODB_URI=mongodb+srv://<production-cluster>/<database>
```

Keep ImageKit private credentials and the Supabase service-role key in the
backend secret store only. The bucket must be private. Production validation
requires the ImageKit and Supabase configuration and rejects local storage.

## Local development

```env
NODE_ENV=development
PUBLIC_UPLOAD_STORAGE_DRIVER=local
PRIVATE_UPLOAD_STORAGE_DRIVER=local
UPLOAD_STORAGE_DIR=./uploads
```

The local upload directory is created with restricted permissions. Development
does not require ImageKit or Supabase credentials.

## Existing asset preservation

No database records or file objects were modified by this implementation.
Existing URLs that cannot be resolved are left unchanged and are not replaced
with guessed content.

- The previous read-only migration inventory reported 643 legacy field values,
  73 skipped values, 0 migrated, and 0 errors.
- A separate scan counted 455 local URL occurrences and 295 distinct
  record/field/path references; 131 referenced files were missing from the
  workspace.
- Thirty inspected Rider KYC records had no storage-provider metadata and no
  corresponding local files.
- Five external image URLs on Unsplash, example.com (three), and share.google
  were not fetched or ownership-verified.

See [FOODMITRA_EXISTING_ASSET_MIGRATION_REPORT.md](./FOODMITRA_EXISTING_ASSET_MIGRATION_REPORT.md)
for the inventory, limitations, and safe recovery procedure. No migration
`--apply` run or destructive cleanup was performed.

## Deployment verification still required

The configured MongoDB endpoint was `cluster0.isxmu3j.mongodb.net`, database
`food_delivery`, but its production/staging/development ownership could not be
confirmed. Render and live ImageKit/Supabase credentials were not used.
Consequently, successful production startup, provider initialization, signed
URL expiry, MongoDB metadata persistence, and live upload/download/delete
remain **NOT VERIFIED**.
