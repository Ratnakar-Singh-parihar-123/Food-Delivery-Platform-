module.exports = {
  preset: '@react-native/jest-preset',
  testMatch: ['<rootDir>/__tests__/**/*.test.[jt]s?(x)'],
  transform: {
    '^.+\\.(js|jsx|ts|tsx)$': 'babel-jest',
  },
  moduleNameMapper: {
    '\\.(ttf|woff|woff2|png|jpg|jpeg|mp3)$': '<rootDir>/__tests__/__mocks__/fileMock.js',
    '^react-native-image-crop-picker$':
      '<rootDir>/__tests__/__mocks__/react-native-image-crop-picker.js',
    '^react-native-image-picker$':
      '<rootDir>/__tests__/__mocks__/react-native-image-picker.js',
    '^react-native-linear-gradient$':
      '<rootDir>/__tests__/__mocks__/react-native-linear-gradient.js',
    '^react-native-maps$':
      '<rootDir>/__tests__/__mocks__/react-native-maps.js',
    '^@react-native-community/geolocation$':
      '<rootDir>/__tests__/__mocks__/react-native-geolocation.js',
    '^react-native-sound$':
      '<rootDir>/__tests__/__mocks__/react-native-sound.js',
    '^react-native-razorpay$':
      '<rootDir>/__tests__/__mocks__/react-native-razorpay.js',
    '^@react-native-clipboard/clipboard$':
      '<rootDir>/__tests__/__mocks__/react-native-clipboard.js',
    '^react-native-vector-icons/Ionicons$':
      '<rootDir>/__tests__/__mocks__/react-native-vector-icons.js',
    '^react-native-vector-icons/.*$':
      '<rootDir>/__tests__/__mocks__/react-native-vector-icons.js',
  },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|react-native-.*|@react-native(-[^/]+)?|@react-navigation|@react-native-firebase|@firebase|firebase)/)',
  ],
};
