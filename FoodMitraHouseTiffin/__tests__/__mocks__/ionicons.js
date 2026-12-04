const React = require("react");
const { Text } = require("react-native");

module.exports = ({ name, ...props }) =>
  React.createElement(Text, props, name || "");
