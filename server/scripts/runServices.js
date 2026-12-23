import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const serverDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const isDevelopment = process.argv.includes("--dev");
if (isDevelopment) {
  process.env.NODE_ENV = "development";
  process.env.PUBLIC_UPLOAD_STORAGE_DRIVER ??= "local";
  process.env.PRIVATE_UPLOAD_STORAGE_DRIVER ??= "local";
} else {
  process.env.NODE_ENV = "production";
}

await import("../config/loadEnvironment.js");
const { validateEnvironment } = await import("../config/environment.js");

try {
  validateEnvironment();
} catch (error) {
  console.error(`Environment configuration error: ${error.message}`);
  process.exit(1);
}
const children = new Set();
let shuttingDown = false;
let exitCode = 0;
let shutdownTimeout;

function finishIfStopped() {
  if (shuttingDown && children.size === 0) {
    clearTimeout(shutdownTimeout);
    process.exit(exitCode);
  }
}

function stopServices(code = 0) {
  if (shuttingDown) {
    if (code !== 0) exitCode = code;
    return;
  }
  shuttingDown = true;
  exitCode = code;
  for (const child of children) {
    if (child.exitCode === null) child.kill("SIGTERM");
  }
  shutdownTimeout = setTimeout(() => {
    for (const child of children) {
      if (child.exitCode === null) child.kill("SIGKILL");
    }
    process.exit(exitCode || 1);
  }, 10_000);
  shutdownTimeout.unref();
  finishIfStopped();
}

function startService(name, args) {
  const child = spawn(process.execPath, args, {
    cwd: serverDirectory,
    env: process.env,
    stdio: "inherit",
  });
  children.add(child);
  child.on("error", (error) => {
    console.error(`Could not start ${name}:`, error);
    stopServices(1);
  });
  child.on("close", (code, signal) => {
    children.delete(child);
    if (!shuttingDown) {
      console.error(
        `${name} exited unexpectedly${signal ? ` after ${signal}` : ""}.`,
      );
      stopServices(code && code !== 0 ? code : 1);
    }
    finishIfStopped();
  });
}

process.on("SIGINT", () => stopServices(0));
process.on("SIGTERM", () => stopServices(0));

startService(
  "FoodMitra API",
  isDevelopment
    ? [path.join(serverDirectory, "node_modules/nodemon/bin/nodemon.js"), "server.js"]
    : ["server.js"],
);
startService("Vendor menu import worker", ["workers/vendorMenuImportWorker.js"]);
