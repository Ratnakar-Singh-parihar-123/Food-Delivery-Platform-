import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError.js";
import { toPaise } from "../utils/money.js";

export const resolveMenuAddOnSnapshot = ({
  menuItem,
  selectedAddons,
  itemQuantity,
  customMessage,
}) => {
  const options = menuItem.addOns || [];
  const selected = selectedAddons ?? [];
  if (!Array.isArray(selected) || selected.length > 30) {
    throw new ApiError(400, "Selected add-ons must be a list of up to 30 items");
  }
  const selectedIds = new Set();
  const snapshot = selected.map((selection) => {
    const addOnId = String(selection?.addonId || selection?.addOnId || selection?.id || "");
    const addOnName = String(selection?.name || "").trim();
    if (addOnId && !mongoose.isValidObjectId(addOnId)) {
      throw new ApiError(400, "A selected add-on reference is invalid");
    }
    const option = addOnId
      ? options.id(addOnId)
      : options.find(
          (addOn) =>
            addOn.name.toLocaleLowerCase("en") ===
            addOnName.toLocaleLowerCase("en"),
        );
    if (!option || option.isAvailable === false) {
      throw new ApiError(400, "A selected add-on is unavailable");
    }
    const key = String(option._id);
    if (selectedIds.has(key)) {
      throw new ApiError(400, "An add-on cannot be selected more than once");
    }
    selectedIds.add(key);
    const quantity = Number(selection?.quantity ?? 1);
    if (
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > Number(option.maxQuantity || 1)
    ) {
      throw new ApiError(400, `Add-on quantity for ${option.name} is invalid`);
    }
    return {
      addonId: key,
      name: option.name,
      price: Number(option.price),
      quantity,
      required: Boolean(option.required),
      unitPricePaise: toPaise(Number(option.price)),
    };
  });
  for (const option of options) {
    if (
      option.required &&
      option.isAvailable &&
      !selectedIds.has(String(option._id))
    ) {
      throw new ApiError(400, `Select the required ${option.name} add-on`);
    }
  }

  const birthdayPackage = menuItem.birthdayPackage || {};
  const message = String(customMessage || "").trim();
  if (message) {
    if (!birthdayPackage.enabled || !birthdayPackage.allowCustomMessage) {
      throw new ApiError(400, "Custom cake messages are not enabled for this item");
    }
    if (message.length > birthdayPackage.maxCustomMessageLength) {
      throw new ApiError(400, "Custom cake message is too long");
    }
  }
  const addonUnitTotalPaise = snapshot.reduce(
    (total, addOn) => total + addOn.unitPricePaise * addOn.quantity,
    0,
  );
  const addonTotalPaise = addonUnitTotalPaise * itemQuantity;
  if (!Number.isSafeInteger(addonTotalPaise)) {
    throw new ApiError(400, "Add-on total exceeds safe paise precision");
  }
  return {
    addonTotalPaise,
    addons: snapshot.map(({ unitPricePaise, ...addOn }) => addOn),
    customMessage: message,
  };
};
