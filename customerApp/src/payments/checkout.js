import AsyncStorage from '@react-native-async-storage/async-storage';

const CHECKOUT_ATTEMPT_STORAGE_KEY = '@foodmitra/checkout-attempt';

const getId = value =>
  typeof value === 'string' ? value : value?._id || value?.id || '';

export const groupCartItemsByVendor = (
  items,
  fallbackVendorId,
  fallbackVendorType,
) => {
  const groups = new Map();

  for (const item of items) {
    const vendorType =
      item.vendorType ||
      item.vendor?.vendorType ||
      (item.tiffinHouse ? 'tiffinHouse' : fallbackVendorType) ||
      'vendor';
    const vendorId = getId(
      item.vendorId || item.vendor || item.tiffinHouse || fallbackVendorId,
    );
    const productId = getId(item.productId || item.id || item._id);

    if (!vendorId || !productId) {
      throw new Error('A cart item is missing its vendor or product ID.');
    }
    if (!['vendor', 'tiffinHouse'].includes(vendorType)) {
      throw new Error('A cart item has an unsupported vendor type.');
    }

    const key = `${vendorType}:${vendorId}`;
    if (!groups.has(key)) {
      groups.set(key, { vendorId, vendorType, items: [] });
    }
    groups.get(key).items.push({
      productId,
      quantity: Number(item.quantity || 1),
      ...(item.variant ? { variant: item.variant } : {}),
      ...(item.addons ? { addons: item.addons } : {}),
    });
  }

  return [...groups.values()];
};

export const buildOrderPayload = ({
  items,
  fallbackVendorId,
  fallbackVendorType,
  deliveryAddress,
  paymentMethod,
  customerNote = '',
  couponCode = '',
}) => {
  const vendors = groupCartItemsByVendor(
    items,
    fallbackVendorId,
    fallbackVendorType,
  );
  const latitude = Number(
    deliveryAddress?.latitude ?? deliveryAddress?.location?.coordinates?.[1],
  );
  const longitude = Number(
    deliveryAddress?.longitude ?? deliveryAddress?.location?.coordinates?.[0],
  );

  if (
    !(deliveryAddress?.fullName || deliveryAddress?.name) ||
    !deliveryAddress?.addressLine ||
    !deliveryAddress?.city ||
    !deliveryAddress?.state ||
    !deliveryAddress?.pincode ||
    !deliveryAddress?.phone ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    (latitude === 0 && longitude === 0)
  ) {
    throw new Error(
      'Delivery address must include contact details and a valid map location.',
    );
  }

  return {
    vendors,
    deliveryAddress: {
      name: deliveryAddress.fullName || deliveryAddress.name,
      phone: deliveryAddress.phone,
      addressLine: deliveryAddress.addressLine,
      landmark: deliveryAddress.landmark || '',
      city: deliveryAddress.city,
      state: deliveryAddress.state,
      pincode: deliveryAddress.pincode,
      location: {
        type: 'Point',
        coordinates: [longitude, latitude],
      },
    },
    paymentMethod,
    customerNote,
    ...(couponCode ? { couponCode: String(couponCode).trim().toUpperCase() } : {}),
  };
};

const checkoutFingerprint = payload =>
  JSON.stringify({
    vendors: payload.vendors
      .map(group => ({
        vendorId: group.vendorId,
        vendorType: group.vendorType,
        items: [...group.items].sort((a, b) =>
          JSON.stringify(a).localeCompare(JSON.stringify(b)),
        ),
      }))
      .sort((a, b) =>
        `${a.vendorType}:${a.vendorId}`.localeCompare(
          `${b.vendorType}:${b.vendorId}`,
        ),
      ),
    deliveryAddress: payload.deliveryAddress,
    customerNote: payload.customerNote,
    couponCode: payload.couponCode,
  });

export const getOrCreateCheckoutAttempt = async payload => {
  const fingerprint = checkoutFingerprint(payload);
  const serialized = await AsyncStorage.getItem(CHECKOUT_ATTEMPT_STORAGE_KEY);
  if (serialized) {
    let previous;
    try {
      previous = JSON.parse(serialized);
    } catch {
      await clearCheckoutAttempt();
      previous = null;
    }
    if (previous) {
      const isStale =
        typeof previous.createdAt === 'number' &&
        Date.now() - previous.createdAt > 15 * 60 * 1000;

      if (isStale) {
        await clearCheckoutAttempt();
      } else {
        if (
          typeof previous.fingerprint !== 'string' ||
          typeof previous.idempotencyKey !== 'string'
        ) {
          throw new Error(
            'Saved checkout state is incomplete. Check My Orders before placing another order.',
          );
        }
        if (previous?.fingerprint === fingerprint && previous.idempotencyKey) {
          if (previous.paymentMethod !== payload.paymentMethod) {
            if (previous.orderCreationStarted || previous.orderId) {
              throw new Error(
                'This checkout already started with another payment method. Check your orders before starting a new checkout.',
              );
            }
            previous.paymentMethod = payload.paymentMethod;
            await saveCheckoutAttempt(previous);
          }
          return previous;
        }
        if (
          previous?.orderCreationStarted ||
          previous?.orderId ||
          previous?.paymentOrderCreationStarted ||
          previous?.paymentAttemptStarted ||
          previous?.verificationPending
        ) {
          throw new Error(
            'A previous checkout still needs reconciliation. Check My Orders before starting another checkout.',
          );
        }
      }
    }
  }

  const attempt = {
    fingerprint,
    idempotencyKey: `fm-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 14)}`,
    paymentMethod: payload.paymentMethod,
    createdAt: Date.now(),
  };
  await AsyncStorage.setItem(
    CHECKOUT_ATTEMPT_STORAGE_KEY,
    JSON.stringify(attempt),
  );
  return attempt;
};

export const saveCheckoutAttempt = async attempt =>
  AsyncStorage.setItem(CHECKOUT_ATTEMPT_STORAGE_KEY, JSON.stringify(attempt));

export const clearCheckoutAttempt = async () =>
  AsyncStorage.removeItem(CHECKOUT_ATTEMPT_STORAGE_KEY);

export const resetCheckoutAttempt = clearCheckoutAttempt;
