import apiClient from './api.js';

const inFlightOrderGets = new Map();

export const getOrders = async (params = {}) => {
    const cleanParams = {};
    if (params && typeof params === 'object') {
        Object.entries(params).forEach(([k, v]) => {
            if (v !== undefined && v !== null && v !== '') cleanParams[k] = v;
        });
    }
    const key = JSON.stringify(cleanParams);
    if (inFlightOrderGets.has(key)) {
        return inFlightOrderGets.get(key);
    }
    const promise = apiClient
        .get('/orders', { params: cleanParams })
        .then((response) => response.data)
        .finally(() => {
            inFlightOrderGets.delete(key);
        });
    inFlightOrderGets.set(key, promise);
    return promise;
};

export const getOrderStats = async (params = {}) => {
    const pageSize = Math.min(100, Math.max(1, Number(params.page_size) || 100));
    const allOrders = [];
    for (let page = 1; page <= 1000; page += 1) {
        const rows = await getOrders({ ...params, page, page_size: pageSize });
        const list = Array.isArray(rows) ? rows : (rows?.items || rows?.data || rows?.orders || []);
        allOrders.push(...list);
        if (list.length < pageSize) break;
        if (page === 1000) throw new Error('Order statistics exceeded the supported pagination limit.');
    }
    const counts = { total: allOrders.length, pending: 0, confirmed: 0, processing: 0, shipped: 0, delivered: 0, cancelled: 0, returned: 0 };
    allOrders.forEach(order => {
        const status = String(order?.status || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
        if (Object.prototype.hasOwnProperty.call(counts, status)) counts[status] += 1;
        else if (['fulfilled', 'completed', 'in_store'].includes(status)) counts.delivered += 1;
        else counts.pending += 1;
    });
    return counts;
};

export const createOrder = async (orderData) => {
    const response = await apiClient.post('/orders', orderData);
    return response.data;
};

export const getOrderById = async (orderId) => {
    try {
        const response = await apiClient.get(`/orders/${orderId}`);
        return response.data;
    } catch (error) {
        throw error;
    }
};

export const updateOrder = async (orderId, orderData) => {
    const response = await apiClient.patch(`/orders/${orderId}`, orderData);
    return response.data;
};

export const confirmOrder = async (orderId) => {
    try {
        const response = await apiClient.post(`/orders/${orderId}/confirm`);
        return response.data;
    } catch (error) {
        throw error;
    }
};

export const cancelOrder = async (orderId) => {
    try {
        const response = await apiClient.post(`/orders/${orderId}/cancel`);
        return response.data;
    } catch (error) {
        throw error;
    }
};

export const updateOrderStatus = async (orderId, status, remarks = '') => {
    try {
        const response = await apiClient.patch(`/orders/${orderId}/status`, { status, remarks });
        return response.data;
    } catch (error) {
        throw error;
    }
};

export { returnOrder } from './billingService';

export const getOrderTracking = async (orderId) => {
    try {
        const response = await apiClient.get(`/orders/${orderId}/tracking`);
        return response.data;
    } catch (error) {
        throw error;
    }
};

/**
 * Export Order POS Thermal Receipt Slip (80mm ESC/POS)
 * GET /api/v1/orders/{order_id}/thermal
 * @param {number|string} orderId
 * @param {Object} [options]
 * @param {'preview'|'view'|'download'|'pdf'|'html'|'json'|'text'} [options.mode='preview']
 */
export const getOrderThermal = async (...args) => {
    throw new Error('Order thermal documents are not available in the current Swagger; use the documented invoice PDF endpoint.');
};

/**
 * Get Order Receipt (Structured JSON or 80mm Thermal)
 * GET /api/v1/orders/{order_id}/receipt
 * @param {number|string} orderId
 * @param {Object} [params]
 * @param {'preview'|'view'|'download'|'pdf'|'html'|'json'|'text'} [params.mode]
 */
export const getOrderReceipt = async (...args) => {
    throw new Error('Order receipt documents are not available in the current Swagger; use the documented invoice PDF endpoint.');
};



