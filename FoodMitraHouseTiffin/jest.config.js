module.exports = {
  preset: '@react-native/jest-preset',
  testMatch: ['<rootDir>/__tests__/**/*.test.[jt]s?(x)'],
  moduleNameMapper: {
    '\\.(ttf|woff|woff2|png|jpg|jpeg|mp3)$':
      '<rootDir>/__tests__/__mocks__/fileMock.js',
    '^@react-native-vector-icons/ionicons$':
      '<rootDir>/__tests__/__mocks__/ionicons.js',
    '^@react-native-community/geolocation$':
      '<rootDir>/__tests__/__mocks__/react-native-geolocation.js',
    '^@react-native-async-storage/async-storage$':
      '<rootDir>/__tests__/__mocks__/async-storage.js',
    '^react-native-gesture-handler$':
      '<rootDir>/__tests__/__mocks__/react-native-gesture-handler.js',
  },
  transform: {
    '^.+\\.(js|jsx|ts|tsx)$': 'babel-jest',
  },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|react-native-.*|@react-native(-[^/]+)?|@react-navigation)/)',
  ],
};
