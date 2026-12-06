import { subscribeToOrderTrackingRooms } from '../src/utils/orderTrackingSocket';

class MockSocket {
  connected = true;
  events = new Map();
  emitted = [];

  on(event, handler) {
    const handlers = this.events.get(event) || new Set();
    handlers.add(handler);
    this.events.set(event, handlers);
  }

  off(event, handler) {
    this.events.get(event)?.delete(handler);
  }

  emit(event, payload) {
    this.emitted.push([event, payload]);
  }

  dispatch(event) {
    this.events.get(event)?.forEach(handler => handler());
  }
}

test('joins once, rejoins after reconnect, and leaves rooms during cleanup', () => {
  const socket = new MockSocket();
  const cleanup = subscribeToOrderTrackingRooms(socket, [
    'parent-1',
    'sub-1',
    'sub-1',
  ]);

  expect(socket.emitted).toEqual([
    ['join-order', 'parent-1'],
    ['join-order', 'sub-1'],
  ]);

  socket.dispatch('connect');
  expect(socket.emitted).toHaveLength(2);

  socket.connected = false;
  socket.dispatch('disconnect');
  socket.connected = true;
  socket.dispatch('connect');
  expect(socket.emitted.slice(2)).toEqual([
    ['join-order', 'parent-1'],
    ['join-order', 'sub-1'],
  ]);

  cleanup();
  expect(socket.emitted.slice(4)).toEqual([
    ['leave-order', 'parent-1'],
    ['leave-order', 'sub-1'],
  ]);
  expect(socket.events.get('connect').size).toBe(0);
  expect(socket.events.get('disconnect').size).toBe(0);
});
