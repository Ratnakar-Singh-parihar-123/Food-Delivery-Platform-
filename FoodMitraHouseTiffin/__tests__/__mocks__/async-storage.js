const values = new Map();

module.exports = {
  getItem: jest.fn((key) => Promise.resolve(values.has(key) ? values.get(key) : null)),
  setItem: jest.fn((key, value) => {
    values.set(key, String(value));
    return Promise.resolve();
  }),
  removeItem: jest.fn((key) => {
    values.delete(key);
    return Promise.resolve();
  }),
  clear: jest.fn(() => {
    values.clear();
    return Promise.resolve();
  }),
  getAllKeys: jest.fn(() => Promise.resolve([...values.keys()])),
  multiGet: jest.fn((keys) =>
    Promise.resolve(keys.map((key) => [key, values.get(key) ?? null])),
  ),
};
