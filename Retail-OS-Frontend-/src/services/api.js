import axios from "axios";
import { getAccessToken } from "../utils/tokenStorage.js";
import { validateOrderCoupon } from "./couponService.js";
import { getSelectedStoreId } from "../context/StoreContext.jsx";
import {
    handleSessionExpiredRedirect,
    isPublicAuthEndpoint,
    isSessionExpiredError,
    performSharedTokenRefresh,
    resolveStoreIdForRequest,
} from "../utils/authSession.js";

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
        } else {
            if (apiClient.defaults?.headers?.common?.Authorization) {
                delete apiClient.defaults.headers.common.Authorization;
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

                if (apiClient.defaults?.headers?.common?.Authorization) {
                    delete apiClient.defaults.headers.common.Authorization;
                }
                if (originalRequest.headers?.set) {
                    originalRequest.headers.set("Authorization", `Bearer ${tokenData.access_token}`);
                } else {
                    originalRequest.headers = originalRequest.headers || {};
                    originalRequest.headers.Authorization = `Bearer ${tokenData.access_token}`;
                }

                return apiClient(originalRequest);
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

export default apiClient;

