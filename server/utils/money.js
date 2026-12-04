export const toPaise = (amount) => {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount)) {
    throw new Error("Amount must be a finite number");
  }
  const amountPaise = Math.round(numericAmount * 100);
  if (!Number.isSafeInteger(amountPaise)) {
    throw new Error("Amount exceeds safe paise precision");
  }
  return amountPaise;
};

export const fromPaise = (amountPaise) => {
  if (!Number.isSafeInteger(amountPaise)) {
    throw new Error("Paise amount must be a safe integer");
  }
  return amountPaise / 100;
};

export const calculatePercentagePaise = (basePaise, basisPoints) => {
  if (
    !Number.isSafeInteger(basePaise) ||
    !Number.isSafeInteger(basisPoints) ||
    basePaise < 0 ||
    basisPoints < 0 ||
    basisPoints > 10000
  ) {
    throw new Error("Invalid paise amount or commission rate");
  }
  const commission =
    (BigInt(basePaise) * BigInt(basisPoints) + 5000n) / 10000n;
  const commissionPaise = Number(commission);
  if (!Number.isSafeInteger(commissionPaise)) {
    throw new Error("Commission exceeds safe paise precision");
  }
  return commissionPaise;
};

export const calculateProportionalPaise = ({
  refundPaise,
  paymentPaise,
  basePaise,
  priorPaise = 0,
  isFinalRefund = false,
}) => {
  for (const [field, value] of Object.entries({
    refundPaise,
    paymentPaise,
    basePaise,
    priorPaise,
  })) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(`${field} must be a non-negative safe integer`);
    }
  }
  if (paymentPaise === 0) throw new Error("paymentPaise must be greater than zero");

  const remainingPaise = Math.max(basePaise - priorPaise, 0);
  if (isFinalRefund) return remainingPaise;

  const share = Number(
    (BigInt(refundPaise) * BigInt(basePaise) +
      BigInt(paymentPaise) / 2n) /
      BigInt(paymentPaise),
  );
  if (!Number.isSafeInteger(share)) {
    throw new Error("Refund allocation exceeds safe paise precision");
  }
  return Math.min(remainingPaise, share);
};

export const allocateProportionalPaise = (amountPaise, basesPaise) => {
  if (
    !Number.isSafeInteger(amountPaise) ||
    amountPaise < 0 ||
    !Array.isArray(basesPaise) ||
    basesPaise.length === 0 ||
    basesPaise.some((amount) => !Number.isSafeInteger(amount) || amount < 0)
  ) {
    throw new Error("Invalid proportional paise allocation");
  }
  const totalPaise = basesPaise.reduce((sum, amount) => sum + amount, 0);
  if (!Number.isSafeInteger(totalPaise) || totalPaise <= 0 || amountPaise > totalPaise) {
    throw new Error("Allocation exceeds the available paise total");
  }
  const total = BigInt(totalPaise);
  const numerators = basesPaise.map((base) => BigInt(amountPaise) * BigInt(base));
  const allocations = numerators.map((numerator) => Number(numerator / total));
  let remainder = amountPaise - allocations.reduce((sum, amount) => sum + amount, 0);
  const priority = numerators
    .map((numerator, index) => ({
      index,
      remainder: numerator % total,
    }))
    .sort((left, right) =>
      left.remainder === right.remainder
        ? left.index - right.index
        : left.remainder > right.remainder
          ? -1
          : 1,
    );
  for (const { index } of priority) {
    if (remainder === 0) break;
    if (allocations[index] < basesPaise[index]) {
      allocations[index] += 1;
      remainder -= 1;
    }
  }
  if (remainder !== 0) throw new Error("Could not allocate all paise");
  return allocations;
};
