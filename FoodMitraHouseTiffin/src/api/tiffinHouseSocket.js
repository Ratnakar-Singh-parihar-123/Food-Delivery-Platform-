import { io } from 'socket.io-client';
import { API_BASE_URL } from './tiffinHouseApi';
import { getToken } from '../utils/storage';

let socket;
let socketToken;

export const connectTiffinHouseSocket = async () => {
  const token = await getToken();
  if (!token) return null;

  if (socket && socketToken === token) {
    if (!socket.connected) socket.connect();
    return socket;
  }

  socket?.disconnect();
  socketToken = token;
  socket = io(API_BASE_URL.replace(/\/api\/2026\/?$/, ''), {
    auth: { token },
    transports: ['websocket', 'polling'],
    tryAllTransports: true,
    reconnection: true,
  });
  return socket;
};

export const disconnectTiffinHouseSocket = () => {
  socket?.disconnect();
  socket = null;
  socketToken = null;
};
