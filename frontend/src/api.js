import axios from 'axios';
import { io } from 'socket.io-client';

export const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');

export const api = axios.create({
  baseURL: `${API_URL}/api`,
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('bt_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && localStorage.getItem('bt_token')) {
      window.dispatchEvent(new Event('bt:session-expired'));
    }
    return Promise.reject(error);
  }
);

// An empty API_URL means "same origin" (used with the Vite dev proxy).
export const socket = io(API_URL || undefined, {
  autoConnect: false,
  transports: ['websocket', 'polling'],
});

export function connectSocket(token) {
  socket.auth = { token };
  if (!socket.connected) socket.connect();
}

export function disconnectSocket() {
  socket.disconnect();
}

export function getErrorMessage(error) {
  if (error.response?.data?.message) return error.response.data.message;
  if (error.code === 'ECONNABORTED') return 'The server took too long to respond. Please try again.';
  if (!error.response) return 'Cannot reach the server. Please check your internet connection.';
  return 'Something went wrong. Please try again.';
}
