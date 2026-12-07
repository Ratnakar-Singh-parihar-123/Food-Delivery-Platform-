import assert from "node:assert/strict";
import {
  getIndianNationalPhone,
  normalizeIndianPhone,
} from "../utils/indianPhone.js";

const expectedNational = "9399741051";
for (const phone of [
  "9399741051",
  "+91 93997-41051",
  "919399741051",
  "09399741051",
  "0091 9399741051",
]) {
  assert.equal(getIndianNationalPhone(phone), expectedNational);
  assert.equal(normalizeIndianPhone(phone), "+919399741051");
}

for (const phone of ["93997410", "+1 9399741051", "91939974105", "1234567890"]) {
  assert.equal(getIndianNationalPhone(phone), null);
  assert.equal(normalizeIndianPhone(phone), null);
}

console.log("Indian phone normalization checks ok");
