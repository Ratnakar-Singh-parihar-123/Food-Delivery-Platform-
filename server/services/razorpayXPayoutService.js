import { isBankAccountEncryptionConfigured } from "./bankAccountEncryption.js";

const PAYOUT_MODES = new Set(["IMPS", "NEFT", "RTGS"]);

export class RazorpayXPayoutError extends Error {
  constructor(message, { code = "", definitive = false } = {}) {
    super(message);
    this.name = "RazorpayXPayoutError";
    this.code = code;
    this.definitive = definitive;
  }
}

export const isRazorpayXPayoutConfigured = () =>
  process.env.RAZORPAYX_PAYOUTS_ENABLED === "true" &&
  Boolean(
    process.env.RAZORPAY_KEY_ID &&
      process.env.RAZORPAY_KEY_SECRET &&
      process.env.RAZORPAYX_ACCOUNT_NUMBER &&
      PAYOUT_MODES.has(process.env.RAZORPAYX_PAYOUT_MODE || "NEFT") &&
      isBankAccountEncryptionConfigured(),
  );

const requestRazorpayX = async (
  path,
  body,
  { idempotencyKey, method = "POST" } = {},
) => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  const headers = {
    Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
    "Content-Type": "application/json",
  };
  if (idempotencyKey) headers["X-Payout-Idempotency"] = idempotencyKey;

  let response;
  try {
    response = await fetch(`https://api.razorpay.com/v1/${path}`, {
      method,
      headers,
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    throw new RazorpayXPayoutError("RazorpayX request outcome is unknown", {
      code: error.name === "TimeoutError" ? "provider_timeout" : "provider_network_error",
    });
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new RazorpayXPayoutError("RazorpayX returned an invalid response", {
      code: "provider_invalid_response",
    });
  }
  if (!response.ok) {
    const code = String(result?.error?.code || `http_${response.status}`);
    throw new RazorpayXPayoutError("RazorpayX rejected the payout request", {
      code,
      definitive:
        response.status >= 400 &&
        response.status < 500 &&
        response.status !== 408 &&
        response.status !== 429,
    });
  }
  return result;
};

export const fetchRazorpayXPayout = async (payoutId) => {
  if (
    !process.env.RAZORPAY_KEY_ID ||
    !process.env.RAZORPAY_KEY_SECRET ||
    typeof payoutId !== "string" ||
    !payoutId
  ) {
    throw new RazorpayXPayoutError("RazorpayX payout lookup is not configured", {
      code: "provider_not_configured",
      definitive: true,
    });
  }
  const payout = await requestRazorpayX(
    `payouts/${encodeURIComponent(payoutId)}`,
    null,
    { method: "GET" },
  );
  return {
    id: String(payout.id || ""),
    amountPaise: Number(payout.amount),
    currency: String(payout.currency || ""),
    status: String(payout.status || ""),
    mode: String(payout.mode || ""),
    utr: String(payout.utr || ""),
    referenceId: String(payout.reference_id || ""),
  };
};

const normalizeContactNumber = (value) => String(value || "").replace(/\D/g, "");

export const createRazorpayXVendorPayout = async ({
  vendor,
  amountPaise,
  referenceId,
  idempotencyKey,
}) => {
  if (!isRazorpayXPayoutConfigured()) {
    throw new RazorpayXPayoutError(
      "RazorpayX payouts are not configured for this environment",
      { code: "provider_not_configured", definitive: true },
    );
  }
  if (!Number.isSafeInteger(amountPaise) || amountPaise < 100) {
    throw new RazorpayXPayoutError("Weekly payout amount is below provider minimum", {
      code: "invalid_payout_amount",
      definitive: true,
    });
  }

  const bank = vendor?.bankDetails || {};
  const accountNumber = String(bank.accountNumber || "").replace(/\s/g, "");
  const ifsc = String(bank.ifscCode || "").trim().toUpperCase();
  const accountHolderName = String(bank.accountHolderName || "").trim();
  const contactNumber = normalizeContactNumber(vendor?.phone);
  if (
    bank.isVerified !== true ||
    bank.verificationStatus !== "verified" ||
    !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc) ||
    !/^[a-zA-Z0-9]{5,35}$/.test(accountNumber) ||
    accountHolderName.length < 3 ||
    !contactNumber
  ) {
    throw new RazorpayXPayoutError("Verified vendor bank details are required", {
      code: "vendor_bank_details_unverified",
      definitive: true,
    });
  }

  const contact = await requestRazorpayX("contacts", {
    name: accountHolderName,
    email: vendor.email || undefined,
    contact: contactNumber,
    type: "vendor",
    reference_id: String(vendor._id),
  });
  if (typeof contact?.id !== "string" || !contact.id) {
    throw new RazorpayXPayoutError("RazorpayX contact response was incomplete", {
      code: "provider_invalid_contact",
    });
  }

  const fundAccount = await requestRazorpayX("fund_accounts", {
    contact_id: contact.id,
    account_type: "bank_account",
    bank_account: {
      name: accountHolderName,
      ifsc,
      account_number: accountNumber,
    },
  });
  if (typeof fundAccount?.id !== "string" || !fundAccount.id) {
    throw new RazorpayXPayoutError("RazorpayX fund-account response was incomplete", {
      code: "provider_invalid_fund_account",
    });
  }

  const payout = await requestRazorpayX(
    "payouts",
    {
      account_number: process.env.RAZORPAYX_ACCOUNT_NUMBER,
      fund_account_id: fundAccount.id,
      amount: amountPaise,
      currency: "INR",
      mode: process.env.RAZORPAYX_PAYOUT_MODE || "NEFT",
      purpose: "payout",
      queue_if_low_balance: false,
      reference_id: referenceId,
      narration: "FoodMitra Vendor",
      notes: { source: "FoodMitra weekly vendor settlement" },
    },
    { idempotencyKey },
  );

  return {
    id: String(payout.id || ""),
    fundAccountId: String(payout.fund_account_id || fundAccount.id),
    amountPaise: Number(payout.amount),
    currency: String(payout.currency || ""),
    status: String(payout.status || ""),
    mode: String(payout.mode || ""),
    utr: String(payout.utr || ""),
    referenceId: String(payout.reference_id || ""),
  };
};
