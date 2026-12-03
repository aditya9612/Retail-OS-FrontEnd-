import axios from "axios";
import { getAccessToken, getRefreshToken, setTokens, clearTokens } from "../utils/tokenStorage.js";
import { validateOrderCoupon } from "./couponService.js";
import { getSelectedStoreId } from "../context/StoreContext.jsx";

export const extractApiError = (err, fallback = "Request failed. Please try again.") => {
    if (!err) return fallback;
    const data = err?.response?.data;
    if (data) {
        if (typeof data.detail === "string" && data.detail.trim()) return data.detail;
        if (Array.isArray(data.detail) && data.detail.length > 0) {
            return data.detail
                .map((d) => {
                    if (typeof d === "string") return d;
                    const field = Array.isArray(d?.loc) && d.loc.length > 0 ? d.loc[d.loc.length - 1] : "";
                    const msg = d?.msg || d?.message || JSON.stringify(d);
                    return field ? `${field}: ${msg}` : msg;
                })
                .join("; ");
        }
        if (data.detail && typeof data.detail === "object") {
            return data.detail.message || data.detail.msg || JSON.stringify(data.detail);
        }
        if (typeof data.message === "string" && data.message.trim()) return data.message;
        if (Array.isArray(data.errors) && data.errors.length > 0) {
            return data.errors.map((e) => e.message || e.msg || String(e)).join("; ");
        }
    }
    if (typeof err.message === "string" && err.message.trim()) return err.message;
    return fallback;
};

const rawBaseURL = import.meta.env.VITE_API_URL || "https://api-testing.myretailos.com/api/v1";
const normalizedBaseURL = rawBaseURL.endsWith("/api/v1")
    ? rawBaseURL
    : `${rawBaseURL.replace(/\/+$/, "")}/api/v1`;

const apiClient = axios.create({
    baseURL: normalizedBaseURL,
    headers: {
        "Content-Type": "application/json",
    },
});

let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
    failedQueue.forEach((prom) => {
        if (error) {
            prom.reject(error);
        } else {
            prom.resolve(token);
        }
    });
    failedQueue = [];
};

apiClient.interceptors.request.use(
    async (config) => {
        if (config.url && config.url.startsWith('/api/v1/')) {
            config.url = config.url.replace(/^\/api\/v1/, '');
        }
        const token = getAccessToken();

        // Deduplicate /api/v1 prefix if baseURL already contains /api/v1
        if (config.baseURL && config.url) {
            const normalizedBase = config.baseURL.replace(/\/+$/, "");
            if (normalizedBase.endsWith("/api/v1") && config.url.startsWith("/api/v1")) {
                config.url = config.url.replace(/^\/api\/v1/, "") || "/";
            }
        }

        if (token) {
            if (config.headers?.set) {
                config.headers.set("Authorization", `Bearer ${token}`);
            } else {
                config.headers = config.headers || {};
                config.headers.Authorization = `Bearer ${token}`;
            }
        }

        const activeStoreId = getSelectedStoreId();
        if (activeStoreId) {
            config.headers["X-Store-Id"] = activeStoreId;
        } else {
            delete config.headers["X-Store-Id"];
        }

        // Validate coupon_code on order creation or update (POST/PATCH /orders or //api/v1/orders)
        const rawUrl = (config.url || "").split("?")[0];
        const cleanUrl = rawUrl.replace(/\/+/g, "/");
        const isOrderMutation = (
            cleanUrl === "/orders" ||
            cleanUrl.endsWith("/orders") ||
            cleanUrl.includes("/api/v1/orders") ||
            cleanUrl.match(/^\/?orders(\/\d+)?$/)
        ) && ["post", "patch", "put"].includes((config.method || "").toLowerCase());

        if (isOrderMutation && config.data) {
            let data = config.data;
            if (typeof data === "string") {
                try { data = JSON.parse(data); } catch (_) {}
            }
            if (data && data.coupon_code) {
                await validateOrderCoupon(data);
                // If data was JSON string, update it
                if (typeof config.data === "string") {
                    config.data = JSON.stringify(data);
                }
            }
        }

        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

apiClient.interceptors.response.use(
    (response) => response,
    async (error) => {
        const originalRequest = error.config;

        const isPublicAuthUrl =
            originalRequest?.url?.includes("/auth/login") ||
            originalRequest?.url?.includes("/auth/refresh") ||
            originalRequest?.url?.includes("/auth/forgot-password") ||
            originalRequest?.url?.includes("/auth/verify-otp") ||
            originalRequest?.url?.includes("/auth/reset-password") ||
            originalRequest?.url?.includes("/auth/pin/reset");

        if (
            error.response?.status === 401 &&
            originalRequest &&
            !originalRequest._retry &&
            !isPublicAuthUrl
        ) {
            if (isRefreshing) {
                return new Promise((resolve, reject) => {
                    failedQueue.push({ resolve, reject });
                })
                    .then((token) => {
                        originalRequest.headers.Authorization = `Bearer ${token}`;
                        return apiClient(originalRequest);
                    })
                    .catch((err) => Promise.reject(err));
            }

            originalRequest._retry = true;
            isRefreshing = true;

            const refreshToken = getRefreshToken();
            if (!refreshToken) {
                isRefreshing = false;
                clearTokens();
                localStorage.removeItem("user");
                if (window.location.pathname !== "/login") {
                    window.location.href = "/login";
                }
                return Promise.reject(error);
            }

            try {
                const response = await axios.post(
                    `${normalizedBaseURL}/auth/refresh`,
                    { refresh_token: refreshToken },
                    { headers: { "Content-Type": "application/json" } }
                );

                const { access_token, refresh_token, token_type } = response.data;
                setTokens({
                    access_token,
                    refresh_token: refresh_token || refreshToken,
                    token_type: token_type || "bearer",
                });

                apiClient.defaults.headers.common["Authorization"] = `Bearer ${access_token}`;
                originalRequest.headers.Authorization = `Bearer ${access_token}`;

                processQueue(null, access_token);
                return apiClient(originalRequest);
            } catch (refreshError) {
                processQueue(refreshError, null);
                clearTokens();
                localStorage.removeItem("user");
                if (window.location.pathname !== "/login") {
                    window.location.href = "/login";
                }
                return Promise.reject(refreshError);
            } finally {
                isRefreshing = false;
            }
        }

        return Promise.reject(error);
    }
);

export default apiClient;

