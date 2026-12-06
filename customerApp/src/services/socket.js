// src/services/socket.js
import io from 'socket.io-client';
import { SOCKET_BASE } from '../config/api';
import { getCustomerToken } from '../utils/authStorage';

export const socket = io(SOCKET_BASE, {
  transports: ['websocket', 'polling'],
  tryAllTransports: true,
  autoConnect: false,
  reconnection: true,
  reconnectionDelay: 1000,
  reconnectionAttempts: Infinity,
});

export const connectCustomerSocket = async token => {
  const customerToken = token || (await getCustomerToken());
  if (!customerToken) return false;

  if (socket.auth?.token !== customerToken) {
    socket.disconnect();
    socket.auth = { token: customerToken };
  }

  if (!socket.connected) socket.connect();
  return true;
};

export const disconnectCustomerSocket = () => {
  socket.disconnect();
  socket.auth = { token: null };
};

socket.on('connect', () => {
  if (process.env.NODE_ENV !== 'test') {
    console.log('✅ Socket connected');
  }
});
socket.on('disconnect', reason => {
  if (process.env.NODE_ENV !== 'test') {
    console.log('❌ Socket disconnected:', reason);
  }
});
socket.on('connect_error', error => {
  if (process.env.NODE_ENV !== 'test') {
    console.error('❌ Socket connection error:', error?.message || error);
  }
});
