import apiClient from './api.js';

/**
 * Extract meaningful error message from backend error responses
 */
export const handleApiError = (error) => {
    let message = null;
    const data = error?.response?.data;
    if (data) {
        if (typeof data.message === 'string' && data.message) {
            message = data.message;
        } else if (typeof data.detail === 'string' && data.detail) {
            message = data.detail;
        } else if (Array.isArray(data.detail) && data.detail.length > 0) {
            message = data.detail.map(d => d.msg || `${d.loc?.join('.')}: ${d.type}`).join('; ');
        } else if (Array.isArray(data.errors) && data.errors.length > 0) {
            message = data.errors.map(e => e.message || e.msg).join('; ');
        } else if (data.detail && typeof data.detail === 'object') {
            message = data.detail.message || JSON.stringify(data.detail);
        }
    }

    if (!message) {
        message = error?.message || 'An unexpected error occurred with the Payments API.';
    }

    throw new Error(message);
};

/* ==========================================================================
   PAYMENTS MODULE APIS (/api/v1/payments)
   Strictly aligned with all 21 OpenAPI endpoints:
   1.  POST   /api/v1/payments                                Create Payment
   2.  GET    /api/v1/payments                                List Payments
   3.  GET    /api/v1/payments/history                        Payment History
   4.  GET    /api/v1/payments/qr/{order_id}                  Generate Payment UPI QR Code
   5.  POST   /api/v1/payments/webhook                        Process Webhook
   6.  POST   /api/v1/payments/webhooks                       Create Webhook Log
   7.  GET    /api/v1/payments/webhooks                       List Webhook Logs
   8.  GET    /api/v1/payments/webhooks/{log_id}              Get Webhook Log
   9.  GET    /api/v1/payments/payment-gateways               List Payment Gateways
   10. POST   /api/v1/payments/payment-gateways               Create Payment Gateway
   11. GET    /api/v1/payments/payment-gateways/{gateway_id}  Get Payment Gateway
   12. PUT    /api/v1/payments/payment-gateways/{gateway_id}  Update Payment Gateway
   13. DELETE /api/v1/payments/payment-gateways/{gateway_id}  Delete Payment Gateway
   14. POST   /api/v1/payments/payment-splits                 Create Payment Split
   15. GET    /api/v1/payments/payment-splits                 List Payment Splits
   16. GET    /api/v1/payments/payment-splits/{split_id}      Get Payment Split
   17. POST   /api/v1/payments/settlements                    Create Settlement
   18. GET    /api/v1/payments/settlements                    List Settlements
   19. GET    /api/v1/payments/settlements/{settlement_id}    Get Settlement
   20. GET    /api/v1/payments/{payment_id}                   Get Payment
   21. POST   /api/v1/payments/{payment_id}/verify            Verify Payment
   ========================================================================== */

/**
 * 1. POST /api/v1/payments - Create Payment
 * @param {Object} payload
 * @param {number} payload.order_id - Order ID (> 0)
 * @param {'cash'|'upi'|'card'|'wallet'|'qr'} payload.payment_method - Payment method
 * @param {number|string} payload.amount - Payment amount (>= 1)
 * @param {string} [payload.transaction_id] - Optional reference ID (max 100)
 * @returns {Promise<Object>} PaymentResponse
 */
export const createPayment = async (payload) => {
    const orderId = parseInt(payload.order_id, 10);
    if (!orderId || orderId <= 0) {
        throw new Error('Order ID must be a positive integer.');
    }
    const rawMethod = String(payload.payment_method || 'cash').toLowerCase();
    const validMethods = ['cash', 'upi', 'card', 'wallet', 'qr'];
    const payment_method = validMethods.includes(rawMethod) ? rawMethod : 'cash';

    const cleanPayload = {
        order_id: orderId,
        payment_method,
        amount: parseFloat(payload.amount) || 0,
    };
    if (payload.transaction_id && String(payload.transaction_id).trim()) {
        cleanPayload.transaction_id = String(payload.transaction_id).trim();
    }

    try {
        const res = await apiClient.post('/payments', cleanPayload);
        return res.data;
    } catch (err) {
        handleApiError(err);
    }
};

// Alias for backwards compatibility
export const recordPayment = createPayment;

/**
 * 2. GET /api/v1/payments - List Payments
 * @param {Object} [params]
 * @param {number} [params.order_id] - Filter by order ID
 * @param {'cash'|'upi'|'card'|'wallet'|'qr'} [params.payment_method] - Filter by payment method
 * @param {'pending'|'completed'|'success'|'failed'|'cancelled'|'refunded'} [params.status] - Filter by status
 * @param {number} [params.store_id] - Filter by store ID
 * @returns {Promise<Object>} ListWithCountsResponse_PaymentResponse_PaymentCounts_
 */
export const getPayments = async (params = {}) => {
    try {
        const cleanParams = {};
        if (params.order_id && Number(params.order_id) > 0) cleanParams.order_id = Number(params.order_id);
        if (params.payment_method) cleanParams.payment_method = params.payment_method.toLowerCase();
        if (params.status) cleanParams.status = params.status.toLowerCase();
        if (params.store_id && Number(params.store_id) > 0) cleanParams.store_id = Number(params.store_id);
        if (params.page && Number(params.page) > 0) cleanParams.page = Number(params.page);
        if (params.page_size && Number(params.page_size) > 0) cleanParams.page_size = Number(params.page_size);

        const res = await apiClient.get('/payments', { params: cleanParams });
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 3. GET /api/v1/payments/history - Payment History
 * @param {Object} [params]
 * @param {'pending'|'completed'|'success'|'failed'|'cancelled'|'refunded'} [params.status]
 * @param {'cash'|'upi'|'card'|'wallet'|'qr'} [params.payment_method]
 * @param {number} [params.store_id]
 * @returns {Promise<Object>} ListWithCountsResponse_PaymentResponse_PaymentCounts_
 */
export const getPaymentHistory = async (params = {}) => {
    try {
        const cleanParams = {};
        if (params.status) cleanParams.status = params.status.toLowerCase();
        if (params.payment_method) cleanParams.payment_method = params.payment_method.toLowerCase();
        if (params.store_id && Number(params.store_id) > 0) cleanParams.store_id = Number(params.store_id);

        const res = await apiClient.get('/payments/history', { params: cleanParams });
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 4. GET /api/v1/payments/qr/{order_id} - Generate Payment UPI QR Code
 * @param {number|string} orderId
 * @param {Object} [options]
 * @param {string} [options.upi_id] - Payee VPA / UPI ID
 * @param {number} [options.amount] - Custom amount
 * @param {'preview'|'download'|'json'} [options.mode='json'] - Delivery mode
 * @returns {Promise<Object>}
 */
export const getQrPayload = async (orderId, options = {}) => {
    const cleanOrderId = parseInt(orderId, 10);
    if (!cleanOrderId || cleanOrderId <= 0) {
        throw new Error('Order ID must be a positive integer.');
    }
    const params = {
        mode: options.mode || 'json',
    };
    if (options.amount != null && !isNaN(options.amount) && options.amount > 0) {
        params.amount = Number(options.amount);
    }
    if (options.upi_id && String(options.upi_id).trim()) {
        params.upi_id = String(options.upi_id).trim();
    }

    try {
        const res = await apiClient.get(`/payments/qr/${cleanOrderId}`, { params });
        const data = res.data;
        if (!data) {
            throw new Error('Empty QR code response from server.');
        }
        return {
            order_id: data.order_id ?? cleanOrderId,
            upi_id: data.upi_id || options.upi_id || null,
            amount: data.amount != null ? Number(data.amount) : (options.amount != null ? Number(options.amount) : null),
            qr_payload: data.qr_payload || data.qr_string || null,
            qr_code_base64: data.qr_code_base64 || null,
        };
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 4b. GET /api/v1/payments/qr/{order_id}?mode=preview - Fetch QR as an authenticated PNG blob.
 * The preview endpoint returns image/png directly and requires the Bearer token, so it must be
 * fetched through the apiClient (a plain <img src> cannot send auth headers).
 * @param {number|string} orderId
 * @param {Object} [options]
 * @param {string} [options.upi_id]
 * @param {number} [options.amount]
 * @returns {Promise<Blob>} PNG blob of the QR code
 */
export const getQrPreviewBlob = async (orderId, options = {}) => {
    const cleanOrderId = parseInt(orderId, 10);
    if (!cleanOrderId || cleanOrderId <= 0) {
        throw new Error('Order ID must be a positive integer.');
    }
    const params = { mode: 'preview' };
    if (options.amount != null && !isNaN(options.amount) && options.amount > 0) {
        params.amount = Number(options.amount);
    }
    if (options.upi_id && String(options.upi_id).trim()) {
        params.upi_id = String(options.upi_id).trim();
    }
    const res = await apiClient.get(`/payments/qr/${cleanOrderId}`, { params, responseType: 'blob' });
    return res.data;
};

/**
 * 5. POST /api/v1/payments/webhook - Process Webhook
 * @param {Object} payload - PaymentWebhookRequest
 * @param {string} payload.event_type
 * @param {string} payload.transaction_id
 * @param {Object} payload.payload
 * @param {'received'|'processed'|'failed'} payload.status
 * @returns {Promise<Object>}
 */
export const processWebhook = async (payload) => {
    try {
        const res = await apiClient.post('/payments/webhook', payload);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 6. POST /api/v1/payments/webhooks - Create Webhook Log
 * @param {Object} payload - PaymentWebhookLogCreate
 * @param {string} payload.event_type
 * @param {string} payload.transaction_id
 * @param {string} payload.payload
 * @param {'received'|'processed'|'failed'} [payload.status='received']
 * @returns {Promise<Object>} PaymentWebhookLogResponse
 */
export const createWebhookLog = async (payload) => {
    const cleanPayload = {
        event_type: String(payload.event_type || '').trim(),
        transaction_id: String(payload.transaction_id || '').trim(),
        payload: typeof payload.payload === 'string' ? payload.payload : JSON.stringify(payload.payload || {}),
        status: payload.status || 'received',
    };
    try {
        const res = await apiClient.post('/payments/webhooks', cleanPayload);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 7. GET /api/v1/payments/webhooks - List Webhook Logs
 * @param {Object} [params]
 * @param {string} [params.status]
 * @param {string} [params.event_type]
 * @param {string} [params.transaction_id]
 * @param {number} [params.page=1]
 * @param {number} [params.page_size=50]
 * @returns {Promise<Array>} Array of PaymentWebhookLogResponse
 */
export const getWebhookLogs = async (params = {}) => {
    try {
        const cleanParams = {};
        if (params.status) cleanParams.status = params.status;
        if (params.event_type) cleanParams.event_type = params.event_type;
        if (params.transaction_id) cleanParams.transaction_id = params.transaction_id;
        if (params.store_id && Number(params.store_id) > 0) cleanParams.store_id = Number(params.store_id);
        if (params.page) cleanParams.page = Number(params.page);
        if (params.page_size) cleanParams.page_size = Number(params.page_size);

        const res = await apiClient.get('/payments/webhooks', { params: cleanParams });
        return Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.items) ? res.data.items : []);
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 8. GET /api/v1/payments/webhooks/{log_id} - Get Webhook Log by ID
 * @param {number|string} logId
 * @returns {Promise<Object>} PaymentWebhookLogResponse
 */
export const getWebhookLogById = async (logId) => {
    try {
        const res = await apiClient.get(`/payments/webhooks/${logId}`);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 9. GET /api/v1/payments/payment-gateways - List Payment Gateways
 * @returns {Promise<Array>} Array of PaymentGatewayResponse
 */
export const getPaymentGateways = async (params = {}) => {
    try {
        const cleanParams = {};
        if (params?.store_id && Number(params.store_id) > 0) {
            cleanParams.store_id = Number(params.store_id);
        }
        const res = await apiClient.get('/payments/payment-gateways', {
            params: Object.keys(cleanParams).length > 0 ? cleanParams : undefined,
        });
        return Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.items) ? res.data.items : []);
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 10. POST /api/v1/payments/payment-gateways - Create Payment Gateway
 * @param {Object} payload - PaymentGatewayCreate
 * @param {string} payload.gateway_name
 * @param {string} payload.merchant_id
 * @param {string} payload.api_key
 * @param {string} payload.secret_key
 * @param {string} [payload.webhook_secret]
 * @param {'TEST'|'LIVE'} [payload.environment='TEST']
 * @param {'ACTIVE'|'INACTIVE'} [payload.status='ACTIVE']
 * @returns {Promise<Object>} PaymentGatewayResponse
 */
export const createPaymentGateway = async (payload) => {
    const cleanPayload = {
        gateway_name: String(payload.gateway_name || '').trim(),
        merchant_id: String(payload.merchant_id || '').trim(),
        api_key: String(payload.api_key || '').trim(),
        secret_key: String(payload.secret_key || '').trim(),
        environment: payload.environment === 'LIVE' ? 'LIVE' : 'TEST',
        status: payload.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    };
    if (payload.webhook_secret && String(payload.webhook_secret).trim()) {
        cleanPayload.webhook_secret = String(payload.webhook_secret).trim();
    }

    try {
        const res = await apiClient.post('/payments/payment-gateways', cleanPayload);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 11. GET /api/v1/payments/payment-gateways/{gateway_id} - Get Payment Gateway by ID
 * @param {number|string} gatewayId
 * @returns {Promise<Object>} PaymentGatewayResponse
 */
export const getPaymentGatewayById = async (gatewayId) => {
    try {
        const res = await apiClient.get(`/payments/payment-gateways/${gatewayId}`);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 12. PUT /api/v1/payments/payment-gateways/{gateway_id} - Update Payment Gateway
 * @param {number|string} gatewayId
 * @param {Object} payload - PaymentGatewayUpdate
 * @returns {Promise<Object>} PaymentGatewayResponse
 */
export const updatePaymentGateway = async (gatewayId, payload) => {
    try {
        const res = await apiClient.put(`/payments/payment-gateways/${gatewayId}`, payload);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 13. DELETE /api/v1/payments/payment-gateways/{gateway_id} - Delete Payment Gateway
 * @param {number|string} gatewayId
 * @returns {Promise<Object>} PaymentGatewayResponse
 */
export const deletePaymentGateway = async (gatewayId) => {
    try {
        const res = await apiClient.delete(`/payments/payment-gateways/${gatewayId}`);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 14. POST /api/v1/payments/payment-splits - Create Payment Split
 * @param {Object} payload - PaymentSplitCreate
 * @param {number} payload.transaction_id - Transaction ID (> 0)
 * @param {'cash'|'upi'|'card'|'wallet'|'qr'} payload.payment_method
 * @param {number|string} payload.amount
 * @returns {Promise<Object>} PaymentSplitResponse
 */
export const createPaymentSplit = async (payload) => {
    const transactionId = parseInt(payload.transaction_id, 10);
    if (!transactionId || transactionId <= 0) {
        throw new Error('Transaction ID must be a positive integer.');
    }
    const cleanPayload = {
        transaction_id: transactionId,
        payment_method: payload.payment_method ? String(payload.payment_method).toLowerCase() : 'cash',
        amount: parseFloat(payload.amount) || 0,
    };
    try {
        const res = await apiClient.post('/payments/payment-splits', cleanPayload);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 15. GET /api/v1/payments/payment-splits - List Payment Splits
 * @param {number} [transactionId] - Optional transaction ID filter
 * @returns {Promise<Array>} Array of PaymentSplitResponse
 */
export const getPaymentSplits = async (transactionId = null, extraParams = {}) => {
    try {
        const params = {};
        if (transactionId && Number(transactionId) > 0) params.transaction_id = Number(transactionId);
        if (extraParams?.store_id && Number(extraParams.store_id) > 0) params.store_id = Number(extraParams.store_id);
        const res = await apiClient.get('/payments/payment-splits', { params });
        return Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.items) ? res.data.items : []);
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 16. GET /api/v1/payments/payment-splits/{split_id} - Get Payment Split by ID
 * @param {number|string} splitId
 * @returns {Promise<Object>} PaymentSplitResponse
 */
export const getPaymentSplitById = async (splitId) => {
    try {
        const res = await apiClient.get(`/payments/payment-splits/${splitId}`);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 17. POST /api/v1/payments/settlements - Create Settlement
 * @param {Object} payload - SettlementCreate
 * @param {number} payload.gateway_id - Gateway ID
 * @param {string} payload.settlement_date - YYYY-MM-DD
 * @param {number|string} payload.total_amount
 * @param {'pending'|'processing'|'completed'|'failed'} payload.status
 * @param {string} payload.reference_no
 * @returns {Promise<Object>} SettlementResponse
 */
export const createSettlement = async (payload) => {
    const gatewayId = parseInt(payload.gateway_id, 10);
    if (!gatewayId || gatewayId <= 0) {
        throw new Error('Gateway ID must be a positive integer.');
    }
    const cleanPayload = {
        gateway_id: gatewayId,
        settlement_date: payload.settlement_date || new Date().toISOString().slice(0, 10),
        total_amount: parseFloat(payload.total_amount) || 0,
        status: payload.status || 'completed',
        reference_no: String(payload.reference_no || '').trim(),
    };

    try {
        const res = await apiClient.post('/payments/settlements', cleanPayload);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 18. GET /api/v1/payments/settlements - List Settlements
 * @param {Object} [params]
 * @param {number} [params.gateway_id]
 * @param {string} [params.status]
 * @param {string} [params.date_from] - YYYY-MM-DD
 * @param {string} [params.date_to] - YYYY-MM-DD
 * @param {number} [params.page=1]
 * @param {number} [params.page_size=50]
 * @returns {Promise<Array>} Array of SettlementResponse
 */
export const getSettlements = async (params = {}) => {
    try {
        const cleanParams = {};
        if (params.gateway_id && Number(params.gateway_id) > 0) cleanParams.gateway_id = Number(params.gateway_id);
        if (params.store_id && Number(params.store_id) > 0) cleanParams.store_id = Number(params.store_id);
        if (params.status) cleanParams.status = params.status;
        if (params.date_from) cleanParams.date_from = params.date_from;
        if (params.date_to) cleanParams.date_to = params.date_to;
        if (params.page) cleanParams.page = Number(params.page);
        if (params.page_size) cleanParams.page_size = Number(params.page_size);

        const res = await apiClient.get('/payments/settlements', { params: cleanParams });
        return Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.items) ? res.data.items : []);
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 19. GET /api/v1/payments/settlements/{settlement_id} - Get Settlement by ID
 * @param {number|string} settlementId
 * @returns {Promise<Object>} SettlementResponse
 */
export const getSettlementById = async (settlementId) => {
    try {
        const res = await apiClient.get(`/payments/settlements/${settlementId}`);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 20. GET /api/v1/payments/{payment_id} - Get Payment by ID
 * @param {number|string} paymentId
 * @returns {Promise<Object>} PaymentResponse
 */
export const getPaymentById = async (paymentId) => {
    try {
        const res = await apiClient.get(`/payments/${paymentId}`);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 21. POST /api/v1/payments/{payment_id}/verify - Verify Payment
 * @param {number|string} paymentId
 * @param {Object} payload - PaymentVerify
 * @param {string} payload.transaction_id
 * @param {'pending'|'completed'|'success'|'failed'|'cancelled'|'refunded'} payload.status
 * @param {string} payload.gateway_response
 * @returns {Promise<Object>} PaymentResponse
 */
export const verifyPayment = async (paymentId, payload) => {
    const cleanPayload = {
        transaction_id: String(payload.transaction_id || '').trim(),
        status: payload.status || 'completed',
        gateway_response: String(payload.gateway_response || '').trim(),
    };

    try {
        const res = await apiClient.post(`/payments/${paymentId}/verify`, cleanPayload);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * Helper: Refund Payment (if required by UI)
 */
export const refundPayment = async (paymentId) => {
    try {
        const res = await apiClient.post(`/payments/${paymentId}/refund`);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};
