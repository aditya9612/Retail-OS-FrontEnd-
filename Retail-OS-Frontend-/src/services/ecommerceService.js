import apiClient from './api';

/**
 * E-Commerce Dashboard Service
 * Uses the documented dashboard summary endpoint. The available Swagger does not expose an E-Commerce-specific dashboard endpoint.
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
    void period;
    void recent_orders_limit;
    void top_products_limit;
    void store_id;
    const response = await apiClient.get('/dashboard', config);
    return response?.data?.data ?? response?.data;
};

export default {
    getEcommerceDashboard,
};
