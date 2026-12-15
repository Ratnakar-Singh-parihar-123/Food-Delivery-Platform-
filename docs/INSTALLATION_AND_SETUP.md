# Installation and setup

## Prerequisites

- Node.js and npm
- MongoDB
- Optional Redis
- Android/iOS tooling or Expo-supported environment
- Provider accounts only for live notification/payment testing

## Backend

```bash
cd server
npm install
cp .env.example .env
# Edit .env with local values only
npm run dev
```

API startup is available at `npm run start:api`; `npm run dev:api` uses nodemon. `npm run dev` runs API and menu-import worker through `scripts/runServices.js`.

## Web panel

```bash
cd web-panel
npm install
npm run dev
npm run build
```

## React Native apps

Run package commands from each own directory:

```bash
cd customerApp && npm install && npm start
cd riderApp && npm install && npm start
cd vendorApp && npm install && npm start
cd FoodMitraHouseTiffin && npm install && npm start
```

Use the app package scripts for Android/iOS commands when supported. Android instructions are in `android/`.

## Database

Create the MongoDB database and set `MONGODB_URI`. Mongoose creates collections as models are used; seed scripts exist for service areas and global categories.

```bash
cd server
node scripts/seedServiceAreas.js
node scripts/seed-global-categories.js
npm run migrate:bank-account-encryption
npm run migrate:rider-cod-allocations
```

## Tests

```bash
cd server
npm test
```
