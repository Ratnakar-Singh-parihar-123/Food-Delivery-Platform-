import {notifications} from '../src/services/notifications';
import {Alert} from 'react-native';

describe('vendor notification navigation', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('navigates to an order from notification data', () => {
    const navigate = jest.fn();
    notifications.navigateFromRemoteMessage(
      {data: {orderId: 'order-123'}} as any,
      {isReady: () => true, navigate},
    );
    expect(navigate).toHaveBeenCalledWith('OrderDetail', {orderId: 'order-123'});
  });

  test('does not navigate without an order reference', () => {
    const navigate = jest.fn();
    notifications.navigateFromRemoteMessage(
      {data: {title: 'Store update'}} as any,
      {isReady: () => true, navigate},
    );
    expect(navigate).not.toHaveBeenCalled();
  });

  test('offers an order-detail action for foreground order notifications', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const navigate = jest.fn();
    const navigationRef = {isReady: () => true, navigate};
    notifications.presentForeground(
      {messageId: 'foreground-order-1', data: {order_id: 'order-456'}} as any,
      navigationRef,
    );
    const actions = alert.mock.calls[0][2] as any[];
    actions.find(action => action.text === 'Open order').onPress();
    expect(navigate).toHaveBeenCalledWith('OrderDetail', {orderId: 'order-456'});
  });
});
