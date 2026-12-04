module.exports = {
  openPicker: jest.fn(() => Promise.resolve({ path: "", mime: "image/jpeg" })),
  openCamera: jest.fn(() => Promise.resolve({ path: "", mime: "image/jpeg" })),
};
