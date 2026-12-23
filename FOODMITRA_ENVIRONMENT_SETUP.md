# FoodMitra Environment Setup

## Principles

- Local development uses `server/.env` and local filesystem storage.
- Render production receives environment variables through the Render Dashboard.
- `NODE_ENV=development` is forced by `npm run dev`.
- `NODE_ENV=production` is forced by `npm start`.
- Production never loads `server/.env`.
- Production stores public media in ImageKit and private documents in the
  private Supabase bucket. Local filesystem storage is development/test only.

## Local

```bash
cd server
cp .env.development.example .env
npm install
npm run dev
```

Required local settings:

```env
NODE_ENV=development
PUBLIC_UPLOAD_STORAGE_DRIVER=local
PRIVATE_UPLOAD_STORAGE_DRIVER=local
UPLOAD_STORAGE_DIR=./uploads
```

## Render

Set `NODE_ENV=production`, the MongoDB/JWT secrets, and the ImageKit/Supabase
variables documented in `FOODMITRA_ENV_VARIABLE_REFERENCE.md` in Render. Do not
copy `server/.env`.

Start command:

```bash
npm start
```

The repository uses npm lockfiles. No Yarn install is required.
