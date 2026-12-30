import apiClient from '../api/axios';
import { getSelectedStoreId } from '../context/StoreContext';

const withStoreParam = (params = {}) => {
    const next = { ...(params || {}) };
    const rawSid = next.store_id ?? getSelectedStoreId();
    const sid = Number(rawSid);
    if (Number.isInteger(sid) && sid > 0) {
        next.store_id = sid;
    } else {
        delete next.store_id;
    }
    return next;
};

/**
 * Normalize Indian phone numbers for WhatsApp endpoints (10-digit or +91).
 */
export const normalizeWhatsAppPhone = (phone) => {
    if (!phone) return '';
    const cleaned = String(phone).replace(/[\s\-()]/g, '');
    return cleaned;
};

export const getWhatsAppSettings = async (storeId = null) => {
    const params = withStoreParam(storeId ? { store_id: storeId } : {});
    const response = await apiClient.get('/whatsapp/settings', { params });
    return response.data;
};

export const updateWhatsAppSettings = async (payload, storeId = null) => {
    const params = withStoreParam(storeId ? { store_id: storeId } : {});
    const response = await apiClient.put('/whatsapp/settings', payload, { params });
    return response.data;
};

export const testWhatsAppConnection = async ({ recipient_phone, template_name = null }, storeId = null) => {
    const params = withStoreParam(storeId ? { store_id: storeId } : {});
    const body = {
        recipient_phone: normalizeWhatsAppPhone(recipient_phone),
        ...(template_name ? { template_name } : {}),
    };
    const response = await apiClient.post('/whatsapp/test', body, { params });
    return response.data;
};

export const sendWhatsAppMessage = async ({ phone, message, store_id = null }) => {
    const sid = Number(store_id ?? getSelectedStoreId());
    const resolvedStoreId = Number.isInteger(sid) && sid > 0 ? sid : null;
    const params = resolvedStoreId ? { store_id: resolvedStoreId } : {};
    const body = {
        phone: normalizeWhatsAppPhone(phone),
        message: String(message || '').trim(),
        ...(resolvedStoreId ? { store_id: resolvedStoreId } : {}),
    };
    const response = await apiClient.post('/whatsapp/send', body, { params });
    return response.data;
};

export const sendWhatsAppInvoice = async (invoiceId, { recipient_phone = null, custom_message = null } = {}) => {
    if (!invoiceId) {
        throw new Error('Invoice ID is required to send via WhatsApp.');
    }
    const body = {};
    if (recipient_phone && String(recipient_phone).trim()) {
        body.recipient_phone = normalizeWhatsAppPhone(recipient_phone);
    }
    if (custom_message && String(custom_message).trim()) {
        body.custom_message = String(custom_message).trim();
    }
    const response = await apiClient.post(
        `/whatsapp/send-invoice/${encodeURIComponent(invoiceId)}`,
        Object.keys(body).length > 0 ? body : null
    );
    return response.data;
};

export const getWhatsAppLogs = async (params = {}) => {
    const response = await apiClient.get('/whatsapp/logs', {
        params: withStoreParam({
            page: 1,
            page_size: 50,
            ...params,
        }),
    });
    return response.data;
};

export const sendWhatsAppCampaign = async ({
    campaign_id = null,
    channel = 'whatsapp',
    customer_ids,
    communication_type = 'PROMOTIONAL',
    message,
}) => {
    const body = {
        channel,
        customer_ids: Array.isArray(customer_ids) ? customer_ids.map(Number).filter(Boolean) : [],
        communication_type,
        message: String(message || '').trim(),
        ...(campaign_id ? { campaign_id: Number(campaign_id) } : {}),
    };
    const response = await apiClient.post('/customers/campaigns/send', body);
    return response.data;
};

export const getNotificationTemplates = async (params = {}) => {
    const response = await apiClient.get('/notification-templates', {
        params: {
            include_platform_defaults: true,
            is_active: true,
            page: 1,
            page_size: 50,
            ...params,
        },
    });
    return response.data;
};

export const getKhataPendingCustomers = async (params = {}) => {
    const response = await apiClient.get('/whatsapp/khata/pending', {
        params: withStoreParam(params),
    });
    return response.data;
};

export const sendKhataReminder = async (customerId, { custom_note = null } = {}, storeId = null) => {
    const params = withStoreParam(storeId ? { store_id: storeId } : {});
    const body = custom_note ? { customer_id: Number(customerId), custom_note } : null;
    const response = await apiClient.post(
        `/whatsapp/khata/send-reminder/${encodeURIComponent(customerId)}`,
        body,
        { params }
    );
    return response.data;
};

export const broadcastKhataReminders = async ({ min_balance = 100, store_id = null } = {}) => {
    const sid = Number(store_id ?? getSelectedStoreId());
    const body = {
        min_balance: Number(min_balance) || 100,
        ...(Number.isInteger(sid) && sid > 0 ? { store_id: sid } : {}),
    };
    const response = await apiClient.post('/whatsapp/khata/broadcast-reminders', body);
    return response.data;
};

export const getKhataFollowups = async (params = {}) => {
    const response = await apiClient.get('/whatsapp/khata/followups', {
        params: withStoreParam({
            page: 1,
            page_size: 50,
            ...params,
        }),
    });
    return response.data;
};

export const verifyWhatsAppWebhook = async ({ verify_token, challenge, mode = 'subscribe' } = {}) => {
    const response = await apiClient.get('/whatsapp/webhook', { params: { 'hub.mode': mode, 'hub.verify_token': verify_token, 'hub.challenge': challenge } });
    return response.data;
};

export const receiveWhatsAppWebhook = async (payload) => {
    const response = await apiClient.post('/whatsapp/webhook', payload);
    return response.data;
};

export const simulateConversationalOrder = async ({ phone, message, sender_name = null, store_id = null }) => {
    const sid = Number(store_id ?? getSelectedStoreId());
    const body = {
        phone: normalizeWhatsAppPhone(phone),
        message: String(message || '').trim(),
        ...(sender_name ? { sender_name } : {}),
        ...(Number.isInteger(sid) && sid > 0 ? { store_id: sid } : {}),
    };
    const response = await apiClient.post('/whatsapp/conversational-order', body);
    return response.data;
};
