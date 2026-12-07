const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;
const SCHEME_PATTERN = /^[a-z][a-z\d+.-]*:/i;

const hasControlCharacter = value =>
  Array.from(value).some(character => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127;
  });

const STATIC_DESTINATIONS = {
  '/home': { route: 'MainTabs' },
  '/categories': { route: 'AllCategories' },
  '/coupons': { route: 'Coupons' },
  '/offers': { route: 'Coupons' },
  '/explore': { route: 'ExploreScreen' },
  '/fast-delivery': { route: 'FastDelivery' },
  '/popular-dishes': { route: 'PopularFoods' },
  '/popular-foods': { route: 'PopularFoods' },
  '/restaurants': { route: 'NearbyVendors' },
  '/tiffin-houses': { route: 'TiffinHousesListScreen' },
  '/vendors': { route: 'NearbyVendors' },
};

const getVendorId = vendor => {
  if (typeof vendor === 'string') return vendor;
  if (vendor && typeof vendor === 'object') {
    return vendor._id || vendor.id || '';
  }
  return '';
};

const normalizeInternalPath = value => {
  if (value.startsWith('//') || value.includes('\\') || /[?#]/.test(value)) {
    return null;
  }

  const segments = [];
  for (const rawSegment of value.split('/').filter(Boolean)) {
    let segment;
    try {
      segment = decodeURIComponent(rawSegment);
    } catch {
      return null;
    }

    if (
      segment === '.' ||
      segment === '..' ||
      segment.includes('/') ||
      segment.includes('\\') ||
      hasControlCharacter(segment)
    ) {
      return null;
    }
    segments.push(segment);
  }

  return `/${segments.join('/')}`;
};

const unsupported = () => ({
  type: 'unsupported',
});

export const hasBannerCta = slide => {
  const hasLabel =
    typeof slide?.ctaLabel === 'string' && slide.ctaLabel.trim().length > 0;

  return (
    hasLabel &&
    ['route', 'external'].includes(resolveBannerDestination(slide).type)
  );
};

export const resolveBannerDestination = slide => {
  const vendorId = getVendorId(slide?.vendor);
  if (OBJECT_ID_PATTERN.test(vendorId)) {
    return {
      type: 'route',
      route: 'VendorDetail',
      params: { vendorId },
    };
  }

  const value =
    typeof slide?.actionUrl === 'string' ? slide.actionUrl.trim() : '';
  if (!value) {
    return slide?.vendor ? unsupported() : { type: 'empty' };
  }

  if (SCHEME_PATTERN.test(value)) {
    if (!/^https?:\/\//i.test(value)) return unsupported();

    try {
      const url = new URL(value);
      if (
        !['http:', 'https:'].includes(url.protocol) ||
        !url.hostname ||
        url.username ||
        url.password
      ) {
        return unsupported();
      }

      return {
        type: 'external',
        url: url.href,
      };
    } catch {
      return unsupported();
    }
  }

  const path = normalizeInternalPath(
    value.startsWith('/') ? value : `/${value}`,
  );
  if (!path) return unsupported();

  const staticDestination = STATIC_DESTINATIONS[path.toLowerCase()];
  if (staticDestination) {
    return {
      type: 'route',
      ...staticDestination,
    };
  }

  const segments = path.split('/').filter(Boolean);
  if (
    ['category', 'categories'].includes(segments[0]?.toLowerCase()) &&
    segments.length === 2 &&
    OBJECT_ID_PATTERN.test(segments[1])
  ) {
    return {
      type: 'route',
      route: 'CategoryItems',
      params: { categoryId: segments[1] },
    };
  }

  if (
    ['restaurant', 'restaurants', 'vendor', 'vendors'].includes(
      segments[0]?.toLowerCase(),
    ) &&
    segments.length === 2 &&
    OBJECT_ID_PATTERN.test(segments[1])
  ) {
    return {
      type: 'route',
      route: 'VendorDetail',
      params: { vendorId: segments[1] },
    };
  }

  return unsupported();
};

export const performBannerDestination = (
  slide,
  { navigate, openExternal, onUnsupported },
) => {
  const destination = resolveBannerDestination(slide);

  if (destination.type === 'route') {
    navigate(destination.route, destination.params);
  } else if (destination.type === 'external') {
    openExternal(destination.url);
  } else if (destination.type === 'unsupported') {
    onUnsupported();
  }

  return destination;
};
