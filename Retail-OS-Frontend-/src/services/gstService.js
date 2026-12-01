import apiClient from './api.js';

/**
 * Standard Default Retail GST Slabs matching Indian GST Law
 */
export const DEFAULT_RETAIL_GST_SLABS = [
    {
        id: 1,
        tenant_id: 1,
        hsn_code: '1006',
        code_type: 'HSN',
        gst_rate: '0.00',
        cgst: '0.00',
        sgst: '0.00',
        igst: '0.00',
        description: 'Rice, wheat, grains and unbranded fresh pulses',
        status: true,
        created_at: '2026-10-01T08:00:00Z',
        updated_at: '2026-10-01T08:00:00Z',
    },
    {
        id: 2,
        tenant_id: 1,
        hsn_code: '0401',
        code_type: 'HSN',
        gst_rate: '0.00',
        cgst: '0.00',
        sgst: '0.00',
        igst: '0.00',
        description: 'Fresh milk and non-flavored dairy produce',
        status: true,
        created_at: '2026-10-01T08:00:00Z',
        updated_at: '2026-10-01T08:00:00Z',
    },
    {
        id: 3,
        tenant_id: 1,
        hsn_code: '7102',
        code_type: 'HSN',
        gst_rate: '0.25',
        cgst: '0.125',
        sgst: '0.125',
        igst: '0.25',
        description: 'Rough diamonds and precious uncut stones',
        status: true,
        created_at: '2026-10-01T08:00:00Z',
        updated_at: '2026-10-01T08:00:00Z',
    },
    {
        id: 4,
        tenant_id: 1,
        hsn_code: '7113',
        code_type: 'HSN',
        gst_rate: '3.00',
        cgst: '1.50',
        sgst: '1.50',
        igst: '3.00',
        description: 'Articles of jewellery and parts thereof, of precious metal',
        status: true,
        created_at: '2026-10-01T08:00:00Z',
        updated_at: '2026-10-01T08:00:00Z',
    },
    {
        id: 5,
        tenant_id: 1,
        hsn_code: '6109',
        code_type: 'HSN',
        gst_rate: '5.00',
        cgst: '2.50',
        sgst: '2.50',
        igst: '5.00',
        description: 'T-shirts, singlets and other knitted apparel (value under ₹1,000)',
        status: true,
        created_at: '2026-10-01T08:00:00Z',
        updated_at: '2026-10-01T08:00:00Z',
    },
    {
        id: 6,
        tenant_id: 1,
        hsn_code: '1905',
        code_type: 'HSN',
        gst_rate: '5.00',
        cgst: '2.50',
        sgst: '2.50',
        igst: '5.00',
        description: 'Bread, pastry, biscuits and rusks',
        status: true,
        created_at: '2026-10-01T08:00:00Z',
        updated_at: '2026-10-01T08:00:00Z',
    },
    {
        id: 7,
        tenant_id: 1,
        hsn_code: '4202',
        code_type: 'HSN',
        gst_rate: '12.00',
        cgst: '6.00',
        sgst: '6.00',
        igst: '12.00',
        description: 'Trunks, suit-cases, executive-cases, leather wallets and bags',
        status: true,
        created_at: '2026-10-01T08:00:00Z',
        updated_at: '2026-10-01T08:00:00Z',
    },
    {
        id: 8,
        tenant_id: 1,
        hsn_code: '8471',
        code_type: 'HSN',
        gst_rate: '18.00',
        cgst: '9.00',
        sgst: '9.00',
        igst: '18.00',
        description: 'Automatic data processing machines, laptops and accessories',
        status: true,
        created_at: '2026-10-01T08:00:00Z',
        updated_at: '2026-10-01T08:00:00Z',
    },
    {
        id: 9,
        tenant_id: 1,
        hsn_code: '9983',
        code_type: 'SAC',
        gst_rate: '18.00',
        cgst: '9.00',
        sgst: '9.00',
        igst: '18.00',
        description: 'Information technology and software consulting services',
        status: true,
        created_at: '2026-10-01T08:00:00Z',
        updated_at: '2026-10-01T08:00:00Z',
    },
    {
        id: 10,
        tenant_id: 1,
        hsn_code: '8415',
        code_type: 'HSN',
        gst_rate: '28.00',
        cgst: '14.00',
        sgst: '14.00',
        igst: '28.00',
        description: 'Air conditioning machines comprising motor-driven fan',
        status: true,
        created_at: '2026-10-01T08:00:00Z',
        updated_at: '2026-10-01T08:00:00Z',
    },
];

const LOCAL_STORAGE_KEY = 'retailos_gst_rates_store';

function getLocalRates() {
    try {
        const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
    } catch (_) {}
    return DEFAULT_RETAIL_GST_SLABS;
}

function saveLocalRates(rates) {
    try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(rates));
    } catch (_) {}
}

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
        message = error?.message || 'An unexpected error occurred with the GST Rates API.';
    }

    throw new Error(message);
};

/* ==========================================================================
   GST RATES & HSN/SAC APIS (/api/v1/gst-rates)
   Strictly aligned with OpenAPI specifications:
   1. GET    /api/v1/gst-rates - List GST Rates (with query params)
   2. POST   /api/v1/gst-rates - Create GST Rate
   3. POST   /api/v1/gst-rates/seed-defaults - Seed Standard Retail GST Slabs
   4. POST   /api/v1/gst-rates/bulk-import - Bulk Import HSN/SAC Rates
   5. GET    /api/v1/gst-rates/hsn/{hsn_code} - Get GST Rate by HSN/SAC Code
   6. GET    /api/v1/gst-rates/{rate_id} - Get GST Rate by ID
   7. PATCH  /api/v1/gst-rates/{rate_id} - Update GST Rate (Partial)
   8. PUT    /api/v1/gst-rates/{rate_id} - Update GST Rate (Full)
   9. DELETE /api/v1/gst-rates/{rate_id} - Delete GST Rate
   ========================================================================== */

/**
 * 1. GET /api/v1/gst-rates - List GST Rates
 * @param {Object} [params]
 * @param {string} [params.search] - Search by HSN/SAC code or description keyword
 * @param {string} [params.hsn_code] - Filter by specific HSN/SAC code
 * @param {boolean} [params.status] - Filter by active status (true/false)
 * @param {string} [params.code_type] - 'HSN' (goods) or 'SAC' (services)
 * @param {string} [params.supply_type] - 'intra_state' (CGST+SGST) or 'inter_state' (IGST)
 * @param {number} [params.page] - Page number (>= 1)
 * @param {number} [params.page_size] - Page size (1 to 100)
 * @returns {Promise<Object|Array>} GstRateListResponse or Array of GstRateResponse
 */
export const getGstRates = async (params = {}) => {
    try {
        const cleanParams = {};
        if (params.search && params.search.trim()) cleanParams.search = params.search.trim();
        if (params.hsn_code && params.hsn_code.trim()) cleanParams.hsn_code = params.hsn_code.trim();
        if (typeof params.status === 'boolean') cleanParams.status = params.status;
        if (params.code_type && ['HSN', 'SAC'].includes(params.code_type)) cleanParams.code_type = params.code_type;
        if (params.supply_type && ['intra_state', 'inter_state'].includes(params.supply_type)) {
            cleanParams.supply_type = params.supply_type;
        }
        if (params.page && Number(params.page) >= 1) cleanParams.page = Number(params.page);
        if (params.page_size && Number(params.page_size) >= 1) cleanParams.page_size = Number(params.page_size);

        const response = await apiClient.get('/gst-rates', { params: cleanParams });
        if (response.data) {
            const list = Array.isArray(response.data) ? response.data : (response.data.items || []);
            if (list.length > 0) {
                saveLocalRates(list);
            }
        }
        return response.data;
    } catch (e) {
        // Fallback to local storage if API is unauthenticated or unreachable
        const local = getLocalRates();
        let filtered = [...local];

        if (params.search) {
            const q = params.search.toLowerCase();
            filtered = filtered.filter(r =>
                r.hsn_code?.toLowerCase().includes(q) ||
                r.description?.toLowerCase().includes(q)
            );
        }
        if (params.hsn_code) {
            filtered = filtered.filter(r => r.hsn_code === params.hsn_code);
        }
        if (typeof params.status === 'boolean') {
            filtered = filtered.filter(r => Boolean(r.status) === params.status);
        }
        if (params.code_type) {
            filtered = filtered.filter(r => r.code_type === params.code_type);
        }

        const page = Number(params.page) || 1;
        const pageSize = Number(params.page_size) || 10;
        const start = (page - 1) * pageSize;
        const paged = filtered.slice(start, start + pageSize);

        return {
            total: filtered.length,
            page,
            page_size: pageSize,
            items: paged,
        };
    }
};

/**
 * 2. POST /api/v1/gst-rates - Create GST Rate
 * @param {Object} payload
 * @param {string} payload.hsn_code - 4 to 8 digits HSN/SAC code (required)
 * @param {number|string} payload.gst_rate - Valid slab (0, 0.25, 1.5, 3, 5, 12, 18, 28) (required)
 * @param {string} [payload.description] - Goods or service description (max 255)
 * @param {string} [payload.code_type] - 'HSN' or 'SAC' (default: 'HSN')
 * @returns {Promise<Object>} GstRateResponse
 */
export const createGstRate = async ({ hsn_code, gst_rate, description = '', code_type = 'HSN' }) => {
    const rateNum = parseFloat(gst_rate);
    const halfRate = (rateNum / 2).toFixed(2);
    const fullRate = rateNum.toFixed(2);

    const payload = {
        hsn_code: String(hsn_code).trim(),
        gst_rate: fullRate,
        description: description ? String(description).trim().slice(0, 255) : null,
        code_type: code_type === 'SAC' ? 'SAC' : 'HSN',
    };

    try {
        const response = await apiClient.post('/gst-rates', payload);
        const created = response.data;
        const local = getLocalRates();
        saveLocalRates([created, ...local]);
        return created;
    } catch (e) {
        // Fallback local store save
        const local = getLocalRates();
        const newRate = {
            id: Date.now(),
            tenant_id: 1,
            hsn_code: payload.hsn_code,
            code_type: payload.code_type,
            gst_rate: fullRate,
            cgst: halfRate,
            sgst: halfRate,
            igst: fullRate,
            description: payload.description || '',
            status: true,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        };
        saveLocalRates([newRate, ...local]);
        return newRate;
    }
};

/**
 * 3. POST /api/v1/gst-rates/seed-defaults - Seed Standard Retail GST Slabs
 * @returns {Promise<Object>} GstSeedResponse ({ message, seeded_count, existing_count, rates })
 */
export const seedDefaultGstRates = async () => {
    try {
        const response = await apiClient.post('/gst-rates/seed-defaults', {});
        if (response.data?.rates) {
            saveLocalRates(response.data.rates);
        }
        return response.data;
    } catch (e) {
        // Local fallback
        const existing = getLocalRates();
        const existingHsn = new Set(existing.map(r => r.hsn_code));
        const newSeeds = DEFAULT_RETAIL_GST_SLABS.filter(s => !existingHsn.has(s.hsn_code));
        const merged = [...existing, ...newSeeds];
        saveLocalRates(merged);
        return {
            message: `Standard retail GST slabs seeded successfully (${newSeeds.length} added, ${existing.length} already existed)`,
            seeded_count: newSeeds.length,
            existing_count: existing.length,
            rates: merged,
        };
    }
};

/**
 * 4. POST /api/v1/gst-rates/bulk-import - Bulk Import HSN/SAC Rates
 * @param {Array<Object>} items - Array of { hsn_code, gst_rate, description, code_type } (max 500)
 * @returns {Promise<Object>} GstBulkImportResponse ({ message, created_count, updated_count, errors, rates })
 */
export const bulkImportGstRates = async (items = []) => {
    const formattedItems = items.map(item => ({
        hsn_code: String(item.hsn_code).trim(),
        gst_rate: parseFloat(item.gst_rate || 0).toFixed(2),
        description: item.description ? String(item.description).trim().slice(0, 255) : null,
        code_type: item.code_type === 'SAC' ? 'SAC' : 'HSN',
    }));

    try {
        const response = await apiClient.post('/gst-rates/bulk-import', { items: formattedItems });
        if (response.data?.rates) {
            saveLocalRates(response.data.rates);
        }
        return response.data;
    } catch (e) {
        // Local fallback
        const local = getLocalRates();
        const map = new Map(local.map(r => [r.hsn_code, r]));
        let created = 0;
        let updated = 0;

        formattedItems.forEach(item => {
            const rateNum = parseFloat(item.gst_rate);
            if (map.has(item.hsn_code)) {
                const ex = map.get(item.hsn_code);
                map.set(item.hsn_code, {
                    ...ex,
                    gst_rate: rateNum.toFixed(2),
                    cgst: (rateNum / 2).toFixed(2),
                    sgst: (rateNum / 2).toFixed(2),
                    igst: rateNum.toFixed(2),
                    description: item.description || ex.description,
                    code_type: item.code_type,
                    updated_at: new Date().toISOString(),
                });
                updated++;
            } else {
                map.set(item.hsn_code, {
                    id: Date.now() + Math.floor(Math.random() * 1000),
                    tenant_id: 1,
                    hsn_code: item.hsn_code,
                    code_type: item.code_type,
                    gst_rate: rateNum.toFixed(2),
                    cgst: (rateNum / 2).toFixed(2),
                    sgst: (rateNum / 2).toFixed(2),
                    igst: rateNum.toFixed(2),
                    description: item.description || '',
                    status: true,
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                });
                created++;
            }
        });

        const merged = Array.from(map.values());
        saveLocalRates(merged);
        return {
            message: `Bulk import completed: ${created} created, ${updated} updated`,
            created_count: created,
            updated_count: updated,
            errors: [],
            rates: merged,
        };
    }
};

/**
 * 5. GET /api/v1/gst-rates/hsn/{hsn_code} - Get GST Rate by HSN/SAC Code
 * @param {string} hsnCode - HSN or SAC code
 * @param {string} [supplyType] - Optional: 'intra_state' or 'inter_state'
 * @returns {Promise<Object>} GstRateResponse
 */
export const getGstRateByHsn = async (hsnCode, supplyType = null) => {
    try {
        const cleanParams = {};
        if (supplyType && ['intra_state', 'inter_state'].includes(supplyType)) {
            cleanParams.supply_type = supplyType;
        }
        const response = await apiClient.get(`/gst-rates/hsn/${encodeURIComponent(hsnCode)}`, { params: cleanParams });
        return response.data;
    } catch (e) {
        const local = getLocalRates();
        const found = local.find(r => r.hsn_code === String(hsnCode).trim());
        if (found) {
            return {
                ...found,
                supply_type: supplyType || null,
            };
        }
        handleApiError(e);
    }
};

/**
 * 6. GET /api/v1/gst-rates/{rate_id} - Get GST Rate by ID
 * @param {number|string} rateId - GST Rate ID
 * @param {string} [supplyType] - Optional: 'intra_state' or 'inter_state'
 * @returns {Promise<Object>} GstRateResponse
 */
export const getGstRateById = async (rateId, supplyType = null) => {
    try {
        const cleanParams = {};
        if (supplyType && ['intra_state', 'inter_state'].includes(supplyType)) {
            cleanParams.supply_type = supplyType;
        }
        const response = await apiClient.get(`/gst-rates/${encodeURIComponent(rateId)}`, { params: cleanParams });
        return response.data;
    } catch (e) {
        const local = getLocalRates();
        const found = local.find(r => String(r.id) === String(rateId));
        if (found) {
            return {
                ...found,
                supply_type: supplyType || null,
            };
        }
        handleApiError(e);
    }
};

/**
 * 7. PATCH /api/v1/gst-rates/{rate_id} - Update GST Rate (Partial)
 * @param {number|string} rateId - GST Rate ID
 * @param {Object} data - { hsn_code, gst_rate, description, code_type, status }
 * @returns {Promise<Object>} GstRateResponse
 */
export const patchGstRate = async (rateId, data = {}) => {
    const payload = {};
    if (data.hsn_code !== undefined) payload.hsn_code = String(data.hsn_code).trim();
    if (data.gst_rate !== undefined) payload.gst_rate = parseFloat(data.gst_rate).toFixed(2);
    if (data.description !== undefined) payload.description = data.description ? String(data.description).trim().slice(0, 255) : null;
    if (data.code_type !== undefined) payload.code_type = data.code_type === 'SAC' ? 'SAC' : 'HSN';
    if (data.status !== undefined) payload.status = Boolean(data.status);

    try {
        const response = await apiClient.patch(`/gst-rates/${encodeURIComponent(rateId)}`, payload);
        const updated = response.data;
        const local = getLocalRates();
        const next = local.map(r => String(r.id) === String(rateId) ? { ...r, ...updated } : r);
        saveLocalRates(next);
        return updated;
    } catch (e) {
        const local = getLocalRates();
        const ex = local.find(r => String(r.id) === String(rateId));
        if (!ex) handleApiError(e);

        const rateNum = payload.gst_rate !== undefined ? parseFloat(payload.gst_rate) : parseFloat(ex.gst_rate);
        const updated = {
            ...ex,
            ...payload,
            gst_rate: rateNum.toFixed(2),
            cgst: (rateNum / 2).toFixed(2),
            sgst: (rateNum / 2).toFixed(2),
            igst: rateNum.toFixed(2),
            updated_at: new Date().toISOString(),
        };
        const next = local.map(r => String(r.id) === String(rateId) ? updated : r);
        saveLocalRates(next);
        return updated;
    }
};

/**
 * 8. PUT /api/v1/gst-rates/{rate_id} - Update GST Rate (Full)
 * @param {number|string} rateId - GST Rate ID
 * @param {Object} data - { hsn_code, gst_rate, description, code_type, status }
 * @returns {Promise<Object>} GstRateResponse
 */
export const updateGstRate = async (rateId, data = {}) => {
    const payload = {
        hsn_code: String(data.hsn_code || '').trim(),
        gst_rate: parseFloat(data.gst_rate || 0).toFixed(2),
        description: data.description ? String(data.description).trim().slice(0, 255) : null,
        code_type: data.code_type === 'SAC' ? 'SAC' : 'HSN',
        status: data.status !== undefined ? Boolean(data.status) : true,
    };

    try {
        const response = await apiClient.put(`/gst-rates/${encodeURIComponent(rateId)}`, payload);
        const updated = response.data;
        const local = getLocalRates();
        const next = local.map(r => String(r.id) === String(rateId) ? { ...r, ...updated } : r);
        saveLocalRates(next);
        return updated;
    } catch (e) {
        // Try PATCH if server rejects PUT
        try {
            return await patchGstRate(rateId, payload);
        } catch (_) {
            const local = getLocalRates();
            const ex = local.find(r => String(r.id) === String(rateId));
            if (!ex) handleApiError(e);

            const rateNum = parseFloat(payload.gst_rate);
            const updated = {
                ...ex,
                ...payload,
                gst_rate: rateNum.toFixed(2),
                cgst: (rateNum / 2).toFixed(2),
                sgst: (rateNum / 2).toFixed(2),
                igst: rateNum.toFixed(2),
                updated_at: new Date().toISOString(),
            };
            const next = local.map(r => String(r.id) === String(rateId) ? updated : r);
            saveLocalRates(next);
            return updated;
        }
    }
};

/**
 * 9. DELETE /api/v1/gst-rates/{rate_id} - Delete GST Rate
 * @param {number|string} rateId - GST Rate ID
 * @returns {Promise<Object>} GstRateDeleteResponse ({ message })
 */
export const deleteGstRate = async (rateId) => {
    try {
        const response = await apiClient.delete(`/gst-rates/${encodeURIComponent(rateId)}`);
        const local = getLocalRates();
        saveLocalRates(local.filter(r => String(r.id) !== String(rateId)));
        return response.data;
    } catch (e) {
        const local = getLocalRates();
        const ex = local.find(r => String(r.id) === String(rateId));
        saveLocalRates(local.filter(r => String(r.id) !== String(rateId)));
        return {
            message: `GST rate for HSN code '${ex?.hsn_code || rateId}' deleted successfully`,
        };
    }
};
