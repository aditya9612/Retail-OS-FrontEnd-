import apiClient from './api';

const cleanParams = (obj = {}) => {
    const out = {};
    Object.entries(obj).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== '' && val !== 'all') {
            out[key] = val;
        }
    });
    return out;
};

/**
 * GET /api/v1/reviews
 */
export const getReviews = async (params = {}) => {
    const res = await apiClient.get('/reviews', { params: cleanParams(params) });
    return res.data;
};

/**
 * GET /api/v1/reviews/store/{store_id}
 */
export const getStoreReviews = async (storeId, params = {}) => {
    const res = await apiClient.get(`/reviews/store/${encodeURIComponent(storeId)}`, {
        params: cleanParams(params),
    });
    return res.data;
};

/**
 * GET /api/v1/reviews/store/{store_id}/summary
 */
export const getStoreReviewSummary = async (storeId) => {
    const res = await apiClient.get(`/reviews/store/${encodeURIComponent(storeId)}/summary`);
    return res.data;
};

/**
 * GET /api/v1/reviews/{review_id}
 */
export const getReviewById = async (reviewId) => {
    const res = await apiClient.get(`/reviews/${encodeURIComponent(reviewId)}`);
    return res.data;
};

/**
 * PATCH /api/v1/reviews/{review_id}/status
 */
export const updateReviewStatus = async (reviewId, status) => {
    const res = await apiClient.patch(`/reviews/${encodeURIComponent(reviewId)}/status`, { status });
    return res.data;
};

/**
 * POST /api/v1/reviews/{review_id}/reply
 */
export const replyToReview = async (reviewId, merchant_reply) => {
    const res = await apiClient.post(`/reviews/${encodeURIComponent(reviewId)}/reply`, {
        merchant_reply: String(merchant_reply || '').trim(),
    });
    return res.data;
};

/**
 * DELETE /api/v1/reviews/{review_id}
 */
export const deleteReview = async (reviewId) => {
    const res = await apiClient.delete(`/reviews/${encodeURIComponent(reviewId)}`);
    return res.data;
};

export default {
    getReviews,
    getStoreReviews,
    getStoreReviewSummary,
    getReviewById,
    updateReviewStatus,
    replyToReview,
    deleteReview,
};
