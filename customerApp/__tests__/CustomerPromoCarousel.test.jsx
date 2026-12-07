import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { Image } from 'react-native';

let mockIsFocused = true;
let mockFlatListProps;
let mockWindowWidth = 360;
const mockScrollToOffset = jest.fn();
const mockGetBanners = jest.fn();

jest.doMock('react-native/Libraries/Lists/FlatList', () => {
  const ReactNative = require('react-native');
  const ReactModule = require('react');
  const MockFlatList = ReactModule.forwardRef((props, ref) => {
    mockFlatListProps = props;
    ReactModule.useImperativeHandle(
      ref,
      () => ({ scrollToOffset: mockScrollToOffset }),
      [],
    );

    return ReactModule.createElement(
      ReactNative.View,
      { testID: props.testID },
      props.data.map((item, index) =>
        ReactModule.createElement(
          ReactModule.Fragment,
          { key: item.carouselKey },
          props.renderItem({ item, index }),
        ),
      ),
    );
  });

  return { __esModule: true, default: MockFlatList };
});

jest.doMock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWindowWidth, height: 800 }),
}));

jest.doMock('@react-navigation/native', () => ({
  useIsFocused: () => mockIsFocused,
}));

jest.doMock('react-native-linear-gradient', () => {
  const ReactModule = require('react');
  const ReactNative = require('react-native');
  return props => ReactModule.createElement(ReactNative.View, props);
});

jest.doMock('@react-native-vector-icons/ionicons', () => () => null);
jest.doMock('../src/api/customerApi', () => ({
  getBanners: mockGetBanners,
}));
jest.doMock('../src/config/api', () => ({
  API_BASE: 'https://api.example.test/api/2026',
}));

const CustomerPromoCarousel =
  require('../src/components/home/CustomerPromoCarousel').default;

const makeBanners = count =>
  Array.from({ length: count }, (_, index) => ({
    id: `banner-${index + 1}`,
    title: `Promotion ${index + 1}`,
    image: `/uploads/banners/banner-${index + 1}.jpg`,
  }));

const mountCarousel = async banners => {
  mockGetBanners.mockResolvedValue({ data: { banners } });
  let renderer;
  await act(async () => {
    renderer = TestRenderer.create(
      <CustomerPromoCarousel onPromoPress={jest.fn()} />,
    );
    await Promise.resolve();
    await Promise.resolve();
  });
  return renderer;
};

const getText = (renderer, text) =>
  renderer.root.findAll(
    node => typeof node.props.children === 'string' && node.props.children === text,
  );

describe('CustomerPromoCarousel', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockIsFocused = true;
    mockFlatListProps = undefined;
    mockWindowWidth = 360;
    mockGetBanners.mockReset();
    mockScrollToOffset.mockReset();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('renders a single banner without pagination or automatic scrolling', async () => {
    const renderer = await mountCarousel(makeBanners(1));
    mockScrollToOffset.mockClear();

    expect(mockFlatListProps.data).toHaveLength(1);
    expect(
      renderer.root.findAll(node =>
        String(node.props.accessibilityLabel || '').startsWith('Show campaign'),
      ),
    ).toHaveLength(0);

    await act(async () => {
      jest.advanceTimersByTime(8000);
    });
    expect(mockScrollToOffset).not.toHaveBeenCalled();

    await act(async () => renderer.unmount());
  });

  it.each([4, 5])(
    'keeps %i backend banners in order and advances after four seconds',
    async count => {
      const banners = makeBanners(count);
      const renderer = await mountCarousel(banners);
      mockScrollToOffset.mockClear();

      expect(mockFlatListProps.data).toHaveLength(count + 2);
      expect(
        mockFlatListProps.data.slice(1, count + 1).map(slide => slide.id),
      ).toEqual(banners.map(banner => banner.id));
      for (let index = 1; index <= count; index += 1) {
        expect(
          renderer.root.findByProps({
            accessibilityLabel: `Show campaign ${index}`,
          }),
        ).toBeDefined();
      }

      await act(async () => {
        jest.advanceTimersByTime(3999);
      });
      expect(mockScrollToOffset).not.toHaveBeenCalled();

      await act(async () => {
        jest.advanceTimersByTime(1);
      });
      expect(mockScrollToOffset).toHaveBeenLastCalledWith({
        offset: 2 * 328,
        animated: true,
      });

      await act(async () => renderer.unmount());
    },
  );

  it.each([320, 360, 480])(
    'sizes slide paging for a %i dp viewport',
    async width => {
      mockWindowWidth = width;
      const renderer = await mountCarousel(makeBanners(2));

      expect(mockFlatListProps.snapToInterval).toBe(width - 32);
      expect(mockFlatListProps.getItemLayout(null, 2)).toEqual({
        length: width - 32,
        offset: 2 * (width - 32),
        index: 2,
      });

      await act(async () => renderer.unmount());
    },
  );

  it('loops smoothly from the trailing clone back to the first real banner', async () => {
    const renderer = await mountCarousel(makeBanners(3));
    mockScrollToOffset.mockClear();

    await act(async () => {
      renderer.root
        .findByProps({ accessibilityLabel: 'Show campaign 3' })
        .props.onPress();
    });
    expect(mockScrollToOffset).toHaveBeenLastCalledWith({
      offset: 3 * 328,
      animated: true,
    });

    await act(async () => {
      mockFlatListProps.onMomentumScrollEnd({
        nativeEvent: { contentOffset: { x: 3 * 328 } },
      });
    });
    await act(async () => {
      jest.advanceTimersByTime(4000);
    });
    expect(mockScrollToOffset).toHaveBeenLastCalledWith({
      offset: 4 * 328,
      animated: true,
    });

    await act(async () => {
      mockFlatListProps.onMomentumScrollEnd({
        nativeEvent: { contentOffset: { x: 4 * 328 } },
      });
    });
    expect(mockScrollToOffset).toHaveBeenLastCalledWith({
      offset: 328,
      animated: false,
    });
    expect(
      renderer.root.findByProps({ accessibilityLabel: 'Show campaign 1' })
        .props.accessibilityState.selected,
    ).toBe(true);

    await act(async () => renderer.unmount());
  });

  it('pauses during a manual swipe and resumes the four-second interval after settling', async () => {
    const renderer = await mountCarousel(makeBanners(3));
    mockScrollToOffset.mockClear();

    await act(async () => {
      mockFlatListProps.onScrollBeginDrag();
    });
    await act(async () => {
      mockFlatListProps.onScroll({
        nativeEvent: { contentOffset: { x: 2 * 328 } },
      });
    });
    await act(async () => {
      jest.advanceTimersByTime(8000);
    });
    expect(mockScrollToOffset).not.toHaveBeenCalled();

    await act(async () => {
      mockFlatListProps.onScrollEndDrag();
    });
    await act(async () => {
      jest.advanceTimersByTime(250);
    });
    expect(
      renderer.root.findByProps({ accessibilityLabel: 'Show campaign 2' })
        .props.accessibilityState.selected,
    ).toBe(true);

    await act(async () => {
      jest.advanceTimersByTime(3999);
    });
    expect(mockScrollToOffset).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(mockScrollToOffset).toHaveBeenLastCalledWith({
      offset: 3 * 328,
      animated: true,
    });

    await act(async () => renderer.unmount());
  });

  it('stops auto-rotation when unfocused and clears timers on unmount', async () => {
    const renderer = await mountCarousel(makeBanners(2));
    mockScrollToOffset.mockClear();

    mockIsFocused = false;
    await act(async () => {
      renderer.update(<CustomerPromoCarousel />);
    });
    await act(async () => {
      jest.advanceTimersByTime(8000);
    });
    expect(mockScrollToOffset).not.toHaveBeenCalled();

    mockIsFocused = true;
    await act(async () => {
      renderer.update(<CustomerPromoCarousel />);
    });
    await act(async () => renderer.unmount());
    await act(async () => {
      jest.advanceTimersByTime(8000);
    });
    expect(mockScrollToOffset).not.toHaveBeenCalled();
  });

  it('shows loading and retry states for slow, failed, and unavailable images', async () => {
    const renderer = await mountCarousel([
      {
        id: 'slow-image',
        title: 'Slow image',
        image: '/uploads/banners/slow.jpg',
      },
    ]);

    expect(getText(renderer, 'Loading image').length).toBeGreaterThan(0);
    const image = renderer.root.findByType(Image);
    await act(async () => image.props.onLoad());
    expect(getText(renderer, 'Loading image')).toHaveLength(0);

    const retryRenderer = await mountCarousel([
      {
        id: 'failed-image',
        title: 'Failed image',
        image: '/uploads/banners/failed.jpg',
      },
    ]);
    await act(async () => {
      retryRenderer.root.findByType(Image).props.onError();
    });
    expect(getText(retryRenderer, 'Image could not load').length).toBeGreaterThan(
      0,
    );

    await act(async () => {
      retryRenderer.root
        .findByProps({ accessibilityLabel: 'Retry banner image' })
        .props.onPress();
    });
    expect(getText(retryRenderer, 'Loading image').length).toBeGreaterThan(0);

    const invalidRenderer = await mountCarousel([
      { id: 'invalid-image', title: 'No usable image', image: 'file:///local.png' },
      { id: 'missing-image', title: 'No image' },
    ]);
    expect(invalidRenderer.root.findAllByType(Image)).toHaveLength(0);
    expect(
      getText(invalidRenderer, 'Image URL unavailable').length,
    ).toBeGreaterThan(0);

    await act(async () => {
      renderer.unmount();
      retryRenderer.unmount();
      invalidRenderer.unmount();
    });
  });

  it('preserves empty and API-error states and retries failed requests', async () => {
    const emptyRenderer = await mountCarousel([]);
    expect(emptyRenderer.toJSON()).toBeNull();

    const warning = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockGetBanners.mockRejectedValueOnce(new Error('offline'));
    let errorRenderer;
    await act(async () => {
      errorRenderer = TestRenderer.create(<CustomerPromoCarousel />);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(
      getText(errorRenderer, 'Campaigns are unavailable right now.').length,
    ).toBeGreaterThan(0);

    mockGetBanners.mockResolvedValueOnce({ data: { banners: makeBanners(1) } });
    await act(async () => {
      errorRenderer.root
        .findByProps({ accessibilityLabel: 'Retry campaign load' })
        .props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockFlatListProps.data).toHaveLength(1);
    warning.mockRestore();

    await act(async () => {
      emptyRenderer.unmount();
      errorRenderer.unmount();
    });
  });

  it('exposes a CTA only for supported destinations and forwards its banner on tap', async () => {
    const onPromoPress = jest.fn();
    mockGetBanners.mockResolvedValue({
      data: {
        banners: [
          {
            id: 'offers-banner',
            title: 'Offers',
            image: '/uploads/banners/offers.jpg',
            action: { label: 'See offers', url: '/offers' },
          },
        ],
      },
    });
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <CustomerPromoCarousel onPromoPress={onPromoPress} />,
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    await act(async () => {
      renderer.root
        .findByProps({ accessibilityLabel: 'See offers for Offers' })
        .props.onPress();
    });
    expect(onPromoPress).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'offers-banner', actionUrl: '/offers' }),
    );

    await act(async () => renderer.unmount());
  });
});
