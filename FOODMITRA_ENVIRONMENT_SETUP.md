# FoodMitra Environment Setup

## Principles

- Local development uses `server/.env` and local filesystem storage.
- Render production receives environment variables through the Render Dashboard.
- `NODE_ENV=development` is forced by `npm run dev`.
- `NODE_ENV=production` is forced by `npm start`.
- Production never loads `server/.env`.
- Production storage must use R2 or an explicitly mounted persistent disk. R2 is the recommended Render configuration.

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
UPLOAD_STORAGE_DRIVER=local
UPLOAD_STORAGE_DIR=./uploads
BANNER_STORAGE_DRIVER=local
BANNER_STORAGE_DIR=./uploads/banners
```

## Render

Set `NODE_ENV=production`, `UPLOAD_STORAGE_DRIVER=s3`, MongoDB/JWT secrets and R2 variables in Render. Do not copy `server/.env`.

Start command:

```bash
npm start
```

The repository uses npm lockfiles. No Yarn install is required.
