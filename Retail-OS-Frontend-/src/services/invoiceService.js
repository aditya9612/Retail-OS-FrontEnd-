import apiClient from './api';
import { getAccessToken } from '../utils/tokenStorage';
import { getCart, returnOrder, returnInvoiceItem, getActiveStoreId } from './billingService';

// Re-export utility billing functions needed in invoice management
export { getCart, returnOrder, returnInvoiceItem, getActiveStoreId };

/**
 * Handle API error and extract meaningful message, handling JSON and Blob response errors
 */
export const handleApiError = async (error) => {
    let message = null;
    let data = error?.response?.data;

    // If response was a Blob (e.g., from PDF/Thermal endpoints), parse JSON inside blob
    if (data instanceof Blob) {
        try {
            const text = await data.text();
            data = JSON.parse(text);
        } catch (_) {}
    }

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
        message = error?.message || 'An unexpected API error occurred.';
    }
    throw new Error(message);
};

/* ==========================================================================
   INVOICES MODULE APIS (/api/v1/invoices)
   Strictly aligned with OpenAPI specifications (All 10 Endpoints)
   ========================================================================== */

const ALLOWED_PAYMENT_MODES = ['cash', 'upi', 'card', 'credit_card', 'debit_card', 'wallet', 'qr'];

/**
 * 1. POST /api/v1/invoices — Create Invoice
 * @param {Object} payload
 * @param {number} payload.store_id
 * @param {number|null} [payload.customer_id]
 * @param {boolean} [payload.same_state=true]
 * @param {Array} [payload.items] [{ product_id, variant_id, quantity, unit_price, discount }]
 * @param {Array} [payload.payments] [{ payment_mode, amount, transaction_reference, amount_tendered, change_due }]
 * @param {number|null} [payload.shift_id]
 * @param {string|null} [payload.idempotency_key]
 */
export const createInvoice = async (payload) => {
    try {
        const sanitizedPayments = payload.payments?.map(p => {
            let mode = (p.payment_mode || 'cash').toLowerCase().trim();
            if (mode === 'netbanking' || mode === 'net_banking') mode = 'card';
            if (!ALLOWED_PAYMENT_MODES.includes(mode)) mode = 'cash';
            return {
                payment_mode: mode,
                amount: Number(p.amount) || 0,
                transaction_reference: p.transaction_reference ? String(p.transaction_reference).trim() : null,
                amount_tendered: p.amount_tendered !== null && p.amount_tendered !== undefined && p.amount_tendered !== '' ? Number(p.amount_tendered) : null,
                change_due: p.change_due !== null && p.change_due !== undefined && p.change_due !== '' ? Number(p.change_due) : null,
            };
        });

        const sanitizedItems = payload.items?.map(it => ({
            product_id: Number(it.product_id),
            variant_id: it.variant_id !== null && it.variant_id !== undefined && it.variant_id !== ''
                ? Number(it.variant_id)
                : null,
            quantity: Number(it.quantity) || 1,
            unit_price: it.unit_price !== null && it.unit_price !== undefined ? Number(it.unit_price) : null,
            discount: Number(it.discount || 0),
        }));

        const resolvedStoreId = Number(payload.store_id);
        if (!Number.isInteger(resolvedStoreId) || resolvedStoreId <= 0) {
            throw new Error('A valid store_id is required to create an invoice.');
        }

        const sanitizedPayload = {
            store_id: resolvedStoreId,
            customer_id: payload.customer_id !== null && payload.customer_id !== undefined && payload.customer_id !== '' 
                ? Number(payload.customer_id) 
                : null,
            same_state: payload.same_state !== undefined ? Boolean(payload.same_state) : true,
            ...(sanitizedItems && sanitizedItems.length > 0 ? { items: sanitizedItems } : {}),
            ...(sanitizedPayments && sanitizedPayments.length > 0 ? { payments: sanitizedPayments } : {}),
        };

        const response = await apiClient.post('/invoices', sanitizedPayload);
        return response.data;
    } catch (e) {
        await handleApiError(e);
    }
};

/**
 * 1b. PATCH /api/v1/invoices/{invoice_id}/customer - Complete or Update Invoice Customer Details
 */
export const updateInvoiceCustomer = async (invoiceId, payload = {}) => {
    try {
        const cleanOptional = (v) => (v !== undefined && v !== null && String(v).trim() ? String(v).trim() : null);
        const body = {};
        if (payload.customer_id !== undefined && payload.customer_id !== null && payload.customer_id !== '') {
            body.customer_id = Number(payload.customer_id);
        }
        const cname = cleanOptional(payload.customer_name ?? payload.name);
        const cphone = cleanOptional(payload.customer_phone ?? payload.mobile ?? payload.phone);
        const caddr = cleanOptional(payload.billing_address ?? payload.customer_address ?? payload.address);
        const cgstin = cleanOptional(payload.customer_gstin ?? payload.gstin);
        if (cname) body.customer_name = cname;
        if (cphone) body.customer_phone = cphone;
        if (caddr) body.billing_address = caddr;
        if (cgstin) body.customer_gstin = cgstin.toUpperCase();

        const response = await apiClient.patch(`/invoices/${encodeURIComponent(invoiceId)}/customer`, body);
        return response.data;
    } catch (e) {
        await handleApiError(e);
    }
};

/**
 * 2. GET /api/v1/invoices — Search Invoices
 * @param {Object} params
 * @param {string} [params.invoice_number] min 1, max 50
 * @param {string} [params.customer_name] min 2, max 100
 * @param {string} [params.mobile] exactly 10 digits
 * @param {string} [params.gstin] 15 chars GSTIN
 * @param {string} [params.payment_status] paid, unpaid, partial, cancelled, completed, pending, failed
 * @param {string} [params.date_from] ISO datetime
 * @param {string} [params.date_to] ISO datetime
 * @param {number} [params.store_id]
 */
export const searchInvoices = async (params = {}) => {
    try {
        const cleanParams = {};

        if (params.invoice_number && String(params.invoice_number).trim().length >= 1) {
            cleanParams.invoice_number = String(params.invoice_number).trim();
        }
        if (params.customer_name && String(params.customer_name).trim().length >= 2) {
            cleanParams.customer_name = String(params.customer_name).trim();
        }
        if (params.mobile) {
            const cleanMobile = String(params.mobile).trim().replace(/\D/g, '');
            if (cleanMobile.length === 10) {
                cleanParams.mobile = cleanMobile;
            }
        }
        if (params.gstin) {
            const cleanGstin = String(params.gstin).trim().toUpperCase();
            if (/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(cleanGstin)) {
                cleanParams.gstin = cleanGstin;
            }
        }
        if (params.payment_status && params.payment_status !== 'All' && params.payment_status !== 'all') {
            cleanParams.payment_status = String(params.payment_status).trim().toLowerCase();
        }
        if (params.store_id && Number(params.store_id) > 0) {
            cleanParams.store_id = Number(params.store_id);
        }
        if (params.date_from && String(params.date_from).trim()) {
            cleanParams.date_from = String(params.date_from).trim();
        }
        if (params.date_to && String(params.date_to).trim()) {
            cleanParams.date_to = String(params.date_to).trim();
        }

        // Backend requires at least one parameter to prevent unbounded queries
        if (Object.keys(cleanParams).length === 0) {
            const activeStoreId = getActiveStoreId();
            if (activeStoreId) cleanParams.store_id = activeStoreId;
        }

        const requestedPageSize = Math.min(500, Math.max(1, Number(params.page_size) || 500));
        cleanParams.page_size = requestedPageSize;

        // If caller explicitly requests a single page, fetch only that page; otherwise fetch all pages
        if (params.page && Number(params.page) >= 1) {
            cleanParams.page = Number(params.page);
            const response = await apiClient.get('/invoices', { params: cleanParams });
            return response.data;
        }

        cleanParams.page = 1;
        const firstRes = await apiClient.get('/invoices', { params: cleanParams });
        const firstData = firstRes.data;
        if (Array.isArray(firstData)) {
            return firstData;
        }

        const firstItems = Array.isArray(firstData?.items)
            ? firstData.items
            : (Array.isArray(firstData?.data) ? firstData.data : []);
        const totalFromServer = Number(firstData?.total ?? firstData?.total_items ?? firstData?.count);
        const totalPages = Math.max(1, Number(firstData?.total_pages) || 1);
        const allItems = [...firstItems];
        const seenIds = new Set(firstItems.map((it) => it?.id).filter((id) => id != null));

        const appendUniqueItems = (items) => {
            items.forEach((it) => {
                if (it?.id != null) {
                    if (seenIds.has(it.id)) return;
                    seenIds.add(it.id);
                }
                allItems.push(it);
            });
        };

        if (totalPages > 1) {
            for (let p = 2; p <= totalPages; p++) {
                const nextRes = await apiClient.get('/invoices', { params: { ...cleanParams, page: p } });
                const nextData = nextRes.data;
                const nextItems = Array.isArray(nextData)
                    ? nextData
                    : (Array.isArray(nextData?.items) ? nextData.items : (Array.isArray(nextData?.data) ? nextData.data : []));
                if (nextItems.length === 0) break;
                appendUniqueItems(nextItems);
            }
        } else if (Number.isFinite(totalFromServer) && totalFromServer > allItems.length && firstItems.length > 0) {
            let p = 2;
            while (allItems.length < totalFromServer && p <= 50) {
                const nextRes = await apiClient.get('/invoices', { params: { ...cleanParams, page: p } });
                const nextData = nextRes.data;
                const nextItems = Array.isArray(nextData)
                    ? nextData
                    : (Array.isArray(nextData?.items) ? nextData.items : (Array.isArray(nextData?.data) ? nextData.data : []));
                if (nextItems.length === 0) break;
                const prevLen = allItems.length;
                appendUniqueItems(nextItems);
                if (allItems.length === prevLen) break;
                p += 1;
            }
        }

        return {
            ...(firstData || {}),
            items: allItems,
            total: Number.isFinite(totalFromServer) ? totalFromServer : allItems.length,
            counts: firstData?.counts || null,
        };
    } catch (e) {
        await handleApiError(e);
    }
};

export const getInvoices = searchInvoices;

/** List invoices using the documented unfiltered invoice endpoint. */
export const listInvoices = async () => {
    try {
        const response = await apiClient.get('/invoices');
        const body = response?.data?.data ?? response?.data;
        return Array.isArray(body) ? body : (Array.isArray(body?.items) ? body.items : []);
    } catch (e) {
        await handleApiError(e);
    }
};

/**
 * 3. GET /api/v1/invoices/{invoice_id} — Get Invoice Details
 * @param {number|string} invoiceId
 */
export const getInvoiceById = async (invoiceId) => {
    try {
        if (!invoiceId) throw new Error('Invoice ID is required.');
        const response = await apiClient.get(`/invoices/${encodeURIComponent(invoiceId)}`);
        return response.data;
    } catch (e) {
        await handleApiError(e);
    }
};

export const getInvoice = getInvoiceById;

/**
 * Legacy order ID lookup fallback: POST /api/v1/billing/invoices/{order_id}
 */
export const getInvoiceByOrderId = async (orderId) => {
    try {
        if (!orderId) throw new Error('Order ID is required.');
        const response = await apiClient.post(`/billing/invoices/${encodeURIComponent(orderId)}`);
        return response.data;
    } catch (e) {
        await handleApiError(e);
    }
};

/**
 * 4. GET /api/v1/invoices/{invoice_id}/pdf — Download or Preview Tax Invoice / Bill PDF
 * @param {number|string} invoiceId
 * @param {Object} options
 * @param {'download'|'preview'} [options.mode='preview']
 * @param {'invoice'|'bill'} [options.document_type='invoice']
 * @param {string} [options.invoiceNumber]
 */
export const getInvoicePdf = async (invoiceId, { mode = 'preview', document_type = 'invoice', invoiceNumber = null, accept = 'application/pdf, application/json' } = {}) => {
    try {
        if (!invoiceId) throw new Error('Invoice ID is required for PDF retrieval.');

        const response = await apiClient.get(`/invoices/${encodeURIComponent(invoiceId)}/pdf`, {
            params: { mode, document_type },
            responseType: 'blob',
            headers: { Accept: accept },
        });

        const blob = response.data instanceof Blob 
            ? response.data 
            : new Blob([response.data], { type: 'application/pdf' });

        const blobUrl = window.URL.createObjectURL(blob);
        const filename = `${document_type === 'bill' ? 'POS_Bill' : 'Tax_Invoice'}_${invoiceNumber || invoiceId}.pdf`;

        if (mode === 'download') {
            const link = document.createElement('a');
            link.href = blobUrl;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => window.URL.revokeObjectURL(blobUrl), 2000);
            return { success: true, url: blobUrl, blob, mimeType: blob.type || 'application/pdf', filename };
        }

        return { success: true, url: blobUrl, blob, mimeType: blob.type || 'application/pdf', filename };
    } catch (e) {
        await handleApiError(e);
    }
};

export const downloadInvoicePdf = async (invoiceId, options = {}) => {
    return getInvoicePdf(invoiceId, { ...options, mode: 'download' });
};

export const previewInvoicePdf = async (invoiceId, options = {}) => {
    return getInvoicePdf(invoiceId, { ...options, mode: 'preview' });
};

const ALLOWED_THERMAL_MODES = ['preview', 'view', 'pdf', 'escpos', 'json'];
const ALLOWED_THERMAL_PAPER_WIDTHS = ['80mm', '58mm'];

/**
 * Normalize thermal paper width to supported OpenAPI enum values ('80mm' | '58mm').
 * @param {string|null|undefined} paperWidth
 * @returns {'80mm'|'58mm'}
 */
export const normalizeThermalPaperWidth = (paperWidth) => {
    const normalized = String(paperWidth || '').trim().toLowerCase();
    return ALLOWED_THERMAL_PAPER_WIDTHS.includes(normalized) ? normalized : '80mm';
};

/**
 * Normalize thermal output mode to OpenAPI InvoiceThermalMode enum values.
 * @param {string|null|undefined} mode
 * @returns {'preview'|'view'|'pdf'|'escpos'|'json'}
 */
const normalizeThermalMode = (mode) => {
    const raw = String(mode || 'preview').trim().toLowerCase();
    if (ALLOWED_THERMAL_MODES.includes(raw)) return raw;
    if (raw === 'download') return 'escpos';
    if (raw === 'html') return 'view';
    if (raw === 'text') return 'json';
    return 'preview';
};

/**
 * 5. GET /api/v1/invoices/{invoice_id}/thermal — Export Invoice / POS Thermal Receipt Slip
 * @param {number|string} invoiceId
 * @param {Object} [options]
 * @param {'preview'|'view'|'pdf'|'escpos'|'json'} [options.mode='preview']
 * @param {'80mm'|'58mm'} [options.paper_width='80mm']
 * @param {boolean} [options.is_reprint=false]
 * @param {boolean} [options.open_cash_drawer=false]
 */
export const getInvoiceThermal = async (
    invoiceId,
    { mode = 'preview', paper_width = '80mm', is_reprint = false, open_cash_drawer = false } = {}
) => {
    try {
        if (!invoiceId) throw new Error('Invoice ID is required for thermal receipt export.');

        const normalizedMode = normalizeThermalMode(mode);
        const normalizedWidth = normalizeThermalPaperWidth(paper_width);
        const isBinaryMode = normalizedMode === 'preview' || normalizedMode === 'pdf' || normalizedMode === 'escpos';

        const response = await apiClient.get(`/invoices/${encodeURIComponent(invoiceId)}/thermal`, {
            params: {
                mode: normalizedMode,
                paper_width: normalizedWidth,
                is_reprint: Boolean(is_reprint),
                open_cash_drawer: Boolean(open_cash_drawer),
            },
            responseType: isBinaryMode ? 'blob' : normalizedMode === 'view' ? 'text' : 'json',
        });

        if (normalizedMode === 'preview') {
            const blob = response.data instanceof Blob ? response.data : new Blob([response.data], { type: 'image/png' });
            const url = window.URL.createObjectURL(blob);
            return { success: true, url, blob, mimeType: blob.type || 'image/png', mode: normalizedMode, paper_width: normalizedWidth };
        }

        if (normalizedMode === 'pdf') {
            const blob = response.data instanceof Blob ? response.data : new Blob([response.data], { type: 'application/pdf' });
            const url = window.URL.createObjectURL(blob);
            return { success: true, url, blob, mimeType: blob.type || 'application/pdf', mode: normalizedMode, paper_width: normalizedWidth };
        }

        if (normalizedMode === 'escpos') {
            const blob = response.data instanceof Blob
                ? response.data
                : new Blob([typeof response.data === 'string' ? response.data : JSON.stringify(response.data)], { type: 'application/octet-stream' });
            const url = window.URL.createObjectURL(blob);
            return { success: true, url, blob, mimeType: blob.type || 'application/octet-stream', mode: normalizedMode, paper_width: normalizedWidth };
        }

        if (normalizedMode === 'view' && typeof response.data === 'string') {
            return { success: true, html: response.data, mode: normalizedMode, paper_width: normalizedWidth };
        }

        return response.data;
    } catch (e) {
        await handleApiError(e);
    }
};

export const getInvoiceThermalReceipt = getInvoiceThermal;

/**
 * 6. POST /api/v1/invoices/{invoice_id}/reprint — Reprint Invoice Thermal Receipt
 * @param {number|string} invoiceId
 * @param {Object|string} [payload] - printer_type or { printer_type, mode, paper_width, open_cash_drawer }
 * @param {Object} [options]
 */
export const reprintInvoice = async (invoiceId, payload = { printer_type: 'generic', paper_width: '80mm' }, options = {}) => {
    try {
        if (!invoiceId) throw new Error('Invoice ID is required to reprint.');
        const printer = (typeof payload === 'string' ? payload : payload?.printer_type) || 'generic';
        const rawMode = (typeof payload === 'object' && payload?.mode) || options.mode || null;
        const normalizedMode = rawMode ? normalizeThermalMode(rawMode) : null;
        const normalizedWidth = normalizeThermalPaperWidth(
            (typeof payload === 'object' && payload?.paper_width) || options.paper_width
        );
        const openCashDrawer = Boolean(
            (typeof payload === 'object' && payload?.open_cash_drawer) ?? options.open_cash_drawer ?? false
        );

        const queryParams = {
            paper_width: normalizedWidth,
            open_cash_drawer: openCashDrawer,
        };
        if (normalizedMode) queryParams.mode = normalizedMode;

        const isBinary = normalizedMode === 'preview' || normalizedMode === 'pdf' || normalizedMode === 'escpos';
        const response = await apiClient.post(
            `/invoices/${encodeURIComponent(invoiceId)}/reprint`,
            {
                printer_type: printer,
                paper_width: normalizedWidth,
                open_cash_drawer: openCashDrawer,
                ...(normalizedMode ? { mode: normalizedMode } : {}),
            },
            {
                params: queryParams,
                responseType: isBinary ? 'blob' : normalizedMode === 'view' ? 'text' : 'json',
            }
        );

        if (normalizedMode === 'preview' || normalizedMode === 'pdf') {
            const defaultMime = normalizedMode === 'pdf' ? 'application/pdf' : 'image/png';
            const blob = response.data instanceof Blob ? response.data : new Blob([response.data], { type: defaultMime });
            const url = window.URL.createObjectURL(blob);
            return { success: true, url, blob, mimeType: blob.type || defaultMime, mode: normalizedMode, paper_width: normalizedWidth };
        }

        return response.data;
    } catch (e) {
        await handleApiError(e);
    }
};

/**
 * 7. POST /api/v1/invoices/{invoice_id}/generate-async — Generate Invoice Asynchronously
 * @param {number|string} invoiceId
 */
export const generateInvoiceAsync = async (invoiceId) => {
    try {
        if (!invoiceId) throw new Error('Invoice ID is required for async generation.');
        const response = await apiClient.post(`/invoices/${encodeURIComponent(invoiceId)}/generate-async`);
        return response.data;
    } catch (e) {
        await handleApiError(e);
    }
};

/**
 * 8. GET /api/v1/invoices/by-number/{invoice_number} — Lookup Invoice by Invoice Number
 * @param {string} invoiceNumber (e.g. 'INV-2026-000001')
 */
export const getInvoiceByNumber = async (invoiceNumber) => {
    try {
        if (!invoiceNumber || !String(invoiceNumber).trim()) {
            throw new Error('Valid invoice number is required.');
        }
        const response = await apiClient.get(`/invoices/by-number/${encodeURIComponent(String(invoiceNumber).trim())}`);
        return response.data;
    } catch (e) {
        await handleApiError(e);
    }
};

/**
 * 9. GET /api/v1/invoices/{invoice_id}/pdf-status — Check Invoice PDF Readiness Status
 * @param {number|string} invoiceId
 */
export const getInvoicePdfStatus = async (invoiceId) => {
    try {
        if (!invoiceId) throw new Error('Invoice ID is required to check PDF readiness status.');
        const response = await apiClient.get(`/invoices/${encodeURIComponent(invoiceId)}/pdf-status`);
        return response.data;
    } catch (e) {
        await handleApiError(e);
    }
};

/**
 * 10. POST /api/v1/invoices/{invoice_id}/void — Void or Cancel an Issued Tax Invoice
 * @param {number|string} invoiceId
 * @param {string} [reason]
 */
export const voidInvoice = async (invoiceId, reason = 'Customer cancelled at counter') => {
    try {
        if (!invoiceId) throw new Error('Invoice ID is required to void.');
        const trimmedReason = String(reason || '').trim();
        const response = await apiClient.post(`/invoices/${encodeURIComponent(invoiceId)}/void`, {
            reason: trimmedReason.length >= 3 ? trimmedReason : 'Customer cancelled at counter',
        });
        return response.data;
    } catch (e) {
        await handleApiError(e);
    }
};

/**
 * 11. POST /api/v1/invoices/{invoice_id}/whatsapp — Send Invoice via WhatsApp
 * @param {number|string} invoiceId
 * @param {string|null} [phone]
 */
export const sendInvoiceWhatsApp = async (invoiceId, phone = null) => {
    try {
        if (!invoiceId) throw new Error('Invoice ID is required for WhatsApp dispatch.');
        const response = await apiClient.post(`/invoices/${encodeURIComponent(invoiceId)}/whatsapp`, {
            phone: phone ? String(phone).trim() : null,
        });
        return response.data;
    } catch (e) {
        await handleApiError(e);
    }
};

export const sendInvoiceWhatsapp = sendInvoiceWhatsApp;

/**
 * Metadata Helpers for Form Selectors (Stores, Customers, Products)
 */
export const getStores = async () => {
    const unwrapStores = (data) => {
        if (Array.isArray(data)) return data;
        if (Array.isArray(data?.items)) return data.items;
        if (Array.isArray(data?.stores)) return data.stores;
        if (Array.isArray(data?.data)) return data.data;
        return [];
    };
    try {
        const res = await apiClient.get('/stores/', { params: { include_inactive: true } });
        const list = unwrapStores(res.data);
        if (list.length > 0) return list;
    } catch (_) {}
    try {
        const res = await apiClient.get('/stores');
        return unwrapStores(res.data);
    } catch (_) {
        return [];
    }
};

export const getCustomers = async () => {
    try {
        const res = await apiClient.get('/customers');
        return Array.isArray(res.data) ? res.data : (res.data?.data || res.data?.items || []);
    } catch (_) {
        return [];
    }
};

export const getProducts = async () => {
    try {
        const pageSize = 100;
        const all = [];
        const seen = new Set();
        for (let page = 1; page <= 50; page++) {
            const res = await apiClient.get(`/products?page=${page}&page_size=${pageSize}&include_inactive=true`);
            const list = Array.isArray(res.data) ? res.data : (res.data?.data || res.data?.items || []);
            let added = 0;
            for (const item of list) {
                if (item?.id != null) {
                    if (!seen.has(item.id)) {
                        seen.add(item.id);
                        all.push(item);
                        added++;
                    }
                } else {
                    all.push(item);
                    added++;
                }
            }
            const total = res.data?.total;
            if (list.length < pageSize || added === 0 || (total != null && all.length >= Number(total))) {
                break;
            }
        }
        return all;
    } catch (_) {
        return [];
    }
};

export default {
    createInvoice,
    updateInvoiceCustomer,
    searchInvoices,
    getInvoices,
    getInvoiceById,
    getInvoice,
    getInvoiceByOrderId,
    getInvoicePdf,
    downloadInvoicePdf,
    previewInvoicePdf,
    getInvoiceThermal,
    getInvoiceThermalReceipt,
    reprintInvoice,
    generateInvoiceAsync,
    getInvoiceByNumber,
    getInvoicePdfStatus,
    voidInvoice,
    sendInvoiceWhatsApp,
    sendInvoiceWhatsapp,
    getStores,
    getCustomers,
    getProducts,
    getCart,
    returnOrder,
    returnInvoiceItem,
};
