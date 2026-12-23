import { getUploadStorageConfig } from "../services/uploadStorage.js";

export const normalizeEnvironmentName = (value) => {
  const normalized = String(value || "").trim().toLowerCase();
  return ["development", "production", "test"].includes(normalized)
    ? normalized
    : "invalid";
};

export const validateEnvironment = (env = process.env) => {
  const environment = normalizeEnvironmentName(env.NODE_ENV);
  if (environment === "invalid") {
    throw new Error(
      "NODE_ENV must be exactly development, test, or production.",
    );
  }

  const missing = [];
  const requireNames = (names) => {
    for (const name of names) {
      if (!String(env[name] || "").trim()) missing.push(name);
    }
  };

  requireNames([
    "MONGODB_URI",
    "JWT_ADMIN_SECRET",
    "JWT_VENDOR_SECRET",
    "JWT_CUSTOMER_SECRET",
    "JWT_RIDER_SECRET",
    "JWT_HOUSE_TIFFIN_SECRET",
  ]);

  if (environment === "production") {
    const otpFallback =
      env.RIDER_DEV_OTP_FALLBACK_ENABLED === "true" ||
      env.SHOW_TEST_OTP === "true";
    if (otpFallback) {
      throw new Error(
        "Production forbids Rider OTP test fallback. Remove RIDER_DEV_OTP_FALLBACK_ENABLED and SHOW_TEST_OTP.",
      );
    }

    const publicStorageDriver = String(
      env.PUBLIC_UPLOAD_STORAGE_DRIVER || "",
    ).trim();
    const privateStorageDriver = String(
      env.PRIVATE_UPLOAD_STORAGE_DRIVER || "",
    ).trim();
    if (publicStorageDriver === "imagekit") {
      requireNames([
        "IMAGEKIT_PUBLIC_KEY",
        "IMAGEKIT_PRIVATE_KEY",
        "IMAGEKIT_URL_ENDPOINT",
      ]);
      if (privateStorageDriver !== "supabase") {
        throw new Error(
          "Production ImageKit public storage requires PRIVATE_UPLOAD_STORAGE_DRIVER=supabase.",
        );
      }
      requireNames([
        "SUPABASE_URL",
        "SUPABASE_SERVICE_ROLE_KEY",
        "SUPABASE_PRIVATE_BUCKET",
      ]);
    } else if (
      env.UPLOAD_STORAGE_DRIVER === "s3" &&
      publicStorageDriver === "" &&
      privateStorageDriver === ""
    ) {
      requireNames([
        "R2_ACCOUNT_ID",
        "R2_ACCESS_KEY_ID",
        "R2_SECRET_ACCESS_KEY",
        "R2_ENDPOINT",
        "R2_PUBLIC_BASE_URL",
        "R2_PUBLIC_BUCKET",
        "R2_PRIVATE_BUCKET",
      ]);
      if (missing.length) {
        throw new Error(
          `Missing required environment variables: ${missing.join(", ")}`,
        );
      }
      if (!String(env.R2_PUBLIC_BASE_URL || "").startsWith("https://")) {
        throw new Error(
          "Production R2_PUBLIC_BASE_URL must use HTTPS.",
        );
      }
    } else {
      throw new Error(
        "Production uploads require ImageKit public storage and Supabase private storage. Legacy R2 is supported only with UPLOAD_STORAGE_DRIVER=s3.",
      );
    }

    if (
      env.TRUST_PROXY_HOPS &&
      (!/^\d+$/.test(env.TRUST_PROXY_HOPS) ||
        Number(env.TRUST_PROXY_HOPS) < 0)
    ) {
      throw new Error("TRUST_PROXY_HOPS must be a non-negative integer.");
    }
  } else if (environment === "development") {
    const publicStorageDriver = String(
      env.PUBLIC_UPLOAD_STORAGE_DRIVER || "local",
    ).trim();
    const privateStorageDriver = String(
      env.PRIVATE_UPLOAD_STORAGE_DRIVER || "local",
    ).trim();
    if (
      !["local", "imagekit", "s3"].includes(publicStorageDriver) ||
      !["local", "supabase", "s3"].includes(privateStorageDriver)
    ) {
      throw new Error("Invalid public or private upload storage driver.");
    }
  }

  if (missing.length) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}`,
    );
  }

  getUploadStorageConfig(env);

  return {
    environment,
    isProduction: environment === "production",
  };
};
