import assert from "node:assert/strict";
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const storageDirectory = await fs.mkdtemp(
  path.join(os.tmpdir(), "foodmitra-banner-static-"),
);
process.env.PUBLIC_UPLOAD_STORAGE_DRIVER = "local";
process.env.PRIVATE_UPLOAD_STORAGE_DRIVER = "local";
process.env.UPLOAD_STORAGE_DIR = storageDirectory;
process.env.PUBLIC_UPLOAD_URL_BASE = "https://api.example.com";

const [{ default: app }, { bannerStorage }] = await Promise.all([
  import("../app.js"),
  import("../services/bannerStorage.js"),
]);

const uploadedImage = {
  originalname: "summer-banner.webp",
  buffer: Buffer.from("RIFF0000WEBP", "ascii"),
  mimetype: "image/webp",
};
const serverFor = () => http.createServer(app);
const startServer = server =>
  new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve(server.address().port));
  });
const stopServer = server =>
  new Promise((resolve, reject) => {
    server.close(error => (error ? reject(error) : resolve()));
  });

let server;
try {
  const imageUrl = await bannerStorage.save(uploadedImage);
  const imagePath = new URL(imageUrl).pathname;
  for (let restart = 0; restart < 2; restart += 1) {
    server = serverFor();
    const port = await startServer(server);
    if (restart === 0) {
      const unauthorizedUpload = await fetch(
        `http://127.0.0.1:${port}/api/2026/admin/banners`,
        { method: "POST" },
      );
      assert.equal(unauthorizedUpload.status, 401);
    }
    const response = await fetch(`http://127.0.0.1:${port}${imagePath}`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /^image\/webp/);
    assert.deepEqual(
      Buffer.from(await response.arrayBuffer()),
      uploadedImage.buffer,
    );
    await stopServer(server);
    server = null;
  }
} finally {
  if (server?.listening) await stopServer(server);
  await fs.rm(storageDirectory, { recursive: true, force: true });
}

console.log("Banner static serving and restart persistence tests passed.");
