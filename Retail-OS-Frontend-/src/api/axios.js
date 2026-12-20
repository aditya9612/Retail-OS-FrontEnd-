import axios from "axios";
import { getAccessToken } from "../utils/tokenStorage";
import { getSelectedStoreId } from "../context/StoreContext";
import {
  handleSessionExpiredRedirect,
  isPublicAuthEndpoint,
  isSessionExpiredError,
  performSharedTokenRefresh,
  resolveStoreIdForRequest,
} from "../utils/authSession";

const rawBaseURL = import.meta.env.VITE_API_URL || "https://api-testing.myretailos.com/api/v1";
const normalizedBaseURL = rawBaseURL.endsWith("/api/v1")
  ? rawBaseURL
  : `${rawBaseURL.replace(/\/+$/, "")}/api/v1`;

const axiosInstance = axios.create({
  baseURL: normalizedBaseURL,
});

// =====================================================
// REQUEST INTERCEPTOR
// =====================================================
axiosInstance.interceptors.request.use(
  (config) => {
    const token = getAccessToken();

    // Deduplicate /api/v1 prefix if baseURL already contains /api/v1
    if (config.baseURL && config.url) {
      const normalizedBase = config.baseURL.replace(/\/+$/, "");
      if (normalizedBase.endsWith("/api/v1") && config.url.startsWith("/api/v1")) {
        config.url = config.url.replace(/^\/api\/v1/, "") || "/";
      }
    }

    console.log("API Request:", {
      method: config.method?.toUpperCase(),
      url: `${config.baseURL || ""}${config.url || ""}`,
      data: config.data,
      tokenExists: !!token,
    });

    if (token) {
      if (config.headers?.set) {
        config.headers.set("Authorization", `Bearer ${token}`);
      } else {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${token}`;
      }
    } else {
      if (axiosInstance.defaults?.headers?.common?.Authorization) {
        delete axiosInstance.defaults.headers.common.Authorization;
      }
      if (config.headers?.delete) {
        config.headers.delete("Authorization");
      } else if (config.headers) {
        delete config.headers.Authorization;
      }
    }

    const activeStoreId = resolveStoreIdForRequest(getSelectedStoreId());
    if (activeStoreId) {
      if (config.headers?.set) {
        config.headers.set("X-Store-Id", activeStoreId);
      } else {
        config.headers = config.headers || {};
        config.headers["X-Store-Id"] = activeStoreId;
      }
    } else if (config.headers?.delete) {
      config.headers.delete("X-Store-Id");
    } else if (config.headers) {
      delete config.headers["X-Store-Id"];
    }

    return config;
  },
  (error) => {
    console.error("Request Interceptor Error:", error);
    return Promise.reject(error);
  }
);

// =====================================================
// RESPONSE INTERCEPTOR
// =====================================================
axiosInstance.interceptors.response.use(
  (response) => {
    console.log("API Response:", {
      status: response.status,
      method: response.config?.method?.toUpperCase(),
      url: `${response.config?.baseURL || ""}${response.config?.url || ""}`,
      data: response.data,
    });

    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    console.error("API Error:", {
      status: error.response?.status,
      url: error.config
        ? `${error.config.baseURL || ""}${error.config.url || ""}`
        : "Unknown URL",
      requestData: error.config?.data,
      responseData: error.response?.data,
      message:
        error.response?.data?.detail ||
        error.response?.data?.message ||
        error.message,
      fullError: error,
    });

    const isPublicAuthUrl = isPublicAuthEndpoint(originalRequest?.url);

    if (error.response?.status === 401 && originalRequest && !isPublicAuthUrl) {
      if (originalRequest._retry) {
        handleSessionExpiredRedirect();
        return Promise.reject(error);
      }

      originalRequest._retry = true;

      try {
        const tokenData = await performSharedTokenRefresh(
          async (refreshToken) => {
            const response = await axios.post(
              `${normalizedBaseURL}/auth/refresh`,
              { refresh_token: refreshToken },
              { headers: { "Content-Type": "application/json" } }
            );
            return response.data;
          },
          originalRequest.headers
        );

        if (axiosInstance.defaults?.headers?.common?.Authorization) {
          delete axiosInstance.defaults.headers.common.Authorization;
        }
        if (originalRequest.headers?.set) {
          originalRequest.headers.set("Authorization", `Bearer ${tokenData.access_token}`);
        } else {
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers.Authorization = `Bearer ${tokenData.access_token}`;
        }

        return axiosInstance(originalRequest);
      } catch (refreshError) {
        if (isSessionExpiredError(refreshError)) {
          handleSessionExpiredRedirect();
        }
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export default axiosInstance;