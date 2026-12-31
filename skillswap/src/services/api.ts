import { localAdapter } from './showcase.mjs';
import axios from 'axios';
import { useAuthStore } from '@/store/authStore';

const API_BASE = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:8080/api');

const api = axios.create({
  baseURL: API_BASE,
  ...(import.meta.env.MODE === 'showcase' ? {adapter:localAdapter} : {}),
  timeout: 45000,
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT token to every request
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle 401 globally
api.interceptors.response.use(
  (res) => {
    // Static hosts may rewrite a missing /api route to the HTML application shell.
    if (typeof res.data === 'string' && /^\s*</.test(res.data)) {
      throw new Error('The API returned an HTML page.');
    }
    if (['/auth/login', '/auth/register'].includes(res.config.url || '') &&
        (!res.data?.user?.id || !res.data?.token)) {
      throw new Error('The authentication response was incomplete.');
    }
    return res;
  },
  (error) => {
    if (error.response?.status === 401) {
      useAuthStore.getState().logout();
    }
    return Promise.reject(error);
  }
);

export default api;
