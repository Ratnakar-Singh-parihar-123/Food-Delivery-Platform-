export const getValidCoordinatePair = coordinates => {
  if (
    !Array.isArray(coordinates) ||
    coordinates.length < 2 ||
    coordinates
      .slice(0, 2)
      .some(value => value === null || value === undefined || value === '')
  ) {
    return null;
  }

  const [longitude, latitude] = coordinates.slice(0, 2).map(Number);
  return Number.isFinite(longitude) &&
    Number.isFinite(latitude) &&
    (longitude !== 0 || latitude !== 0) &&
    longitude >= -180 &&
    longitude <= 180 &&
    latitude >= -90 &&
    latitude <= 90
    ? [longitude, latitude]
    : null;
};

export const getRiderLocation = rider => {
  const coordinates = getValidCoordinatePair(
    rider?.currentLocation?.coordinates,
  );
  return coordinates
    ? { longitude: coordinates[0], latitude: coordinates[1] }
    : null;
};

export const getAddressCoordinatePair = address =>
  getValidCoordinatePair(address?.location?.coordinates);

export const getVendorCoordinatePair = vendor =>
  getValidCoordinatePair(
    vendor?.address?.location?.coordinates ||
      vendor?.location?.coordinates || [vendor?.longitude, vendor?.latitude],
  );

export const getOrderRiderLocations = (order, subOrders = []) => {
  const locations = {};
  [...(order ? [order] : []), ...subOrders].forEach(trackedOrder => {
    const id = trackedOrder?._id || trackedOrder?.id;
    const location = getRiderLocation(trackedOrder?.rider);
    if (id && location) locations[String(id)] = location;
  });
  return locations;
};

export const getOrderUpdatePayloads = payload => ({
  order:
    payload?.order && typeof payload.order === 'object'
      ? payload.order
      : payload?._id || payload?.id
        ? payload
        : null,
  subOrders: Array.isArray(payload?.subOrders)
    ? payload.subOrders
    : payload?.subOrder
      ? [payload.subOrder]
      : [],
});

export const getRiderLocationFromEvent = (data, roomIds) => {
  const coordinates = getValidCoordinatePair([
    data?.longitude,
    data?.latitude,
  ]);
  const orderId = data?.orderId
    ? String(data.orderId)
    : roomIds.length === 1
      ? roomIds[0]
      : null;

  if (!coordinates || !orderId || !roomIds.includes(orderId)) return null;
  return {
    orderId,
    location: {
      longitude: coordinates[0],
      latitude: coordinates[1],
    },
  };
};

export const getOrderTrackingMapData = ({
  order,
  orderId,
  riderLocations,
  isActive,
}) => {
  const vendorCoordinates = getVendorCoordinatePair(order?.vendor);
  const customerCoordinates = getAddressCoordinatePair(order?.deliveryAddress);
  const riderLocation =
    riderLocations?.[String(orderId)] || getRiderLocation(order?.rider);
  const markers = [
    vendorCoordinates && {
      id: 'vendor',
      type: 'restaurant',
      title: order?.vendor?.businessName || 'Restaurant',
      coordinate: {
        longitude: vendorCoordinates[0],
        latitude: vendorCoordinates[1],
      },
    },
    customerCoordinates && {
      id: 'customer',
      type: 'customer',
      title: 'Delivery address',
      coordinate: {
        longitude: customerCoordinates[0],
        latitude: customerCoordinates[1],
      },
    },
    isActive &&
      riderLocation && {
        id: 'rider',
        type: 'rider',
        title: 'Delivery partner',
        coordinate: riderLocation,
      },
  ].filter(Boolean);

  return { markers, riderLocation };
};

export const getParentOrderMapMarkers = ({
  order,
  subOrders,
  riderLocations,
}) => {
  const markers = [];
  const destinations = new Set();
  const addDestination = (coordinates, id) => {
    if (!coordinates) return;
    const key = `${coordinates[0]}:${coordinates[1]}`;
    if (destinations.has(key)) return;
    destinations.add(key);
    markers.push({
      id,
      type: 'customer',
      title: 'Delivery address',
      coordinate: {
        longitude: coordinates[0],
        latitude: coordinates[1],
      },
    });
  };

  const parentDestination = getAddressCoordinatePair(order?.deliveryAddress);
  addDestination(parentDestination, 'customer');

  (Array.isArray(subOrders) ? subOrders : []).forEach(
    (subOrder, index) => {
      const subOrderId = String(subOrder?._id || subOrder?.id || index);
      const vendorCoordinates = getVendorCoordinatePair(subOrder?.vendor);
      const customerCoordinates =
        getAddressCoordinatePair(subOrder?.deliveryAddress) ||
        parentDestination;
      const riderLocation =
        riderLocations?.[subOrderId] || getRiderLocation(subOrder?.rider);

      if (vendorCoordinates) {
        markers.push({
          id: `vendor-${subOrderId}`,
          type: 'restaurant',
          title: subOrder?.vendor?.businessName || 'Restaurant',
          coordinate: {
            longitude: vendorCoordinates[0],
            latitude: vendorCoordinates[1],
          },
        });
      }

      addDestination(customerCoordinates, `customer-${subOrderId}`);
      if (riderLocation) {
        markers.push({
          id: `rider-${subOrderId}`,
          type: 'rider',
          title: 'Delivery partner',
          coordinate: riderLocation,
        });
      }
    },
  );

  return markers;
};

export const getMapFitKey = markers => {
  const staticMarkers = markers.filter(marker => marker.type !== 'rider');
  const staticKey = staticMarkers
    .map(
      marker =>
        `${marker.id}:${marker.coordinate.latitude},${marker.coordinate.longitude}`,
    )
    .sort()
    .join('|');
  const riderKey = markers
    .filter(marker => marker.type === 'rider')
    .map(marker => marker.id)
    .sort()
    .join('|');
  return `${staticKey}::${riderKey}`;
};
