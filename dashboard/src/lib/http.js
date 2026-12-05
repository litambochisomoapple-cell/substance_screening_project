// lib/http.js - the ONLY place that knows how to talk HTTP.
// It is created with two small functions instead of importing the auth context,
// so it does not depend on React at all (Dependency Inversion).
import axios from 'axios';

export function createHttpClient({ getToken, onUnauthorized }) {
  const http = axios.create({ baseURL: '/api', timeout: 15000 });

  http.interceptors.request.use((config) => {
    const token = getToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  });

  http.interceptors.response.use(
    (res) => res.data,
    (err) => {
      const status = err.response?.status;
      if (status === 401 && !err.config?.url?.includes('/auth/login')) onUnauthorized();
      const message = err.response?.data?.error
        || (err.code === 'ECONNABORTED' ? 'The server took too long to answer' : null)
        || (!err.response ? 'Cannot reach the server. Is the backend running?' : err.message);
      const wrapped = new Error(message);
      wrapped.status = status;
      return Promise.reject(wrapped);
    },
  );

  return http;
}
