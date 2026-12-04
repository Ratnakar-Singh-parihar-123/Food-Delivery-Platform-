import assert from "node:assert/strict";

import MenuItem from "../models/MenuItem.js";
import { getDishesByCategory } from "../controllers/customerController.js";

const originalFind = MenuItem.find;
const originalCountDocuments = MenuItem.countDocuments;
const rows = [{ _id: "dish-1" }];
let capturedFilter;
let capturedQuery;

const createQuery = result => ({
  sort(value) {
    capturedQuery.sort = value;
    return this;
  },
  skip(value) {
    capturedQuery.skip = value;
    return this;
  },
  limit(value) {
    capturedQuery.limit = value;
    return this;
  },
  populate(...value) {
    capturedQuery.populate = value;
    return this;
  },
  select(value) {
    capturedQuery.select = value;
    return Promise.resolve(result);
  },
});

const invoke = query =>
  new Promise((resolve, reject) => {
    getDishesByCategory(
      { query },
      {
        status(code) {
          this.statusCode = code;
          return this;
        },
        json(body) {
          resolve(body);
        },
      },
    ).catch(reject);
  });

try {
  MenuItem.find = filter => {
    capturedFilter = filter;
    capturedQuery = {};
    return createQuery(rows);
  };
  MenuItem.countDocuments = async filter => {
    assert.deepEqual(filter, capturedFilter);
    return 61;
  };

  const response = await invoke({ category: "category-1", page: "3", limit: "12" });
  assert.deepEqual(capturedFilter, {
    isAvailable: true,
    foodCategory: "category-1",
  });
  assert.deepEqual(capturedQuery.sort, { createdAt: -1, _id: -1 });
  assert.equal(capturedQuery.skip, 24);
  assert.equal(capturedQuery.limit, 12);
  assert.deepEqual(response, {
    success: true,
    data: rows,
    pagination: { page: 3, limit: 12, total: 61, pages: 6 },
  });

  await invoke({ page: "-1", limit: "500" });
  assert.equal(capturedQuery.skip, 0);
  assert.equal(capturedQuery.limit, 50);
  console.log("customer menu pagination checks ok");
} finally {
  MenuItem.find = originalFind;
  MenuItem.countDocuments = originalCountDocuments;
}
