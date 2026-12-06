export const subscribeToOrderTrackingRooms = (socket, orderIds) => {
  const roomIds = [...new Set(orderIds.filter(Boolean).map(String))];
  let joined = false;

  const joinRooms = () => {
    if (joined || !socket.connected) return;
    joined = true;
    roomIds.forEach(orderId => socket.emit('join-order', orderId));
  };
  const onDisconnect = () => {
    joined = false;
  };

  socket.on('connect', joinRooms);
  socket.on('disconnect', onDisconnect);
  if (socket.connected) joinRooms();

  return () => {
    socket.off('connect', joinRooms);
    socket.off('disconnect', onDisconnect);
    if (socket.connected) {
      roomIds.forEach(orderId => socket.emit('leave-order', orderId));
    }
  };
};
