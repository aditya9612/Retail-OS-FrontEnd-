import apiClient from './api.js';
import { getAccessToken } from '../utils/tokenStorage.js';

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

const toPositiveInt = (val) => {
    const n = Number(val);
    return Number.isInteger(n) && n > 0 ? n : null;
};

const VALID_PAYMENT_METHODS = ['cash', 'upi', 'card', 'wallet', 'qr'];
const VALID_UPI_INTENT_PROVIDERS = ['phonepe', 'cashfree', 'razorpay', 'google_pay', 'paytm', 'bharatpe'];
const VALID_UPI_COLLECT_PROVIDERS = ['phonepe', 'cashfree'];
const VALID_UPI_STATUS_PROVIDERS = ['phonepe', 'cashfree', 'razorpay'];
const VALID_VERIFY_STATUSES = ['pending', 'completed', 'success', 'failed', 'cancelled', 'refunded'];
const VALID_SETTLEMENT_STATUSES = ['pending', 'processing', 'completed', 'failed'];
const VALID_WEBHOOK_STATUSES = ['received', 'processed', 'failed'];
const VPA_REGEX = /^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+$/;

/* ==========================================================================
   PAYMENTS MODULE APIS (/api/v1/payments)
   Strictly aligned with live OpenAPI schemas (additionalProperties: false):
   - GET    /api/v1/payments/methods
   - GET    /api/v1/payments/qr/preview
   - GET    /api/v1/payments/qr/{order_id}
   - GET    /api/v1/payments/upi/providers
   - POST   /api/v1/payments/upi/intent
   - POST   /api/v1/payments/upi/collect
   - GET    /api/v1/payments/upi/deep-link
   - GET    /api/v1/payments/upi/status/{merchant_order_id}
   - GET    /api/v1/payments/upi/status/local/{payment_id}
   - POST   /api/v1/payments/upi/refund
   - GET    /api/v1/payments/realtime/sse/payment-status
   - GET    /api/v1/payments/realtime/status/{merchant_order_id}
   - POST   /api/v1/payments/razorpay/order
   - POST   /api/v1/payments/razorpay/verify
   - POST   /api/v1/payments
   - GET    /api/v1/payments
   - GET    /api/v1/payments/{payment_id}
   - POST   /api/v1/payments/{payment_id}/verify
   - POST   /api/v1/payments/webhook
   - POST   /api/v1/payments/webhooks
   - GET    /api/v1/payments/webhooks
   - GET    /api/v1/payments/webhooks/{log_id}
   - GET    /api/v1/payments/payment-gateways
   - POST   /api/v1/payments/payment-gateways
   - GET    /api/v1/payments/payment-gateways/{gateway_id}
   - PUT    /api/v1/payments/payment-gateways/{gateway_id}
   - DELETE /api/v1/payments/payment-gateways/{gateway_id}
   - POST   /api/v1/payments/payment-splits
   - GET    /api/v1/payments/payment-splits
   - GET    /api/v1/payments/payment-splits/{split_id}
   - POST   /api/v1/payments/settlements
   - GET    /api/v1/payments/settlements
   - GET    /api/v1/payments/settlements/{settlement_id}
   ========================================================================== */

/**
 * 1. POST /api/v1/payments - Create Payment (Schema: PaymentCreate, additionalProperties: false)
 */
export const createPayment = async (payload) => {
    const orderId = toPositiveInt(payload?.order_id);
    if (!orderId) {
        throw new Error('Order ID must be a positive integer.');
    }
    const rawMethod = String(payload?.payment_method || 'cash').trim().toLowerCase();
    const payment_method = VALID_PAYMENT_METHODS.includes(rawMethod) ? rawMethod : 'cash';
    const amount = Number(payload?.amount);
    if (!Number.isFinite(amount) || amount < 1) {
        throw new Error('Payment amount must be at least ₹1.00.');
    }

    const cleanPayload = {
        order_id: orderId,
        payment_method,
        amount: Math.round(amount * 100) / 100,
    };
    const txn = payload?.transaction_id != null ? String(payload.transaction_id).trim() : '';
    if (txn) {
        cleanPayload.transaction_id = txn.slice(0, 100);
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
 * Query params: order_id, invoice_id, customer_id, payment_method, status, store_id,
 * date_from, date_to, search, page, page_size
 */
export const getPayments = async (params = {}) => {
    try {
        const cleanParams = {};
        const orderId = toPositiveInt(params.order_id);
        const invoiceId = toPositiveInt(params.invoice_id);
        const customerId = toPositiveInt(params.customer_id);
        const storeId = toPositiveInt(params.store_id);
        const page = toPositiveInt(params.page);
        const pageSize = toPositiveInt(params.page_size);

        if (orderId) cleanParams.order_id = orderId;
        if (invoiceId) cleanParams.invoice_id = invoiceId;
        if (customerId) cleanParams.customer_id = customerId;
        if (storeId) cleanParams.store_id = storeId;
        if (params.payment_method && String(params.payment_method).toLowerCase() !== 'all') {
            cleanParams.payment_method = String(params.payment_method).trim().toLowerCase();
        }
        if (params.status && String(params.status).toLowerCase() !== 'all') {
            cleanParams.status = String(params.status).trim().toLowerCase();
        }
        if (params.date_from) cleanParams.date_from = String(params.date_from).trim();
        if (params.date_to) cleanParams.date_to = String(params.date_to).trim();
        if (params.search && String(params.search).trim()) cleanParams.search = String(params.search).trim();
        if (page) cleanParams.page = page;
        if (pageSize) cleanParams.page_size = pageSize;

        const res = await apiClient.get('/payments', { params: cleanParams });
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * Backward-compatible helper: routes history queries through GET /api/v1/payments
 * (the backend does not expose a separate /payments/history route).
 */
export const getPaymentHistory = async (params = {}) => {
    return getPayments(params);
};

/**
 * GET /api/v1/payments/methods - Enabled Store Payment Methods & Gateway Info
 */
export const getStorePaymentMethods = async (params = {}) => {
    try {
        const cleanParams = {};
        const storeId = toPositiveInt(params?.store_id);
        if (storeId) cleanParams.store_id = storeId;
        const res = await apiClient.get('/payments/methods', {
            params: Object.keys(cleanParams).length > 0 ? cleanParams : undefined,
        });
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * GET /api/v1/payments/qr/preview - Generate Store-wise Dynamic UPI QR from Cart or Payable Amount
 */
export const getStoreQrPreview = async (options = {}) => {
    const cleanParams = {};
    const storeId = toPositiveInt(options.store_id);
    if (storeId) cleanParams.store_id = storeId;
    if (options.amount != null && !isNaN(options.amount) && Number(options.amount) > 0) {
        cleanParams.amount = Number(options.amount);
    }
    if (options.upi_id && String(options.upi_id).trim()) {
        cleanParams.upi_id = String(options.upi_id).trim();
    }
    if (options.note && String(options.note).trim()) {
        cleanParams.note = String(options.note).trim();
    }
    const mode = ['preview', 'download', 'json'].includes(options.mode) ? options.mode : 'json';
    cleanParams.mode = mode;

    try {
        if (mode === 'preview' || mode === 'download') {
            const res = await apiClient.get('/payments/qr/preview', {
                params: cleanParams,
                responseType: 'blob',
            });
            return res.data;
        }
        const res = await apiClient.get('/payments/qr/preview', { params: cleanParams });
        const data = res.data;
        return {
            store_id: data?.store_id ?? storeId ?? null,
            upi_id: data?.upi_id || cleanParams.upi_id || null,
            amount: data?.amount != null ? Number(data.amount) : (cleanParams.amount ?? null),
            qr_payload: data?.qr_payload || data?.qr_string || null,
            qr_code_base64: data?.qr_code_base64 || null,
            qr_image_url: data?.qr_image_url || data?.qr_url || null,
        };
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 4. GET /api/v1/payments/qr/{order_id} - Generate Payment UPI QR Code
 */
export const getQrPayload = async (orderId, options = {}) => {
    const cleanOrderId = toPositiveInt(orderId);
    if (!cleanOrderId) {
        throw new Error('Order ID must be a positive integer.');
    }
    const mode = ['preview', 'download', 'json'].includes(options.mode) ? options.mode : 'json';
    const params = { mode };
    if (options.amount != null && !isNaN(options.amount) && Number(options.amount) > 0) {
        params.amount = Number(options.amount);
    }
    if (options.upi_id && String(options.upi_id).trim()) {
        params.upi_id = String(options.upi_id).trim();
    }

    try {
        if (mode === 'preview' || mode === 'download') {
            const res = await apiClient.get(`/payments/qr/${cleanOrderId}`, {
                params,
                responseType: 'blob',
            });
            return res.data;
        }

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
 */
export const getQrPreviewBlob = async (orderId, options = {}) => {
    return getQrPayload(orderId, { ...options, mode: 'preview' });
};

/**
 * GET /api/v1/payments/upi/providers - Available UPI Providers for Store
 */
export const getUpiProviders = async (params = {}) => {
    try {
        const cleanParams = {};
        const storeId = toPositiveInt(params?.store_id);
        if (storeId) cleanParams.store_id = storeId;
        const res = await apiClient.get('/payments/upi/providers', {
            params: Object.keys(cleanParams).length > 0 ? cleanParams : undefined,
        });
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * POST /api/v1/payments/upi/intent - Create UPI Intent Payment (UPIIntentRequest, additionalProperties: false)
 */
export const createUpiIntent = async (payload) => {
    const orderId = toPositiveInt(payload?.order_id);
    if (!orderId) throw new Error('Order ID must be a positive integer.');
    const amount = Number(payload?.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Amount must be greater than zero.');

    const cleanPayload = {
        order_id: orderId,
        amount: Math.round(amount * 100) / 100,
    };
    const provider = payload?.provider ? String(payload.provider).trim().toLowerCase() : '';
    if (provider && VALID_UPI_INTENT_PROVIDERS.includes(provider)) {
        cleanPayload.provider = provider;
    }
    const storeId = toPositiveInt(payload?.store_id);
    if (storeId) cleanPayload.store_id = storeId;

    const vpa = payload?.customer_vpa ? String(payload.customer_vpa).trim() : '';
    if (vpa) {
        if (!VPA_REGEX.test(vpa) || vpa.length > 100) {
            throw new Error('Customer UPI ID (VPA) must be valid (e.g. name@upi).');
        }
        cleanPayload.customer_vpa = vpa;
    }

    try {
        const res = await apiClient.post('/payments/upi/intent', cleanPayload);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * POST /api/v1/payments/upi/collect - Create UPI Collect Request (UPICollectRequest, additionalProperties: false)
 */
export const createUpiCollect = async (payload) => {
    const orderId = toPositiveInt(payload?.order_id);
    if (!orderId) throw new Error('Order ID must be a positive integer.');
    const amount = Number(payload?.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Amount must be greater than zero.');
    const vpa = String(payload?.customer_vpa || '').trim();
    if (!VPA_REGEX.test(vpa) || vpa.length > 100) {
        throw new Error('Valid customer UPI ID (e.g. customer@okicici) is required.');
    }

    const cleanPayload = {
        order_id: orderId,
        amount: Math.round(amount * 100) / 100,
        customer_vpa: vpa,
    };
    const provider = payload?.provider ? String(payload.provider).trim().toLowerCase() : '';
    if (provider && VALID_UPI_COLLECT_PROVIDERS.includes(provider)) {
        cleanPayload.provider = provider;
    }
    const storeId = toPositiveInt(payload?.store_id);
    if (storeId) cleanPayload.store_id = storeId;

    try {
        const res = await apiClient.post('/payments/upi/collect', cleanPayload);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * GET /api/v1/payments/upi/deep-link - Generate UPI Deep Link
 */
export const getUpiDeepLink = async (params) => {
    const orderId = toPositiveInt(params?.order_id);
    if (!orderId) throw new Error('Order ID must be a positive integer.');
    const amount = Number(params?.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Amount must be greater than zero.');

    const cleanParams = {
        order_id: orderId,
        amount: Math.round(amount * 100) / 100,
    };
    if (params?.payee_vpa && String(params.payee_vpa).trim()) {
        cleanParams.payee_vpa = String(params.payee_vpa).trim();
    }

    try {
        const res = await apiClient.get('/payments/upi/deep-link', { params: cleanParams });
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * GET /api/v1/payments/upi/status/{merchant_order_id} - Poll UPI Payment Status
 */
export const getUpiStatus = async (merchantOrderId, params = {}) => {
    const cleanId = String(merchantOrderId || '').trim();
    if (!cleanId) throw new Error('Merchant Order ID is required.');
    const cleanParams = {};
    const provider = params?.provider ? String(params.provider).trim().toLowerCase() : '';
    if (provider && VALID_UPI_STATUS_PROVIDERS.includes(provider)) {
        cleanParams.provider = provider;
    }

    try {
        const res = await apiClient.get(`/payments/upi/status/${encodeURIComponent(cleanId)}`, {
            params: Object.keys(cleanParams).length > 0 ? cleanParams : undefined,
        });
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * GET /api/v1/payments/upi/status/local/{payment_id} - Get Local Payment Status
 */
export const getLocalUpiStatus = async (paymentId) => {
    const cleanId = toPositiveInt(paymentId);
    if (!cleanId) throw new Error('Payment ID must be a positive integer.');
    try {
        const res = await apiClient.get(`/payments/upi/status/local/${cleanId}`);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * POST /api/v1/payments/upi/refund - Process UPI Refund (UPIRefundRequest, additionalProperties: false)
 */
export const processUpiRefund = async (payload) => {
    const paymentId = toPositiveInt(payload?.payment_id);
    if (!paymentId) throw new Error('Payment ID must be a positive integer.');

    const cleanPayload = { payment_id: paymentId };
    if (payload?.amount != null && payload.amount !== '') {
        const amt = Number(payload.amount);
        if (!Number.isFinite(amt) || amt <= 0) {
            throw new Error('Refund amount must be greater than zero.');
        }
        cleanPayload.amount = Math.round(amt * 100) / 100;
    }
    if (payload?.reason != null && String(payload.reason).trim()) {
        cleanPayload.reason = String(payload.reason).trim().slice(0, 200);
    }

    try {
        const res = await apiClient.post('/payments/upi/refund', cleanPayload);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * GET /api/v1/payments/realtime/status/{merchant_order_id} - Real-time Payment Status Polling
 */
export const getRealtimePaymentStatus = async (merchantOrderId) => {
    const cleanId = String(merchantOrderId || '').trim();
    if (!cleanId) throw new Error('Merchant Order ID is required.');
    try {
        const res = await apiClient.get(`/payments/realtime/status/${encodeURIComponent(cleanId)}`);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * GET /api/v1/payments/realtime/sse/payment-status - Authenticated SSE stream for payment updates
 * Uses fetch + ReadableStream so Authorization Bearer header is sent safely.
 * Returns a cleanup/abort function.
 */
export const subscribePaymentStatusSse = (merchantOrderId, { onMessage, onError } = {}) => {
    const controller = new AbortController();
    const base = String(apiClient.defaults.baseURL || '').replace(/\/+$/, '');
    const qs = merchantOrderId
        ? `?merchant_order_id=${encodeURIComponent(String(merchantOrderId).trim())}`
        : '';
    const url = `${base}/payments/realtime/sse/payment-status${qs}`;
    const token = getAccessToken();

    (async () => {
        try {
            const response = await fetch(url, {
                method: 'GET',
                headers: {
                    Accept: 'text/event-stream',
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                signal: controller.signal,
            });
            if (!response.ok || !response.body) {
                throw new Error(`SSE connection failed (${response.status})`);
            }
            const reader = response.body.getReader();
            const decoder = new TextDecoder('utf-8');
            let buffer = '';

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const frames = buffer.split('\n\n');
                buffer = frames.pop() || '';
                for (const frame of frames) {
                    const dataLines = frame
                        .split('\n')
                        .filter((l) => l.startsWith('data:'))
                        .map((l) => l.slice(5).trim());
                    if (dataLines.length === 0) continue;
                    const rawData = dataLines.join('\n');
                    try {
                        onMessage?.(JSON.parse(rawData));
                    } catch (_) {
                        onMessage?.({ raw: rawData });
                    }
                }
            }
        } catch (err) {
            if (err?.name !== 'AbortError') {
                onError?.(err);
            }
        }
    })();

    return () => controller.abort();
};

/**
 * POST /api/v1/payments/razorpay/order - Create Razorpay Order (RazorpayOrderCreate, additionalProperties: false)
 */
export const createRazorpayOrder = async (payload) => {
    const orderId = toPositiveInt(payload?.order_id);
    if (!orderId) throw new Error('Order ID must be a positive integer.');
    const amount = Number(payload?.amount);
    if (!Number.isFinite(amount) || amount < 1) throw new Error('Amount must be at least ₹1.00.');

    const cleanPayload = {
        order_id: orderId,
        amount: Math.round(amount * 100) / 100,
    };
    if (payload?.currency && String(payload.currency).trim().length === 3) {
        cleanPayload.currency = String(payload.currency).trim().toUpperCase();
    }
    if (payload?.receipt && String(payload.receipt).trim()) {
        cleanPayload.receipt = String(payload.receipt).trim().slice(0, 40);
    }
    if (payload?.notes && typeof payload.notes === 'object' && !Array.isArray(payload.notes)) {
        cleanPayload.notes = payload.notes;
    }

    try {
        const res = await apiClient.post('/payments/razorpay/order', cleanPayload);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * POST /api/v1/payments/razorpay/verify - Verify Razorpay Payment (RazorpayPaymentVerify, additionalProperties: false)
 */
export const verifyRazorpayPayment = async (payload) => {
    const internalOrderId = toPositiveInt(payload?.internal_order_id);
    if (!internalOrderId) throw new Error('Internal order ID must be a positive integer.');
    const cleanPayload = {
        razorpay_payment_id: String(payload?.razorpay_payment_id || '').trim().slice(0, 100),
        razorpay_order_id: String(payload?.razorpay_order_id || '').trim().slice(0, 100),
        razorpay_signature: String(payload?.razorpay_signature || '').trim().slice(0, 500),
        internal_order_id: internalOrderId,
    };
    if (!cleanPayload.razorpay_payment_id || !cleanPayload.razorpay_order_id || !cleanPayload.razorpay_signature) {
        throw new Error('Razorpay payment ID, order ID, and signature are required.');
    }

    try {
        const res = await apiClient.post('/payments/razorpay/verify', cleanPayload);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 5. POST /api/v1/payments/webhook - Process Webhook (PaymentWebhookRequest, additionalProperties: false)
 */
export const processWebhook = async (payload, headers = {}) => {
    const status = String(payload?.status || 'processed').trim().toLowerCase();
    const cleanPayload = {
        event_type: String(payload?.event_type || '').trim().slice(0, 100),
        transaction_id: String(payload?.transaction_id || '').trim().slice(0, 100),
        payload: (payload?.payload && typeof payload.payload === 'object' && !Array.isArray(payload.payload))
            ? payload.payload
            : { raw: String(payload?.payload || '') },
        status: VALID_WEBHOOK_STATUSES.includes(status) ? status : 'processed',
    };
    try {
        const config = headers && Object.keys(headers).length > 0 ? { headers } : undefined;
        const res = await apiClient.post('/payments/webhook', cleanPayload, config);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 6. POST /api/v1/payments/webhooks - Create Webhook Log (PaymentWebhookLogCreate, additionalProperties: false)
 */
export const createWebhookLog = async (payload) => {
    const status = String(payload?.status || 'received').trim().toLowerCase();
    const rawStr = typeof payload?.payload === 'string'
        ? payload.payload
        : JSON.stringify(payload?.payload || {});
    const cleanPayload = {
        event_type: String(payload?.event_type || '').trim().slice(0, 100),
        transaction_id: String(payload?.transaction_id || '').trim().slice(0, 100),
        payload: rawStr.length >= 2 ? rawStr.slice(0, 100000) : '{}',
        status: VALID_WEBHOOK_STATUSES.includes(status) ? status : 'received',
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
 */
export const getWebhookLogs = async (params = {}) => {
    try {
        const cleanParams = {};
        if (params.status && String(params.status).toLowerCase() !== 'all') cleanParams.status = String(params.status).trim().toLowerCase();
        if (params.event_type) cleanParams.event_type = String(params.event_type).trim();
        if (params.transaction_id) cleanParams.transaction_id = String(params.transaction_id).trim();
        const storeId = toPositiveInt(params.store_id);
        if (storeId) cleanParams.store_id = storeId;
        const page = toPositiveInt(params.page);
        const pageSize = toPositiveInt(params.page_size);
        if (page) cleanParams.page = page;
        if (pageSize) cleanParams.page_size = pageSize;

        const res = await apiClient.get('/payments/webhooks', { params: cleanParams });
        return Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.items) ? res.data.items : []);
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 8. GET /api/v1/payments/webhooks/{log_id} - Get Webhook Log by ID
 */
export const getWebhookLogById = async (logId) => {
    const cleanId = toPositiveInt(logId);
    if (!cleanId) throw new Error('Webhook Log ID must be a positive integer.');
    try {
        const res = await apiClient.get(`/payments/webhooks/${cleanId}`);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 9. GET /api/v1/payments/payment-gateways - List Payment Gateways
 */
export const getPaymentGateways = async (params = {}) => {
    try {
        const cleanParams = {};
        const storeId = toPositiveInt(params?.store_id);
        if (storeId) cleanParams.store_id = storeId;
        const res = await apiClient.get('/payments/payment-gateways', {
            params: Object.keys(cleanParams).length > 0 ? cleanParams : undefined,
        });
        return Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.items) ? res.data.items : []);
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 10. POST /api/v1/payments/payment-gateways - Create Payment Gateway (PaymentGatewayCreate, additionalProperties: false)
 */
export const createPaymentGateway = async (payload, queryParams = {}) => {
    const cleanPayload = {
        gateway_name: String(payload?.gateway_name || '').trim().slice(0, 100),
        merchant_id: String(payload?.merchant_id || '').trim().slice(0, 255),
        api_key: String(payload?.api_key || '').trim().slice(0, 2000),
        secret_key: String(payload?.secret_key || '').trim().slice(0, 2000),
        environment: payload?.environment === 'LIVE' ? 'LIVE' : 'TEST',
        status: payload?.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    };
    const storeId = toPositiveInt(payload?.store_id ?? queryParams?.store_id);
    if (storeId) cleanPayload.store_id = storeId;
    if (payload?.webhook_secret && String(payload.webhook_secret).trim()) {
        cleanPayload.webhook_secret = String(payload.webhook_secret).trim().slice(0, 2000);
    }

    const qParams = {};
    const queryStoreId = toPositiveInt(queryParams?.store_id ?? payload?.store_id);
    if (queryStoreId) qParams.store_id = queryStoreId;

    try {
        const res = await apiClient.post('/payments/payment-gateways', cleanPayload, {
            params: Object.keys(qParams).length > 0 ? qParams : undefined,
        });
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 11. GET /api/v1/payments/payment-gateways/{gateway_id} - Get Payment Gateway by ID
 */
export const getPaymentGatewayById = async (gatewayId, params = {}) => {
    const cleanId = toPositiveInt(gatewayId);
    if (!cleanId) throw new Error('Gateway ID must be a positive integer.');
    const qParams = {};
    const storeId = toPositiveInt(params?.store_id);
    if (storeId) qParams.store_id = storeId;

    try {
        const res = await apiClient.get(`/payments/payment-gateways/${cleanId}`, {
            params: Object.keys(qParams).length > 0 ? qParams : undefined,
        });
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 12. PUT /api/v1/payments/payment-gateways/{gateway_id} - Update Payment Gateway (PaymentGatewayUpdate, additionalProperties: false)
 */
export const updatePaymentGateway = async (gatewayId, payload = {}, queryParams = {}) => {
    const cleanId = toPositiveInt(gatewayId);
    if (!cleanId) throw new Error('Gateway ID must be a positive integer.');

    const cleanPayload = {};
    const storeId = toPositiveInt(payload?.store_id);
    if (storeId) cleanPayload.store_id = storeId;
    if (payload?.gateway_name && String(payload.gateway_name).trim().length >= 2) {
        cleanPayload.gateway_name = String(payload.gateway_name).trim().slice(0, 100);
    }
    if (payload?.merchant_id && String(payload.merchant_id).trim().length >= 3) {
        cleanPayload.merchant_id = String(payload.merchant_id).trim().slice(0, 255);
    }
    if (payload?.api_key && String(payload.api_key).trim()) {
        cleanPayload.api_key = String(payload.api_key).trim().slice(0, 2000);
    }
    if (payload?.secret_key && String(payload.secret_key).trim()) {
        cleanPayload.secret_key = String(payload.secret_key).trim().slice(0, 2000);
    }
    if (payload?.webhook_secret && String(payload.webhook_secret).trim()) {
        cleanPayload.webhook_secret = String(payload.webhook_secret).trim().slice(0, 2000);
    }
    if (payload?.environment === 'LIVE' || payload?.environment === 'TEST') {
        cleanPayload.environment = payload.environment;
    }
    if (payload?.status === 'ACTIVE' || payload?.status === 'INACTIVE') {
        cleanPayload.status = payload.status;
    }

    const qParams = {};
    const queryStoreId = toPositiveInt(queryParams?.store_id ?? payload?.store_id);
    if (queryStoreId) qParams.store_id = queryStoreId;

    try {
        const res = await apiClient.put(`/payments/payment-gateways/${cleanId}`, cleanPayload, {
            params: Object.keys(qParams).length > 0 ? qParams : undefined,
        });
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 13. DELETE /api/v1/payments/payment-gateways/{gateway_id} - Delete Payment Gateway
 */
export const deletePaymentGateway = async (gatewayId, params = {}) => {
    const cleanId = toPositiveInt(gatewayId);
    if (!cleanId) throw new Error('Gateway ID must be a positive integer.');
    const qParams = {};
    const storeId = toPositiveInt(params?.store_id);
    if (storeId) qParams.store_id = storeId;

    try {
        const res = await apiClient.delete(`/payments/payment-gateways/${cleanId}`, {
            params: Object.keys(qParams).length > 0 ? qParams : undefined,
        });
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 14. POST /api/v1/payments/payment-splits - Create Payment Split (PaymentSplitCreate, additionalProperties: false)
 */
export const createPaymentSplit = async (payload) => {
    const transactionId = toPositiveInt(payload?.transaction_id);
    if (!transactionId) {
        throw new Error('Transaction ID must be a positive integer.');
    }
    const rawMethod = String(payload?.payment_method || 'cash').trim().toLowerCase();
    const payment_method = VALID_PAYMENT_METHODS.includes(rawMethod) ? rawMethod : 'cash';
    const amount = Number(payload?.amount);
    if (!Number.isFinite(amount) || amount < 1) {
        throw new Error('Split amount must be at least ₹1.00.');
    }

    const cleanPayload = {
        transaction_id: transactionId,
        payment_method,
        amount: Math.round(amount * 100) / 100,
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
 */
export const getPaymentSplits = async (transactionId = null, extraParams = {}) => {
    try {
        const params = {};
        const cleanTxnId = toPositiveInt(transactionId);
        const storeId = toPositiveInt(extraParams?.store_id);
        if (cleanTxnId) params.transaction_id = cleanTxnId;
        if (storeId) params.store_id = storeId;
        const res = await apiClient.get('/payments/payment-splits', { params });
        return Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.items) ? res.data.items : []);
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 16. GET /api/v1/payments/payment-splits/{split_id} - Get Payment Split by ID
 */
export const getPaymentSplitById = async (splitId) => {
    const cleanId = toPositiveInt(splitId);
    if (!cleanId) throw new Error('Payment Split ID must be a positive integer.');
    try {
        const res = await apiClient.get(`/payments/payment-splits/${cleanId}`);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 17. POST /api/v1/payments/settlements - Create Settlement (SettlementCreate, additionalProperties: false)
 */
export const createSettlement = async (payload, queryParams = {}) => {
    const gatewayId = toPositiveInt(payload?.gateway_id);
    if (!gatewayId) {
        throw new Error('Gateway ID must be a positive integer.');
    }
    const totalAmount = Number(payload?.total_amount);
    if (!Number.isFinite(totalAmount) || totalAmount < 1) {
        throw new Error('Settlement amount must be at least ₹1.00.');
    }
    const rawStatus = String(payload?.status || 'completed').trim().toLowerCase();
    const cleanPayload = {
        gateway_id: gatewayId,
        settlement_date: String(payload?.settlement_date || new Date().toISOString().slice(0, 10)).slice(0, 10),
        total_amount: Math.round(totalAmount * 100) / 100,
        status: VALID_SETTLEMENT_STATUSES.includes(rawStatus) ? rawStatus : 'completed',
        reference_no: String(payload?.reference_no || '').trim().slice(0, 100),
    };
    const storeId = toPositiveInt(payload?.store_id ?? queryParams?.store_id);
    if (storeId) cleanPayload.store_id = storeId;

    const qParams = {};
    const queryStoreId = toPositiveInt(queryParams?.store_id ?? payload?.store_id);
    if (queryStoreId) qParams.store_id = queryStoreId;

    try {
        const res = await apiClient.post('/payments/settlements', cleanPayload, {
            params: Object.keys(qParams).length > 0 ? qParams : undefined,
        });
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 18. GET /api/v1/payments/settlements - List Settlements
 */
export const getSettlements = async (params = {}) => {
    try {
        const cleanParams = {};
        const gatewayId = toPositiveInt(params.gateway_id);
        const storeId = toPositiveInt(params.store_id);
        const page = toPositiveInt(params.page);
        const pageSize = toPositiveInt(params.page_size);

        if (gatewayId) cleanParams.gateway_id = gatewayId;
        if (storeId) cleanParams.store_id = storeId;
        if (params.status && String(params.status).toLowerCase() !== 'all') cleanParams.status = String(params.status).trim().toLowerCase();
        if (params.date_from) cleanParams.date_from = String(params.date_from).trim();
        if (params.date_to) cleanParams.date_to = String(params.date_to).trim();
        if (page) cleanParams.page = page;
        if (pageSize) cleanParams.page_size = pageSize;

        const res = await apiClient.get('/payments/settlements', { params: cleanParams });
        return Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.items) ? res.data.items : []);
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 19. GET /api/v1/payments/settlements/{settlement_id} - Get Settlement by ID
 */
export const getSettlementById = async (settlementId, params = {}) => {
    const cleanId = toPositiveInt(settlementId);
    if (!cleanId) throw new Error('Settlement ID must be a positive integer.');
    const qParams = {};
    const storeId = toPositiveInt(params?.store_id);
    if (storeId) qParams.store_id = storeId;

    try {
        const res = await apiClient.get(`/payments/settlements/${cleanId}`, {
            params: Object.keys(qParams).length > 0 ? qParams : undefined,
        });
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 20. GET /api/v1/payments/{payment_id} - Get Payment by ID
 */
export const getPaymentById = async (paymentId) => {
    const cleanId = toPositiveInt(paymentId);
    if (!cleanId) throw new Error('Payment ID must be a positive integer.');
    try {
        const res = await apiClient.get(`/payments/${cleanId}`);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * 21. POST /api/v1/payments/{payment_id}/verify - Verify Payment (PaymentVerify, additionalProperties: false)
 */
export const verifyPayment = async (paymentId, payload) => {
    const cleanId = toPositiveInt(paymentId);
    if (!cleanId) throw new Error('Payment ID must be a positive integer.');
    const rawStatus = String(payload?.status || 'completed').trim().toLowerCase();
    const cleanPayload = {
        transaction_id: String(payload?.transaction_id || '').trim().slice(0, 100),
        status: VALID_VERIFY_STATUSES.includes(rawStatus) ? rawStatus : 'completed',
        gateway_response: String(payload?.gateway_response || '').trim().slice(0, 1000) || 'Verified via merchant portal',
    };

    try {
        const res = await apiClient.post(`/payments/${cleanId}/verify`, cleanPayload);
        return res.data;
    } catch (e) {
        handleApiError(e);
    }
};

/**
 * Backward-compatible Refund wrapper -> delegates to live POST /api/v1/payments/upi/refund
 * (the backend does not expose POST /payments/{payment_id}/refund).
 */
export const refundPayment = async (paymentIdOrPayload, extra = {}) => {
    if (paymentIdOrPayload && typeof paymentIdOrPayload === 'object') {
        return processUpiRefund(paymentIdOrPayload);
    }
    return processUpiRefund({
        payment_id: paymentIdOrPayload,
        ...extra,
    });
};
