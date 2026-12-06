const idOf = value => {
  const id = value?._id || value?.id || value;
  return id === null || id === undefined ? null : String(id);
};

const matchesUser = (reference, userId) =>
  Boolean(userId && idOf(reference) === String(userId));

export const isOrderRoomAuthorized = ({
  userType,
  userId,
  order,
  parentOrder,
}) => {
  if (!order && !parentOrder) return false;
  if (userType === 'admin') return true;
  if (userType === 'customer') {
    return (
      matchesUser(order?.customer, userId) ||
      matchesUser(parentOrder?.customer, userId)
    );
  }
  if (userType === 'vendor' || userType === 'houseTiffin') {
    return matchesUser(order?.vendor, userId);
  }
  if (userType === 'rider') return matchesUser(order?.rider, userId);
  return false;
};
