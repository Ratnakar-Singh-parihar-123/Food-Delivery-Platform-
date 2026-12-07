import assert from "node:assert/strict";
import Customer from "../models/customer.js";
import {
  addAddress,
  updateCustomerProfile,
} from "../controllers/customerController.js";

const callHandler = (handler, req) =>
  new Promise((resolve, reject) => {
    const response = {
      statusCode: 200,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        this.body = body;
        resolve(this);
        return this;
      },
      cookie() {
        return this;
      },
    };
    handler(req, response, reject);
  });

const testProfilePhoneNormalizationAndAddressSync = async () => {
  const originalFindById = Customer.findById;
  const customer = {
    _id: "customer-phone-id",
    firstName: "Asha",
    lastName: "Kumar",
    email: "asha@example.test",
    phone: "9399741051",
    addresses: [
      { phone: "9399741051" },
      { phone: "+919399741051" },
    ],
    async save() {},
  };
  Customer.findById = async id => {
    assert.equal(id, customer._id);
    return customer;
  };

  try {
    const response = await callHandler(updateCustomerProfile, {
      customer: { _id: customer._id },
      body: { phone: "+91 93997-41051" },
    });

    assert.equal(response.statusCode, 200);
    assert.equal(customer.phone, "+919399741051");
    assert.deepEqual(
      customer.addresses.map(address => address.phone),
      ["+919399741051", "+919399741051"],
    );
    assert.equal(response.body.data.customer.phone, "+919399741051");
  } finally {
    Customer.findById = originalFindById;
  }
};

const testAddressUsesAuthenticatedCustomerPhoneWhenOmitted = async () => {
  const originalFindById = Customer.findById;
  const customer = {
    _id: "customer-address-id",
    phone: "+919399741051",
    addresses: [],
    async save() {},
  };
  Customer.findById = async id => {
    assert.equal(id, customer._id);
    return customer;
  };

  try {
    const response = await callHandler(addAddress, {
      customer: { _id: customer._id },
      body: {
        name: "Asha Kumar",
        addressLine: "12 Main Road",
        city: "Bengaluru",
        state: "Karnataka",
        pincode: "560001",
      },
    });

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.data.phone, "+919399741051");
    assert.equal(customer.addresses[0].phone, "+919399741051");
  } finally {
    Customer.findById = originalFindById;
  }
};

await testProfilePhoneNormalizationAndAddressSync();
await testAddressUsesAuthenticatedCustomerPhoneWhenOmitted();
console.log("Customer phone and address contracts ok");
