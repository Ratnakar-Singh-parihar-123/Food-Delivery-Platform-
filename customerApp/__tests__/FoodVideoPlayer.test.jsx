import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { describe, expect, it, jest } from '@jest/globals';
import { Image } from 'react-native';
import FoodVideoPlayer from '../src/components/FoodVideoPlayer';

let mockIsFocused = true;

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockIsFocused,
}));

jest.mock('react-native-video', () => {
  const ReactModule = require('react');
  const ReactNative = require('react-native');
  return {
    __esModule: true,
    default: props =>
      ReactModule.createElement(ReactNative.View, {
        ...props,
        testID: 'native-video',
      }),
  };
});

jest.mock('react-native-linear-gradient', () => {
  const ReactModule = require('react');
  const ReactNative = require('react-native');
  return props => ReactModule.createElement(ReactNative.View, props);
});

jest.mock('@react-native-vector-icons/ionicons', () => () => null);
jest.mock('../src/theme/ThemeContext', () => ({
  useAppTheme: () => ({ isDark: false }),
}));

describe('FoodVideoPlayer', () => {
  it('autoplays muted while focused and pauses when the screen loses focus', async () => {
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(<FoodVideoPlayer source={1} />);
    });

    let video = renderer.root.findByProps({ testID: 'native-video' });
    expect(video.props.paused).toBe(false);
    expect(video.props.muted).toBe(true);
    expect(video.props.controls).toBe(false);

    mockIsFocused = false;
    await act(async () => {
      renderer.update(<FoodVideoPlayer source={1} />);
    });

    video = renderer.root.findByProps({ testID: 'native-video' });
    expect(video.props.paused).toBe(true);

    await act(async () => {
      renderer.unmount();
    });
    mockIsFocused = true;
  });

  it('uses the food poster fallback when the primary poster fails', async () => {
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <FoodVideoPlayer
          source={1}
          poster="https://invalid.example/poster.jpg"
          posterFallback="https://foodmitra.example/food.jpg"
          fallbackType="promo"
        />,
      );
    });

    const [primaryPoster] = renderer.root.findAllByType(Image);
    expect(primaryPoster.props.source).toEqual({
      uri: 'https://invalid.example/poster.jpg',
    });

    await act(async () => {
      primaryPoster.props.onError();
    });

    const fallbackPoster = renderer.root
      .findAllByType(Image)
      .find(image => image.props.source.uri.includes('/food.jpg'));
    expect(fallbackPoster).toBeDefined();

    await act(async () => {
      renderer.unmount();
    });
  });
});
