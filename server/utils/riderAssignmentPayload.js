export const buildRiderAssignmentPayload = ({
  order,
  rider,
  reassigned = false,
}) => {
  if (!order?._id || !rider?._id) return null;
  const name = `${rider.firstName || ''} ${rider.lastName || ''}`.trim();
  return {
    eventId: `rider-assignment:${order._id}:${rider._id}`,
    orderId: String(order._id),
    parentOrderId: order.parentOrderId ? String(order.parentOrderId) : null,
    reassigned: Boolean(reassigned),
    rider: {
      id: String(rider._id),
      name: name || 'Delivery partner',
      phone: typeof rider.phone === 'string' ? rider.phone : '',
      profileImage:
        typeof rider.profileImage === 'string' ? rider.profileImage : '',
    },
  };
};
