import apiClient from './api';

/**
 * Document Settings Service
 * Connects to /api/v1/document-settings endpoints
 * Aligned with OpenAPI specifications
 */

/**
 * Normalizes logo URLs: converts relative backend paths to absolute URLs,
 * handles edge cases like "null" / "undefined" / "Logo", and ensures secure image URLs.
 */
export const normalizeLogoUrl = (url) => {
    if (!url || typeof url !== 'string') return null;
    const trimmed = url.trim();
    if (!trimmed || trimmed === 'null' || trimmed === 'undefined' || trimmed === 'false' || trimmed.toLowerCase() === 'logo') {
        return null;
    }
    if (trimmed.startsWith('data:image/') || trimmed.startsWith('blob:')) {
        return trimmed;
    }
    if (/^https?:\/\//i.test(trimmed)) {
        return trimmed;
    }

    // Relative upload path: prepend backend API host
    const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    const rawApiUrl = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_URL) || 'https://api-testing.myretailos.com/api/v1';
    const apiOrigin = rawApiUrl.replace(/\/api\/v1\/?$/, '').replace(/\/+$/, '');
    return `${apiOrigin}${cleanPath}`;
};

export const getEffectiveBranding = async (storeId = null) => {
    try {
        const params = storeId ? { store_id: Number(storeId) } : {};
        const response = await apiClient.get('/document-settings/effective', { params });
        const data = response.data;
        if (data && typeof data === 'object') {
            return {
                ...data,
                logo_url: normalizeLogoUrl(data.logo_url),
            };
        }
        return data;
    } catch (e) {
        console.warn('[documentSettingsService] getEffectiveBranding fallback:', e?.message || e);
        return {
            business_name: '',
            gstin: '',
            is_gst_registered: false,
            show_gstin: false,
            address: '',
            phone: '',
            email: '',
            website: '',
            logo_url: null,
            footer_text: '',
            terms_and_conditions: '',
            invoice_prefix: 'INV',
        };
    }
};

export const getDocumentSetting = async (storeId = null) => {
    try {
        const params = storeId ? { store_id: Number(storeId) } : {};
        const response = await apiClient.get('/document-settings', { params });
        return response.data;
    } catch (e) {
        console.warn('[documentSettingsService] getDocumentSetting fallback:', e?.message || e);
        return null;
    }
};

export const updateDocumentSetting = async (settings, storeId = null) => {
    const params = storeId ? { store_id: Number(storeId) } : {};
    const response = await apiClient.put('/document-settings', settings, { params });
    return response.data;
};

export const previewDocument = async (params = {}) => {
    const response = await apiClient.get('/document-settings/preview', { params });
    return response.data;
};

export const uploadDocumentLogo = async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post('/document-settings/logo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
};

export const deleteDocumentLogo = async () => {
    const response = await apiClient.delete('/document-settings/logo');
    return response.data;
};

