import axios from 'axios';

/**
 * Axios client configured for the Flask backend.
 * Set VITE_API_BASE_URL in .env when connecting to your live Flask server.
 */
export const USE_LIVE_BACKEND = Boolean(import.meta.env.VITE_API_BASE_URL);

const ACCESS_TOKEN_KEY = 'finmind_auth_token';
const REFRESH_TOKEN_KEY = 'finmind_refresh_token';

/**
 * Token storage abstraction:
 * - Access tokens use localStorage (when rememberMe=true) or sessionStorage.
 * - Refresh tokens are kept in sessionStorage only (never localStorage) and can be
 *   migrated to HttpOnly cookies in production without changing callers.
 */
export const tokenStorage = {
  getAccessToken() {
    return sessionStorage.getItem(ACCESS_TOKEN_KEY) || localStorage.getItem(ACCESS_TOKEN_KEY);
  },
  getRefreshToken() {
    return sessionStorage.getItem(REFRESH_TOKEN_KEY);
  },
  setAccessToken(token, rememberMe = true) {
    if (!token) return;
    if (rememberMe && localStorage.getItem(ACCESS_TOKEN_KEY) !== null) {
      localStorage.setItem(ACCESS_TOKEN_KEY, token);
    } else if (sessionStorage.getItem(ACCESS_TOKEN_KEY) !== null && !rememberMe) {
      sessionStorage.setItem(ACCESS_TOKEN_KEY, token);
    } else if (rememberMe) {
      localStorage.setItem(ACCESS_TOKEN_KEY, token);
    } else {
      sessionStorage.setItem(ACCESS_TOKEN_KEY, token);
    }
  },
  setTokens({ accessToken, refreshToken, rememberMe = true }) {
    this.clearTokens();
    if (accessToken) {
      if (rememberMe) {
        localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
      } else {
        sessionStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
      }
    }
    if (refreshToken) {
      sessionStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    }
  },
  clearTokens() {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    sessionStorage.removeItem(REFRESH_TOKEN_KEY);
  },
};

let onAuthExpiredCallback = null;
export function setAuthExpiredHandler(cb) {
  onAuthExpiredCallback = cb;
}

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

const apiClient = axios.create({
  baseURL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  if (!config.headers.Authorization) {
    const token = tokenStorage.getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

let activeRefreshPromise = null;

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error?.config;
    const status = error?.response?.status;
    const url = originalRequest?.url || '';

    const isAuthRoute =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/logout');

    if (USE_LIVE_BACKEND && status === 401 && originalRequest && !originalRequest._retry && !isAuthRoute) {
      const refreshToken = tokenStorage.getRefreshToken();
      if (refreshToken) {
        originalRequest._retry = true;
        try {
          if (!activeRefreshPromise) {
            activeRefreshPromise = axios
              .post(
                `${baseURL}/auth/refresh`,
                {},
                {
                  headers: {
                    Authorization: `Bearer ${refreshToken}`,
                    'Content-Type': 'application/json',
                  },
                }
              )
              .then((res) => res.data?.access_token)
              .finally(() => {
                activeRefreshPromise = null;
              });
          }

          const newAccessToken = await activeRefreshPromise;
          if (newAccessToken) {
            const remember = localStorage.getItem(ACCESS_TOKEN_KEY) !== null;
            tokenStorage.setAccessToken(newAccessToken, remember);
            originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
            return apiClient(originalRequest);
          }
        } catch {
          tokenStorage.clearTokens();
          if (onAuthExpiredCallback) onAuthExpiredCallback();
        }
      } else {
        tokenStorage.clearTokens();
        if (onAuthExpiredCallback) onAuthExpiredCallback();
      }
    }

    const payload = error?.response?.data;
    const message = payload?.message || error.message || 'Network request failed';
    const wrapped = new Error(message);
    wrapped.status = error?.response?.status;
    wrapped.code = payload?.code;
    wrapped.verificationRequired = Boolean(payload?.verification_required);
    wrapped.email = payload?.email;
    return Promise.reject(wrapped);
  }
);

export default apiClient;
