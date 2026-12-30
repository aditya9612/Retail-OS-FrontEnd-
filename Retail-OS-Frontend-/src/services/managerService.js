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
 * 7. Store End-of-Day (EOD) Financial Close (Legacy /stores/{id}/eod-close)
 * POST /api/v1/stores/{store_id}/eod-close
 */
export const performStoreEodClose = async (storeId, payload = {}) => {
    if (!storeId) throw new Error('Store ID is required for EOD close.');
    const body = cleanParams(payload);
    const res = await apiClient.post(`/stores/${encodeURIComponent(storeId)}/eod-close`, body);
    return res.data;
};

/**
 * 8. Store EOD Reports History (Legacy /stores/{id}/eod-reports)
 * GET /api/v1/stores/{store_id}/eod-reports
 */
export const getStoreEodReports = async (storeId, { page = 1, page_size = 20 } = {}) => {
    if (!storeId) throw new Error('Store ID is required for EOD reports.');
    const res = await apiClient.get(`/stores/${encodeURIComponent(storeId)}/eod-reports`, {
        params: { page, page_size },
    });
    return res.data;
};

const extractDownloadFilename = (headers, fallbackFilename) => {
    const disposition = headers?.['content-disposition'] || '';
    const match = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/i);
    return match?.[1]?.replace(/['"]/g, '') || fallbackFilename;
};

/**
 * 9. Store Operations EOD Closing History
 * GET /api/v1/store-operations/eod/history
 */
export const getStoreOperationsEodHistory = async ({
    store_id,
    date_from,
    date_to,
    status,
    page = 1,
    page_size = 20,
} = {}) => {
    const params = cleanParams({ store_id, date_from, date_to, status, page, page_size });
    const res = await apiClient.get('/store-operations/eod/history', { params });
    return res.data;
};

/**
 * 10. Store Operations EOD Status
 * GET /api/v1/store-operations/eod/status
 */
export const getStoreOperationsEodStatus = async ({ store_id, eod_date } = {}) => {
    const params = cleanParams({ store_id, eod_date });
    const res = await apiClient.get('/store-operations/eod/status', { params });
    return res.data;
};

/**
 * 11. Close Store End-of-Day (EOD)
 * POST /api/v1/store-operations/eod/close
 */
export const closeStoreOperationsEod = async (payload = {}, { store_id } = {}) => {
    const params = cleanParams({ store_id });
    const body = cleanParams(payload);
    const res = await apiClient.post('/store-operations/eod/close', body, { params });
    return res.data;
};

/**
 * 12. Reopen Store End-of-Day (EOD)
 * POST /api/v1/store-operations/eod/reopen
 */
export const reopenStoreOperationsEod = async (payload = {}, { store_id } = {}) => {
    const params = cleanParams({ store_id });
    const body = cleanParams(payload);
    const res = await apiClient.post('/store-operations/eod/reopen', body, { params });
    return res.data;
};

/**
 * 13. Full EOD Report (Cash Closing + Pending Monitoring)
 * GET /api/v1/store-operations/eod-report
 */
export const getStoreOperationsEodReport = async ({ store_id, eod_date } = {}) => {
    const params = cleanParams({ store_id, eod_date });
    const res = await apiClient.get('/store-operations/eod-report', { params });
    return res.data;
};

/**
 * 14. Export EOD Report CSV
 * GET /api/v1/store-operations/eod-report/export
 */
export const exportStoreOperationsEodReport = async ({ store_id, eod_date } = {}) => {
    const params = cleanParams({ store_id, eod_date });
    const res = await apiClient.get('/store-operations/eod-report/export', {
        params,
        responseType: 'blob',
    });
    return {
        blob: res.data,
        filename: extractDownloadFilename(
            res.headers,
            `eod_report_${eod_date || new Date().toISOString().slice(0, 10)}.csv`
        ),
    };
};

/**
 * 14b. Daily Cash Closing / Reconciliation
 * GET /api/v1/store-operations/cash-closing
 */
export const getStoreOperationsCashClosing = async ({ store_id, eod_date } = {}) => {
    const params = cleanParams({ store_id, eod_date });
    const res = await apiClient.get('/store-operations/cash-closing', { params });
    return res.data;
};

/**
 * 15. Manager Daily Sales Report
 * GET /api/v1/manager/reports/daily-sales
 */
export const getManagerDailySalesReport = async ({ start_date, end_date } = {}) => {
    const params = cleanParams({ start_date, end_date });
    const res = await apiClient.get('/manager/reports/daily-sales', { params });
    return res.data;
};

/**
 * 16. Export Manager Daily Sales Report CSV
 * GET /api/v1/manager/reports/daily-sales/export
 */
export const exportManagerDailySalesCsv = async ({ start_date, end_date } = {}) => {
    const params = cleanParams({ start_date, end_date });
    const res = await apiClient.get('/manager/reports/daily-sales/export', {
        params,
        responseType: 'blob',
    });
    return {
        blob: res.data,
        filename: extractDownloadFilename(
            res.headers,
            `daily_sales_${start_date || ''}_to_${end_date || ''}.csv`
        ),
    };
};

/**
 * 17. Manager Cash Variance Report
 * GET /api/v1/manager/reports/cash-variance
 */
export const getManagerCashVarianceReport = async ({ report_date } = {}) => {
    const params = cleanParams({ report_date });
    const res = await apiClient.get('/manager/reports/cash-variance', { params });
    return res.data;
};

/**
 * 18. Export Manager Cash Variance Report CSV
 * GET /api/v1/manager/reports/cash-variance/export
 */
export const exportManagerCashVarianceCsv = async ({ report_date } = {}) => {
    const params = cleanParams({ report_date });
    const res = await apiClient.get('/manager/reports/cash-variance/export', {
        params,
        responseType: 'blob',
    });
    return {
        blob: res.data,
        filename: extractDownloadFilename(
            res.headers,
            `cash_variance_${report_date || new Date().toISOString().slice(0, 10)}.csv`
        ),
    };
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
    getStoreOperationsEodHistory,
    getStoreOperationsEodStatus,
    closeStoreOperationsEod,
    reopenStoreOperationsEod,
    getStoreOperationsEodReport,
    exportStoreOperationsEodReport,
    getStoreOperationsCashClosing,
    getManagerDailySalesReport,
    exportManagerDailySalesCsv,
    getManagerCashVarianceReport,
    exportManagerCashVarianceCsv,
};
