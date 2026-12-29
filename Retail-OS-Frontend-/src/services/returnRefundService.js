import apiClient, { extractApiError } from './api.js';
import { getOrders } from './orderService.js';

const inFlightReturnGets = new Map();

/**
 * Extract meaningful error message from backend error responses
 */
export const handleApiError = async (error) => {
    let message = null;

    if (error?.response?.data instanceof Blob) {
        try {
            const text = await error.response.data.text();
            const json = JSON.parse(text);
            message = extractApiError({ response: { data: json } }, null);
        } catch (_) {
            // Not JSON blob, ignore
        }
    }

    if (!message) {
        message = extractApiError(error, 'An unexpected error occurred with the Return & Refund API.');
    }

    throw new Error(message);
};

/* ==========================================================================
   1. ORDER RETURNS APIS (/api/v1/order-returns)
   Strictly aligned with OpenAPI specifications
   ========================================================================== */

/**
 * List Returns
 * @param {Object} [params]
 * @param {string} [params.search] - Search by return number, order ID, or customer
 * @param {string} [params.status] - requested | approved | completed | rejected
 * @param {number} [params.store_id] - Filter by store ID
 * @param {number} [params.customer_id] - Filter by customer ID
 * @param {number} [params.order_id] - Filter by order ID
 * @param {number} [params.skip=0]
 * @param {number} [params.limit=50]
 * @returns {Promise<Array>} List of OrderReturnResponse
 */
export const getOrderReturns = async (params = {}) => {
    try {
        const pageSize = Math.min(100, Math.max(1, Number(params.page_size || params.limit) || 100));
        const allOrders = [];
        for (let page = 1; page <= 1000; page += 1) {
            const response = await getOrders({ ...(params.store_id ? { store_id: Number(params.store_id) } : {}), page, page_size: pageSize });
            const rows = Array.isArray(response) ? response : (response?.items || response?.data || response?.orders || []);
            allOrders.push(...rows);
            if (rows.length < pageSize) break;
            if (page === 1000) throw new Error('Return list exceeded the supported order pagination limit.');
        }
        const filtered = allOrders.filter(order => String(order?.status || '').trim().toLowerCase().replace(/[\s-]+/g, '_') === 'returned');
        if (import.meta.env.DEV) {
            const statuses = Array.from(new Set(allOrders.map(o => o?.status).filter(Boolean)));
            console.info('[ReturnManagement][DEV] getOrderReturns:', {
                totalOrders: allOrders.length,
                statuses,
                returnedCount: filtered.length,
                storeId: params.store_id ?? localStorage.getItem('selected_store_id') ?? sessionStorage.getItem('selectedStoreId') ?? null,
            });
        }
        return filtered;
    } catch (e) {
        return await handleApiError(e);
    }
};

/**
 * Order Returns Dashboard Stats & Metrics
 * @param {Object} [params]
 * @param {number} [params.store_id]
 * @returns {Promise<Object>} { total_returns, requested_count, approved_count, completed_count, rejected_count, total_refund_amount }
 */
export const getOrderReturnStats = async (params = {}) => {
    try {
        const returned = await getOrderReturns(params);
        return { total_returns: returned.length, requested_count: 0, approved_count: 0, completed_count: 0, rejected_count: 0 };
    } catch (e) {
        return await handleApiError(e);
    }
};

/**
 * Get Return Details by ID
 * @param {number|string} returnId
 * @returns {Promise<Object>} OrderReturnResponse
 */
export const getOrderReturnById = async (returnId) => {
    try {
        if (!returnId) throw new Error('Return ID is required');
        const orderId = Number(String(returnId).replace(/^RET-0*/i, ''));
        if (!orderId) throw new Error('A valid order ID is required to load return details.');
        const response = await apiClient.get(`/orders/${encodeURIComponent(orderId)}`);
        return response.data;
    } catch (e) {
        return await handleApiError(e);
    }
};

/**
 * Create Order Return
 * @param {Object} payload
 * @param {number} payload.order_id
 * @param {number} payload.customer_id
 * @param {string} payload.reason
 * @param {string} [payload.remarks]
 * @param {'refund'|'exchange'} [payload.return_type='refund']
 * @param {Array<{ order_item_id: number, quantity: number, reason?: string, condition?: string }>} [payload.items]
 * @returns {Promise<Object>} OrderReturnResponse
 */
export const createOrderReturn = async (payload) => {
    try {
        if (!payload.order_id) throw new Error('Order ID is required.');
        const reason = String(payload.reason || '').trim();
        const remarks = String(payload.remarks || '').trim();
        const combinedRemarks = [reason, remarks].filter(Boolean).join(': ');
        if (combinedRemarks.length < 5 || combinedRemarks.length > 500) throw new Error('Return remarks must be between 5 and 500 characters.');
        const response = await apiClient.post(`/orders/${Number(payload.order_id)}/return`, { remarks: combinedRemarks });
        return response.data;
    } catch (e) {
        return await handleApiError(e);
    }
};

/**
 * Update Return Status
 * @param {number|string} returnId
 * @param {string} status - requested | approved | completed | rejected
 * @param {string} [remarks]
 */
export const updateOrderReturnStatus = async (returnId, status, remarks = '') => {
    try {
        if (!returnId) throw new Error('Return ID is required');
        if (String(status).toLowerCase() !== 'returned') throw new Error('The documented API supports marking an order returned, but does not expose a return approval workflow.');
        const orderId = Number(String(returnId).replace(/^RET-0*/i, ''));
        if (!orderId) throw new Error('A valid order ID is required to update the return.');
        const response = await apiClient.patch(`/orders/${orderId}/status`, { status: 'returned', remarks: String(remarks || '').trim() || null });
        return response.data;
    } catch (e) {
        return await handleApiError(e);
    }
};

/**
 * Approve Return
 * @param {number|string} returnId
 */
export const approveOrderReturn = async (returnId) => {
    throw new Error(`Return approval is not available in Swagger (return ${returnId || 'unknown'}).`);
};

/**
 * Reject Return
 * @param {number|string} returnId
 * @param {string} rejectionReason
 */
export const rejectOrderReturn = async (returnId, rejectionReason = 'Return policy terms not met') => {
    throw new Error(`Return rejection is not available in Swagger (return ${returnId || 'unknown'}). Reason: ${String(rejectionReason || '').trim()}`);
};

/**
 * Complete Return & Restock Inventory
 * @param {number|string} returnId
 */
export const completeOrderReturn = async (returnId) => {
    throw new Error(`Return completion is not available in Swagger (return ${returnId || 'unknown'}).`);
};

/**
 * Printable RMA / Return Slip
 * @param {number|string} returnId
 * @param {'preview'|'view'|'download'|'json'} [mode='view']
 */
export const getOrderReturnSlip = async (returnId, mode = 'view') => {
    throw new Error(`Return slip endpoint is not available in Swagger for return ${returnId || 'unknown'} (${mode}).`);
};

/* ==========================================================================
   2. REFUNDS MODULE APIS (/api/v1/refunds)
   Strictly aligned with OpenAPI specifications
   ========================================================================== */

/**
 * List Financial Refunds
 * @param {Object} [params]
 * @param {number} [params.invoice_id]
 * @param {number} [params.store_id]
 * @param {string} [params.status]
 * @param {number} [params.page=1]
 * @param {number} [params.page_size=50]
 * @param {string} [params.date_from]
 * @param {string} [params.date_to]
 */
export const getRefunds = async (params = {}) => {
    try {
        const cleanParams = {};
        if (params.invoice_id) cleanParams.invoice_id = Number(params.invoice_id);

        const response = await apiClient.get('/refunds', { params: cleanParams });
        return Array.isArray(response.data) ? response.data : (response.data?.data || response.data?.items || []);
    } catch (e) {
        return await handleApiError(e);
    }
};

/**
 * List Pending Refunds (Manager Approval Queue)
 * @param {Object} [params]
 * @param {number} [params.store_id]
 */
export const getPendingRefunds = async (params = {}) => {
    try {
        const refunds = await getRefunds(params);
        return refunds.filter(refund => ['pending', 'requested', 'awaiting_approval'].includes(String(refund?.status || '').toLowerCase()));
    } catch (e) {
        return await handleApiError(e);
    }
};

/**
 * Get Refund Details
 * @param {number|string} refundId
 */
export const getRefundById = async (refundId) => {
    try {
        if (!refundId) throw new Error('Refund ID is required');
        const response = await apiClient.get(`/refunds/${encodeURIComponent(refundId)}`);
        return response.data;
    } catch (e) {
        return await handleApiError(e);
    }
};

/**
 * Create Refund against Invoice
 * @param {Object} payload
 * @param {number} payload.invoice_id
 * @param {number|string} payload.refund_amount
 * @param {'cash'|'upi'|'store_credit'} payload.refund_method
 * @param {string} [payload.reason]
 */
export const createRefund = async (payload) => {
    try {
        const invoiceId = Number(payload.invoice_id);
        const refundAmount = Number(payload.refund_amount);

        if (!invoiceId || invoiceId <= 0) throw new Error('A valid Invoice ID is required.');
        if (isNaN(refundAmount) || refundAmount <= 0) throw new Error('Refund amount must be greater than 0.');
        if (!payload.refund_method) throw new Error('Refund method is required (cash, upi, or store_credit).');

        const body = {
            invoice_id: invoiceId,
            refund_amount: refundAmount,
            refund_method: payload.refund_method,
        };
        if (payload.reason) body.reason = String(payload.reason).trim();

        const response = await apiClient.post('/refunds', body);
        return response.data;
    } catch (e) {
        return await handleApiError(e);
    }
};

/**
 * Approve Refund (Manager Action)
 * @param {number|string} refundId
 */
export const approveRefund = async (refundId) => {
    try {
        if (!refundId) throw new Error('Refund ID is required');
        const response = await apiClient.post(`/refunds/${encodeURIComponent(refundId)}/approve`);
        return response.data;
    } catch (e) {
        return await handleApiError(e);
    }
};

/**
 * Reject Refund
 * @param {number|string} refundId
 * @param {string} [reason]
 */
export const rejectRefund = async (refundId, reason = 'Refund rejected') => {
    try {
        if (!refundId) throw new Error('Refund ID is required');
        const response = await apiClient.post(`/refunds/${encodeURIComponent(refundId)}/reject`);
        return response.data;
    } catch (e) {
        return await handleApiError(e);
    }
};

/**
 * Download or Preview Refund Receipt / Credit Note PDF
 * @param {number|string} refundId
 * @param {'download'|'preview'|'view'} [mode='download']
 */
export const getRefundReceiptPdf = async (refundId, mode = 'download') => {
    throw new Error(`Refund receipt documents are not available in Swagger for refund ${refundId || 'unknown'} (${mode}).`);
};

/* ==========================================================================
   3. BILLING INSTANT COUNTER RETURN (/api/v1/billing/returns)
   ========================================================================== */

/**
 * Process Item Return during POS billing
 * @param {Object} payload
 * @param {number} payload.invoice_id
 * @param {number} payload.product_id
 * @param {number} payload.return_quantity
 * @param {string} [payload.reason]
 * @param {string} [payload.condition]
 * @param {boolean} [payload.issue_credit_note=true]
 * @param {string} [payload.refund_method='store_credit']
 */
export const processBillingReturn = async (payload) => {
    try {
        const response = await apiClient.post('/billing/returns', payload);
        return response.data;
    } catch (e) {
        return await handleApiError(e);
    }
};

/**
 * Create Exchange Order for Returned Items
 * @param {number|string} returnId
 * @param {Object} payload
 * @param {Array<{ product_id: number, quantity: number, unit_price?: number }>} payload.exchange_items
 * @param {string} [payload.notes]
 */
export const createExchangeOrder = async (returnId, payload = {}) => {
    throw new Error(`Exchange creation is not available in Swagger for return ${returnId || 'unknown'}.`);
};

/**
 * Update general return details (reason or remarks)
 * @param {number|string} returnId
 * @param {Object} payload
 * @param {string} [payload.reason]
 * @param {string} [payload.remarks]
 */
export const updateOrderReturn = async (returnId, payload = {}) => {
    throw new Error(`Return edits are not available in Swagger for return ${returnId || 'unknown'}.`);
};

/**
 * Get Refund Receipt Voucher (Thermal Slip / 80mm ESC/POS)
 * @param {number|string} refundId
 * @param {Object} [options]
 * @param {'preview'|'download'|'raw'} [options.mode='preview']
 */
export const getRefundThermalSlip = async (refundId, { mode = 'preview' } = {}) => {
    throw new Error(`Refund thermal slips are not available in Swagger for refund ${refundId || 'unknown'} (${mode}).`);
};

export default {
    getOrderReturns,
    getOrderReturnStats,
    getOrderReturnById,
    createOrderReturn,
    updateOrderReturn,
    updateOrderReturnStatus,
    approveOrderReturn,
    rejectOrderReturn,
    completeOrderReturn,
    createExchangeOrder,
    getOrderReturnSlip,
    getRefunds,
    getPendingRefunds,
    getRefundById,
    createRefund,
    approveRefund,
    rejectRefund,
    getRefundReceiptPdf,
    getRefundThermalSlip,
    processBillingReturn,
};
