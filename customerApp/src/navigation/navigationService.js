import { createNavigationContainerRef } from '@react-navigation/native';
import { getNotificationNavigationTarget } from '../utils/notificationUtils';

export const navigationRef = createNavigationContainerRef();

let pendingNotification;

export const navigateFromNotification = data => {
  const target = getNotificationNavigationTarget(data);
  if (!navigationRef.isReady()) {
    pendingNotification = target;
    return;
  }
  navigationRef.navigate(target.name, target.params);
};

export const handleNavigationReady = () => {
  if (!pendingNotification || !navigationRef.isReady()) return;
  const target = pendingNotification;
  pendingNotification = null;
  navigationRef.navigate(target.name, target.params);
};
