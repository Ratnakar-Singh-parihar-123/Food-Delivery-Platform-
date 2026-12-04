const React = require("react");
const { View } = require("react-native");

const MapView = ({ children, ...props }) =>
  React.createElement(View, props, children);

module.exports = MapView;
module.exports.default = MapView;
module.exports.Marker = ({ children, ...props }) =>
  React.createElement(View, props, children);
module.exports.PROVIDER_GOOGLE = "google";
