import assert from "node:assert/strict";
import {
  decryptBankAccountNumber,
  encryptBankAccountNumber,
  maskBankAccountNumber,
} from "../services/bankAccountEncryption.js";
import Payout from "../models/Payout.js";
import Rider from "../models/rider.js";
import TiffinHouse from "../models/TiffinHouse.js";
import Vendor from "../models/vendor.js";

const originalKey = process.env.BANK_DETAILS_ENCRYPTION_KEY;
const testKey = "a".repeat(64);
const accountNumber = "123456789012";

try {
  process.env.BANK_DETAILS_ENCRYPTION_KEY = testKey;
  const ciphertext = encryptBankAccountNumber(accountNumber);
  assert.notEqual(ciphertext, accountNumber);
  assert.equal(ciphertext.startsWith("enc:v1:"), true);
  assert.equal(decryptBankAccountNumber(ciphertext), accountNumber);
  assert.notEqual(encryptBankAccountNumber(accountNumber), ciphertext);
  assert.deepEqual(maskBankAccountNumber(accountNumber), {
    hasAccountNumber: true,
    accountNumberLast4: "9012",
    accountNumberMasked: "****9012",
  });

  const vendor = new Vendor({
    businessName: "Encrypted Bank Fixture",
    bankDetails: { accountNumber },
  });
  assert.equal(vendor.bankDetails.accountNumber, accountNumber);
  assert.notEqual(
    vendor.toObject({ getters: false }).bankDetails.accountNumber,
    accountNumber,
  );
  assert.equal(
    Vendor.schema.path("bankDetails.accountNumber").options.select,
    false,
  );
  assert.equal(
    TiffinHouse.schema.path("bankDetails.accountNumber").options.select,
    false,
  );
  assert.equal(
    Rider.schema.path("bankDetails.accountNumber").options.select,
    false,
  );
  assert.equal(
    Payout.schema.path("bankDetails.accountNumber").options.select,
    false,
  );

  const tampered = `${ciphertext.slice(0, -2)}AA`;
  assert.throws(() => decryptBankAccountNumber(tampered));
} finally {
  if (originalKey === undefined) {
    delete process.env.BANK_DETAILS_ENCRYPTION_KEY;
  } else {
    process.env.BANK_DETAILS_ENCRYPTION_KEY = originalKey;
  }
}

delete process.env.BANK_DETAILS_ENCRYPTION_KEY;
assert.equal(decryptBankAccountNumber("legacy-plaintext"), "legacy-plaintext");
assert.throws(
  () => encryptBankAccountNumber("123456789012"),
  /BANK_DETAILS_ENCRYPTION_KEY/,
);
console.log("Bank account encryption and masking checks ok");
