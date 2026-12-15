export const normalizeCustomerNotification = notification => {
  if (
    !notification ||
    typeof notification !== 'object' ||
    Array.isArray(notification)
  ) {
    return null;
  }

  const id = [notification._id, notification.id].find(
    value => typeof value === 'string' && value.trim(),
  );
  const title =
    typeof notification.title === 'string' ? notification.title.trim() : '';
  const message =
    typeof notification.message === 'string' ? notification.message.trim() : '';

  if (!id || !title || !message) return null;

  return {
    ...notification,
    _id: id.trim(),
    title,
    message,
  };
};

export const getNotificationNavigationTarget = data => {
  if (data?.relatedEntityType === 'order' && data.relatedEntityId) {
    return {
      name: 'TrackOrder',
      params: { order: { _id: data.relatedEntityId } },
    };
  }
  return { name: 'Notifications', params: undefined };
};
