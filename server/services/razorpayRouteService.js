import { getRazorpayClient } from "./razorpayClient.js";

export function assessRouteLinkedAccount(account, expectedReferenceId) {
  if (
    !account ||
    account.type !== "route" ||
    String(account.reference_id || "") !== String(expectedReferenceId)
  ) {
    return {
      status: "rejected",
      reason: "Provider account type or vendor reference does not match.",
      createdAt: null,
    };
  }

  const activationStatus = account.product_config?.activation_status;
  const settlementAccounts =
    account.product_config?.active_configuration?.settlement_accounts || [];
  const hasVerifiedSettlementAccount = settlementAccounts.some(
    (settlementAccount) =>
      settlementAccount.active !== false &&
      settlementAccount.verification_status === "verified",
  );
  const createdAt = Number.isFinite(Number(account.created_at))
    ? new Date(Number(account.created_at) * 1000)
    : null;

  if (
    ["rejected", "suspended", "needs_clarification"].includes(
      account.status,
    ) ||
    ["rejected", "suspended", "needs_clarification"].includes(
      activationStatus,
    )
  ) {
    return {
      status: "rejected",
      reason: "Razorpay has rejected or suspended this linked account.",
      createdAt,
    };
  }

  if (activationStatus !== "activated" || !hasVerifiedSettlementAccount) {
    return {
      status: "pending",
      reason: "Razorpay Route KYC or settlement-account verification is pending.",
      createdAt,
    };
  }

  if (!createdAt || !Number.isFinite(createdAt.getTime())) {
    return {
      status: "pending",
      reason: "Razorpay did not return the linked-account creation time.",
      createdAt: null,
    };
  }

  return { status: "verified", reason: "", createdAt };
}

export async function fetchRouteLinkedAccount(
  linkedAccountId,
  expectedReferenceId,
  client = getRazorpayClient(),
) {
  if (!/^acc_[A-Za-z0-9]+$/.test(String(linkedAccountId || ""))) {
    throw new Error("A valid Razorpay linked account ID is required.");
  }
  const account = await client.accounts.fetch(linkedAccountId);
  if (
    account?.type !== "route" ||
    String(account.reference_id || "") !== String(expectedReferenceId)
  ) {
    throw new Error("Razorpay linked account is not associated with this vendor.");
  }
  return {
    ...assessRouteLinkedAccount(account, expectedReferenceId),
    accountId: account.id,
  };
}
