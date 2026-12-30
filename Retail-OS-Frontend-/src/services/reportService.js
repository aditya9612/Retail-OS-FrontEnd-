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

export const getTopSellingProducts = async (limit = 10) => {
    try {
        const response = await apiClient.get(resolveUrl("/api/v1/reports/products/top-selling"), { params: { limit } });
        return response.data;
    } catch (e) {
        console.warn('[reportService] getTopSellingProducts fallback:', e?.message || e);
        return [];
    }
};

export const exportReport = async ({ report_type = 'gst_sales', format = 'xlsx', start_date = null, end_date = null } = {}) => {
    try {
        const params = { report_type, format };
        if (start_date) params.start_date = start_date;
        if (end_date) params.end_date = end_date;

        const response = await apiClient.get(resolveUrl("/api/v1/reports/export"), {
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

export const getProductAnalytics = async (params = {}) => {
    const query = {
        limit: params.limit ?? 10,
        sort_by: params.sort_by ?? 'revenue',
        order: params.order ?? 'desc',
    };
    if (params.store_id != null && params.store_id !== '') {
        query.store_id = Number(params.store_id);
    }
    const response = await apiClient.get(resolveUrl('/api/v1/analytics/products'), { params: query });
    return response.data;
};

export const getCustomerAnalytics = async (params = {}) => {
    const query = {};
    if (params.store_id != null && params.store_id !== '') {
        query.store_id = Number(params.store_id);
    }
    const response = await apiClient.get(resolveUrl('/api/v1/analytics/customers'), { params: query });
    return response.data;
};

export const getDeadStockAnalytics = async (params = {}) => {
    const query = {
        days: params.days ?? 60,
        limit: params.limit ?? 50,
    };
    if (params.store_id != null && params.store_id !== '') {
        query.store_id = Number(params.store_id);
    }
    const response = await apiClient.get(resolveUrl('/api/v1/analytics/dead-stock'), { params: query });
    return response.data;
};

export const getSalesTrendsAnalytics = async (params = {}) => {
    const query = {
        interval: params.interval ?? 'daily',
        period: params.period ?? 'this_month',
    };
    if (params.store_id != null && params.store_id !== '') {
        query.store_id = Number(params.store_id);
    }
    const response = await apiClient.get(resolveUrl('/api/v1/analytics/sales-trends'), { params: query });
    return response.data;
};

export const getCustomerSegmentsAnalytics = async (params = {}) => {
    const query = {};
    if (params.store_id != null && params.store_id !== '') {
        query.store_id = Number(params.store_id);
    }
    const response = await apiClient.get(resolveUrl('/api/v1/analytics/customer-segments'), { params: query });
    return response.data;
};

export const getForecastAnalytics = async (params = {}) => {
    const query = {
        days_ahead: params.days_ahead ?? 7,
    };
    if (params.store_id != null && params.store_id !== '') {
        query.store_id = Number(params.store_id);
    }
    const response = await apiClient.get(resolveUrl('/api/v1/analytics/forecast'), { params: query });
    return response.data;
};

export const getAiReorderPrediction = async (params = {}) => {
    const query = {};
    if (params.store_id != null && params.store_id !== '') {
        query.store_id = Number(params.store_id);
    }
    const response = await apiClient.get(resolveUrl('/api/v1/ai/reorder-prediction'), { params: query });
    return response.data;
};

export const getAiDemandForecast = async (productId = 1, params = {}) => {
    const query = {
        days: params.days ?? 30,
    };
    const response = await apiClient.get(resolveUrl(`/api/v1/ai/demand-forecast/${Number(productId) || 1}`), { params: query });
    return response.data;
};

export const getAiBestSellers = async (params = {}) => {
    const query = {
        limit: params.limit ?? 10,
        period: params.period ?? 'all_time',
        sort_by: params.sort_by ?? 'quantity',
    };
    if (params.store_id != null && params.store_id !== '') {
        query.store_id = Number(params.store_id);
    }
    const response = await apiClient.get(resolveUrl('/api/v1/ai/best-sellers'), { params: query });
    return response.data;
};

export const getAiCustomerPatterns = async (customerId = 1, params = {}) => {
    const query = {};
    if (params.store_id != null && params.store_id !== '') {
        query.store_id = Number(params.store_id);
    }
    const response = await apiClient.get(resolveUrl(`/api/v1/ai/customer-patterns/${Number(customerId) || 1}`), { params: query });
    return response.data;
};

export const getAiOfferRecommendations = async (customerId = 1, params = {}) => {
    const query = {};
    if (params.store_id != null && params.store_id !== '') {
        query.store_id = Number(params.store_id);
    }
    const response = await apiClient.get(resolveUrl(`/api/v1/ai/offer-recommendations/${Number(customerId) || 1}`), { params: query });
    return response.data;
};

export const getAiFrequentlyBoughtTogether = async (productId = 1, params = {}) => {
    const query = {
        limit: params.limit ?? 5,
    };
    if (params.store_id != null && params.store_id !== '') {
        query.store_id = Number(params.store_id);
    }
    const response = await apiClient.get(resolveUrl(`/api/v1/ai/frequently-bought-together/${Number(productId) || 1}`), { params: query });
    return response.data;
};

export const getAiCustomerChurnRisk = async (params = {}) => {
    const query = {
        inactive_days: params.inactive_days ?? 45,
        limit: params.limit ?? 50,
    };
    if (params.store_id != null && params.store_id !== '') {
        query.store_id = Number(params.store_id);
    }
    const response = await apiClient.get(resolveUrl('/api/v1/ai/customer-churn-risk'), { params: query });
    return response.data;
};

export const getAiSlowMovingStock = async (params = {}) => {
    const query = {
        days: params.days ?? 60,
        threshold_sales: params.threshold_sales ?? 2,
        limit: params.limit ?? 50,
    };
    if (params.store_id != null && params.store_id !== '') {
        query.store_id = Number(params.store_id);
    }
    const response = await apiClient.get(resolveUrl('/api/v1/ai/slow-moving-stock'), { params: query });
    return response.data;
};

export const postAiChat = async (payload = {}) => {
    const response = await apiClient.post(resolveUrl('/api/v1/ai/chat'), payload);
    return response.data;
};

export const postAiVoice = async (payload = {}) => {
    const response = await apiClient.post(resolveUrl('/api/v1/ai/voice'), payload);
    return response.data;
};
