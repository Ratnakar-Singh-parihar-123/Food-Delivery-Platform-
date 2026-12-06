import assert from "node:assert/strict";
import MenuItem from "../models/MenuItem.js";
import { resolveMenuAddOnSnapshot } from "../services/menuAddOnService.js";

const requiredAddOn = new MenuItem({
  addOns: [
    {
      name: "Birthday candles",
      price: 25.5,
      required: true,
      maxQuantity: 4,
      isAvailable: true,
    },
    {
      name: "Greeting card",
      price: 40,
      required: false,
      maxQuantity: 1,
      isAvailable: true,
    },
  ],
  birthdayPackage: {
    enabled: true,
    allowCustomMessage: true,
    maxCustomMessageLength: 40,
  },
});

const priced = resolveMenuAddOnSnapshot({
  menuItem: requiredAddOn,
  selectedAddons: [
    {
      addonId: String(requiredAddOn.addOns[0]._id),
      quantity: 2,
      price: 0,
    },
  ],
  itemQuantity: 2,
  customMessage: "Happy birthday!",
});
assert.equal(priced.addonTotalPaise, 10200);
assert.equal(priced.addons[0].price, 25.5);
assert.equal(priced.addons[0].quantity, 2);
assert.equal(priced.customMessage, "Happy birthday!");

assert.throws(
  () =>
    resolveMenuAddOnSnapshot({
      menuItem: requiredAddOn,
      selectedAddons: [],
      itemQuantity: 1,
    }),
  /required Birthday candles/,
);
assert.throws(
  () =>
    resolveMenuAddOnSnapshot({
      menuItem: requiredAddOn,
      selectedAddons: [
        { addonId: String(requiredAddOn.addOns[0]._id), quantity: 5 },
      ],
      itemQuantity: 1,
    }),
  /quantity.*invalid/,
);
assert.throws(
  () =>
    resolveMenuAddOnSnapshot({
      menuItem: requiredAddOn,
      selectedAddons: [
        { addonId: String(requiredAddOn.addOns[0]._id), quantity: 1 },
      ],
      itemQuantity: 1,
      customMessage: "This message is longer than forty characters.",
    }),
  /too long/,
);

console.log("server-trusted bakery add-on pricing checks ok");
