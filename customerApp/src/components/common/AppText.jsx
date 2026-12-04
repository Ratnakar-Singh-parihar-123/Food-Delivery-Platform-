import React from 'react';
import { Text as NativeText } from 'react-native';
import { TYPOGRAPHY } from '../../theme/theme';

const AppText = React.forwardRef(({ style, ...props }, ref) => (
  <NativeText
    ref={ref}
    {...props}
    style={[{ fontFamily: TYPOGRAPHY.family }, style]}
  />
));

AppText.displayName = 'AppText';

export default AppText;
