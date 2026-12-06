const TERMINAL_ORDER_STATUSES = new Set([
  'delivered',
  'cancelled',
  'rejected',
]);

const ORDER_PROGRESS = {
  placed: { label: 'Order placed', progress: 1, tone: 'primary' },
  confirmed: { label: 'Accepted', progress: 2, tone: 'success' },
  preparing: { label: 'Preparing', progress: 3, tone: 'warning' },
  ready_for_pickup: {
    label: 'Ready for pickup',
    progress: 4,
    tone: 'success',
  },
  rider_assigned: { label: 'Rider assigned', progress: 4, tone: 'primary' },
  picked_up: { label: 'Picked up', progress: 4, tone: 'primary' },
  on_the_way: { label: 'Out for delivery', progress: 4, tone: 'primary' },
  delivered: { label: 'Delivered', progress: 4, tone: 'success' },
  cancelled: { label: 'Cancelled', progress: null, tone: 'danger' },
  rejected: { label: 'Rejected', progress: null, tone: 'danger' },
  partially_cancelled: {
    label: 'Partially cancelled',
    progress: null,
    tone: 'warning',
  },
};

const getOrderItems = order => {
  if (Array.isArray(order?.items) && order.items.length) return order.items;
  const subOrders = Array.isArray(order?.subOrders) ? order.subOrders : [];
  return subOrders.flatMap(subOrder =>
    Array.isArray(subOrder?.items) ? subOrder.items : [],
  );
};

const getItemName = item =>
  item?.name ||
  item?.menuItem?.name ||
  item?.product?.name ||
  item?.dish?.name ||
  item?.item?.name;

const formatItemSummary = item => {
  const name = getItemName(item);
  if (!name) return null;
  const quantity = Number(item?.quantity);
  return Number.isFinite(quantity) && quantity > 0
    ? `${quantity}x ${name}`
    : name;
};

const getVendorNames = order => {
  const vendors = Array.isArray(order?.vendors) ? order.vendors : [];
  const names = vendors
    .map(
      vendor =>
        vendor?.businessName ||
        vendor?.vendorId?.businessName ||
        vendor?.vendor?.businessName,
    )
    .filter(Boolean);

  if (names.length) return names;
  const vendorName = order?.vendor?.businessName || order?.vendorName;
  return vendorName ? [vendorName] : [];
};

export const isTerminalOrderStatus = status =>
  TERMINAL_ORDER_STATUSES.has(String(status || '').toLowerCase());

export const getTrackableOrders = orders =>
  Array.isArray(orders)
    ? orders.filter(
        order => order && !isTerminalOrderStatus(order.status),
      )
    : [];

export const getOrderTrackingStatus = status => {
  const normalizedStatus = String(status || '').toLowerCase();
  return (
    ORDER_PROGRESS[normalizedStatus] || {
      label: 'Status unavailable',
      progress: null,
      tone: 'muted',
    }
  );
};

export const getActiveOrderSummary = order => {
  const items = getOrderItems(order);
  const vendorNames = getVendorNames(order);
  const itemSummaries = items.map(formatItemSummary).filter(Boolean);
  const visibleItems = itemSummaries.slice(0, 2);
  const remainingItems = Math.max(itemSummaries.length - visibleItems.length, 0);

  return {
    items,
    vendorName: vendorNames.length
      ? `${vendorNames[0]}${vendorNames.length > 1 ? ` + ${vendorNames.length - 1} more` : ''}`
      : 'Restaurant details unavailable',
    itemsSummary: itemSummaries.length
      ? `${visibleItems.join(', ')}${remainingItems ? ` + ${remainingItems} more` : ''}`
      : 'Item details unavailable',
  };
};
