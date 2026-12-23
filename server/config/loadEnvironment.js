import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

const environment = String(process.env.NODE_ENV || "").trim().toLowerCase();

if (!environment) {
  process.env.NODE_ENV = "development";
}

if (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test") {
  dotenv.config({
    path: fileURLToPath(new URL("../.env", import.meta.url)),
    override: false,
    quiet: true,
  });
  if (!process.env.NODE_ENV) {
    process.env.NODE_ENV = "development";
  }
}
