import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

dotenv.config({
  path: fileURLToPath(new URL("../.env", import.meta.url)),
  override: false,
  quiet: true,
});
if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = "development";
}
