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

export const resetDocumentSettings = async (scope = 'document', storeId = null) => {
    const params = { scope };
    if (storeId) params.store_id = Number(storeId);
    const response = await apiClient.delete('/document-settings', { params });
    return response.data;
};

export const uploadDocumentAsset = async (file, assetType = 'logo', storeId = null) => {
    const formData = new FormData();
    formData.append('file', file);
    const params = { asset_type: assetType };
    if (storeId) params.store_id = Number(storeId);
    const response = await apiClient.post('/document-settings/upload-asset', formData, { params });
    return response.data;
};

export const toggleDocumentStatus = async (isOnline, storeId = null) => {
    const params = storeId ? { store_id: Number(storeId) } : {};
    const response = await apiClient.patch('/document-settings/toggle-status', { is_online: Boolean(isOnline) }, { params });
    return response.data;
};

export const deleteDocumentAsset = async (assetType = 'logo', storeId = null) => {
    const params = { asset_type: assetType };
    if (storeId) params.store_id = Number(storeId);
    const response = await apiClient.delete('/document-settings/asset', { params });
    return response.data;
};

export const getDocumentSeoDomain = async (storeId = null) => {
    const params = storeId ? { store_id: Number(storeId) } : {};
    const response = await apiClient.get('/document-settings/seo-domain', { params });
    return response.data;
};

export const updateDocumentSeoDomain = async (payload, storeId = null) => {
    const params = storeId ? { store_id: Number(storeId) } : {};
    const response = await apiClient.put('/document-settings/seo-domain', payload, { params });
    return response.data;
};

export const verifyDocumentSeoDomain = async (storeId = null) => {
    const params = storeId ? { store_id: Number(storeId) } : {};
    const response = await apiClient.post('/document-settings/seo-domain/verify', {}, { params });
    return response.data;
};

export const getDocumentPages = async (storeId = null) => {
    const params = storeId ? { store_id: Number(storeId) } : {};
    const response = await apiClient.get('/document-settings/pages', { params });
    return response.data;
};

export const updateDocumentPages = async (payload, storeId = null) => {
    const params = storeId ? { store_id: Number(storeId) } : {};
    const response = await apiClient.put('/document-settings/pages', payload, { params });
    return response.data;
};

export const getDocumentCustomPages = async (storeId = null) => {
    const params = storeId ? { store_id: Number(storeId) } : {};
    const response = await apiClient.get('/document-settings/custom-pages', { params });
    return response.data;
};

export const createDocumentCustomPage = async (payload, storeId = null) => {
    const params = storeId ? { store_id: Number(storeId) } : {};
    const response = await apiClient.post('/document-settings/custom-pages', payload, { params });
    return response.data;
};

export const updateDocumentCustomPage = async (pageId, payload, storeId = null) => {
    const params = storeId ? { store_id: Number(storeId) } : {};
    const response = await apiClient.put(`/document-settings/custom-pages/${pageId}`, payload, { params });
    return response.data;
};

export const deleteDocumentCustomPage = async (pageId, storeId = null) => {
    const params = storeId ? { store_id: Number(storeId) } : {};
    const response = await apiClient.delete(`/document-settings/custom-pages/${pageId}`, { params });
    return response.data;
};

export const getDocumentContactSocial = async (storeId = null) => {
    const params = storeId ? { store_id: Number(storeId) } : {};
    const response = await apiClient.get('/document-settings/contact-social', { params });
    return response.data;
};

export const updateDocumentContactSocial = async (payload, storeId = null) => {
    const params = storeId ? { store_id: Number(storeId) } : {};
    const response = await apiClient.put('/document-settings/contact-social', payload, { params });
    return response.data;
};

export const getDocumentAdvanced = async (storeId = null) => {
    const params = storeId ? { store_id: Number(storeId) } : {};
    const response = await apiClient.get('/document-settings/advanced', { params });
    return response.data;
};

export const updateDocumentAdvanced = async (payload, storeId = null) => {
    const params = storeId ? { store_id: Number(storeId) } : {};
    const response = await apiClient.put('/document-settings/advanced', payload, { params });
    return response.data;
};

export const getPublicDocumentSettings = async ({ storeId = null, subdomain = null } = {}) => {
    const params = {};
    if (storeId) params.store_id = Number(storeId);
    if (subdomain && String(subdomain).trim()) params.subdomain = String(subdomain).trim();
    const response = await apiClient.get('/document-settings/public', {
        params,
        headers: { Authorization: undefined },
    });
    return response.data;
};

export const getDocumentSequences = async (storeId = null) => {
    const params = storeId ? { store_id: Number(storeId) } : {};
    const response = await apiClient.get('/document-settings/sequences', { params });
    return response.data;
};

export const getDocumentPreviewBlob = async ({ doc_type = 'invoice', format = 'png', storeId = null } = {}) => {
    const params = {
        document_type: doc_type,
        mode: format === 'pdf' ? 'download' : 'preview',
    };
    if (storeId) params.store_id = Number(storeId);
    const response = await apiClient.get('/document-settings/preview', {
        params,
        responseType: 'blob',
    });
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

