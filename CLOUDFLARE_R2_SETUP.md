# Cloudflare R2 Setup

Create two buckets:

- `foodmitra-public`
- `foodmitra-private`

Public bucket:

- Rider/vendor profile images
- Gallery and menu images
- Banner and category images

Private bucket:

- Rider KYC documents
- Vendor registration documents

Get the account ID and R2 API credentials. Set:

```env
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
R2_REGION=auto
R2_PUBLIC_BUCKET=foodmitra-public
R2_PRIVATE_BUCKET=foodmitra-private
R2_PUBLIC_BASE_URL=https://<public-asset-domain>
```

Private files are served through authenticated backend routes using short-lived signed GET URLs. The private bucket must not be publicly readable.
