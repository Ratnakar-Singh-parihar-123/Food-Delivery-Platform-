import assert from "node:assert/strict";
import { resolveBannerImageUrl } from "./bannerImageUrl.js";

assert.equal(
  resolveBannerImageUrl(
    "/uploads/banners/banner-example.png",
    "https://api.example.com",
  ),
  "https://api.example.com/uploads/banners/banner-example.png",
);
assert.equal(
  resolveBannerImageUrl(
    "https://cdn.example.com/banners/banner-example.png",
    "https://api.example.com",
  ),
  "https://cdn.example.com/banners/banner-example.png",
);
assert.equal(resolveBannerImageUrl("", "https://api.example.com"), "");

console.log("Banner image URL tests passed.");
