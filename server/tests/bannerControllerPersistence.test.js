import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const storageDirectory = await fs.mkdtemp(
  path.join(os.tmpdir(), "foodmitra-banner-controller-"),
);
const bannerFilesDirectory = path.join(storageDirectory, "banners");
process.env.PUBLIC_UPLOAD_STORAGE_DRIVER = "local";
process.env.PRIVATE_UPLOAD_STORAGE_DRIVER = "local";
process.env.UPLOAD_STORAGE_DIR = storageDirectory;
process.env.PUBLIC_UPLOAD_URL_BASE = "https://api.example.com";

const [{ default: Banner }, controller, { bannerStorage }] = await Promise.all([
  import("../models/banner.js"),
  import("../controllers/bannerController.js"),
  import("../services/bannerStorage.js"),
]);

const upload = {
  originalname: "summer-banner.webp",
  buffer: Buffer.from("RIFF0000WEBP", "ascii"),
  mimetype: "image/webp",
};
const makeRequest = (overrides = {}) => ({
  admin: { _id: "admin-id" },
  body: { title: "Summer menu", target: "customer" },
  file: upload,
  params: { bannerId: "banner-id" },
  ...overrides,
});
const invoke = handler =>
  new Promise((resolve, reject) => {
    const response = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        resolve({ statusCode: this.statusCode, body });
        return this;
      },
    };
    handler(makeRequest(), response, reject);
  });
const storedFiles = async () => fs.readdir(bannerFilesDirectory);

try {
  let persisted;
  Banner.create = async data => {
    persisted = { _id: "banner-id", ...data };
    return persisted;
  };
  const created = await invoke(controller.createBanner);
  assert.equal(created.statusCode, 201);
  assert.equal(persisted.title, "Summer menu");
  assert.equal(persisted.image, created.body.data.banner.image);
  assert.match(
    persisted.image,
    /^https:\/\/api\.example\.com\/uploads\/banners\//,
  );
  assert.equal((await storedFiles()).length, 1);
  const oldImage = persisted.image;

  const databaseFailure = new Error("simulated database failure");
  Banner.create = async () => {
    throw databaseFailure;
  };
  await assert.rejects(invoke(controller.createBanner), databaseFailure);
  assert.equal((await storedFiles()).length, 1);

  const updateDocument = {
    ...persisted,
    action: { ...persisted.action },
    async save() {
      throw databaseFailure;
    },
  };
  Banner.findById = async () => updateDocument;
  await assert.rejects(
    invoke(controller.updateBanner),
    databaseFailure,
  );
  assert.equal(persisted.image, oldImage);
  assert.deepEqual(await storedFiles(), [path.basename(oldImage)]);

  updateDocument.image = oldImage;
  updateDocument.save = async function save() {
    persisted = this;
  };
  const updated = await invoke(controller.updateBanner);
  assert.equal(updated.statusCode, 200);
  assert.notEqual(persisted.image, oldImage);
  assert.equal(
    await fs
    .stat(path.join(bannerFilesDirectory, path.basename(oldImage)))
      .then(
        () => true,
        () => false,
      ),
    false,
  );
  assert.deepEqual(await storedFiles(), [path.basename(persisted.image)]);

  updateDocument.deleteOne = async () => {};
  const deletedImage = persisted.image;
  const deleted = await invoke(controller.deleteBanner);
  assert.equal(deleted.statusCode, 200);
  assert.equal(await bannerStorage.delete(deletedImage), false);
  assert.deepEqual(await storedFiles(), []);
} finally {
  await fs.rm(storageDirectory, { recursive: true, force: true });
}

console.log("Banner controller persistence tests passed.");
