import {API_BASE_URL} from '../config/environment';

const API_ORIGIN = API_BASE_URL.replace(/\/api\/2026\/?$/, '');

export const resolveOrderItemImage = (item: any) => {
  const image =
    item?.image ||
    item?.imageUrl ||
    item?.product?.image ||
    item?.menuItem?.image;
  if (typeof image !== 'string' || !image.trim()) return null;
  if (/^https?:\/\//i.test(image)) return image;
  return `${API_ORIGIN}/${image.replace(/^\/+/, '')}`;
};

export const getOrderItemPreview = (items: any[] = [], visibleLimit = 3) => ({
  visibleItems: items.slice(0, visibleLimit),
  remainingCount: Math.max(0, items.length - visibleLimit),
  itemCount: items.reduce((total, item) => total + Number(item?.quantity || 1), 0),
});

export const getVendorOrderCustomerName = (order: any) => {
  const customer = order?.customer || {};
  const name = [customer.firstName, customer.lastName].filter(Boolean).join(' ');
  return name || order?.deliveryAddress?.name || 'Customer';
};
