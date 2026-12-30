import apiClient from '../api/axios';
import { getSelectedStoreId } from '../context/StoreContext';

const resolveStoreId = (storeId) => {
    const raw = storeId ?? getSelectedStoreId();
    const num = Number(raw);
    return Number.isInteger(num) && num > 0 ? num : null;
};

export const getSupportStores = async (params = {}) => {
    const response = await apiClient.get('/support/stores', {
        params: {
            page: 1,
            page_size: 20,
            ...params,
        },
    });
    return response.data;
};

export const sendSupportChatQuery = async ({
    query,
    customer_phone = null,
    order_number = null,
    session_id = null,
    tenant_id = null,
    store_id = null,
    language = 'mr',
}) => {
    const sid = resolveStoreId(store_id);
    const body = {
        query: String(query || '').trim(),
        language: language || 'mr',
        ...(customer_phone && String(customer_phone).trim() ? { customer_phone: String(customer_phone).trim() } : {}),
        ...(order_number && String(order_number).trim() ? { order_number: String(order_number).trim() } : {}),
        ...(session_id ? { session_id } : {}),
        ...(tenant_id ? { tenant_id: Number(tenant_id) } : {}),
        ...(sid ? { store_id: sid } : {}),
    };
    const response = await apiClient.post('/support/chat', body);
    return response.data;
};

export const trackSupportOrder = async (orderNumber, { phone, order_id = null, tenant_id = null, lang = 'mr' }) => {
    const response = await apiClient.get(`/support/track-order/${encodeURIComponent(orderNumber)}`, {
        params: {
            phone,
            lang,
            ...(order_id ? { order_id: Number(order_id) } : {}),
            ...(tenant_id ? { tenant_id: Number(tenant_id) } : {}),
        },
    });
    return response.data;
};

export const lookupSupportInvoice = async (orderOrInvoiceNumber, { phone, order_id = null, tenant_id = null }) => {
    const response = await apiClient.get(`/support/invoice/${encodeURIComponent(orderOrInvoiceNumber)}`, {
        params: {
            phone,
            ...(order_id ? { order_id: Number(order_id) } : {}),
            ...(tenant_id ? { tenant_id: Number(tenant_id) } : {}),
        },
    });
    return response.data;
};

export const initiateSupportReturn = async (payload) => {
    const response = await apiClient.post('/support/returns/initiate', payload);
    return response.data;
};

export const getSupportFaq = async ({ tenant_id = null, store_id = null, phone = null, lang = 'mr' } = {}) => {
    const sid = resolveStoreId(store_id);
    const response = await apiClient.get('/support/faq', {
        params: {
            lang,
            ...(tenant_id ? { tenant_id: Number(tenant_id) } : {}),
            ...(sid ? { store_id: sid } : {}),
            ...(phone ? { phone } : {}),
        },
    });
    return response.data;
};

export const getSupportWidgetConfig = async (mode = 'json') => {
    const response = await apiClient.get('/support/widget', {
        params: { mode },
    });
    return response.data;
};
