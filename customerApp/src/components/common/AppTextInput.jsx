import React from 'react';
import { TextInput as NativeTextInput } from 'react-native';
import { TYPOGRAPHY } from '../../theme/theme';

const AppTextInput = React.forwardRef(({ style, ...props }, ref) => (
  <NativeTextInput
    ref={ref}
    {...props}
    style={[{ fontFamily: TYPOGRAPHY.family }, style]}
  />
));

AppTextInput.displayName = 'AppTextInput';

export default AppTextInput;
