import apiClient from '../api/axios';
import { getSelectedStoreId } from '../context/StoreContext';

const storeParams = () => {
    const id = Number(getSelectedStoreId());
    return Number.isInteger(id) && id > 0 ? { store_id: id } : {};
};

export const saveWhatsAppSettings = async (payload) =>
    (await apiClient.put('/whatsapp/settings', payload, { params: storeParams() })).data;

export const listKhataFollowups = async (params = {}) =>
    (await apiClient.get('/whatsapp/khata/followups', {
        params: { ...storeParams(), page: 1, page_size: 20, ...params },
    })).data;

export const processKhataReply = async (customerId, reply) =>
    (await apiClient.post('/whatsapp/khata/process-reply', {
        customer_id: Number(customerId),
        reply_message: reply.trim(),
    }, { params: storeParams() })).data;

export const scanGroceryImage = async (file, { phone, autoCreateOrder, upload }) => {
    const params = storeParams();
    if (upload) {
        const data = new FormData();
        data.append('file', file);
        return (await apiClient.post('/whatsapp/ocr-grocery-list/upload', data, {
            params: {
                ...params,
                ...(phone ? { recipient_phone: phone } : {}),
                auto_create_order: autoCreateOrder,
            },
        })).data;
    }
    const imageBase64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = () => reject(new Error('Could not read image.'));
        reader.readAsDataURL(file);
    });
    return (await apiClient.post('/whatsapp/ocr-grocery-list', {
        image_base64: imageBase64,
        mime_type: file.type || 'image/jpeg',
        ...(phone ? { recipient_phone: phone } : {}),
        auto_create_order: autoCreateOrder,
        ...params,
    })).data;
};

export const submitCustomerReturn = async (payload) =>
    (await apiClient.post('/support/returns/initiate', payload)).data;
