module.exports = function publicEnvironmentPlugin({ types }) {
  const flagValue =
    process.env.EXPO_PUBLIC_SHOW_TEST_OTP === 'true' ? 'true' : 'false';

  return {
    visitor: {
      MemberExpression(path) {
        const { node } = path;
        const environment = node.object;

        if (
          node.computed ||
          !types.isIdentifier(node.property, {
            name: 'EXPO_PUBLIC_SHOW_TEST_OTP',
          }) ||
          !types.isMemberExpression(environment) ||
          environment.computed ||
          !types.isIdentifier(environment.object, { name: 'process' }) ||
          !types.isIdentifier(environment.property, { name: 'env' })
        ) {
          return;
        }

        path.replaceWith(types.stringLiteral(flagValue));
      },
    },
  };
};
