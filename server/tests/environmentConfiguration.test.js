import assert from "node:assert/strict";
import {
  normalizeEnvironmentName,
  validateEnvironment,
} from "../config/environment.js";

const base = {
  MONGODB_URI: "mongodb://localhost/test",
  JWT_ADMIN_SECRET: "admin",
  JWT_VENDOR_SECRET: "vendor",
  JWT_CUSTOMER_SECRET: "customer",
  JWT_RIDER_SECRET: "rider",
  JWT_HOUSE_TIFFIN_SECRET: "tiffin",
};

assert.equal(normalizeEnvironmentName("development"), "development");
assert.equal(normalizeEnvironmentName("production"), "production");
assert.equal(normalizeEnvironmentName("invalid"), "invalid");

assert.doesNotThrow(() =>
  validateEnvironment({
    ...base,
    NODE_ENV: "development",
    PUBLIC_UPLOAD_STORAGE_DRIVER: "local",
    PRIVATE_UPLOAD_STORAGE_DRIVER: "local",
  }),
);

assert.throws(
  () =>
    validateEnvironment({
      ...base,
      NODE_ENV: "production",
      PUBLIC_UPLOAD_STORAGE_DRIVER: "local",
      PRIVATE_UPLOAD_STORAGE_DRIVER: "local",
    }),
  /Production uploads require ImageKit public storage and Supabase private storage/,
);

assert.doesNotThrow(() =>
  validateEnvironment({
    ...base,
    NODE_ENV: "production",
    PUBLIC_UPLOAD_STORAGE_DRIVER: "imagekit",
    PRIVATE_UPLOAD_STORAGE_DRIVER: "supabase",
    IMAGEKIT_PUBLIC_KEY: "public",
    IMAGEKIT_PRIVATE_KEY: "private",
    IMAGEKIT_URL_ENDPOINT: "https://ik.imagekit.io/test-id",
    SUPABASE_URL: "https://project.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "service-role",
    SUPABASE_PRIVATE_BUCKET: "foodmitra-private",
  }),
);

assert.doesNotThrow(() =>
  validateEnvironment({
    ...base,
    NODE_ENV: "production",
    UPLOAD_STORAGE_DRIVER: "s3",
    R2_ACCOUNT_ID: "account",
    R2_ACCESS_KEY_ID: "access",
    R2_SECRET_ACCESS_KEY: "secret",
    R2_ENDPOINT: "https://account.r2.cloudflarestorage.com",
    R2_PUBLIC_BUCKET: "foodmitra-public",
    R2_PRIVATE_BUCKET: "foodmitra-private",
    R2_PUBLIC_BASE_URL: "https://assets.example.com",
  }),
);

assert.throws(
  () =>
    validateEnvironment({
      ...base,
      NODE_ENV: "production",
      UPLOAD_STORAGE_DRIVER: "s3",
    }),
  /R2_ACCOUNT_ID/,
);

assert.throws(
  () =>
    validateEnvironment({
      ...base,
      NODE_ENV: "production",
      PUBLIC_UPLOAD_STORAGE_DRIVER: "imagekit",
      PRIVATE_UPLOAD_STORAGE_DRIVER: "supabase",
      RIDER_DEV_OTP_FALLBACK_ENABLED: "true",
    }),
  /Production forbids/,
);

console.log("Environment separation configuration tests passed.");
