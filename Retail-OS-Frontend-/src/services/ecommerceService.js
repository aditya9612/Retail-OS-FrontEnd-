import apiClient from './api';

/**
 * E-Commerce Dashboard Service
 * Connects to /api/v1/ecommerce/dashboard
 */
export const getEcommerceDashboard = async (
    {
        period = 'this_year',
        store_id = null,
        recent_orders_limit = 10,
        top_products_limit = 10,
    } = {},
    config = {}
) => {
    const params = {
        period,
        recent_orders_limit,
        top_products_limit,
    };

    const parsedStoreId = parseInt(store_id, 10);
    if (!Number.isNaN(parsedStoreId) && parsedStoreId > 0) {
        params.store_id = parsedStoreId;
    }

    const response = await apiClient.get('/ecommerce/dashboard', {
        ...config,
        params,
    });
    return response?.data?.data ?? response?.data;
};

export default {
    getEcommerceDashboard,
};
