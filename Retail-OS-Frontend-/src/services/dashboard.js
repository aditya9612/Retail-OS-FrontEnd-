import apiClient from "../api/axios";

const inFlightRequests = new Map();

const deduplicateGet = (key, fetcher) => {
    if (inFlightRequests.has(key)) {
        return inFlightRequests.get(key);
    }
    const promise = fetcher().finally(() => {
        inFlightRequests.delete(key);
    });
    inFlightRequests.set(key, promise);
    return promise;
};

/**
 * Normalizes endpoint URL to avoid duplicate /api/v1 prefix if baseURL already contains it.
 */
const resolveUrl = (endpoint) => {
    const baseURL = apiClient.defaults?.baseURL || "";
    if (baseURL.endsWith("/api/v1") && endpoint.startsWith("/api/v1")) {
        return endpoint.replace("/api/v1", "");
    }
    return endpoint;
};

/**
 * Strips internal flags (`noCache`, `throwOnError`) and attaches cache-bypass headers on manual refresh.
 */
const buildRequestConfig = (config = {}, extra = {}) => {
    const { noCache = false, throwOnError: _throwOnError, headers, params, ...rest } = config || {};
    const mergedParams =
        extra.params instanceof URLSearchParams
            ? extra.params
            : extra.params !== undefined
                ? { ...(params || {}), ...(extra.params || {}) }
                : params;
    const nextConfig = {
        ...rest,
        ...extra,
    };
    if (mergedParams !== undefined) {
        nextConfig.params = mergedParams;
    }
    if (noCache || headers) {
        nextConfig.headers = {
            ...(headers || {}),
            ...(noCache ? { "Cache-Control": "no-cache", Pragma: "no-cache" } : {}),
        };
    }
    return nextConfig;
};

const isCanceledError = (err) => err?.name === "CanceledError" || err?.code === "ERR_CANCELED";

/**
 * Fetch dashboard summary / KPI data.
 * Endpoint: GET /api/v1/dashboard
 * @param {number|string|null} storeId - Optional store ID filter
 * @returns {Promise<Object>} DashboardResponse: { today_sales, monthly_sales, total_customers, total_revenue, low_stock_products, mode, stores_summary }
 */
/**
 * Returns current calendar components in IST (Asia/Kolkata) to stay aligned with backend IST queries.
 */
const getIstNowParts = () => {
    const istDate = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    return {
        year: istDate.getUTCFullYear(),
        month: istDate.getUTCMonth(), // 0-indexed
        day: istDate.getUTCDate(),
    };
};

/**
 * Converts period and selected year into date query parameters (year, start_date, end_date, date_from, date_to, from_date, to_date).
 */
export const buildDateFilterParams = (period, year) => {
    const params = {};
    const ist = getIstNowParts();
    const yr = (year !== null && year !== undefined && year !== "") ? Number(year) : null;
    if (yr) {
        params.year = yr;
    }
    const isYearPeriod = period === "this_year" || (yr && !period) || (typeof period === "string" && /^\d{4}$/.test(period.trim()));
    if (isYearPeriod) {
        const parsedYear = (typeof period === "string" && /^\d{4}$/.test(period.trim())) ? Number(period.trim()) : null;
        const targetYear = yr || parsedYear || ist.year;
        params.year = targetYear;
        params.start_date = `${targetYear}-01-01`;
        params.end_date = `${targetYear}-12-31`;
        params.date_from = `${targetYear}-01-01`;
        params.date_to = `${targetYear}-12-31`;
        params.from_date = `${targetYear}-01-01`;
        params.to_date = `${targetYear}-12-31`;
    } else if (period === "this_month") {
        const targetYear = yr || ist.year;
        const m = ist.month;
        const days = new Date(Date.UTC(targetYear, m + 1, 0)).getUTCDate();
        const mm = String(m + 1).padStart(2, "0");
        params.year = targetYear;
        params.start_date = `${targetYear}-${mm}-01`;
        params.end_date = `${targetYear}-${mm}-${String(days).padStart(2, "0")}`;
        params.date_from = `${targetYear}-${mm}-01`;
        params.date_to = `${targetYear}-${mm}-${String(days).padStart(2, "0")}`;
        params.from_date = `${targetYear}-${mm}-01`;
        params.to_date = `${targetYear}-${mm}-${String(days).padStart(2, "0")}`;
    } else if (period === "last_month") {
        const baseYear = yr || ist.year;
        const lastMonthDate = new Date(Date.UTC(baseYear, ist.month - 1, 1));
        const targetYear = lastMonthDate.getUTCFullYear();
        const m = lastMonthDate.getUTCMonth();
        const days = new Date(Date.UTC(targetYear, m + 1, 0)).getUTCDate();
        const mm = String(m + 1).padStart(2, "0");
        params.year = targetYear;
        params.start_date = `${targetYear}-${mm}-01`;
        params.end_date = `${targetYear}-${mm}-${String(days).padStart(2, "0")}`;
        params.date_from = `${targetYear}-${mm}-01`;
        params.date_to = `${targetYear}-${mm}-${String(days).padStart(2, "0")}`;
        params.from_date = `${targetYear}-${mm}-01`;
        params.to_date = `${targetYear}-${mm}-${String(days).padStart(2, "0")}`;
    } else if (period === "today") {
        const yyyy = ist.year;
        const mm = String(ist.month + 1).padStart(2, "0");
        const dd = String(ist.day).padStart(2, "0");
        const todayStr = `${yyyy}-${mm}-${dd}`;
        params.year = yyyy;
        params.start_date = todayStr;
        params.end_date = todayStr;
        params.date_from = todayStr;
        params.date_to = todayStr;
        params.from_date = todayStr;
        params.to_date = todayStr;
    } else if (yr) {
        params.start_date = `${yr}-01-01`;
        params.end_date = `${yr}-12-31`;
        params.date_from = `${yr}-01-01`;
        params.date_to = `${yr}-12-31`;
        params.from_date = `${yr}-01-01`;
        params.to_date = `${yr}-12-31`;
    }
    return params;
};

/**
 * Fetch dashboard summary / KPI data.
 * Endpoint: GET /api/v1/dashboard
 * @param {string} period - 'this_year' | 'this_month' | 'last_month'
 * @param {number|string|null} storeId - Optional store ID filter
 * @param {number|string|null} year - Optional calendar year filter (e.g. current year or selected historical year)
 * @returns {Promise<Object>} DashboardResponse: { today_sales, monthly_sales, total_customers, total_revenue, low_stock_products, mode, stores_summary }
 */
export const getDashboardSummary = async (period = "this_year", storeId = null, year = null, config = {}) => {
    const isYearNumber = typeof period === "string" && /^\d{4}$/.test(period.trim());
    const effectivePeriod = isYearNumber ? "this_year" : period;
    const effectiveYear = isYearNumber ? Number(period.trim()) : year;
    const params = {
        ...buildDateFilterParams(period, effectiveYear),
    };
    if (effectivePeriod) {
        params.period = effectivePeriod;
    }
    if (storeId !== null && storeId !== undefined && storeId !== "") {
        params.store_id = Number(storeId);
    }
    const response = await apiClient.get(resolveUrl("/api/v1/dashboard"), buildRequestConfig(config, { params }));
    return response.data;
};

/**
 * Fetch data required for the Dashboard Overview chart.
 * Endpoint: GET /api/v1/dashboard/overview
 * @param {string} period - 'this_year' | 'this_month' | 'last_month'
 * @param {number|string|null} storeId - Optional store ID filter
 * @param {number|string|null} year - Optional calendar year filter (e.g. current year or selected historical year)
 * @returns {Promise<Object>} DashboardOverviewResponse: { period, overview: Array<{ month, sales }> }
 */
export const getDashboardOverview = async (period = "this_year", storeId = null, year = null, config = {}) => {
    const isYearNumber = typeof period === "string" && /^\d{4}$/.test(period.trim());
    const effectivePeriod = isYearNumber ? "this_year" : period;
    const effectiveYear = isYearNumber ? Number(period.trim()) : year;
    const params = {
        period: effectivePeriod,
        ...buildDateFilterParams(period, effectiveYear),
    };
    if (storeId !== null && storeId !== undefined && storeId !== "") {
        params.store_id = Number(storeId);
    }
    const response = await apiClient.get(resolveUrl("/api/v1/dashboard/overview"), buildRequestConfig(config, { params }));
    return response.data;
};

/**
 * Fetch revenue and cost data for the Revenue vs Cost chart.
 * Endpoint: GET /api/v1/dashboard/revenue-vs-cost
 * @param {string} period - 'this_month' | 'last_month' | 'this_year'
 * @param {number|string|null} storeId - Optional store ID filter
 * @param {number|string|null} year - Optional calendar year filter (e.g. current year or selected historical year)
 * @returns {Promise<Object>} RevenueVsCostResponse: { period, revenue, cost }
 */
export const getRevenueVsCost = async (period = "this_year", storeId = null, year = null, config = {}) => {
    const isYearNumber = typeof period === "string" && /^\d{4}$/.test(period.trim());
    const effectivePeriod = isYearNumber ? "this_year" : period;
    const effectiveYear = isYearNumber ? Number(period.trim()) : year;
    const params = {
        period: effectivePeriod,
        ...buildDateFilterParams(period, effectiveYear),
    };
    if (storeId !== null && storeId !== undefined && storeId !== "") {
        params.store_id = Number(storeId);
    }
    const response = await apiClient.get(resolveUrl("/api/v1/dashboard/revenue-vs-cost"), buildRequestConfig(config, { params }));
    return response.data;
};

/**
 * Fetch the top-performing products for the Top Products section.
 * Endpoint: GET /api/v1/dashboard/top-products
 * @param {number} limit - Number of top products (default 10)
 * @param {number|string|null} storeId - Optional store ID filter
 * @param {string|null} period - Optional period filter
 * @param {number|string|null} year - Optional calendar year filter
 * @returns {Promise<Object>} TopProductsResponse: { top_products: Array<{ product_name, quantity_sold, revenue }> }
 */
export const getTopProducts = async (limit = 10, storeId = null, period = null, year = null, config = {}) => {
    const isYearNumber = typeof period === "string" && /^\d{4}$/.test(period.trim());
    const effectivePeriod = isYearNumber ? "this_year" : period;
    const effectiveYear = isYearNumber ? Number(period.trim()) : year;
    const params = {
        limit,
        ...buildDateFilterParams(period, effectiveYear),
    };
    if (storeId !== null && storeId !== undefined && storeId !== "") {
        params.store_id = Number(storeId);
    }
    if (effectivePeriod) {
        params.period = effectivePeriod;
    }
    const response = await apiClient.get(resolveUrl("/api/v1/dashboard/top-products"), buildRequestConfig(config, { params }));
    return response.data;
};

/**
 * Fetch authorized stores for store selector.
 * Endpoint: GET /api/v1/stores/
 * @returns {Promise<Array>} List of stores
 */
const normalizeRecentTransactionsResponse = (rawData, fallbackPage = 1, fallbackPageSize = 10) => {
    const data = rawData && typeof rawData === "object" ? rawData : {};
    const transactions = Array.isArray(data.transactions) ? data.transactions : [];
    const total = Number(data.total_records ?? data.total ?? transactions.length) || 0;
    const pageSize = Number(data.page_size ?? fallbackPageSize) || 10;
    const page = Number(data.page ?? fallbackPage) || 1;
    const totalPages = Number(
        data.total_pages ?? (total > 0 ? Math.ceil(total / pageSize) : 0)
    );

    return {
        ...data,
        transactions,
        total,
        total_records: total,
        page,
        page_size: pageSize,
        total_pages: totalPages,
    };
};

/**
 * Fetch latest recent transactions and payment statuses with server-side pagination.
 * Endpoint: GET /api/v1/dashboard/recent-transactions
 * Supports both options object `{ page, page_size, store_id, start_date, end_date, period, year }`
 * and legacy positional `(limit, storeId, period, year, config)`.
 * @returns {Promise<Object>} RecentTransactionsResponse
 */
export const getRecentTransactions = async (
    limitOrOptions = 10,
    storeId = null,
    period = null,
    year = null,
    config = {}
) => {
    const isOptionsObject =
        typeof limitOrOptions === "object" &&
        limitOrOptions !== null &&
        !Array.isArray(limitOrOptions);

    const opts = isOptionsObject
        ? limitOrOptions
        : {
              limit: limitOrOptions,
              store_id: storeId,
              period,
              year,
          };
    const requestConfig = isOptionsObject ? (storeId && typeof storeId === "object" ? storeId : {}) : config;

    const page = Math.max(1, Number(opts.page) || 1);
    const pageSize = Math.max(1, Math.min(Number(opts.page_size ?? opts.limit) || 10, 100));
    const effectiveStoreId = opts.store_id ?? opts.storeId ?? null;

    const params = {
        page,
        page_size: pageSize,
        limit: pageSize,
    };

    if (opts.start_date) params.start_date = opts.start_date;
    if (opts.end_date) params.end_date = opts.end_date;

    if (!opts.start_date && !opts.end_date && (opts.period || opts.year)) {
        Object.assign(params, buildDateFilterParams(opts.period ?? null, opts.year ?? null));
    }

    if (effectiveStoreId !== null && effectiveStoreId !== undefined && effectiveStoreId !== "") {
        params.store_id = Number(effectiveStoreId);
    }

    const response = await apiClient.get(
        resolveUrl("/api/v1/dashboard/recent-transactions"),
        buildRequestConfig(requestConfig, { params })
    );
    return normalizeRecentTransactionsResponse(response.data, page, pageSize);
};

export const getStores = async (params = {}, config = {}) => {
    const queryParams = { include_inactive: true, ...(params || {}) };
    const response = await apiClient.get(
        resolveUrl("/api/v1/stores/"),
        buildRequestConfig(config, { params: queryParams })
    );
    return Array.isArray(response.data) ? response.data : (response.data?.items || []);
};

/**
 * Fetch KPI and performance snapshot for a specific store.
 * Endpoint: GET /api/v1/stores/{store_id}/summary
 * @param {number|string} storeId
 * @returns {Promise<Object>} StoreSummaryResponse
 */
export const getStoreSummary = async (storeId, config = {}) => {
    const response = await apiClient.get(
        resolveUrl(`/api/v1/stores/${storeId}/summary`),
        buildRequestConfig(config)
    );
    return response.data;
};

/**
 * Shared GET helper for auxiliary Dashboard endpoints: supports AbortSignal, noCache, and opt-in error throwing.
 */
const fetchOptionalGet = async (endpoint, { config = {}, params, fallback = null, warnLabel = endpoint, transform } = {}) => {
    try {
        const extra = params !== undefined ? { params } : {};
        const response = await apiClient.get(resolveUrl(endpoint), buildRequestConfig(config, extra));
        return transform ? transform(response.data) : response.data;
    } catch (err) {
        if (isCanceledError(err) || config?.throwOnError) throw err;
        console.warn(`${warnLabel}:`, err?.message || err);
        return fallback;
    }
};

/**
 * Fetch single store details (including GSTIN, address, phone) for Dashboard receipts.
 * Endpoint: GET /api/v1/stores/{store_id}
 */
export const getDashboardStoreById = async (storeId, config = {}) => {
    if (!storeId) return null;
    return fetchOptionalGet(`/api/v1/stores/${encodeURIComponent(storeId)}`, {
        config,
        fallback: null,
        warnLabel: "Could not fetch store details for receipt",
    });
};

/**
 * Fetch product analytics data.
 * Endpoint: GET /api/v1/analytics/products
 * @param {Object} queryParams - Optional analytics query parameters
 * @returns {Promise<Object>} AnalyticsProductsResponse
 */
export const getAnalyticsProducts = async (queryParams = {}, config = {}) => {
    return fetchOptionalGet("/api/v1/analytics/products", {
        config,
        params: queryParams,
        fallback: null,
        warnLabel: "Analytics products endpoint returned notice",
    });
};

/**
 * Fetch inventory valuation breakdown (summary, store breakdown, category breakdown).
 * Endpoint: GET /api/v1/inventory/valuation/breakdown
 * @param {number|string|null} storeId - Optional store ID filter
 * @returns {Promise<Object>} ValuationBreakdownResponse: { summary, stores_breakdown, categories_breakdown }
 */
export const getInventoryValuationBreakdown = async (storeId = null) => {
    const params = {};
    if (storeId !== null && storeId !== undefined && storeId !== "" && storeId !== "all") {
        params.store_id = Number(storeId);
    }
    const response = await apiClient.get(resolveUrl("/api/v1/inventory/valuation/breakdown"), { params });
    return response.data;
};

/**
 * Fetch sales list.
 * Endpoint: GET /api/v1/sales
 * @param {Object} params - Query parameters (page, page_size, store_id, etc.)
 * @returns {Promise<Object|Array>} Sales list
 */
export const getSales = async (params = {}, config = {}) => {
    return fetchOptionalGet("/api/v1/sales", {
        config,
        params,
        fallback: [],
        warnLabel: "Could not fetch sales",
    });
};

/**
 * Fetch Profit & Loss report for net tax-exclusive revenue, GST tax, discounts, refunds, and COGS.
 * Endpoint: GET /api/v1/reports/profit-loss
 */
export const getProfitLoss = async (params = {}, config = {}) => {
    return fetchOptionalGet("/api/v1/reports/profit-loss", {
        config,
        params,
        fallback: null,
        warnLabel: "Could not fetch profit-loss report",
    });
};

/**
 * Fetch GST summary report for output tax breakdown.
 * Endpoint: GET /api/v1/reports/gst/summary
 */
export const getGstSummary = async (params = {}, config = {}) => {
    return fetchOptionalGet("/api/v1/reports/gst/summary", {
        config,
        params,
        fallback: null,
        warnLabel: "Could not fetch GST summary report",
    });
};

/**
 * Fetch Product Profitability report for item-level COGS coverage verification.
 * Endpoint: GET /api/v1/reports/products/profitability
 */
export const getProductProfitability = async (params = {}, config = {}) => {
    return fetchOptionalGet("/api/v1/reports/products/profitability", {
        config,
        params,
        fallback: null,
        warnLabel: "Could not fetch product profitability report",
    });
};

/**
 * Fetch aggregated sales summary (subtotal, tax, discounts, payment methods).
 * Endpoint: GET /api/v1/sales/summary
 */
export const getSalesSummary = async (params = {}, config = {}) => {
    return fetchOptionalGet("/api/v1/sales/summary", {
        config,
        params,
        fallback: null,
        warnLabel: "Could not fetch sales summary",
    });
};

/**
 * Fetch backend payments list directly (without localStorage mock entries) to resolve transaction payment modes.
 * Endpoint: GET /api/v1/payments
 */
export const getDashboardPayments = async (params = {}, config = {}) => {
    const cleanParams = {};
    if (params.store_id) cleanParams.store_id = Number(params.store_id);
    if (params.order_id) cleanParams.order_id = Number(params.order_id);
    return fetchOptionalGet("/api/v1/payments", {
        config,
        params: cleanParams,
        fallback: [],
        warnLabel: "Could not fetch payments for dashboard",
        transform: (data) => (Array.isArray(data) ? data : (data?.items || data?.data || [])),
    });
};

/**
 * Fetch orders list for Dashboard period reconciliation and lookups with AbortSignal/noCache support.
 * Endpoint: GET /api/v1/orders
 */
export const getDashboardOrders = async (params = {}, config = {}) => {
    return fetchOptionalGet("/api/v1/orders", {
        config,
        params,
        fallback: [],
        warnLabel: "Could not fetch orders for dashboard",
    });
};

/**
 * Fetch invoices list for Dashboard period reconciliation and lookups with AbortSignal/noCache support.
 * Endpoint: GET /api/v1/invoices
 */
export const getDashboardInvoices = async (params = {}, config = {}) => {
    const cleanParams = {};
    if (params.store_id && Number(params.store_id) > 0) cleanParams.store_id = Number(params.store_id);
    if (params.date_from) cleanParams.date_from = String(params.date_from).trim();
    if (params.date_to) cleanParams.date_to = String(params.date_to).trim();
    if (params.page) cleanParams.page = Number(params.page);
    if (params.page_size) cleanParams.page_size = Number(params.page_size);
    if (params.limit) cleanParams.limit = Number(params.limit);
    if (Object.keys(cleanParams).length === 0) cleanParams.store_id = 1;

    return fetchOptionalGet("/api/v1/invoices", {
        config,
        params: cleanParams,
        fallback: [],
        warnLabel: "Could not fetch invoices for dashboard",
    });
};

/**
 * Fetch Sales Report for Dashboard historical/monthly reconciliation with AbortSignal/noCache support.
 * Endpoint: GET /api/v1/reports/sales
 */
export const getDashboardSalesReport = async (params = {}, config = {}) => {
    return fetchOptionalGet("/api/v1/reports/sales", {
        config,
        params,
        fallback: null,
        warnLabel: "Could not fetch sales report for dashboard",
    });
};

/**
 * Fetch Customer Stats for Dashboard Total Customers KPI with AbortSignal/noCache support.
 * Endpoint: GET /api/v1/customers/stats
 */
export const getDashboardCustomerStats = async (params = {}, config = {}) => {
    return fetchOptionalGet("/api/v1/customers/stats", {
        config,
        params,
        fallback: null,
        warnLabel: "Could not fetch customer stats for dashboard",
    });
};

/**
 * Fetch an invoice by exact invoice_number for Dashboard Tax Invoice Receipt lookup.
 * Endpoint: GET /api/v1/invoices/by-number/{invoice_number}
 */
export const getDashboardInvoiceByNumber = async (invoiceNumber, config = {}) => {
    if (!invoiceNumber) return null;
    return fetchOptionalGet(`/api/v1/invoices/by-number/${encodeURIComponent(String(invoiceNumber).trim())}`, {
        config,
        fallback: null,
        warnLabel: "Could not fetch invoice by number for receipt",
    });
};

/**
 * Fetch product details (including barcode, variant barcodes, and authoritative selling_price).
 * Endpoint: GET /api/v1/products/{product_id}
 */
export const getDashboardProductById = async (productId, storeIdOrConfig = {}, maybeConfig = {}) => {
    if (!productId) return null;
    const isConfigObj = typeof storeIdOrConfig === "object" && storeIdOrConfig !== null;
    const config = isConfigObj ? storeIdOrConfig : (maybeConfig || {});
    const storeIdParam = !isConfigObj && storeIdOrConfig ? { store_id: Number(storeIdOrConfig) } : {};
    const mergedParams = { ...(config.params || {}), ...storeIdParam };
    return fetchOptionalGet(`/api/v1/products/${encodeURIComponent(productId)}`, {
        config,
        ...(Object.keys(mergedParams).length > 0 ? { params: mergedParams } : {}),
        fallback: null,
        warnLabel: "Could not fetch product details",
    });
};

/**
 * Fetch selected store's inventory records (includes product_id, product_sku, product_name, selling_price).
 * Endpoint: GET /api/v1/inventory
 */
export const getDashboardStoreInventory = async (params = {}, config = {}) => {
    const cleanParams = {};
    if (params.store_id) cleanParams.store_id = Number(params.store_id);
    if (params.product_id) cleanParams.product_id = Number(params.product_id);
    if (params.search) cleanParams.search = String(params.search).trim();
    cleanParams.page = Math.max(1, Number(params.page) || 1);
    cleanParams.page_size = Math.min(Math.max(1, Number(params.page_size) || 100), 100);
    return fetchOptionalGet("/api/v1/inventory", {
        config,
        params: cleanParams,
        fallback: [],
        warnLabel: "Could not fetch store inventory for product prices",
        transform: (data) => (Array.isArray(data) ? data : (data?.items || data?.data || [])),
    });
};

/**
 * Fetch Product Master records via search (fallback when top-products omits product_id).
 * Endpoint: GET /api/v1/products
 */
export const getDashboardProductsSearch = async (params = {}, config = {}) => {
    const cleanParams = {
        page: Math.max(1, Number(params.page) || 1),
        page_size: Math.min(Math.max(1, Number(params.page_size) || 20), 100),
        include_inactive: params.include_inactive !== false,
    };
    if (params.search) cleanParams.search = String(params.search).trim();
    return fetchOptionalGet("/api/v1/products", {
        config,
        params: cleanParams,
        fallback: [],
        warnLabel: "Could not search product catalog for top products",
        transform: (data) => (Array.isArray(data) ? data : (data?.items || data?.data || data?.products || [])),
    });
};

/**
 * Fetch Inventory Dashboard operational metrics (total_products, total_stock, total_stock_value, low_stock_items, expired_products, pending_purchase_orders).
 * Endpoint: GET /api/v1/inventory/dashboard
 */
export const getInventoryDashboardSummary = async (storeId = null, config = {}) => {
    const params = {};
    if (storeId !== null && storeId !== undefined && storeId !== "" && storeId !== "all") {
        params.store_id = Number(storeId);
    }
    return fetchOptionalGet("/api/v1/inventory/dashboard", {
        config,
        params,
        fallback: null,
        warnLabel: "Could not fetch inventory dashboard summary",
    });
};

/**
 * Fetch Near Expiry inventory count and items within threshold days.
 * Endpoint: GET /api/v1/inventory/near-expiry
 */
export const getInventoryNearExpirySummary = async ({ days = 30, store_id = null } = {}, config = {}) => {
    const params = { days: Number(days) || 30 };
    if (store_id !== null && store_id !== undefined && store_id !== "" && store_id !== "all") {
        params.store_id = Number(store_id);
    }
    return fetchOptionalGet("/api/v1/inventory/near-expiry", {
        config,
        params,
        fallback: null,
        warnLabel: "Could not fetch near-expiry inventory",
    });
};

/**
 * Fetch Product Catalog Summary (includes low_stock_count, out_of_stock_count, expiring_soon_count, inventory values).
 * Endpoint: GET /api/v1/products/summary
 */
export const getProductsCatalogSummary = async (storeId = null, config = {}) => {
    const params = {};
    if (storeId !== null && storeId !== undefined && storeId !== "" && storeId !== "all") {
        params.store_id = Number(storeId);
    }
    return fetchOptionalGet("/api/v1/products/summary", {
        config,
        params,
        fallback: null,
        warnLabel: "Could not fetch products summary",
    });
};

/**
 * Fetch Store Expenses analytics summary for Operating Expenses.
 * Endpoint: GET /api/v1/store-expenses/summary
 */
export const getStoreExpensesSummary = async ({ store_id = null, start_date, end_date } = {}, config = {}) => {
    const params = {};
    if (store_id !== null && store_id !== undefined && store_id !== "" && store_id !== "all") {
        params.store_id = Number(store_id);
    }
    if (start_date) params.start_date = start_date;
    if (end_date) params.end_date = end_date;
    return fetchOptionalGet("/api/v1/store-expenses/summary", {
        config,
        params,
        fallback: null,
        warnLabel: "Could not fetch store expenses summary",
    });
};

/**
 * Fetch Online vs Offline POS revenue comparison for Sales Channels.
 * Endpoint: GET /api/v1/ecommerce/dashboard/revenue-comparison
 */
export const getEcommerceRevenueComparison = async ({ period = "this_year", store_id = null } = {}, config = {}) => {
    const params = { period: period || "this_year" };
    if (store_id !== null && store_id !== undefined && store_id !== "" && store_id !== "all") {
        params.store_id = Number(store_id);
    }
    return fetchOptionalGet("/api/v1/ecommerce/dashboard/revenue-comparison", {
        config,
        params,
        fallback: null,
        warnLabel: "Could not fetch ecommerce revenue comparison",
        transform: (res) => res?.data ?? res,
    });
};

/**
 * Fetch Purchase Order stats snapshot (global).
 * Endpoint: GET /api/v1/purchase-orders/stats
 */
export const getPurchaseOrderStatsDashboard = async (config = {}) => {
    return fetchOptionalGet("/api/v1/purchase-orders/stats", {
        config,
        fallback: null,
        warnLabel: "Could not fetch purchase order stats",
    });
};

/**
 * Fetch Purchase Orders list (supports store_id filter for single-store pending PO count).
 * Endpoint: GET /api/v1/purchase-orders
 */
export const getPurchaseOrdersDashboard = async (params = {}, config = {}) => {
    const cleanParams = {
        page: Math.max(1, Number(params.page) || 1),
        page_size: Math.min(Math.max(1, Number(params.page_size) || 100), 100),
    };
    if (params.store_id !== null && params.store_id !== undefined && params.store_id !== "" && params.store_id !== "all") {
        cleanParams.store_id = Number(params.store_id);
    }
    if (params.status) cleanParams.status = params.status;
    return fetchOptionalGet("/api/v1/purchase-orders", {
        config,
        params: cleanParams,
        fallback: [],
        warnLabel: "Could not fetch purchase orders for dashboard",
    });
};

/**
 * Fetch Order Returns list for Pending Returns alert count.
 * Endpoint: GET /api/v1/order-returns
 */
export const getOrderReturnsDashboard = async ({ skip = 0, limit = 100 } = {}, config = {}) => {
    return fetchOptionalGet("/api/v1/order-returns", {
        config,
        params: { skip, limit },
        fallback: [],
        warnLabel: "Could not fetch order returns for dashboard",
        transform: (data) => (Array.isArray(data) ? data : (data?.items || data?.data || [])),
    });
};

/**
 * Fetch Payment Method Summary report.
 * Endpoint: GET /api/v1/reports/payment-summary
 */
export const getPaymentSummaryDashboard = async ({ start_date, end_date } = {}, config = {}) => {
    if (!start_date || !end_date) return null;
    return fetchOptionalGet("/api/v1/reports/payment-summary", {
        config,
        params: { start_date, end_date },
        fallback: null,
        warnLabel: "Could not fetch payment summary report",
        transform: (res) => res?.data ?? res,
    });
};

/**
 * Fetch Multi-Store Revenue Comparison for orders_count, AOV & Store Summary reconciliation.
 * Endpoint: GET /api/v1/multi-store/revenue-comparison
 */
export const getMultiStoreRevenueComparison = async ({ start_date, end_date, store_id = null } = {}, config = {}) => {
    const usp = new URLSearchParams();
    if (start_date) usp.append("start_date", String(start_date));
    if (end_date) usp.append("end_date", String(end_date));
    if (store_id !== null && store_id !== undefined && store_id !== "" && store_id !== "all") {
        usp.append("store_ids", String(Number(store_id)));
    }
    return fetchOptionalGet("/api/v1/multi-store/revenue-comparison", {
        config,
        params: usp,
        fallback: null,
        warnLabel: "Could not fetch multi-store revenue comparison",
    });
};

/**
 * Fetch Multi-Store Profit Comparison for COGS, operating expenses, gross & net profit reconciliation.
 * Endpoint: GET /api/v1/multi-store/profit-comparison
 */
export const getMultiStoreProfitComparison = async ({ start_date, end_date, store_id = null } = {}, config = {}) => {
    const usp = new URLSearchParams();
    if (start_date) usp.append("start_date", String(start_date));
    if (end_date) usp.append("end_date", String(end_date));
    if (store_id !== null && store_id !== undefined && store_id !== "" && store_id !== "all") {
        usp.append("store_ids", String(Number(store_id)));
    }
    return fetchOptionalGet("/api/v1/multi-store/profit-comparison", {
        config,
        params: usp,
        fallback: null,
        warnLabel: "Could not fetch multi-store profit comparison",
    });
};

/**
 * Fetch Multi-Store Inventory Comparison for store-wise low stock & out-of-stock reconciliation.
 * Endpoint: GET /api/v1/multi-store/inventory-comparison
 */
export const getMultiStoreInventoryComparison = async (storeId = null, config = {}) => {
    const usp = new URLSearchParams();
    if (storeId !== null && storeId !== undefined && storeId !== "" && storeId !== "all") {
        usp.append("store_ids", String(Number(storeId)));
    }
    return fetchOptionalGet("/api/v1/multi-store/inventory-comparison", {
        config,
        params: usp,
        fallback: null,
        warnLabel: "Could not fetch multi-store inventory comparison",
    });
};

const dashboardService = {
    getDashboard: getDashboardSummary,
    getDashboardSummary,
    getOverview: getDashboardOverview,
    getDashboardOverview,
    getRevenueVsCost,
    getTopProducts,
    getRecentTransactions,
    getStores,
    getStoreSummary,
    getAnalyticsProducts,
    getInventoryValuationBreakdown,
    getSales,
    getProfitLoss,
    getGstSummary,
    getProductProfitability,
    getSalesSummary,
    getDashboardPayments,
    getDashboardOrders,
    getDashboardInvoices,
    getDashboardSalesReport,
    getDashboardCustomerStats,
    getDashboardStoreById,
    getDashboardInvoiceByNumber,
    getDashboardProductById,
    getDashboardStoreInventory,
    getDashboardProductsSearch,
    getInventoryDashboardSummary,
    getInventoryNearExpirySummary,
    getProductsCatalogSummary,
    getStoreExpensesSummary,
    getEcommerceRevenueComparison,
    getPurchaseOrderStatsDashboard,
    getPurchaseOrdersDashboard,
    getOrderReturnsDashboard,
    getPaymentSummaryDashboard,
    getMultiStoreRevenueComparison,
    getMultiStoreProfitComparison,
    getMultiStoreInventoryComparison,
};

export default dashboardService;