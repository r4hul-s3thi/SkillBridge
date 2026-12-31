import { channel } from './showcase.mjs';
import { io, type Socket } from 'socket.io-client';

const url = new URL(import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:8080/api'), window.location.origin).origin;
let socket: ReturnType<typeof channel> | Socket | null = null;

// The app layout establishes one authenticated connection for the session.
export const socketService = {
  connect(token: string) {
    socket?.disconnect();
    socket = import.meta.env.MODE === 'showcase'
      ? channel(Number(token.split('profile-')[1]))
      : io(url, { auth: { token }, reconnection: true });
    return socket;
  },
  disconnect() {
    socket?.disconnect();
    socket = null;
  },
  getSocket() {
    return socket;
  },
};
