import { io } from "socket.io-client";
import { SOCKET_URL } from "../config/serverUrls";

export const socket = io(SOCKET_URL, {
  autoConnect: false,

  withCredentials: true,

  transports: ["websocket", "polling"],
  tryAllTransports: true,
});
