module.exports = {
  getCurrentPosition: (success) =>
    success?.({
      coords: { latitude: 28.6139, longitude: 77.209, accuracy: 1 },
    }),
  watchPosition: jest.fn(() => 1),
  clearWatch: jest.fn(),
  requestAuthorization: jest.fn(),
};
