# FoodMitra Local Setup

```bash
cd server
cp .env.development.example .env
npm install
npm run dev
```

The API listens on port `9000`.

Local storage:

```env
UPLOAD_STORAGE_DRIVER=local
UPLOAD_STORAGE_DIR=./uploads
BANNER_STORAGE_DRIVER=local
BANNER_STORAGE_DIR=./uploads/banners
```

No R2 credentials are required locally.
