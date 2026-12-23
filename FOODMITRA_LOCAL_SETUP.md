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
PUBLIC_UPLOAD_STORAGE_DRIVER=local
PRIVATE_UPLOAD_STORAGE_DRIVER=local
UPLOAD_STORAGE_DIR=./uploads
```

Local storage does not require production ImageKit or Supabase credentials.
