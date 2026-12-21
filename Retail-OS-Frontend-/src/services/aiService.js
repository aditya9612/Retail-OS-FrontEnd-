import apiClient from "../api/axios";

/**
 * Normalizes endpoint URL to avoid duplicate /api/v1 prefix when baseURL already contains it.
 */
const resolveUrl = (endpoint) => {
    const baseURL = apiClient.defaults?.baseURL || "";
    if (baseURL.endsWith("/api/v1") && endpoint.startsWith("/api/v1")) {
        return endpoint.replace("/api/v1", "");
    }
    return endpoint;
};

const cleanParams = (obj) => {
    const params = {};
    Object.entries(obj).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== "") {
            params[k] = v;
        }
    });
    return params;
};

/**
 * Fetch AI Reorder Prediction (predicted stockouts).
 * Endpoint: GET /api/v1/ai/reorder-prediction
 */
export const getReorderPrediction = async ({ store_id, limit } = {}) => {
    const params = cleanParams({
        store_id: store_id ? Number(store_id) : undefined,
        limit: limit ? Number(limit) : undefined,
    });
    const res = await apiClient.get(resolveUrl("/api/v1/ai/reorder-prediction"), { params });
    return res?.data?.data ?? res?.data;
};

/**
 * Fetch AI Best Sellers.
 * Endpoint: GET /api/v1/ai/best-sellers
 */
export const getBestSellers = async ({ store_id, limit } = {}) => {
    const params = cleanParams({
        store_id: store_id ? Number(store_id) : undefined,
        limit: limit ? Number(limit) : undefined,
    });
    const res = await apiClient.get(resolveUrl("/api/v1/ai/best-sellers"), { params });
    return res?.data?.data ?? res?.data;
};

/**
 * Fetch AI Slow Moving & Dead Stock Detection.
 * Endpoint: GET /api/v1/ai/slow-moving-stock
 */
export const getSlowMovingStock = async ({ store_id, limit } = {}) => {
    const params = cleanParams({
        store_id: store_id ? Number(store_id) : undefined,
        limit: limit ? Number(limit) : undefined,
    });
    const res = await apiClient.get(resolveUrl("/api/v1/ai/slow-moving-stock"), { params });
    return res?.data?.data ?? res?.data;
};

/**
 * Fetch AI Customer Churn Risk Analysis.
 * Endpoint: GET /api/v1/ai/customer-churn-risk
 */
export const getCustomerChurnRisk = async ({ store_id, limit } = {}) => {
    const params = cleanParams({
        store_id: store_id ? Number(store_id) : undefined,
        limit: limit ? Number(limit) : undefined,
    });
    const res = await apiClient.get(resolveUrl("/api/v1/ai/customer-churn-risk"), { params });
    return res?.data?.data ?? res?.data;
};
