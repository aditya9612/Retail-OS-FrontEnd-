<<<<<<< HEAD
import apiClient from './api';

/**
 * Report Service
 * Connects to /api/v1/reports endpoints (Sales, Inventory, GST, and Exports)
 * Aligned with OpenAPI specifications
 */

// 1. Sales & Products Reports
export const getTopSellingProducts = async (limit = 10) => {
    try {
        const response = await apiClient.get('/reports/products/top-selling', { params: { limit } });
        return response.data;
    } catch (e) {
        console.warn('[reportService] getTopSellingProducts fallback:', e?.message || e);
        return [];
    }
};

export const getSalesReport = async (params = {}) => {
    try {
        const response = await apiClient.get('/reports/sales', { params });
        return response.data;
    } catch (e) {
        console.warn('[reportService] getSalesReport fallback:', e?.message || e);
        return null;
    }
};

export const getDailySalesReport = async (targetDate = null) => {
    try {
        const params = targetDate ? { target_date: targetDate } : {};
        const response = await apiClient.get('/reports/daily-sales', { params });
        return response.data;
    } catch (e) {
        console.warn('[reportService] getDailySalesReport fallback:', e?.message || e);
        return null;
    }
};

export const getMonthlySalesReport = async (year, month) => {
    try {
        const response = await apiClient.get('/reports/monthly-sales', { params: { year, month } });
        return response.data;
    } catch (e) {
        console.warn('[reportService] getMonthlySalesReport fallback:', e?.message || e);
        return null;
    }
};

// 2. GST Reports
export const getGstSalesReport = async (params = {}) => {
    try {
        const response = await apiClient.get('/reports/gst/sales', { params });
        return response.data;
    } catch (e) {
        console.warn('[reportService] getGstSalesReport fallback:', e?.message || e);
        return null;
    }
};

export const getGstSummaryReport = async (params = {}) => {
    try {
        const response = await apiClient.get('/reports/gst/summary', { params });
        return response.data;
    } catch (e) {
        console.warn('[reportService] getGstSummaryReport fallback:', e?.message || e);
        return null;
    }
};

export const getGstReportLegacy = async (startDate, endDate) => {
    try {
        const response = await apiClient.get('/reports/gst', {
            params: { start_date: startDate, end_date: endDate }
        });
        return response.data;
    } catch (e) {
        console.warn('[reportService] getGstReportLegacy fallback:', e?.message || e);
        return null;
    }
};

export const getGstReport = getGstReportLegacy;

export const generateGstReportAsync = async (startDate, endDate) => {
    const response = await apiClient.post('/reports/gst/async', {
        start_date: startDate,
        end_date: endDate
    });
    return response.data;
};

// 3. Inventory Reports
export const getCurrentStockReport = async (params = {}) => {
    try {
        const response = await apiClient.get('/reports/inventory/current-stock', { params });
        return response.data;
    } catch (e) {
        console.warn('[reportService] getCurrentStockReport fallback:', e?.message || e);
        return [];
    }
};

export const getLowStockReport = async (params = {}) => {
    try {
        const response = await apiClient.get('/reports/inventory/low-stock', { params });
        return response.data;
    } catch (e) {
        console.warn('[reportService] getLowStockReport fallback:', e?.message || e);
        return [];
    }
};

export const getInventoryValuationReport = async (params = {}) => {
    try {
        const response = await apiClient.get('/reports/inventory/valuation', { params });
        return response.data;
    } catch (e) {
        console.warn('[reportService] getInventoryValuationReport fallback:', e?.message || e);
        return null;
    }
};

// 4. Report Exports (CSV, XLSX, PDF)
export const exportReport = async ({ report_type = 'gst_sales', format = 'xlsx', start_date = null, end_date = null } = {}) => {
    try {
        const params = { report_type, format };
        if (start_date) params.start_date = start_date;
        if (end_date) params.end_date = end_date;

        const response = await apiClient.get('/reports/export', {
            params,
            responseType: 'blob'
        });

        const mimeTypes = {
            xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            csv: 'text/csv',
            pdf: 'application/pdf'
        };

        const blob = new Blob([response.data], { type: mimeTypes[format] || 'application/octet-stream' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `${report_type}_report_${new Date().toISOString().slice(0, 10)}.${format}`);
        document.body.appendChild(link);
        link.click();
        link.parentNode.removeChild(link);
        window.URL.revokeObjectURL(url);
        return true;
    } catch (e) {
        console.warn('[reportService] exportReport fallback:', e?.message || e);
        throw e;
    }
};

=======
import apiClient from "../api/axios";

/**
 * Normalizes endpoint URL to avoid duplicate /api/v1 prefix when baseURL already contains it.
 */
const resolveUrl = (endpoint) => {
    const baseURL = apiClient.defaults?.baseURL || "";
    if (baseURL.endsWith("/api/v1") && endpoint.startsWith("/api/v1")) {
        return endpoint.replace("/api/v1", "");
    }
    return endpoint;
};

const cleanParams = (obj) => {
    const params = {};
    Object.entries(obj).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== "") {
            params[k] = v;
        }
    });
    return params;
};

/**
 * Fetch unified Sales Performance Report (daily, monthly, or yearly).
 * Endpoint: GET /api/v1/reports/sales
 */
export const getSalesReport = async ({ period = "daily", target_date, year, month, store_id } = {}) => {
    const params = cleanParams({
        period,
        target_date,
        year: year ? Number(year) : undefined,
        month: month ? Number(month) : undefined,
        store_id: store_id ? Number(store_id) : undefined,
    });
    const res = await apiClient.get(resolveUrl("/api/v1/reports/sales"), { params });
    return res?.data?.data ?? res?.data;
};

/**
 * Fetch Top Selling Products report within a date range.
 * Endpoint: GET /api/v1/reports/products/top-selling
 */
export const getTopSellingProductsReport = async ({ start_date, end_date, limit = 10, store_id } = {}) => {
    const params = cleanParams({
        start_date,
        end_date,
        limit: Number(limit) || 10,
        store_id: store_id ? Number(store_id) : undefined,
    });
    const res = await apiClient.get(resolveUrl("/api/v1/reports/products/top-selling"), { params });
    return res?.data?.data ?? res?.data;
};

/**
 * Fetch aggregated Payment Method Summary report.
 * Endpoint: GET /api/v1/reports/payment-summary
 */
export const getPaymentSummaryReport = async ({ start_date, end_date } = {}) => {
    const params = cleanParams({ start_date, end_date });
    const res = await apiClient.get(resolveUrl("/api/v1/reports/payment-summary"), { params });
    return res?.data?.data ?? res?.data;
};

/**
 * Fetch Daily Billing Closure report.
 * Endpoint: GET /api/v1/reports/daily-billing
 */
export const getDailyBillingReport = async ({ target_date } = {}) => {
    const params = cleanParams({ target_date });
    const res = await apiClient.get(resolveUrl("/api/v1/reports/daily-billing"), { params });
    return res?.data?.data ?? res?.data;
};

/**
 * Fetch Customer Overview analytics report.
 * Endpoint: GET /api/v1/reports/customers/overview
 */
export const getCustomersOverviewReport = async () => {
    const res = await apiClient.get(resolveUrl("/api/v1/reports/customers/overview"));
    return res?.data?.data ?? res?.data;
};

/**
 * Fetch Profit & Loss financial statement.
 * Endpoint: GET /api/v1/reports/profit-loss
 */
export const getProfitLossReport = async ({ start_date, end_date, store_id } = {}) => {
    const params = cleanParams({
        start_date,
        end_date,
        store_id: store_id ? Number(store_id) : undefined,
    });
    const res = await apiClient.get(resolveUrl("/api/v1/reports/profit-loss"), { params });
    return res?.data?.data ?? res?.data;
};

/**
 * Export report stream as CSV, Excel (.xlsx), or PDF from backend report engine.
 * Endpoint: GET /api/v1/reports/export
 */
export const exportReportFile = async ({
    report_type = "sales_monthly",
    format = "csv",
    start_date,
    end_date,
    target_date,
    year,
    month,
    store_id,
    limit,
} = {}) => {
    const params = cleanParams({
        report_type,
        format,
        start_date,
        end_date,
        target_date,
        year: year ? Number(year) : undefined,
        month: month ? Number(month) : undefined,
        store_id: store_id ? Number(store_id) : undefined,
        limit: limit ? Number(limit) : undefined,
    });
    const res = await apiClient.get(resolveUrl("/api/v1/reports/export"), {
        params,
        responseType: "blob",
    });
    const disposition = res.headers?.["content-disposition"] || "";
    const match = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/i);
    const ext = format === "excel" ? "xlsx" : format;
    const filename = match?.[1]?.replace(/['"]/g, "") || `${report_type}_${new Date().toISOString().slice(0, 10)}.${ext}`;
    return {
        blob: res.data,
        filename,
        contentType: res.headers?.["content-type"] || "",
    };
};
>>>>>>> priya
