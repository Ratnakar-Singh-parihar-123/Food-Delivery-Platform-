import React from 'react';
import { expect, jest, test } from '@jest/globals';
import ReactTestRenderer from 'react-test-renderer';
import usePaymentSuccessSound from '../src/hooks/usePaymentSuccessSound';

const mockPlay = jest.fn();
const mockRelease = jest.fn();
const mockStop = jest.fn();
const mockSetVolume = jest.fn();
let mockLoadCallback = null;

jest.mock('react-native-sound', () => {
  const MockSound = jest.fn((source, callback) => {
    mockLoadCallback = callback;
    return {
      play: mockPlay,
      release: mockRelease,
      stop: mockStop,
      setVolume: mockSetVolume,
    };
  });
  MockSound.setCategory = jest.fn();
  return MockSound;
});

function TestComponent({ enabled, orderId }) {
  usePaymentSuccessSound(enabled, orderId);
  return null;
}

test('plays verified success once and does not replay on rerender', async () => {
  mockPlay.mockImplementation(callback => callback(true));
  let renderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <TestComponent enabled orderId="order-1" />,
    );
  });
  await ReactTestRenderer.act(async () => {
    mockLoadCallback?.(null);
  });
  await ReactTestRenderer.act(async () => {
    renderer.update(<TestComponent enabled orderId="order-1" />);
  });

  expect(mockPlay).toHaveBeenCalledTimes(1);
  expect(mockRelease).toHaveBeenCalledTimes(1);

  await ReactTestRenderer.act(async () => renderer.unmount());
});

test('does not construct or play audio until success is enabled', async () => {
  mockPlay.mockClear();
  let renderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <TestComponent enabled={false} orderId="order-failed" />,
    );
  });
  expect(mockPlay).not.toHaveBeenCalled();
  await ReactTestRenderer.act(async () => renderer.unmount());
});
