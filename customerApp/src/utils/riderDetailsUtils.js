export const getDialablePhone = value => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!/^[+\d][\d\s().-]{6,}$/.test(trimmed)) return null;
  const phone = trimmed.replace(/[^\d+]/g, '');
  return /^\+?\d{7,15}$/.test(phone) ? phone : null;
};

export const getRiderDisplayName = rider => {
  if (!rider || typeof rider !== 'object') return 'Delivery partner';
  const name = [rider.firstName, rider.lastName].filter(Boolean).join(' ').trim();
  return name || rider.name?.trim() || 'Delivery partner';
};

export const getRiderAssignmentKey = payload =>
  payload?.eventId ||
  (payload?.rider?.id
    ? `rider-assignment:${payload.parentOrderId || payload.orderId}:${payload.rider.id}`
    : null);
