import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { io } from "socket.io-client";
import { useVendor } from "../../src/context/VendorContext";
import { SOCKET_URL } from "../../src/config/serverUrls";

const SocketContext = createContext(null);

export const SocketProvider = ({ children }) => {
  const { isAuthenticated, loading } = useVendor();
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const socketRef = useRef(null);

  useEffect(() => {
    if (loading) return undefined;

    const token = isAuthenticated
      ? localStorage.getItem("vendorToken")
      : null;
    if (!token) return undefined;

    const currentSocket = io(SOCKET_URL, {
      autoConnect: false,
      auth: { token },
      withCredentials: true,
      transports: ["websocket", "polling"],
      tryAllTransports: true,
      reconnection: true,
      reconnectionDelay: 1000,
    });

    const handleConnect = () => {
      setSocket(currentSocket);
      setIsConnected(true);
      console.info("Vendor socket connected");
    };
    const handleDisconnect = (reason) => {
      setIsConnected(false);
      console.info("Vendor socket disconnected:", reason);
    };
    const handleConnectError = (error) => {
      setIsConnected(false);
      console.error("Vendor socket error:", error.message);
    };

    currentSocket.on("connect", handleConnect);
    currentSocket.on("disconnect", handleDisconnect);
    currentSocket.on("connect_error", handleConnectError);
    socketRef.current = currentSocket;
    currentSocket.connect();

    return () => {
      currentSocket.off("connect", handleConnect);
      currentSocket.off("disconnect", handleDisconnect);
      currentSocket.off("connect_error", handleConnectError);
      currentSocket.disconnect();
      if (socketRef.current === currentSocket) socketRef.current = null;
      setIsConnected(false);
      setSocket((activeSocket) =>
        activeSocket === currentSocket ? null : activeSocket,
      );
    };
  }, [isAuthenticated, loading]);

  const reconnect = useCallback(() => {
    const currentSocket = socketRef.current;
    if (currentSocket && !currentSocket.connected) currentSocket.connect();
  }, []);

  const joinOrderRoom = useCallback((orderId) => {
    if (orderId) socketRef.current?.emit("join-order", orderId);
  }, []);

  const leaveOrderRoom = useCallback((orderId) => {
    if (orderId) socketRef.current?.emit("leave-order", orderId);
  }, []);

  const value = useMemo(
    () => ({ socket, isConnected, reconnect, joinOrderRoom, leaveOrderRoom }),
    [socket, isConnected, reconnect, joinOrderRoom, leaveOrderRoom],
  );

  return (
    <SocketContext.Provider value={value}>{children}</SocketContext.Provider>
  );
};

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error("useSocket must be used within a SocketProvider");
  }
  return context;
};
