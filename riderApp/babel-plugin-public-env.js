module.exports = function publicEnvironmentPlugin({ types }) {
  const publicEnvironmentValues = {
    EXPO_PUBLIC_SHOW_TEST_OTP:
      process.env.EXPO_PUBLIC_SHOW_TEST_OTP === 'true' ? 'true' : 'false',
    EXPO_PUBLIC_RIDER_DEV_OTP_FALLBACK_ENABLED:
      process.env.EXPO_PUBLIC_RIDER_DEV_OTP_FALLBACK_ENABLED === 'true'
        ? 'true'
        : 'false',
    EXPO_PUBLIC_API_BASE_URL: process.env.EXPO_PUBLIC_API_BASE_URL || '',
  };

  return {
    visitor: {
      MemberExpression(path) {
        const { node } = path;
        const environment = node.object;

        if (
          node.computed ||
          !types.isIdentifier(node.property) ||
          !types.isMemberExpression(environment) ||
          environment.computed ||
          !types.isIdentifier(environment.object, { name: 'process' }) ||
          !types.isIdentifier(environment.property, { name: 'env' })
        ) {
          return;
        }

        const key = node.property.name;
        if (!Object.prototype.hasOwnProperty.call(publicEnvironmentValues, key)) {
          return;
        }

        path.replaceWith(types.stringLiteral(publicEnvironmentValues[key]));
      },
    },
  };
};
