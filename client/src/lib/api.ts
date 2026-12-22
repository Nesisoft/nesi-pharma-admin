import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { ADMIN_BASE, API_BASE_URL } from './config';

// Full page load of the admin login (also clears any in-memory state)
const LOGIN_URL = `${ADMIN_BASE}/login`;

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// One refresh at a time: the requests of a page fail together when the access token
// runs out, and wait for the same new one
let refreshing: Promise<string> | null = null;

function refreshAccessToken(refreshToken: string): Promise<string> {
  refreshing ??= axios
    .post(`${API_BASE_URL}/auth/refresh-token`, { refreshToken })
    .then((response) => {
      const { accessToken, refreshToken: newRefreshToken } = response.data.data;
      const current = localStorage.getItem('refreshToken');
      // Signed out while it was on its way: stay signed out
      if (!current) throw new Error('Signed out');
      // Newer tokens arrived meanwhile (another tab, a password change): use those
      if (current !== refreshToken) return localStorage.getItem('accessToken') ?? accessToken;
      localStorage.setItem('accessToken', accessToken);
      localStorage.setItem('refreshToken', newRefreshToken);
      return accessToken as string;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

// Response interceptor to handle errors and token refresh
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    // Handle 401 errors (unauthorized). A wrong password is a 401 too: the sign-in page
    // shows its message, which a page load would lose
    const isSignIn = originalRequest?.url === '/auth/login';
    if (error.response?.status === 401 && !originalRequest._retry && !isSignIn) {
      originalRequest._retry = true;

      const refreshToken = localStorage.getItem('refreshToken');
      if (refreshToken) {
        try {
          const accessToken = await refreshAccessToken(refreshToken);

          originalRequest.headers.Authorization = `Bearer ${accessToken}`;
          return api(originalRequest);
        } catch (refreshError) {
          // No answer, or a busy server: the sign-in may still be good, so keep it
          if (axios.isAxiosError(refreshError) && refreshError.response?.status !== 401) {
            return Promise.reject(refreshError);
          }

          // Refresh refused, clear tokens and redirect to login
          localStorage.removeItem('accessToken');
          localStorage.removeItem('refreshToken');
          window.location.href = LOGIN_URL;
          return Promise.reject(refreshError);
        }
      } else {
        // No refresh token, redirect to login
        window.location.href = LOGIN_URL;
      }
    }

    return Promise.reject(error);
  }
);

// API response types
export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
  errors?: Record<string, string[]>;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
  };
}

// Helper function to extract error message
export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<ApiResponse>;
    return axiosError.response?.data?.error || axiosError.message || 'An error occurred';
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'An unexpected error occurred';
}

export default api;
