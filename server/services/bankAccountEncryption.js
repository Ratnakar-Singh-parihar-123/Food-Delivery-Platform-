import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ENCRYPTED_PREFIX = "enc:v1:";

const getEncryptionKey = () => {
  const configuredKey = process.env.BANK_DETAILS_ENCRYPTION_KEY || "";
  if (!/^[\da-f]{64}$/i.test(configuredKey)) {
    throw new Error(
      "BANK_DETAILS_ENCRYPTION_KEY must be configured as 64 hexadecimal characters",
    );
  }
  return Buffer.from(configuredKey, "hex");
};

export const isBankAccountEncryptionConfigured = () =>
  /^[\da-f]{64}$/i.test(process.env.BANK_DETAILS_ENCRYPTION_KEY || "");

export const encryptBankAccountNumber = (value) => {
  if (typeof value !== "string" || !value || value.startsWith(ENCRYPTED_PREFIX)) {
    return value;
  }

  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${ENCRYPTED_PREFIX}${iv.toString("base64")}:${authTag.toString("base64")}:${ciphertext.toString("base64")}`;
};

export const decryptBankAccountNumber = (value) => {
  if (typeof value !== "string" || !value.startsWith(ENCRYPTED_PREFIX)) {
    return value;
  }

  const [version, ivValue, authTagValue, ciphertextValue] = value
    .slice("enc:".length)
    .split(":");
  if (
    version !== "v1" ||
    !ivValue ||
    !authTagValue ||
    !ciphertextValue
  ) {
    throw new Error("Stored bank account data has an invalid encrypted format");
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(ivValue, "base64"),
  );
  decipher.setAuthTag(Buffer.from(authTagValue, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextValue, "base64")),
    decipher.final(),
  ]).toString("utf8");
};

export const maskBankAccountNumber = (value) => {
  const accountNumber = String(value || "").replace(/\s/g, "");
  return {
    hasAccountNumber: Boolean(accountNumber),
    accountNumberLast4: accountNumber.slice(-4),
    accountNumberMasked: accountNumber ? `****${accountNumber.slice(-4)}` : "",
  };
};
