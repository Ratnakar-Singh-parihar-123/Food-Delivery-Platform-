const React = require("react");
const { View } = require("react-native");

const GestureHandlerRootView = ({ children, ...props }) =>
  React.createElement(View, props, children);
const Handler = GestureHandlerRootView;
const Gesture = {
  Tap: () => ({ onEnd: () => Gesture }),
  Pan: () => ({ onEnd: () => Gesture }),
};

module.exports = {
  GestureHandlerRootView,
  Swipeable: GestureHandlerRootView,
  DrawerLayout: GestureHandlerRootView,
  PanGestureHandler: Handler,
  TapGestureHandler: Handler,
  State: {},
  Directions: {},
  GestureDetector: GestureHandlerRootView,
  Gesture,
  TouchableOpacity: require("react-native").TouchableOpacity,
  State: {},
  Directions: {},
};
