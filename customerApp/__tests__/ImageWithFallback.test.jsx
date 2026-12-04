import React from 'react';
import { expect, test } from '@jest/globals';
import ReactTestRenderer from 'react-test-renderer';
import { Image } from 'react-native';
import ImageWithFallback from '../src/components/common/ImageWithFallback';

test('uses the food fallback after the original image fails, then shows a placeholder', async () => {
  let renderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <ImageWithFallback
        uri="https://images.example.test/original.jpg"
        fallbackUri="https://images.example.test/food-fallback.jpg"
        style={{ width: 48, height: 48 }}
      />,
    );
  });

  await ReactTestRenderer.act(async () => {
    renderer.root.findByType(Image).props.onError();
  });
  expect(renderer.root.findByType(Image).props.source.uri).toBe(
    'https://images.example.test/food-fallback.jpg',
  );

  await ReactTestRenderer.act(async () => {
    renderer.root.findByType(Image).props.onError();
  });
  expect(renderer.root.findAllByType(Image)).toHaveLength(0);

  await ReactTestRenderer.act(async () => {
    renderer.unmount();
  });
});
