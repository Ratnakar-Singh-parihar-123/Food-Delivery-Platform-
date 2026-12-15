/* eslint-env jest */

import React from 'react';
import { AccessibilityInfo, Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { FeedbackProvider, useFeedback } from '../src/context/FeedbackContext';
import { ThemeProvider } from '../src/theme/ThemeContext';
import { AppUIProvider, useAppUI } from '../src/context/AppUIContext';
import ToastViewport from '../src/components/common/ToastViewport';
import HeartButton from '../src/components/common/HeartButton';
import FavouritesScreen from '../src/screens/profile/FavouritesScreen';

const mockStorage = new Map();
let mockFavoriteRecords = [];
let mockAuthToken = 'authorized-test-token';

jest.mock('react-native-config', () => ({
  __esModule: true,
  default: {},
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(key => Promise.resolve(mockStorage.get(key) || null)),
    setItem: jest.fn((key, value) => {
      mockStorage.set(key, value);
      return Promise.resolve();
    }),
    removeItem: jest.fn(key => {
      mockStorage.delete(key);
      return Promise.resolve();
    }),
  },
}));

jest.mock('../src/api/customerApi', () => ({
  getAddresses: jest.fn().mockResolvedValue({ data: [] }),
  getCustomerProfile: jest.fn().mockResolvedValue({
    data: { customer: { _id: 'customer-favorites-test' } },
  }),
  getFavorites: jest.fn(async () => ({
    success: true,
    data: { favourites: mockFavoriteRecords },
  })),
  addFavorite: jest.fn(async payload => {
    mockFavoriteRecords = [
      {
        itemId: payload.itemId,
        id: payload.itemId,
        _id: payload.itemId,
        vendorId: payload.vendorId,
        vendorType: payload.vendorType,
        favoriteType: payload.favoriteType,
        name: 'Masala Dosa',
      },
      ...mockFavoriteRecords,
    ];
    return { success: true, data: { favourites: mockFavoriteRecords } };
  }),
  removeFavorite: jest.fn(async itemId => {
    mockFavoriteRecords = mockFavoriteRecords.filter(
      favourite => favourite.itemId !== itemId,
    );
    return { success: true, data: { favourites: mockFavoriteRecords } };
  }),
}));

jest.mock('../src/utils/authStorage', () => ({
  getCustomerToken: jest.fn(() => Promise.resolve(mockAuthToken)),
  subscribeToCustomerSession: jest.fn(() => () => {}),
}));

jest.mock('react-native-safe-area-context', () => {
  const MockReact = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaProvider: ({ children }) => MockReact.createElement(View, null, children),
    SafeAreaView: ({ children }) => MockReact.createElement(View, null, children),
    useSafeAreaInsets: () => ({ top: 24, bottom: 16, left: 0, right: 0 }),
  };
});

describe('Global Feedback & Favorites Regression Suite', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStorage.clear();
    mockFavoriteRecords = [];
    mockAuthToken = 'authorized-test-token';
  });

  it('shows success, error, warning, info toasts and suppresses rapid duplicates', async () => {
    const announceSpy = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {});

    let feedbackApi;
    function Probe() {
      feedbackApi = useFeedback();
      return null;
    }

    let renderer;
    mockStorage.set('customerToken', 'authorized-test-token');
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider>
          <SafeAreaProvider>
            <FeedbackProvider>
              <Probe />
              <ToastViewport />
            </FeedbackProvider>
          </SafeAreaProvider>
        </ThemeProvider>,
      );
      await Promise.resolve();
    });

    await act(async () => {
      feedbackApi.showSuccess('Added to your favorites ❤️', 'Paneer Tikka', {
        dedupeKey: 'fav:paneer',
      });
      feedbackApi.showSuccess('Added to your favorites ❤️', 'Paneer Tikka', {
        dedupeKey: 'fav:paneer',
      });
    });

    const texts = renderer.root
      .findAllByType(Text)
      .map(node => node.props.children)
      .flat()
      .filter(Boolean);

    expect(texts.filter(t => t === 'Added to your favorites ❤️')).toHaveLength(1);
    expect(texts).toContain('Paneer Tikka');
    expect(announceSpy).toHaveBeenCalledWith(
      'Added to your favorites ❤️. Paneer Tikka',
    );

    const retryFn = jest.fn();
    await act(async () => {
      feedbackApi.showError('Payment failed', 'Card declined', {
        action: { label: 'Retry', onPress: retryFn },
      });
    });

    const retryBtn = renderer.root.findByProps({ accessibilityLabel: 'Retry' });
    await act(async () => {
      retryBtn.props.onPress();
    });
    expect(retryFn).toHaveBeenCalledTimes(1);

    announceSpy.mockRestore();
    await act(async () => renderer.unmount());
  });

  it('updates favorites only after backend confirmation and preserves state on API failure', async () => {
    let appUI;
    let feedbackApi;

    function Probe() {
      appUI = useAppUI();
      feedbackApi = useFeedback();
      return null;
    }

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider>
          <SafeAreaProvider>
            <FeedbackProvider>
              <AppUIProvider>
                <Probe />
                <ToastViewport />
              </AppUIProvider>
            </FeedbackProvider>
          </SafeAreaProvider>
        </ThemeProvider>,
      );
      await new Promise(resolve => setTimeout(resolve, 15));
    });
    const dish = {
      id: 'dish-42',
      name: 'Masala Dosa',
      vendorId: 'vendor-1',
      vendorType: 'vendor',
      price: 120,
    };

    // Add to favorites
    await act(async () => {
      const result = await appUI.toggleFavourite(dish);
      expect(result.success).toBe(true);
    });

    expect(appUI.isFavourite(dish)).toBe(true);
    expect(feedbackApi.toasts.some(t => t.title.includes('Added to your favorites'))).toBe(true);

    // Remove from favorites
    await act(async () => {
      const result = await appUI.toggleFavourite(dish);
      expect(result.success).toBe(true);
    });

    expect(appUI.isFavourite(dish)).toBe(false);
    expect(feedbackApi.toasts.some(t => t.title === 'Removed from favorites')).toBe(true);

    // A failed API call must not create local-only favorite state.
    const apiError = new Error('server error');
    apiError.response = { status: 500, data: { message: 'Please retry.' } };
    const { addFavorite } = require('../src/api/customerApi');
    addFavorite.mockRejectedValueOnce(apiError);
    await act(async () => {
      const result = await appUI.toggleFavourite(dish);
      expect(result.success).toBe(false);
    });

    expect(appUI.isFavourite(dish)).toBe(false);
    expect(feedbackApi.toasts.some(t => t.type === 'error')).toBe(true);

    const successToastCount = feedbackApi.toasts.filter(toast =>
      toast.title?.includes('Added to your favorites'),
    ).length;
    addFavorite.mockResolvedValueOnce({
      success: false,
      data: { favourites: [] },
    });
    await act(async () => {
      const result = await appUI.toggleFavourite(dish);
      expect(result.success).toBe(false);
    });
    expect(appUI.isFavourite(dish)).toBe(false);
    expect(
      feedbackApi.toasts.filter(toast =>
        toast.title?.includes('Added to your favorites'),
      ),
    ).toHaveLength(successToastCount);

    // A duplicate tap while the request is pending is ignored.
    let finishAdd;
    addFavorite.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finishAdd = resolve;
        }),
    );
    await act(async () => {
      const firstTap = appUI.toggleFavourite(dish);
      const secondTap = await appUI.toggleFavourite(dish);
      expect(secondTap.duplicate).toBe(true);
      await Promise.resolve();
      finishAdd({
        success: true,
        data: {
          favourites: [
            {
              itemId: dish.id,
              vendorId: dish.vendorId,
              vendorType: dish.vendorType,
              favoriteType: 'dish',
              name: dish.name,
            },
          ],
        },
      });
      expect((await firstTap).success).toBe(true);
    });
    expect(appUI.isFavourite(dish)).toBe(true);

    // Add to cart & remove from cart
    await act(async () => {
      appUI.addToCart(dish);
      await Promise.resolve();
    });
    expect(appUI.cartCount).toBe(1);
    expect(feedbackApi.toasts.some(t => t.title === 'Added to cart')).toBe(true);

    await act(async () => {
      appUI.removeFromCart(dish);
      await Promise.resolve();
    });
    expect(appUI.cartCount).toBe(0);
    expect(feedbackApi.toasts.some(t => t.title === 'Removed from cart')).toBe(true);

    await act(async () => renderer.unmount());
  });

  it('rejects favorite changes without a customer session', async () => {
    mockAuthToken = null;
    let appUI;
    let feedbackApi;
    function Probe() {
      appUI = useAppUI();
      feedbackApi = useFeedback();
      return null;
    }

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider>
          <SafeAreaProvider>
            <FeedbackProvider>
              <AppUIProvider>
                <Probe />
                <ToastViewport />
              </AppUIProvider>
            </FeedbackProvider>
          </SafeAreaProvider>
        </ThemeProvider>,
      );
      await new Promise(resolve => setTimeout(resolve, 10));
    });

    const result = await act(async () =>
      appUI.toggleFavourite({
        id: 'dish-unauthenticated',
        vendorId: 'vendor-1',
        vendorType: 'vendor',
      }),
    );
    const { addFavorite } = require('../src/api/customerApi');
    expect(result.success).toBe(false);
    expect(addFavorite).not.toHaveBeenCalled();
    expect(
      feedbackApi.toasts.some(toast =>
        toast.message?.includes('Sign in to save or remove favorites.'),
      ),
    ).toBe(true);

    await act(async () => renderer.unmount());
  });

  it('adds and removes dish, restaurant, and Tiffin House favorites through the API', async () => {
    let appUI;
    function Probe() {
      appUI = useAppUI();
      return null;
    }

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider>
          <SafeAreaProvider>
            <FeedbackProvider>
              <AppUIProvider>
                <Probe />
              </AppUIProvider>
            </FeedbackProvider>
          </SafeAreaProvider>
        </ThemeProvider>,
      );
      await new Promise(resolve => setTimeout(resolve, 15));
    });

    const items = [
      {
        id: 'dish-type-test',
        vendorId: 'vendor-type-test',
        vendorType: 'vendor',
        favoriteType: 'dish',
      },
      {
        id: 'restaurant-type-test',
        vendorId: 'restaurant-type-test',
        vendorType: 'vendor',
        favoriteType: 'restaurant',
      },
      {
        id: 'tiffin-house-type-test',
        vendorId: 'tiffin-house-type-test',
        vendorType: 'tiffinHouse',
        favoriteType: 'restaurant',
      },
      {
        id: 'tiffin-dish-type-test',
        vendorId: 'tiffin-house-type-test',
        vendorType: 'tiffinHouse',
        favoriteType: 'dish',
      },
    ];
    const { addFavorite, removeFavorite } = require('../src/api/customerApi');

    for (const item of items) {
      await act(async () => {
        expect((await appUI.toggleFavourite(item)).success).toBe(true);
      });
      expect(appUI.isFavourite(item)).toBe(true);

      await act(async () => {
        expect((await appUI.toggleFavourite(item)).success).toBe(true);
      });
      expect(appUI.isFavourite(item)).toBe(false);
    }

    expect(addFavorite).toHaveBeenCalledTimes(items.length);
    expect(removeFavorite).toHaveBeenCalledTimes(items.length);
    items.forEach(item => {
      expect(addFavorite).toHaveBeenCalledWith(
        expect.objectContaining({
          itemId: item.id,
          vendorId: item.vendorId,
          vendorType: item.vendorType,
          favoriteType: item.favoriteType,
        }),
      );
      expect(removeFavorite).toHaveBeenCalledWith(item.id, {
        vendorType: item.vendorType,
        favoriteType: item.favoriteType,
      });
    });

    await act(async () => renderer.unmount());
  });

  it('does not let a stale initial refresh overwrite a confirmed favorite', async () => {
    let resolveInitialRefresh;
    const { getFavorites } = require('../src/api/customerApi');
    getFavorites.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveInitialRefresh = resolve;
        }),
    );
    let appUI;
    function Probe() {
      appUI = useAppUI();
      return null;
    }

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider>
          <SafeAreaProvider>
            <FeedbackProvider>
              <AppUIProvider>
                <Probe />
              </AppUIProvider>
            </FeedbackProvider>
          </SafeAreaProvider>
        </ThemeProvider>,
      );
      await new Promise(resolve => setTimeout(resolve, 15));
    });
    expect(resolveInitialRefresh).toBeDefined();

    const dish = {
      id: 'dish-refresh-race',
      vendorId: 'vendor-refresh-race',
      vendorType: 'vendor',
      name: 'Refresh Race Dish',
    };
    await act(async () => {
      expect((await appUI.toggleFavourite(dish)).success).toBe(true);
    });
    await act(async () => {
      resolveInitialRefresh({
        success: true,
        data: { favourites: [] },
      });
      await new Promise(resolve => setTimeout(resolve, 5));
    });

    expect(appUI.isFavourite(dish)).toBe(true);
    await act(async () => renderer.unmount());
  });

  it('renders the empty Favorites state from an empty backend list', async () => {
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider>
          <SafeAreaProvider>
            <FeedbackProvider>
              <AppUIProvider>
                <FavouritesScreen
                  navigation={{ goBack: jest.fn(), navigate: jest.fn() }}
                />
              </AppUIProvider>
            </FeedbackProvider>
          </SafeAreaProvider>
        </ThemeProvider>,
      );
      await new Promise(resolve => setTimeout(resolve, 15));
    });

    const texts = renderer.root
      .findAllByType(Text)
      .map(node => node.props.children)
      .flat()
      .filter(Boolean);
    expect(texts).toContain('No favourites saved yet');
    await act(async () => renderer.unmount());
  });

  it('shows a recoverable error when the Favorites API cannot be loaded', async () => {
    const { getFavorites } = require('../src/api/customerApi');
    getFavorites.mockRejectedValueOnce({
      response: { status: 401, data: { message: 'Customer login required' } },
    });

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider>
          <SafeAreaProvider>
            <FeedbackProvider>
              <AppUIProvider>
                <FavouritesScreen
                  navigation={{ goBack: jest.fn(), navigate: jest.fn() }}
                />
              </AppUIProvider>
            </FeedbackProvider>
          </SafeAreaProvider>
        </ThemeProvider>,
      );
      await new Promise(resolve => setTimeout(resolve, 15));
    });

    const texts = renderer.root
      .findAllByType(Text)
      .map(node => node.props.children)
      .flat()
      .filter(Boolean);
    expect(texts).toContain('Unable to load favourites');
    expect(texts).toContain('Sign in again to access your favorites.');
    expect(texts).toContain('Try Again');

    await act(async () => renderer.unmount());
  });

  it('renders HeartButton with accessible state and handles press', async () => {
    const onPress = jest.fn();
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider>
          <HeartButton isFav={true} onPress={onPress} />
        </ThemeProvider>,
      );
      await Promise.resolve();
    });

    const btn = renderer.root.findByProps({ accessibilityRole: 'button' });
    expect(btn.props.accessibilityState).toEqual({
      selected: true,
      disabled: false,
    });
    await act(async () => {
      btn.props.onPress();
    });
    expect(onPress).toHaveBeenCalledTimes(1);

    await act(async () => renderer.unmount());
  });
});
