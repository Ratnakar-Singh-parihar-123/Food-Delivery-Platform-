import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { spawn } from "node:child_process";

const replSet = await MongoMemoryReplSet.create({
  replSet: { name: "foodmitra_rs", count: 1 },
  instanceOpts: [{ dbName: "foodmitra_test_phase132" }],
});

const uri = replSet.getUri("foodmitra_test_phase132");
let exitCode = 0;

const run = (command, args) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: process.cwd(),
      env: {
        ...process.env,
        MONGODB_URI: uri,
        MONGODB_TEST_URI: uri,
        MONGODB_REPLICA_URI: uri,
      },
      stdio: "inherit",
    });
    child.on("error", reject);
    child.on("exit", (code) => resolve(code ?? 1));
  });

try {
  await mongoose.connect(uri);
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();

  exitCode = await run(process.execPath, ["scripts/runExistingBackendTests.js"]);
  if (exitCode === 0) {
    exitCode = await run(process.execPath, ["tests/eventSettlement.integration.test.js"]);
  }
  if (exitCode === 0) {
    exitCode = await run(
      process.execPath,
      ["tests/weeklyVendorSettlement.integration.test.js"],
    );
  }
  if (exitCode === 0) {
    exitCode = await run(
      process.execPath,
      ["tests/vendorDetails.integration.test.js"],
    );
  }
  if (exitCode === 0) {
    exitCode = await run(
      process.execPath,
      ["tests/favourites.integration.test.js"],
    );
  }

  await mongoose.connect(uri);
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
} catch (error) {
  console.error("Isolated MongoDB test runner failed:", error.message);
  exitCode = 1;
} finally {
  await replSet.stop();
}

process.exit(exitCode);
