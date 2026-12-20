import apiClient from './api';

const cleanParams = (obj = {}) => {
    const out = {};
    Object.entries(obj).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== '') {
            out[key] = val;
        }
    });
    return out;
};

const ALLOWED_OVERVIEW_PERIODS = new Set(['this_month', 'last_month', 'this_year']);

const normalizeOverviewPeriod = (val, fallback = 'this_month') => {
    const clean = String(val || '').trim();
    return ALLOWED_OVERVIEW_PERIODS.has(clean) ? clean : fallback;
};

/**
 * 1. Manager Overview (Single-call Dashboard payload)
 * GET /api/v1/manager/overview
 * Does NOT send store_id; backend resolves store from authenticated Manager.
 * @param {Object} [options]
 * @param {'this_month'|'last_month'|'this_year'} [options.period='this_month']
 * @param {'this_month'|'last_month'|'this_year'} [options.overview_period='this_year']
 * @param {number} [options.top_products_limit=10]
 */
export const getManagerOverview = async ({
    period = 'this_month',
    overview_period = 'this_year',
    top_products_limit = 10,
} = {}) => {
    const limitNum = Number(top_products_limit);
    const clampedLimit = Number.isFinite(limitNum)
        ? Math.min(100, Math.max(1, Math.trunc(limitNum)))
        : 10;

    const params = cleanParams({
        period: normalizeOverviewPeriod(period, 'this_month'),
        overview_period: normalizeOverviewPeriod(overview_period, 'this_year'),
        top_products_limit: clampedLimit,
    });
    const res = await apiClient.get('/manager/overview', { params });
    return res.data;
};

/**
 * 2. Supervisor 4-digit PIN Verification
 * POST /api/v1/auth/verify-supervisor-pin
 * @param {Object} payload - { supervisor_pin, action: 'price_override'|'sale_void'|'discount', resource_id }
 */
export const verifySupervisorPin = async ({ supervisor_pin, action, resource_id }) => {
    const res = await apiClient.post('/auth/verify-supervisor-pin', {
        supervisor_pin: String(supervisor_pin || '').trim(),
        action,
        resource_id: Number(resource_id),
    });
    return res.data;
};

/**
 * 3. Sales List (POS Sales)
 * GET /api/v1/sales
 */
export const getSales = async (params = {}) => {
    const cleaned = cleanParams(params);
    const res = await apiClient.get('/sales', { params: cleaned });
    return res.data;
};

/**
 * 4. Void POS Sale
 * POST /api/v1/sales/{sale_id}/void
 */
export const voidSale = async (saleId, { reason, supervisor_override_token } = {}) => {
    if (!saleId) throw new Error('Sale ID is required to void sale.');
    const body = cleanParams({
        reason: reason?.trim() || 'Voided by Store Manager',
        supervisor_override_token,
    });
    const res = await apiClient.post(`/sales/${encodeURIComponent(saleId)}/void`, body);
    return res.data;
};

/**
 * 5. Store-Scoped Audit Logs
 * GET /api/v1/audit-logs
 */
export const getAuditLogs = async (params = {}) => {
    const cleaned = cleanParams(params);
    const res = await apiClient.get('/audit-logs', { params: cleaned });
    return res.data;
};

/**
 * 6. Cashier Productivity & Cash Variance Report
 * GET /api/v1/reports/cashier-performance
 */
export const getCashierPerformanceReport = async ({ store_id, start_date, end_date } = {}) => {
    const params = cleanParams({ store_id, start_date, end_date });
    const res = await apiClient.get('/reports/cashier-performance', { params });
    return res.data;
};

/**
 * 7. Store End-of-Day (EOD) Financial Close
 * POST /api/v1/stores/{store_id}/eod-close
 */
export const performStoreEodClose = async (storeId, payload = {}) => {
    if (!storeId) throw new Error('Store ID is required for EOD close.');
    const body = cleanParams(payload);
    const res = await apiClient.post(`/stores/${encodeURIComponent(storeId)}/eod-close`, body);
    return res.data;
};

/**
 * 8. Store EOD Reports History
 * GET /api/v1/stores/{store_id}/eod-reports
 */
export const getStoreEodReports = async (storeId, { page = 1, page_size = 20 } = {}) => {
    if (!storeId) throw new Error('Store ID is required for EOD reports.');
    const res = await apiClient.get(`/stores/${encodeURIComponent(storeId)}/eod-reports`, {
        params: { page, page_size },
    });
    return res.data;
};

export default {
    getManagerOverview,
    verifySupervisorPin,
    getSales,
    voidSale,
    getAuditLogs,
    getCashierPerformanceReport,
    performStoreEodClose,
    getStoreEodReports,
};
