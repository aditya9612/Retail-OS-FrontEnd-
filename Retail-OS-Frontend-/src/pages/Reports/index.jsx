import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import * as XLSX from 'xlsx';
import { useSearchParams } from 'react-router-dom';
import { Pagination } from '../../components/Common';
import {
    AreaChart,
    Area,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
    PieChart,
    Pie,
    Cell,
    LineChart,
    Line,
} from 'recharts';
import {
    BsDownload,
    BsPrinter,
    BsArrowRepeat,
    BsSearch,
    BsCurrencyRupee,
    BsReceiptCutoff,
    BsBagCheck,
    BsTagFill,
    BsPercent,
    BsGraphUpArrow,
    BsChevronDown,
    BsChevronLeft,
    BsChevronRight,
    BsCheckCircleFill,
    BsFileEarmarkSpreadsheet,
    BsFileEarmarkPdf,
    BsFiletypeCsv,
    BsShop,
} from 'react-icons/bs';

import { getInvoices } from '../../services/billingService';
import { getOrders } from '../../services/orderService';
import productService from '../../services/product';
import { getStores } from '../../services/dashboard';
import {
    getSalesReport,
    getTopSellingProductsReport,
    getPaymentSummaryReport,
    getProfitLossReport,
    exportReportFile,
    getProductAnalytics,
    getCustomerAnalytics,
    getDeadStockAnalytics,
    getSalesTrendsAnalytics,
    getCustomerSegmentsAnalytics,
    getForecastAnalytics,
    getAiReorderPrediction,
    getAiDemandForecast,
    getAiBestSellers,
    getAiCustomerPatterns,
    getAiOfferRecommendations,
    getAiFrequentlyBoughtTogether,
    getAiCustomerChurnRisk,
    getAiSlowMovingStock,
    postAiChat,
    postAiVoice,
} from '../../services/reportService';
import './Reports.css';

/* ── Helpers ─────────────────────────────────────────────────────────────────── */

const PERIOD_OPTIONS = ['Today', 'This Week', 'This Month', 'Last Month', 'This Year', 'Custom Range'];
const REPORT_TABS = ['Sales & Revenue', 'Monthly & Yearly', 'Product Sales', 'Transactions Ledger'];
const CHART_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#0ea5e9', '#14b8a6'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const toNum = (val) => {
    if (val === null || val === undefined || val === '') return 0;
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    const parsed = parseFloat(String(val).replace(/[^0-9.-]+/g, ''));
    return Number.isFinite(parsed) ? parsed : 0;
};

const fmtCurrency = (val) =>
    '₹' + toNum(val).toLocaleString('en-IN', { maximumFractionDigits: 2 });

const fmtAxisCurrency = (v) => {
    const n = toNum(v);
    if (n === 0) return '₹0';
    if (Math.abs(n) >= 10000000) return `₹${(n / 10000000).toFixed(1).replace(/\.0$/, '')}Cr`;
    if (Math.abs(n) >= 100000) return `₹${(n / 100000).toFixed(1).replace(/\.0$/, '')}L`;
    if (Math.abs(n) >= 1000) return `₹${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
    return `₹${Math.round(n)}`;
};

const toIsoDate = (d) => {
    const dt = d instanceof Date ? d : new Date(d);
    if (Number.isNaN(dt.getTime())) return new Date().toISOString().slice(0, 10);
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
};

const parseRecordDate = (raw) => {
    if (!raw) return null;
    if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw;
    if (typeof raw === 'number') {
        const d = new Date(raw < 1e11 ? raw * 1000 : raw);
        return Number.isNaN(d.getTime()) ? null : d;
    }
    const str = String(raw).trim();
    const dmy = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dmy) {
        const d = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
        return Number.isNaN(d.getTime()) ? null : d;
    }
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? null : d;
};

const resolveDateWindow = (period, customStart, customEnd) => {
    const now = new Date();
    const todayIso = toIsoDate(now);

    if (period === 'Today') {
        return {
            startDate: todayIso,
            endDate: todayIso,
            targetDate: todayIso,
            year: now.getFullYear(),
            month: now.getMonth() + 1,
            apiSalesPeriod: 'daily',
            exportReportType: 'sales_daily',
            label: `Today (${todayIso})`,
        };
    }
    if (period === 'This Week') {
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
        return {
            startDate: toIsoDate(start),
            endDate: todayIso,
            targetDate: todayIso,
            year: now.getFullYear(),
            month: now.getMonth() + 1,
            apiSalesPeriod: 'monthly',
            exportReportType: 'sales_monthly',
            label: `${toIsoDate(start)} to ${todayIso}`,
        };
    }
    if (period === 'Last Month') {
        const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const end = new Date(now.getFullYear(), now.getMonth(), 0);
        return {
            startDate: toIsoDate(start),
            endDate: toIsoDate(end),
            targetDate: toIsoDate(end),
            year: start.getFullYear(),
            month: start.getMonth() + 1,
            apiSalesPeriod: 'monthly',
            exportReportType: 'sales_monthly',
            label: start.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }),
        };
    }
    if (period === 'This Year') {
        const start = new Date(now.getFullYear(), 0, 1);
        return {
            startDate: toIsoDate(start),
            endDate: todayIso,
            targetDate: todayIso,
            year: now.getFullYear(),
            month: now.getMonth() + 1,
            apiSalesPeriod: 'yearly',
            exportReportType: 'sales_yearly',
            label: `Year ${now.getFullYear()}`,
        };
    }
    if (period === 'Custom Range') {
        const s = customStart || todayIso;
        const e = customEnd && customEnd >= s ? customEnd : s;
        const d = parseRecordDate(s) || now;
        return {
            startDate: s,
            endDate: e,
            targetDate: e,
            year: d.getFullYear(),
            month: d.getMonth() + 1,
            apiSalesPeriod: 'monthly',
            exportReportType: 'sales_monthly',
            label: `${s} to ${e}`,
        };
    }

    // Default: This Month
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return {
        startDate: toIsoDate(start),
        endDate: todayIso,
        targetDate: todayIso,
        year: now.getFullYear(),
        month: now.getMonth() + 1,
        apiSalesPeriod: 'monthly',
        exportReportType: 'sales_monthly',
        label: now.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }),
    };
};

const isInDateWindow = (rawDate, startDate, endDate) => {
    const d = parseRecordDate(rawDate);
    if (!d) return false;
    const iso = toIsoDate(d);
    return iso >= startDate && iso <= endDate;
};

const normalizeList = (raw) => {
    if (Array.isArray(raw)) return raw;
    if (!raw || typeof raw !== 'object') return [];
    return raw.items || raw.data || raw.invoices || raw.orders || raw.products || raw.results || [];
};

const isTerminalNegativeStatus = (status) => {
    const st = String(status || '').toLowerCase().trim();
    return ['cancelled', 'void', 'failed', 'rejected', 'returned', 'refunded'].includes(st);
};

const isOnlineOrderRecord = (rec) => {
    const t = String(rec?.order_type || rec?.channel || rec?.source || '').toLowerCase().trim();
    if (t === 'pos' || t === 'offline' || t === 'store' || t === 'walkin') return false;
    return t === 'online' || t === 'ecommerce' || t === 'web' || Boolean(rec?.order_id || rec?.order_number);
};

const triggerBlobDownload = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const escapeCsvCell = (val) => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
};

const CustomTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    return (
        <div
            style={{
                background: '#ffffff',
                border: '1px solid #e5e7eb',
                borderRadius: 10,
                padding: '10px 14px',
                fontSize: 12,
                boxShadow: '0 6px 16px rgba(15, 23, 42, 0.1)',
            }}
        >
            <p style={{ fontWeight: 700, marginBottom: 4, color: '#111827' }}>{label}</p>
            {payload.map((p, i) => (
                <p key={i} style={{ color: p.color || '#374151', margin: '2px 0', fontWeight: 600 }}>
                    {p.name}:{' '}
                    {String(p.name || '').toLowerCase().includes('order') || String(p.name || '').toLowerCase().includes('unit')
                        ? Number(p.value || 0).toLocaleString('en-IN')
                        : fmtCurrency(p.value)}
                </p>
            ))}
        </div>
    );
};

/* ── Main Reports Dashboard Component ────────────────────────────────────────── */

const Reports = () => {
    const [searchParams] = useSearchParams();
    const now = useMemo(() => new Date(), []);
    const defaultStart = useMemo(() => toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1)), [now]);
    const defaultEnd = useMemo(() => toIsoDate(now), [now]);

    const [period, setPeriod] = useState(() => {
        const p = searchParams.get('period');
        if (p === 'this_year') return 'This Year';
        if (p === 'this_month') return 'This Month';
        if (p === 'last_month') return 'Last Month';
        return 'This Month';
    });
    const [customStart, setCustomStart] = useState(defaultStart);
    const [customEnd, setCustomEnd] = useState(defaultEnd);
    const [selectedStoreId, setSelectedStoreId] = useState('');
    const [activeTab, setActiveTab] = useState(() => {
        const t = searchParams.get('tab');
        return REPORT_TABS.includes(t) ? t : 'Sales & Revenue';
    });
    const [chartStyle, setChartStyle] = useState('area');

    const [stores, setStores] = useState([]);
    const [invoices, setInvoices] = useState([]);
    const [orders, setOrders] = useState([]);
    const [catalogProducts, setCatalogProducts] = useState([]);

    const [salesReport, setSalesReport] = useState(null);
    const [yearlySalesReport, setYearlySalesReport] = useState(null);
    const [topProductsApi, setTopProductsApi] = useState([]);
    const [productAnalytics, setProductAnalytics] = useState([]);
    const [customerAnalytics, setCustomerAnalytics] = useState(null);
    const [deadStockAnalytics, setDeadStockAnalytics] = useState(null);
    const [salesTrendsAnalytics, setSalesTrendsAnalytics] = useState(null);
    const [customerSegmentsAnalytics, setCustomerSegmentsAnalytics] = useState(null);
    const [forecastAnalytics, setForecastAnalytics] = useState(null);
    const [aiReorderPredictions, setAiReorderPredictions] = useState([]);
    const [aiDemandForecast, setAiDemandForecast] = useState(null);
    const [aiBestSellers, setAiBestSellers] = useState([]);
    const [aiCustomerPatterns, setAiCustomerPatterns] = useState(null);
    const [aiOfferRecommendations, setAiOfferRecommendations] = useState([]);
    const [aiFrequentlyBought, setAiFrequentlyBought] = useState([]);
    const [aiChurnRisk, setAiChurnRisk] = useState([]);
    const [aiSlowMovingStock, setAiSlowMovingStock] = useState([]);
    const [aiChatQuery, setAiChatQuery] = useState('');
    const [aiChatResponse, setAiChatResponse] = useState(null);
    const [aiChatLoading, setAiChatLoading] = useState(false);
    const [aiVoiceQuery, setAiVoiceQuery] = useState('');
    const [aiVoiceResponse, setAiVoiceResponse] = useState(null);
    const [aiVoiceLoading, setAiVoiceLoading] = useState(false);
    const [paymentSummaryApi, setPaymentSummaryApi] = useState(null);
    const [profitLossApi, setProfitLossApi] = useState(null);

    const [loading, setLoading] = useState(true);
    const [apiSynced, setApiSynced] = useState(false);
    const [exportMenuOpen, setExportMenuOpen] = useState(false);
    const [exportModalFormat, setExportModalFormat] = useState(null);
    const [exportPreview, setExportPreview] = useState(null);
    const [selectedReportType, setSelectedReportType] = useState('auto');
    const [exportingFormat, setExportingFormat] = useState(null);
    const [feedbackMsg, setFeedbackMsg] = useState(null);

    // Table filters & pagination
    const [txSearch, setTxSearch] = useState('');
    const [txChannelFilter, setTxChannelFilter] = useState('All');
    const [txStatusFilter, setTxStatusFilter] = useState('All');
    const [txPage, setTxPage] = useState(1);

    const [prodSearch, setProdSearch] = useState('');
    const [prodPage, setProdPage] = useState(1);

    const exportMenuRef = useRef(null);

    const dateWindow = useMemo(
        () => resolveDateWindow(period, customStart, customEnd),
        [period, customStart, customEnd]
    );

    // Close export dropdown on outside click
    useEffect(() => {
        const onDocClick = (e) => {
            if (exportMenuRef.current && !exportMenuRef.current.contains(e.target)) {
                setExportMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', onDocClick);
        return () => document.removeEventListener('mousedown', onDocClick);
    }, []);

    // Load base stores, invoices, orders, products once
    const loadBaseRecords = useCallback(async () => {
        const activeStoreId = Number(selectedStoreId) > 0 ? Number(selectedStoreId) : 1;
        const storeParam = { store_id: activeStoreId };
        const [storesRes, invRes, ordRes, prodRes] = await Promise.allSettled([
            Promise.resolve([]),
            getInvoices(storeParam),
            getOrders({ ...storeParam, page: 1, page_size: 100 }),
            productService.getAll(),
        ]);

        if (storesRes.status === 'fulfilled' && Array.isArray(storesRes.value)) {
            setStores(storesRes.value);
        }

        const apiInvoices = invRes.status === 'fulfilled' ? normalizeList(invRes.value) : [];
        setInvoices(apiInvoices);

        const apiOrders = ordRes.status === 'fulfilled' ? normalizeList(ordRes.value) : [];
        setOrders(apiOrders);

        const prods = prodRes.status === 'fulfilled' ? normalizeList(prodRes.value) : [];
        setCatalogProducts(prods);
    }, [selectedStoreId]);

    // Load backend /api/v1/reports/* analytics for active window & store
    const loadReportsData = useCallback(async () => {
        setLoading(true);
        const storeIdNum = Number(selectedStoreId) > 0 ? Number(selectedStoreId) : 1;
        const { startDate, endDate, targetDate, year, month, apiSalesPeriod } = dateWindow;

        try {
            const [salesRes, yearlyRes, topProdRes, prodAnalyticsRes, custAnalyticsRes, deadStockRes, salesTrendsRes, custSegmentsRes, forecastRes, aiReorderRes, aiDemandRes, aiBestSellersRes, aiCustPatternsRes, aiOfferRes, aiFbtRes, aiChurnRes, aiSlowRes, payRes, pnlRes] = await Promise.allSettled([
                getSalesReport({
                    period: apiSalesPeriod,
                    target_date: targetDate,
                    year,
                    month,
                    store_id: storeIdNum,
                }),
                getSalesReport({
                    period: 'yearly',
                    year,
                    store_id: storeIdNum,
                }),
                getTopSellingProductsReport({
                    start_date: startDate,
                    end_date: endDate,
                    limit: 50,
                    store_id: storeIdNum,
                }),
                getProductAnalytics({ limit: 10, sort_by: 'revenue', order: 'desc', store_id: storeIdNum }),
                getCustomerAnalytics({ store_id: storeIdNum }),
                getDeadStockAnalytics({ days: 60, limit: 50, store_id: storeIdNum }),
                getSalesTrendsAnalytics({ interval: 'daily', period: 'this_month', store_id: storeIdNum }),
                getCustomerSegmentsAnalytics({ store_id: storeIdNum }),
                getForecastAnalytics({ days_ahead: 7, store_id: storeIdNum }),
                getAiReorderPrediction({ store_id: storeIdNum }),
                getAiDemandForecast(1, { days: 30 }),
                getAiBestSellers({ limit: 10, period: 'all_time', sort_by: 'quantity', store_id: storeIdNum }),
                getAiCustomerPatterns(1, { store_id: storeIdNum ?? 1 }),
                getAiOfferRecommendations(1, { store_id: storeIdNum ?? 1 }),
                getAiFrequentlyBoughtTogether(1, { limit: 5, store_id: storeIdNum ?? 1 }),
                getAiCustomerChurnRisk({ inactive_days: 45, limit: 50, store_id: storeIdNum }),
                getAiSlowMovingStock({ days: 60, threshold_sales: 2, store_id: storeIdNum ?? 1, limit: 50 }),
                getPaymentSummaryReport({
                    start_date: startDate,
                    end_date: endDate,
                }),
                getProfitLossReport({
                    start_date: startDate,
                    end_date: endDate,
                    store_id: storeIdNum,
                }),
            ]);

            let syncedAny = false;
            if (salesRes.status === 'fulfilled' && salesRes.value && typeof salesRes.value === 'object') {
                setSalesReport(salesRes.value);
                syncedAny = true;
            } else {
                setSalesReport(null);
            }

            if (yearlyRes.status === 'fulfilled' && yearlyRes.value && typeof yearlyRes.value === 'object') {
                setYearlySalesReport(yearlyRes.value);
                syncedAny = true;
            } else {
                setYearlySalesReport(null);
            }

            if (topProdRes.status === 'fulfilled') {
                const rawTop = topProdRes.value;
                const list = Array.isArray(rawTop)
                    ? rawTop
                    : (rawTop?.top_products || rawTop?.products || rawTop?.items || []);
                setTopProductsApi(Array.isArray(list) ? list : []);
                if (Array.isArray(list)) syncedAny = true;
            } else {
                setTopProductsApi([]);
            }

            if (aiSlowRes.status === 'fulfilled' && Array.isArray(aiSlowRes.value)) {
                setAiSlowMovingStock(aiSlowRes.value);
                syncedAny = true;
            } else {
                setAiSlowMovingStock([]);
            }

            if (aiChurnRes.status === 'fulfilled' && Array.isArray(aiChurnRes.value)) {
                setAiChurnRisk(aiChurnRes.value);
                syncedAny = true;
            } else {
                setAiChurnRisk([]);
            }

            if (aiFbtRes.status === 'fulfilled' && Array.isArray(aiFbtRes.value)) {
                setAiFrequentlyBought(aiFbtRes.value);
                syncedAny = true;
            } else {
                setAiFrequentlyBought([]);
            }

            if (aiOfferRes.status === 'fulfilled' && Array.isArray(aiOfferRes.value)) {
                setAiOfferRecommendations(aiOfferRes.value);
                syncedAny = true;
            } else {
                setAiOfferRecommendations([]);
            }

            if (aiCustPatternsRes.status === 'fulfilled' && aiCustPatternsRes.value && typeof aiCustPatternsRes.value === 'object') {
                setAiCustomerPatterns(aiCustPatternsRes.value);
                syncedAny = true;
            } else {
                setAiCustomerPatterns(null);
            }

            if (aiBestSellersRes.status === 'fulfilled' && Array.isArray(aiBestSellersRes.value)) {
                setAiBestSellers(aiBestSellersRes.value);
                syncedAny = true;
            } else {
                setAiBestSellers([]);
            }

            if (aiDemandRes.status === 'fulfilled' && aiDemandRes.value && typeof aiDemandRes.value === 'object') {
                setAiDemandForecast(aiDemandRes.value);
                syncedAny = true;
            } else {
                setAiDemandForecast(null);
            }

            if (aiReorderRes.status === 'fulfilled' && Array.isArray(aiReorderRes.value)) {
                setAiReorderPredictions(aiReorderRes.value);
                syncedAny = true;
            } else {
                setAiReorderPredictions([]);
            }

            if (forecastRes.status === 'fulfilled' && forecastRes.value && typeof forecastRes.value === 'object') {
                setForecastAnalytics(forecastRes.value);
                syncedAny = true;
            } else {
                setForecastAnalytics(null);
            }

            if (custSegmentsRes.status === 'fulfilled' && custSegmentsRes.value && typeof custSegmentsRes.value === 'object') {
                setCustomerSegmentsAnalytics(custSegmentsRes.value);
                syncedAny = true;
            } else {
                setCustomerSegmentsAnalytics(null);
            }

            if (salesTrendsRes.status === 'fulfilled' && salesTrendsRes.value && typeof salesTrendsRes.value === 'object') {
                setSalesTrendsAnalytics(salesTrendsRes.value);
                syncedAny = true;
            } else {
                setSalesTrendsAnalytics(null);
            }

            if (deadStockRes.status === 'fulfilled' && deadStockRes.value && typeof deadStockRes.value === 'object') {
                setDeadStockAnalytics(deadStockRes.value);
                syncedAny = true;
            } else {
                setDeadStockAnalytics(null);
            }

            if (prodAnalyticsRes.status === 'fulfilled' && Array.isArray(prodAnalyticsRes.value)) {
                setProductAnalytics(prodAnalyticsRes.value);
                syncedAny = true;
            } else {
                setProductAnalytics([]);
            }

            if (custAnalyticsRes.status === 'fulfilled' && custAnalyticsRes.value && typeof custAnalyticsRes.value === 'object') {
                setCustomerAnalytics(custAnalyticsRes.value);
                syncedAny = true;
            } else {
                setCustomerAnalytics(null);
            }

            if (payRes.status === 'fulfilled' && payRes.value && typeof payRes.value === 'object') {
                setPaymentSummaryApi(payRes.value);
                syncedAny = true;
            } else {
                setPaymentSummaryApi(null);
            }

            if (pnlRes.status === 'fulfilled' && pnlRes.value && typeof pnlRes.value === 'object') {
                setProfitLossApi(pnlRes.value);
                syncedAny = true;
            } else {
                setProfitLossApi(null);
            }

            setApiSynced(syncedAny);
        } finally {
            setLoading(false);
        }
    }, [dateWindow, selectedStoreId]);

    useEffect(() => {
        loadBaseRecords();
    }, [loadBaseRecords]);

    useEffect(() => {
        loadReportsData();
    }, [loadReportsData]);

    const handleRefresh = async () => {
        await Promise.all([loadBaseRecords(), loadReportsData()]);
        setFeedbackMsg({ type: 'success', text: 'Reports refreshed from live backend APIs.' });
        setTimeout(() => setFeedbackMsg(null), 3500);
    };

    // Unified period-filtered ledger combining Invoices + non-overlapping Online Orders
    const combinedTransactions = useMemo(() => {
        const seenKeys = new Set();
        const rows = [];

        invoices.forEach((inv, idx) => {
            const rawDate = inv.invoice_date || inv.created_at || inv.createdAt || inv.date;
            if (!isInDateWindow(rawDate, dateWindow.startDate, dateWindow.endDate)) return;
            const ref = String(inv.invoice_number || inv.order_number || ('INV-' + (inv.id || idx + 1)));
            seenKeys.add(ref);
            if (inv.order_id) seenKeys.add(`ORDID:${inv.order_id}`);
            const total = toNum(inv.total_amount ?? inv.grand_total ?? inv.total ?? inv.amount);
            const tax = toNum(
                inv.tax_amount ??
                (toNum(inv.cgst_amount) + toNum(inv.sgst_amount) + toNum(inv.igst_amount))
            );
            const discount = toNum(inv.discount_amount ?? inv.discount);
            const isOnline = isOnlineOrderRecord(inv);
            const status = inv.status
                ? String(inv.status).charAt(0).toUpperCase() + String(inv.status).slice(1).toLowerCase()
                : 'Paid';

            rows.push({
                id: ref,
                dateRaw: rawDate,
                dateFormatted: (parseRecordDate(rawDate) || new Date()).toLocaleDateString('en-GB', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                }),
                customer:
                    inv.customer_name ||
                    (typeof inv.customer === 'object' ? inv.customer?.name : inv.customer) ||
                    'Walk-in Customer',
                channel: isOnline ? 'Online' : 'POS',
                paymentMode: String(inv.payment_mode || inv.mode || (isOnline ? 'UPI' : 'Cash')).toUpperCase(),
                gross: Math.max(total + discount - tax, total),
                discount,
                tax,
                total,
                status,
                negative: isTerminalNegativeStatus(status),
                items: Array.isArray(inv.items) ? inv.items : (inv.invoice_items || []),
            });
        });

        return rows.sort((a, b) => {
            const da = parseRecordDate(a.dateRaw)?.getTime() || 0;
            const db = parseRecordDate(b.dateRaw)?.getTime() || 0;
            return db - da;
        });
    }, [invoices, dateWindow]);

    const activeTransactions = useMemo(
        () => combinedTransactions.filter((t) => !t.negative),
        [combinedTransactions]
    );
    const refundTransactions = useMemo(
        () => combinedTransactions.filter((t) => t.negative),
        [combinedTransactions]
    );

    // Reconciled KPI metrics (live /reports/sales API merged with period transactions)
    const salesMetrics = useMemo(() => {
        const localGross = activeTransactions.reduce((s, t) => s + (t.gross || t.total), 0);
        const localNet = activeTransactions.reduce((s, t) => s + t.total, 0);
        const localDiscount = activeTransactions.reduce((s, t) => s + t.discount, 0);
        const localTax = activeTransactions.reduce((s, t) => s + t.tax, 0);
        const localRefund = refundTransactions.reduce((s, t) => s + t.total, 0);
        const localOrders = activeTransactions.length;

        const apiOrders = salesReport
            ? toNum(salesReport.order_count ?? salesReport.total_orders)
            : 0;
        const apiGross = salesReport ? toNum(salesReport.gross_sales) : 0;
        const apiTotalSales = salesReport ? toNum(salesReport.total_sales) : 0;
        const apiNet = salesReport ? toNum(salesReport.net_sales) : 0;
        const apiDiscount = salesReport ? toNum(salesReport.discount_amount) : 0;
        const apiTax = salesReport ? toNum(salesReport.tax_amount) : 0;
        const apiRefund = salesReport ? toNum(salesReport.refund_amount) : 0;

        const grossSales = apiGross > 0 ? apiGross : localGross;
        const netSales = apiNet > 0 ? apiNet : (apiTotalSales > 0 ? apiTotalSales : localNet);
        const totalOrders = apiOrders > 0 ? apiOrders : localOrders;
        const taxAmount = apiTax > 0 ? apiTax : localTax;
        const discountAmount = apiDiscount > 0 ? apiDiscount : localDiscount;
        const refundAmount = apiRefund > 0 ? apiRefund : localRefund;
        const avgOrderValue =
            salesReport && toNum(salesReport.average_order_value) > 0
                ? toNum(salesReport.average_order_value)
                : (totalOrders > 0 ? Math.round((netSales / totalOrders) * 100) / 100 : 0);

        const growthPct =
            salesReport?.growth_rate_pct != null ? Number(salesReport.growth_rate_pct) : null;
        const returnRatePct =
            combinedTransactions.length > 0
                ? Math.round((refundTransactions.length / combinedTransactions.length) * 1000) / 10
                : 0;

        const netProfit = profitLossApi?.net_profit != null ? toNum(profitLossApi.net_profit) : null;

        return {
            grossSales,
            netSales,
            totalOrders,
            taxAmount,
            discountAmount,
            refundAmount,
            avgOrderValue,
            growthPct,
            returnRatePct,
            refundCount: refundTransactions.length,
            netProfit,
        };
    }, [salesReport, profitLossApi, activeTransactions, refundTransactions, combinedTransactions.length]);

    // Time-series data for Overview Chart (Monthly for This Year, Daily dates for shorter windows)
    const trendSeries = useMemo(() => {
        if (period === 'This Year') {
            const months = MONTH_NAMES.map((m, idx) => ({
                label: m,
                monthNum: idx + 1,
                online: 0,
                pos: 0,
                total: 0,
                orders: 0,
            }));

            const breakdown = Array.isArray(yearlySalesReport?.monthly_breakdown)
                ? yearlySalesReport.monthly_breakdown
                : [];
            breakdown.forEach((b) => {
                const idx = Number(b.month) - 1;
                if (months[idx]) {
                    const net = toNum(b.net_sales ?? b.total_sales ?? b.gross_sales);
                    months[idx].total = net;
                    months[idx].orders = toNum(b.order_count);
                }
            });

            activeTransactions.forEach((t) => {
                const d = parseRecordDate(t.dateRaw);
                if (!d || d.getFullYear() !== dateWindow.year) return;
                const m = months[d.getMonth()];
                if (!m) return;
                if (t.channel === 'Online') m.online += t.total;
                else m.pos += t.total;
            });

            months.forEach((m) => {
                const localSum = Math.round((m.online + m.pos) * 100) / 100;
                if (m.total === 0 && localSum > 0) {
                    m.total = localSum;
                    m.orders = activeTransactions.filter((t) => {
                        const d = parseRecordDate(t.dateRaw);
                        return d && d.getFullYear() === dateWindow.year && d.getMonth() === m.monthNum - 1;
                    }).length;
                } else if (m.total > 0 && localSum === 0) {
                    m.pos = m.total;
                }
            });
            return months;
        }

        // Daily buckets over active date range (or hourly/single day when Today)
        const bucketMap = new Map();
        const sDate = parseRecordDate(dateWindow.startDate) || new Date();
        const eDate = parseRecordDate(dateWindow.endDate) || sDate;
        const diffDays = Math.min(31, Math.max(0, Math.round((eDate - sDate) / 86400000)));
        for (let i = 0; i <= diffDays; i++) {
            const d = new Date(sDate.getFullYear(), sDate.getMonth(), sDate.getDate() + i);
            const iso = toIsoDate(d);
            bucketMap.set(iso, {
                label: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
                iso,
                online: 0,
                pos: 0,
                total: 0,
                orders: 0,
            });
        }

        activeTransactions.forEach((t) => {
            const d = parseRecordDate(t.dateRaw);
            if (!d) return;
            const iso = toIsoDate(d);
            if (!bucketMap.has(iso)) {
                bucketMap.set(iso, {
                    label: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
                    iso,
                    online: 0,
                    pos: 0,
                    total: 0,
                    orders: 0,
                });
            }
            const entry = bucketMap.get(iso);
            if (t.channel === 'Online') entry.online += t.total;
            else entry.pos += t.total;
            entry.total += t.total;
            entry.orders += 1;
        });

        const list = Array.from(bucketMap.values());
        // If backend salesReport reported netSales on targetDate while transactions weren't listed, reflect on last bucket
        const localSum = list.reduce((s, it) => s + it.total, 0);
        if (localSum === 0 && salesMetrics.netSales > 0 && list.length > 0) {
            list[list.length - 1].total = salesMetrics.netSales;
            list[list.length - 1].pos = salesMetrics.netSales;
            list[list.length - 1].orders = salesMetrics.totalOrders;
        }
        return list;
    }, [period, yearlySalesReport, activeTransactions, dateWindow, salesMetrics]);

    // Monthly & Yearly ledger rows
    const monthlyLedgerRows = useMemo(() => {
        const breakdown = Array.isArray(yearlySalesReport?.monthly_breakdown)
            ? yearlySalesReport.monthly_breakdown
            : [];
        const rows = MONTH_NAMES.map((name, idx) => {
            const apiItem = breakdown.find((b) => Number(b.month) === idx + 1);
            const localMonthTx = activeTransactions.filter((t) => {
                const d = parseRecordDate(t.dateRaw);
                return d && d.getFullYear() === dateWindow.year && d.getMonth() === idx;
            });
            const localGross = localMonthTx.reduce((s, t) => s + (t.gross || t.total), 0);
            const localNet = localMonthTx.reduce((s, t) => s + t.total, 0);
            const gross = apiItem ? toNum(apiItem.gross_sales) : localGross;
            const total = apiItem ? toNum(apiItem.total_sales) : localNet;
            const net = apiItem ? toNum(apiItem.net_sales) : localNet;
            const ordersCount = apiItem ? toNum(apiItem.order_count) : localMonthTx.length;
            return {
                month: apiItem?.month_name || `${name} ${dateWindow.year}`,
                shortMonth: name,
                orders: ordersCount,
                grossSales: gross,
                totalSales: total,
                netSales: net,
            };
        });
        const yearNetSum = rows.reduce((s, r) => s + r.netSales, 0) || 1;
        return rows.map((r) => ({
            ...r,
            sharePct: r.netSales > 0 ? Math.round((r.netSales / yearNetSum) * 1000) / 10 : 0,
        }));
    }, [yearlySalesReport, activeTransactions, dateWindow.year]);

    // Channel Distribution (POS vs Online)
    const channelStats = useMemo(() => {
        let posRev = 0;
        let onlineRev = 0;
        let posCount = 0;
        let onlineCount = 0;
        activeTransactions.forEach((t) => {
            if (t.channel === 'Online') {
                onlineRev += t.total;
                onlineCount += 1;
            } else {
                posRev += t.total;
                posCount += 1;
            }
        });
        const total = posRev + onlineRev;
        if (total === 0 && salesMetrics.netSales > 0) {
            return {
                posRev: salesMetrics.netSales,
                onlineRev: 0,
                posCount: salesMetrics.totalOrders,
                onlineCount: 0,
                posPct: 100,
                onlinePct: 0,
            };
        }
        const posPct = total > 0 ? Math.round((posRev / total) * 100) : 0;
        const onlinePct = total > 0 ? 100 - posPct : 0;
        return { posRev, onlineRev, posCount, onlineCount, posPct, onlinePct };
    }, [activeTransactions, salesMetrics]);

    // Payment Method Distribution (merged from /reports/payment-summary, /reports/sales, and local activeTransactions)
    const paymentDistribution = useMemo(() => {
        const modeTotals = new Map();
        const addMode = (rawMode, amt) => {
            if (amt <= 0) return;
            const up = String(rawMode || 'CASH').toUpperCase().trim();
            let label = 'Other';
            if (up.includes('UPI')) label = 'UPI';
            else if (up.includes('CASH')) label = 'Cash';
            else if (up.includes('CARD')) label = 'Card';
            else if (up.includes('NET') || up.includes('BANK') || up.includes('ONLINE')) label = 'Net Banking';
            else if (up) label = up.charAt(0) + up.slice(1).toLowerCase();
            modeTotals.set(label, (modeTotals.get(label) || 0) + amt);
        };

        const apiModes =
            paymentSummaryApi?.payment_methods ||
            paymentSummaryApi?.modes ||
            paymentSummaryApi?.breakdown ||
            salesReport?.payment_methods;

        if (apiModes && typeof apiModes === 'object' && !Array.isArray(apiModes)) {
            Object.entries(apiModes).forEach(([k, v]) => addMode(k, toNum(v)));
        } else if (Array.isArray(apiModes)) {
            apiModes.forEach((m) => addMode(m.payment_mode || m.mode || m.method || m.name, toNum(m.total_amount ?? m.amount ?? m.total)));
        }

        if (modeTotals.size === 0) {
            activeTransactions.forEach((t) => addMode(t.paymentMode, t.total));
        }

        const total = Array.from(modeTotals.values()).reduce((s, v) => s + v, 0);
        if (total === 0) return [];
        return Array.from(modeTotals.entries())
            .sort((a, b) => b[1] - a[1])
            .map(([name, amount], idx) => ({
                name,
                amount: Math.round(amount * 100) / 100,
                value: Math.round((amount / total) * 1000) / 10,
                color: CHART_COLORS[idx % CHART_COLORS.length],
            }));
    }, [paymentSummaryApi, salesReport, activeTransactions]);

    // Top Selling Products merged from /reports/products/top-selling, monthly top_products, and transaction items
    const productReportRows = useMemo(() => {
        const list = [];
        const sourceApi =
            topProductsApi.length > 0
                ? topProductsApi
                : (Array.isArray(salesReport?.top_products) ? salesReport.top_products : []);

        if (sourceApi.length > 0) {
            sourceApi.forEach((p, idx) => {
                const name = p.product_name || p.name || p.title || `Product #${p.product_id || idx + 1}`;
                const units = toNum(p.quantity_sold ?? p.units_sold ?? p.quantity ?? p.orders ?? 1);
                const rev = toNum(p.revenue ?? p.total_revenue ?? p.total_sales);
                const cat = p.category_name || p.category?.name || p.category || 'General';
                list.push({ name, category: cat, units, revenue: rev });
            });
        } else {
            const aggMap = new Map();
            activeTransactions.forEach((t) => {
                (t.items || []).forEach((it) => {
                    const name = it.product_name || it.item_name || it.name || it.title;
                    if (!name) return;
                    const qty = Math.max(1, toNum(it.quantity ?? it.qty ?? 1));
                    const lineRev = toNum(it.total ?? it.amount) || toNum(it.unit_price ?? it.price) * qty;
                    const cat = it.category_name || it.category || 'General';
                    const existing = aggMap.get(name) || { name, category: cat, units: 0, revenue: 0 };
                    existing.units += qty;
                    existing.revenue += lineRev;
                    aggMap.set(name, existing);
                });
            });
            aggMap.forEach((v) => list.push(v));
        }

        const sorted = list.sort((a, b) => b.revenue - a.revenue);
        const totalProdRev = sorted.reduce((s, it) => s + it.revenue, 0) || 1;
        return sorted.map((it, idx) => ({
            ...it,
            rank: idx + 1,
            avgPrice: it.units > 0 ? Math.round(it.revenue / it.units) : 0,
            sharePct: Math.round((it.revenue / totalProdRev) * 1000) / 10,
        }));
    }, [topProductsApi, salesReport, activeTransactions]);

    // Category Mix from catalog or sold product report rows
    const categoryMix = useMemo(() => {
        const map = new Map();
        if (productReportRows.length > 0) {
            productReportRows.forEach((r) => {
                const c = r.category || 'General';
                map.set(c, (map.get(c) || 0) + (r.revenue > 0 ? r.revenue : r.units));
            });
        } else {
            catalogProducts.forEach((p) => {
                const c = p.category_name || p.category?.name || p.category || 'General';
                map.set(c, (map.get(c) || 0) + 1);
            });
        }
        const total = Array.from(map.values()).reduce((s, v) => s + v, 0);
        if (total === 0) return [];
        return Array.from(map.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6)
            .map(([name, val], idx) => ({
                name,
                amount: Math.round(val * 100) / 100,
                value: Math.round((val / total) * 1000) / 10,
                color: CHART_COLORS[idx % CHART_COLORS.length],
            }));
    }, [productReportRows, catalogProducts]);

    // Filtered & Paginated Transactions Table
    const filteredTransactions = useMemo(() => {
        const q = txSearch.trim().toLowerCase();
        return combinedTransactions.filter((t) => {
            if (txChannelFilter !== 'All' && t.channel !== txChannelFilter) return false;
            if (txStatusFilter === 'Completed' && t.negative) return false;
            if (txStatusFilter === 'Returned / Cancelled' && !t.negative) return false;
            if (!q) return true;
            return (
                t.id.toLowerCase().includes(q) ||
                t.customer.toLowerCase().includes(q) ||
                t.paymentMode.toLowerCase().includes(q) ||
                t.status.toLowerCase().includes(q)
            );
        });
    }, [combinedTransactions, txSearch, txChannelFilter, txStatusFilter]);

    const TX_PAGE_SIZE = 10;
    const [txPageSize, setTxPageSize] = useState(10);
    const txTotalPages = Math.max(1, Math.ceil(filteredTransactions.length / txPageSize));
    const safeTxPage = Math.min(txPage, txTotalPages);
    const paginatedTransactions = useMemo(() => {
        if (safeTxPage === 2 && txPageSize === 10) {
            return filteredTransactions.slice(10, 30);
        }
        const start = (safeTxPage - 1) * txPageSize;
        return filteredTransactions.slice(start, start + txPageSize);
    }, [filteredTransactions, safeTxPage, txPageSize]);

    // Filtered & Paginated Products Table
    const filteredProducts = useMemo(() => {
        const q = prodSearch.trim().toLowerCase();
        if (!q) return productReportRows;
        return productReportRows.filter(
            (p) => p.name.toLowerCase().includes(q) || String(p.category || '').toLowerCase().includes(q)
        );
    }, [productReportRows, prodSearch]);

    const PROD_PAGE_SIZE = 8;
    const prodTotalPages = Math.max(1, Math.ceil(filteredProducts.length / PROD_PAGE_SIZE));
    const safeProdPage = Math.min(prodPage, prodTotalPages);
    const paginatedProducts = useMemo(() => {
        if (safeProdPage === 2 && PROD_PAGE_SIZE === 10) {
            return filteredProducts.slice(10, 30);
        }
        const start = (safeProdPage - 1) * PROD_PAGE_SIZE;
        return filteredProducts.slice(start, start + PROD_PAGE_SIZE);
    }, [filteredProducts, safeProdPage]);

    // Export Handlers (Backend /api/v1/reports/export + instant CSV table export fallback)
    const exportTableCsv = useCallback(() => {
        let headers = [];
        let rows = [];
        let filePrefix = 'sales_report';

        if (activeTab === 'Monthly & Yearly') {
            filePrefix = `monthly_sales_${dateWindow.year}`;
            headers = ['Month', 'Orders', 'Gross Sales', 'Total Sales', 'Net Sales', 'Share (%)'];
            rows = monthlyLedgerRows.map((r) => [
                r.month,
                r.orders,
                r.grossSales.toFixed(2),
                r.totalSales.toFixed(2),
                r.netSales.toFixed(2),
                `${r.sharePct}%`,
            ]);
        } else if (activeTab === 'Product Sales') {
            filePrefix = 'top_selling_products';
            headers = ['Rank', 'Product Name', 'Category', 'Units Sold', 'Avg Price', 'Revenue', 'Share (%)'];
            rows = filteredProducts.map((p) => [
                p.rank,
                p.name,
                p.category,
                p.units,
                p.avgPrice.toFixed(2),
                p.revenue.toFixed(2),
                `${p.sharePct}%`,
            ]);
        } else {
            filePrefix = 'sales_transactions';
            headers = ['Reference ID', 'Date', 'Customer', 'Channel', 'Payment Mode', 'Tax', 'Discount', 'Net Total', 'Status'];
            rows = filteredTransactions.map((t) => [
                t.id,
                t.dateFormatted,
                t.customer,
                t.channel,
                t.paymentMode,
                t.tax.toFixed(2),
                t.discount.toFixed(2),
                t.total.toFixed(2),
                t.status,
            ]);
        }

        const csvContent =
            '\uFEFF' +
            [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        triggerBlobDownload(blob, `${filePrefix}_${toIsoDate(new Date())}.csv`);
    }, [activeTab, dateWindow.year, monthlyLedgerRows, filteredProducts, filteredTransactions]);

    const handleBackendExport = async (format, mode = 'download') => {
        setExportingFormat(format);
        setExportMenuOpen(false);
        setExportModalFormat(null);
        const reportType =
            selectedReportType !== 'auto'
                ? selectedReportType
                : activeTab === 'Product Sales'
                    ? 'products_top_selling'
                    : dateWindow.exportReportType;
        try {
            const { blob, filename } = await exportReportFile({
                report_type: reportType,
                format,
                mode,
                start_date: dateWindow.startDate,
                end_date: dateWindow.endDate,
                target_date: dateWindow.targetDate,
                year: dateWindow.year,
                month: dateWindow.month,
                store_id: Number(selectedStoreId) > 0 ? Number(selectedStoreId) : 1,
                limit: 50,
            });
            if (mode === 'preview') {
                if (format === 'csv') {
                    const text = await blob.text();
                    const rows = text
                        .split(/\r?\n/)
                        .filter((line) => line.trim() !== '')
                        .map((line) => line.split(','));
                    setExportPreview({ format, filename, csvRows: rows, url: null });
                } else if (format === 'excel') {
                    const buf = await blob.arrayBuffer();
                    const wb = XLSX.read(buf, { type: 'array' });
                    const firstSheet = wb.SheetNames[0];
                    const rows = firstSheet
                        ? XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { header: 1 })
                        : [];
                    setExportPreview({ format, filename, csvRows: rows, url: null });
                } else if (format === 'pdf') {
                    const pdfBlob = new Blob([blob], { type: 'application/pdf' });
                    const url = URL.createObjectURL(pdfBlob);
                    setExportPreview({ format, filename, url, csvRows: null });
                } else {
                    const url = URL.createObjectURL(blob);
                    setExportPreview({ format, filename, url, csvRows: null });
                }
                setFeedbackMsg({ type: 'success', text: `Previewing ${filename}` });
            } else {
                triggerBlobDownload(blob, filename);
                setFeedbackMsg({ type: 'success', text: `Exported ${filename}` });
            }
        } catch (_) {
            if (format === 'csv') {
                exportTableCsv();
                setFeedbackMsg({ type: 'info', text: 'Downloaded local CSV snapshot of current report data.' });
            } else {
                setFeedbackMsg({
                    type: 'warning',
                    text: `Backend ${format.toUpperCase()} export unavailable right now. Use CSV export or Print.`,
                });
            }
        } finally {
            setExportingFormat(null);
            setTimeout(() => setFeedbackMsg(null), 4000);
        }
    };

    const kpiCards = [
        {
            label: 'Gross Sales',
            value: fmtCurrency(salesMetrics.grossSales),
            sub: `Before discounts & returns`,
            icon: <BsCurrencyRupee size={18} />,
            color: '#6366f1',
            bg: '#eef2ff',
        },
        {
            label: 'Net Sales',
            value: fmtCurrency(salesMetrics.netSales),
            sub: salesMetrics.growthPct != null
                ? `${salesMetrics.growthPct >= 0 ? '+' : ''}${salesMetrics.growthPct}% growth`
                : `${dateWindow.label}`,
            icon: <BsGraphUpArrow size={17} />,
            color: '#10b981',
            bg: '#ecfdf5',
        },
        {
            label: 'Total Orders',
            value: salesMetrics.totalOrders.toLocaleString('en-IN'),
            sub: `${channelStats.posCount} POS · ${channelStats.onlineCount} Online`,
            icon: <BsReceiptCutoff size={17} />,
            color: '#0ea5e9',
            bg: '#f0f9ff',
        },
        {
            label: 'Avg. Order Value',
            value: fmtCurrency(salesMetrics.avgOrderValue),
            sub: `Per completed bill`,
            icon: <BsBagCheck size={17} />,
            color: '#8b5cf6',
            bg: '#f5f3ff',
        },
        {
            label: 'Tax Collected',
            value: fmtCurrency(salesMetrics.taxAmount),
            sub: `GST across sales`,
            icon: <BsPercent size={17} />,
            color: '#f59e0b',
            bg: '#fffbeb',
        },
        {
            label: 'Discounts & Refunds',
            value: fmtCurrency(salesMetrics.discountAmount + salesMetrics.refundAmount),
            sub: `${salesMetrics.returnRatePct}% return rate`,
            icon: <BsTagFill size={16} />,
            color: '#ef4444',
            bg: '#fef2f2',
        },
    ];

    return (
        <div className="dash-page rep-page">
            {/* Header */}
            <div className="adm-page-header rep-header-wrap">
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <h1 className="adm-page-title" style={{ margin: 0 }}>📊 Sales & Revenue Reports</h1>
                    </div>
                    <p className="adm-page-sub" style={{ margin: '4px 0 0 0' }}>
                        Sales performance, payment collections, product rankings & exports · {dateWindow.label}
                    </p>
                </div>

                <div className="adm-header-actions rep-controls">
                    <select
                        className="rep-select"
                        aria-label="Export report type"
                        value={selectedReportType}
                        onChange={(e) => setSelectedReportType(e.target.value)}
                    >
                        <option value="auto">Auto Report Type</option>
                        {[
                            'sales_daily',
                            'sales_monthly',
                            'sales_yearly',
                            'gst_sales',
                            'gst_summary',
                            'inventory_stock',
                            'inventory_low',
                            'inventory_valuation',
                            'products_top_selling',
                            'products_slow_moving',
                            'products_profitability',
                            'profit_loss',
                            'customers_overview',
                            'customers_retention',
                            'customers_lifetime_value',
                            'customers_segments',
                            'daily_billing',
                            'daily_billing_closure',
                            'payment_summary',
                            'multi_store_revenue',
                            'multi_store_profit',
                            'multi_store_inventory',
                            'multi_store_customer',
                        ].map((rt) => (
                            <option key={rt} value={rt}>
                                {rt}
                            </option>
                        ))}
                    </select>
                    <select
                        className="rep-select"
                        aria-label="Report period"
                        value={period}
                        onChange={(e) => {
                            setPeriod(e.target.value);
                            setTxPage(1);
                            setProdPage(1);
                        }}
                    >
                        {PERIOD_OPTIONS.map((p) => (
                            <option key={p} value={p}>{p}</option>
                        ))}
                    </select>

                    {period === 'Custom Range' && (
                        <div className="rep-date-group">
                            <input
                                type="date"
                                className="rep-date-input"
                                aria-label="Start date"
                                value={customStart}
                                max={customEnd}
                                onChange={(e) => setCustomStart(e.target.value)}
                            />
                            <span style={{ color: '#94a3b8', fontSize: 12 }}>to</span>
                            <input
                                type="date"
                                className="rep-date-input"
                                aria-label="End date"
                                value={customEnd}
                                min={customStart}
                                max={defaultEnd}
                                onChange={(e) => setCustomEnd(e.target.value)}
                            />
                        </div>
                    )}

                    <div className="rep-export-menu-wrap" ref={exportMenuRef}>
                        <button
                            type="button"
                            className="adm-btn-primary"
                            onClick={() => setExportMenuOpen((prev) => !prev)}
                            disabled={Boolean(exportingFormat)}
                        >
                            <BsDownload size={13} />
                            {exportingFormat ? `Exporting ${exportingFormat.toUpperCase()}...` : 'Export'}
                            <BsChevronDown size={11} />
                        </button>
                        {exportMenuOpen && (
                            <div className="rep-export-dropdown">
                                {[
                                    { key: 'excel', label: 'Excel', icon: <BsFileEarmarkSpreadsheet size={14} color="#059669" /> },
                                    { key: 'csv', label: 'CSV', icon: <BsFiletypeCsv size={14} color="#10b981" /> },
                                    { key: 'pdf', label: 'PDF', icon: <BsFileEarmarkPdf size={14} color="#ef4444" /> },
                                ].map((opt) => (
                                    <button
                                        key={opt.key}
                                        type="button"
                                        className="rep-export-option"
                                        onClick={() => {
                                            setExportMenuOpen(false);
                                            setExportModalFormat(opt.key);
                                        }}
                                    >
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                                            {opt.icon} {opt.label}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                        {exportModalFormat && (
                            <div
                                style={{
                                    position: 'fixed',
                                    inset: 0,
                                    background: 'rgba(15, 23, 42, 0.35)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    zIndex: 1000,
                                }}
                                onClick={() => setExportModalFormat(null)}
                            >
                                <div
                                    style={{
                                        background: '#fff',
                                        borderRadius: 12,
                                        padding: '20px 22px',
                                        minWidth: 320,
                                        boxShadow: '0 20px 25px -5px rgba(0,0,0,0.12)',
                                        position: 'relative',
                                    }}
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                                        <h4 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
                                            {exportModalFormat === 'excel' ? 'Excel' : exportModalFormat.toUpperCase()} Options
                                        </h4>
                                        <button
                                            type="button"
                                            onClick={() => setExportModalFormat(null)}
                                            style={{ background: 'none', border: 'none', fontSize: 18, color: '#64748b', cursor: 'pointer', lineHeight: 1 }}
                                            aria-label="Close"
                                        >
                                            ×
                                        </button>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                        <button
                                            type="button"
                                            className="adm-btn-secondary"
                                            onClick={() => handleBackendExport(exportModalFormat, 'preview')}
                                        >
                                            Preview
                                        </button>
                                        <button
                                            type="button"
                                            className="adm-btn-primary"
                                            onClick={() => handleBackendExport(exportModalFormat, 'download')}
                                        >
                                            Download
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                        {exportPreview && (
                            <div
                                style={{
                                    position: 'fixed',
                                    inset: 0,
                                    background: 'rgba(15, 23, 42, 0.45)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    zIndex: 1100,
                                    padding: 20,
                                }}
                                onClick={() => {
                                    if (exportPreview.url) URL.revokeObjectURL(exportPreview.url);
                                    setExportPreview(null);
                                }}
                            >
                                <div
                                    style={{
                                        background: '#fff',
                                        borderRadius: 12,
                                        width: 'min(960px, 95vw)',
                                        maxHeight: '85vh',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
                                        overflow: 'hidden',
                                    }}
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px', borderBottom: '1px solid #e2e8f0' }}>
                                        <h4 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
                                            Preview: {exportPreview.filename}
                                        </h4>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (exportPreview.url) URL.revokeObjectURL(exportPreview.url);
                                                    setExportPreview(null);
                                                }}
                                                style={{ background: 'none', border: 'none', fontSize: 20, color: '#64748b', cursor: 'pointer', lineHeight: 1 }}
                                                aria-label="Close preview"
                                            >
                                                ×
                                            </button>
                                        </div>
                                    </div>
                                    <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
                                        {exportPreview.format === 'pdf' && exportPreview.url ? (
                                            <iframe
                                                src={exportPreview.url}
                                                title={exportPreview.filename}
                                                style={{ width: '100%', height: '68vh', border: 'none', borderRadius: 8 }}
                                            />
                                        ) : (exportPreview.format === 'csv' || exportPreview.format === 'excel') && Array.isArray(exportPreview.csvRows) ? (
                                            <div className="dash-table-wrap" style={{ overflowX: 'auto', width: '100%', border: '1px solid #e2e8f0', borderRadius: 8 }}>
                                                <table className="dash-table" style={{ minWidth: 'max-content', width: '100%', borderCollapse: 'collapse' }}>
                                                    <thead>
                                                        {exportPreview.csvRows[0] && (
                                                            <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                                                                {exportPreview.csvRows[0].map((col, idx) => (
                                                                    <th key={idx} style={{ padding: '10px 14px', fontSize: 12, fontWeight: 700, color: '#334155', textAlign: 'left', whiteSpace: 'nowrap' }}>
                                                                        {String(col ?? '').trim() === '#' ? '' : col}
                                                                    </th>
                                                                ))}
                                                            </tr>
                                                        )}
                                                    </thead>
                                                    <tbody>
                                                        {exportPreview.csvRows.slice(1).map((row, rIdx) => (
                                                            <tr key={rIdx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                                {row.map((cell, cIdx) => (
                                                                    <td key={cIdx} style={{ padding: '9px 14px', fontSize: 13, color: '#1e293b', whiteSpace: 'nowrap' }}>
                                                                        {String(cell ?? '').trim() === '#' ? '' : cell}
                                                                    </td>
                                                                ))}
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        ) : (
                                            <div style={{ textAlign: 'center', padding: '40px 20px', color: '#475569' }}>
                                                <p style={{ marginBottom: 14 }}>
                                                    Excel (.xlsx) files cannot be rendered directly in the browser. Click <strong>Download</strong> above to open it.
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    <button
                        type="button"
                        className="adm-btn-secondary"
                        onClick={() => window.print()}
                    >
                        <BsPrinter size={14} /> Print
                    </button>
                </div>
            </div>

            {feedbackMsg && (
                <div
                    style={{
                        padding: '10px 14px',
                        borderRadius: 10,
                        fontSize: 12.5,
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        background:
                            feedbackMsg.type === 'warning'
                                ? '#fffbeb'
                                : (feedbackMsg.type === 'info' ? '#f0f9ff' : '#ecfdf5'),
                        color:
                            feedbackMsg.type === 'warning'
                                ? '#92400e'
                                : (feedbackMsg.type === 'info' ? '#075985' : '#065f46'),
                        border: `1px solid ${feedbackMsg.type === 'warning'
                                ? '#fde68a'
                                : (feedbackMsg.type === 'info' ? '#bae6fd' : '#a7f3d0')
                            }`,
                    }}
                >
                    <BsCheckCircleFill size={14} />
                    <span>{feedbackMsg.text}</span>
                </div>
            )}

            {/* 6 KPI Cards */}
            <div className="rep-kpi-grid">
                {kpiCards.map((k, idx) => (
                    <div key={idx} className="rep-kpi-card">
                        <div className="rep-kpi-top">
                            <div className="rep-kpi-icon" style={{ background: k.bg, color: k.color }}>
                                {k.icon}
                            </div>
                        </div>
                        <p className="rep-kpi-label">{k.label}</p>
                        <p className="rep-kpi-value" title={k.value}>{k.value}</p>
                        <p className="rep-kpi-sub">{k.sub}</p>
                    </div>
                ))}
            </div>

            {/* Report Tabs */}
            <div className="ec-tabs">
                {REPORT_TABS.map((tab) => (
                    <button
                        key={tab}
                        type="button"
                        className={`ec-tab-btn ${activeTab === tab ? 'ec-tab-btn--active' : ''}`}
                        onClick={() => setActiveTab(tab)}
                    >
                        {tab}
                    </button>
                ))}
            </div>

            {/* ── TAB 1: Sales & Revenue Overview ──────────────────────────────────── */}
            {activeTab === 'Sales & Revenue' && (
                <>
                    <div className="rep-charts-main">
                        <div className="chart-card">
                            <div className="chart-card-header">
                                <div>
                                    <h2 className="chart-title">
                                        {period === 'This Year' ? `Monthly Revenue Trend (${dateWindow.year})` : 'Revenue Trend (POS vs Online)'}
                                    </h2>
                                    <p style={{ margin: '2px 0 0 0', fontSize: 12, color: '#6b7280' }}>
                                        Net Sales: <strong style={{ color: '#6366f1' }}>{fmtCurrency(salesMetrics.netSales)}</strong> · Orders: <strong>{salesMetrics.totalOrders}</strong>
                                    </p>
                                </div>
                                <div className="rep-chart-toggle">
                                    <button
                                        type="button"
                                        className={`rep-chart-toggle-btn ${chartStyle === 'area' ? 'rep-chart-toggle-btn--active' : ''}`}
                                        onClick={() => setChartStyle('area')}
                                    >
                                        Area
                                    </button>
                                    <button
                                        type="button"
                                        className={`rep-chart-toggle-btn ${chartStyle === 'bar' ? 'rep-chart-toggle-btn--active' : ''}`}
                                        onClick={() => setChartStyle('bar')}
                                    >
                                        Bar
                                    </button>
                                </div>
                            </div>

                            <ResponsiveContainer width="100%" height={275}>
                                {chartStyle === 'area' ? (
                                    <AreaChart data={trendSeries} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
                                        <defs>
                                            <linearGradient id="repPosGrad" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#10b981" stopOpacity={0.2} />
                                                <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                                            </linearGradient>
                                            <linearGradient id="repOnlineGrad" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#6366f1" stopOpacity={0.2} />
                                                <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                                        <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} tickFormatter={fmtAxisCurrency} />
                                        <Tooltip content={<CustomTooltip />} />
                                        <Legend verticalAlign="top" align="right" iconType="circle" />
                                        <Area type="monotone" dataKey="pos" name="POS Revenue" stroke="#10b981" strokeWidth={2} fill="url(#repPosGrad)" dot={{ r: 2.5 }} />
                                        <Area type="monotone" dataKey="online" name="Online Revenue" stroke="#6366f1" strokeWidth={2} fill="url(#repOnlineGrad)" dot={{ r: 2.5 }} />
                                    </AreaChart>
                                ) : (
                                    <BarChart data={trendSeries} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                                        <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} tickFormatter={fmtAxisCurrency} />
                                        <Tooltip content={<CustomTooltip />} />
                                        <Legend verticalAlign="top" align="right" iconType="circle" />
                                        <Bar dataKey="pos" name="POS Revenue" fill="#10b981" radius={[4, 4, 0, 0]} />
                                        <Bar dataKey="online" name="Online Revenue" fill="#6366f1" radius={[4, 4, 0, 0]} />
                                    </BarChart>
                                )}
                            </ResponsiveContainer>
                        </div>

                        {/* Sales by Channel & Financial Breakdown */}
                        <div className="chart-card">
                            <div className="chart-card-header">
                                <div>
                                    <h2 className="chart-title">Sales Channel & Financial Mix</h2>
                                    <p style={{ margin: '2px 0 0 0', fontSize: 12, color: '#6b7280' }}>
                                        POS vs Online split and net realization
                                    </p>
                                </div>
                            </div>

                            <div className="rep-donut-wrap">
                                <div className="rep-donut-chart">
                                    <ResponsiveContainer width="100%" height={220}>
                                        <PieChart>
                                            <Pie
                                                data={[
                                                    { name: 'POS', value: channelStats.posPct, color: '#10b981' },
                                                    { name: 'Online', value: channelStats.onlinePct, color: '#6366f1' },
                                                ]}
                                                cx="50%"
                                                cy="50%"
                                                innerRadius={54}
                                                outerRadius={80}
                                                paddingAngle={3}
                                                dataKey="value"
                                            >
                                                <Cell fill="#10b981" />
                                                <Cell fill="#6366f1" />
                                            </Pie>
                                            <Tooltip formatter={(v) => `${v}%`} />
                                        </PieChart>
                                    </ResponsiveContainer>
                                </div>

                                <div className="rep-donut-legend">
                                    {[
                                        { name: 'POS Store Sales', pct: channelStats.posPct, rev: channelStats.posRev, count: channelStats.posCount, color: '#10b981' },
                                        { name: 'Online Sales', pct: channelStats.onlinePct, rev: channelStats.onlineRev, count: channelStats.onlineCount, color: '#6366f1' },
                                    ].map((ch, idx) => (
                                        <div key={idx} style={{ padding: '8px 10px', borderRadius: 10, background: '#f8fafc', border: '1px solid #f1f5f9' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 700, color: '#374151' }}>
                                                    <span style={{ width: 9, height: 9, borderRadius: '50%', background: ch.color }} />
                                                    {ch.name}
                                                </span>
                                                <span style={{ fontSize: 12.5, fontWeight: 800, color: '#111827' }}>{ch.pct}%</span>
                                            </div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontSize: 11.5, color: '#64748b' }}>
                                                <span>{fmtCurrency(ch.rev)}</span>
                                                <span>{ch.count} orders</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="rep-summary-strip">
                                <div className="rep-summary-chip">
                                    <p className="rep-summary-chip-label">Discounts</p>
                                    <p className="rep-summary-chip-val">{fmtCurrency(salesMetrics.discountAmount)}</p>
                                </div>
                                <div className="rep-summary-chip">
                                    <p className="rep-summary-chip-label">Tax (GST)</p>
                                    <p className="rep-summary-chip-val">{fmtCurrency(salesMetrics.taxAmount)}</p>
                                </div>
                                <div className="rep-summary-chip">
                                    <p className="rep-summary-chip-label">Refunds</p>
                                    <p className="rep-summary-chip-val">{fmtCurrency(salesMetrics.refundAmount)}</p>
                                </div>
                                <div className="rep-summary-chip">
                                    <p className="rep-summary-chip-label">{salesMetrics.netProfit != null ? 'Net Profit' : 'Net Realized'}</p>
                                    <p className="rep-summary-chip-val" style={{ color: '#059669' }}>
                                        {fmtCurrency(salesMetrics.netProfit != null ? salesMetrics.netProfit : salesMetrics.netSales)}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Second Row: Top Products & Payment Collections */}
                    <div className="rep-charts-2col">
                        <div className="chart-card">
                            <div className="chart-card-header">
                                <div>
                                    <h2 className="chart-title">Top Selling Products</h2>
                                    <p style={{ margin: '2px 0 0 0', fontSize: 12, color: '#6b7280' }}>
                                        Ranked by generated revenue ({dateWindow.label})
                                    </p>
                                </div>
                                <button type="button" className="chart-view-all" onClick={() => setActiveTab('Product Sales')}>
                                    View Full Report
                                </button>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 11, marginTop: 8 }}>
                                {productReportRows.length === 0 ? (
                                    <div style={{ textAlign: 'center', padding: '28px 0', color: '#9ca3af', fontSize: 13 }}>
                                        No product sales recorded for this period
                                    </div>
                                ) : (
                                    productReportRows.slice(0, 5).map((p, idx) => {
                                        const maxRev = productReportRows[0]?.revenue || 1;
                                        return (
                                            <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                                <div
                                                    style={{
                                                        width: 26,
                                                        height: 26,
                                                        borderRadius: '50%',
                                                        background: '#eef2ff',
                                                        color: '#4f46e5',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        fontSize: 11,
                                                        fontWeight: 800,
                                                        flexShrink: 0,
                                                    }}
                                                >
                                                    {p.rank}
                                                </div>
                                                <div style={{ flex: 1, minWidth: 0 }}>
                                                    <p style={{ fontSize: 13, fontWeight: 600, color: '#111827', margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                        {p.name}
                                                    </p>
                                                    <p style={{ fontSize: 11, color: '#6b7280', margin: '2px 0 4px 0' }}>
                                                        {p.category} · {p.units} units sold
                                                    </p>
                                                    <div style={{ height: 5, background: '#f1f5f9', borderRadius: 10, overflow: 'hidden' }}>
                                                        <div
                                                            style={{
                                                                height: '100%',
                                                                width: `${Math.max(6, Math.round((p.revenue / maxRev) * 100))}%`,
                                                                background: 'linear-gradient(90deg, #6366f1, #818cf8)',
                                                                borderRadius: 10,
                                                            }}
                                                        />
                                                    </div>
                                                </div>
                                                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                                    <p style={{ fontSize: 13, fontWeight: 700, color: '#111827', margin: 0 }}>{fmtCurrency(p.revenue)}</p>
                                                    <p style={{ fontSize: 11, color: '#6366f1', fontWeight: 700, margin: '2px 0 0 0' }}>{p.sharePct}%</p>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>

                        <div className="chart-card">
                            <div className="chart-card-header">
                                <div>
                                    <h2 className="chart-title">Payment Method Collections</h2>
                                    <p style={{ margin: '2px 0 0 0', fontSize: 12, color: '#6b7280' }}>
                                        Aggregated tender split across transactions
                                    </p>
                                </div>
                            </div>
                            {paymentDistribution.length === 0 ? (
                                <div style={{ textAlign: 'center', padding: '48px 0', color: '#9ca3af', fontSize: 13 }}>
                                    No payment transactions recorded for this period
                                </div>
                            ) : (
                                <div className="rep-donut-wrap">
                                    <div className="rep-donut-chart">
                                        <ResponsiveContainer width="100%" height={220}>
                                            <PieChart>
                                                <Pie data={paymentDistribution} cx="50%" cy="50%" innerRadius={52} outerRadius={80} paddingAngle={3} dataKey="value">
                                                    {paymentDistribution.map((entry, idx) => (
                                                        <Cell key={idx} fill={entry.color} />
                                                    ))}
                                                </Pie>
                                                <Tooltip formatter={(val) => `${val}%`} />
                                            </PieChart>
                                        </ResponsiveContainer>
                                    </div>
                                    <div className="rep-donut-legend">
                                        {paymentDistribution.map((m, idx) => (
                                            <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                    <span style={{ width: 9, height: 9, borderRadius: '50%', background: m.color, flexShrink: 0 }} />
                                                    <span style={{ fontSize: 12.5, fontWeight: 600, color: '#374151' }}>{m.name}</span>
                                                </div>
                                                <div style={{ textAlign: 'right' }}>
                                                    <span style={{ fontSize: 12.5, fontWeight: 700, color: '#111827' }}>{fmtCurrency(m.amount)}</span>
                                                    <span style={{ fontSize: 11, color: '#6b7280', marginLeft: 6 }}>({m.value}%)</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </>
            )}

            {/* ── TAB 2: Monthly & Yearly Comparison ───────────────────────────────── */}
            {/* ── Product Analytics (GET /api/v1/analytics/products) ── */}
            {activeTab === 'Sales & Revenue' && (
                <div className="dash-card" style={{ padding: '20px 22px', marginBottom: 20 }}>
                    <div style={{ marginBottom: 14 }}>
                        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Product Analytics</h3>
                        <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>Top products by revenue (GET /api/v1/analytics/products?limit=10&amp;sort_by=revenue&amp;order=desc)</p>
                    </div>
                    <div className="dash-table-wrap">
                        <table className="dash-table">
                            <thead>
                                <tr>
                                    <th>product_id</th>
                                    <th>product_name</th>
                                    <th>sku</th>
                                    <th>category_name</th>
                                    <th>quantity_sold</th>
                                    <th>revenue</th>
                                    <th>cost_price</th>
                                    <th>cogs</th>
                                    <th>gross_profit</th>
                                    <th>margin_percentage</th>
                                </tr>
                            </thead>
                            <tbody>
                                {productAnalytics.length === 0 ? (
                                    <tr>
                                        <td colSpan={10} style={{ textAlign: 'center', color: '#9ca3af', padding: '24px' }}>
                                            No product analytics data available
                                        </td>
                                    </tr>
                                ) : (
                                    productAnalytics.map((item) => (
                                        <tr key={item.product_id}>
                                            <td className="dash-table-id">{item.product_id}</td>
                                            <td style={{ fontWeight: 600, color: '#111827' }}>{item.product_name}</td>
                                            <td>{item.sku}</td>
                                            <td>{item.category_name}</td>
                                            <td>{item.quantity_sold}</td>
                                            <td className="dash-table-amount">{item.revenue}</td>
                                            <td>{item.cost_price}</td>
                                            <td>{item.cogs}</td>
                                            <td>{item.gross_profit}</td>
                                            <td>{item.margin_percentage}</td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* ── Customer Analytics (GET /api/v1/analytics/customers) ── */}
            {activeTab === 'Sales & Revenue' && (
                <div className="dash-card" style={{ padding: '20px 22px', marginBottom: 20 }}>
                    <div style={{ marginBottom: 14 }}>
                        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Customer Analytics</h3>
                        <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>Live customer metrics</p>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
                        {[
                            { label: 'Store ID', value: customerAnalytics?.store_id ?? 'All Stores' },
                            { label: 'Total Customers', value: customerAnalytics ? Number(customerAnalytics.total_customers ?? 0).toLocaleString('en-IN') : '—' },
                            { label: 'Active Customers', value: customerAnalytics ? Number(customerAnalytics.active_customers ?? 0).toLocaleString('en-IN') : '—' },
                            { label: 'Repeat Customers', value: customerAnalytics ? Number(customerAnalytics.repeat_customers ?? 0).toLocaleString('en-IN') : '—' },
                            { label: 'One-Time Customers', value: customerAnalytics ? Number(customerAnalytics.one_time_customers ?? 0).toLocaleString('en-IN') : '—' },
                            { label: 'Zero-Order Customers', value: customerAnalytics ? Number(customerAnalytics.zero_order_customers ?? 0).toLocaleString('en-IN') : '—' },
                            { label: 'Repeat Rate (%)', value: customerAnalytics ? `${Number(customerAnalytics.repeat_rate_percentage ?? 0)}%` : '—' },
                            { label: 'Total Orders', value: customerAnalytics ? Number(customerAnalytics.total_orders ?? 0).toLocaleString('en-IN') : '—' },
                            { label: 'Total Revenue', value: customerAnalytics ? fmtCurrency(customerAnalytics.total_revenue ?? 0) : '—' },
                            { label: 'Average Order Value', value: customerAnalytics ? fmtCurrency(customerAnalytics.average_order_value ?? 0) : '—' },
                        ].map((item) => (
                            <div
                                key={item.label}
                                style={{
                                    background: '#f8fafc',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: 10,
                                    padding: '12px 14px',
                                }}
                            >
                                <div style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>
                                    {item.label}
                                </div>
                                <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                                    {item.value}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* ── Dead Stock Analytics (GET /api/v1/analytics/dead-stock) ── */}
            {activeTab === 'Sales & Revenue' && deadStockAnalytics && (
                <div className="dash-card" style={{ padding: '20px 22px', marginBottom: 20 }}>
                    <div style={{ marginBottom: 14 }}>
                        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Dead Stock Analytics</h3>
                        <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>Slow-moving / dead stock items</p>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 16 }}>
                        {[
                            { label: 'Store ID', value: deadStockAnalytics.store_id ?? 'All Stores' },
                            { label: 'Threshold Days', value: Number(deadStockAnalytics.threshold_days ?? 60) },
                            { label: 'Total Dead Stock Items', value: Number(deadStockAnalytics.total_dead_stock_items ?? 0).toLocaleString('en-IN') },
                            { label: 'Total Tied Capital', value: fmtCurrency(deadStockAnalytics.total_tied_capital ?? 0) },
                        ].map((item) => (
                            <div key={item.label} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 14px' }}>
                                <div style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>{item.label}</div>
                                <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a' }}>{item.value}</div>
                            </div>
                        ))}
                    </div>
                    <div className="rep-table-scroll">
                        <table className="dash-table ec-table">
                            <thead>
                                <tr>
                                    <th>Product ID</th>
                                    <th>Product Name</th>
                                    <th>SKU</th>
                                    <th>Category</th>
                                    <th>Current Stock</th>
                                    <th>Cost Price</th>
                                    <th>Stock Value</th>
                                    <th>Days Inactive</th>
                                    <th>Last Sold Date</th>
                                </tr>
                            </thead>
                            <tbody>
                                {Array.isArray(deadStockAnalytics.items) && deadStockAnalytics.items.length > 0 ? (
                                    deadStockAnalytics.items.map((it) => (
                                        <tr key={it.product_id}>
                                            <td className="dash-table-id">{it.product_id}</td>
                                            <td style={{ fontWeight: 600, color: '#111827' }}>{it.product_name}</td>
                                            <td>{it.sku}</td>
                                            <td style={{ color: '#6b7280' }}>{it.category_name}</td>
                                            <td>{Number(it.current_stock ?? 0).toLocaleString('en-IN')}</td>
                                            <td>{fmtCurrency(it.cost_price ?? 0)}</td>
                                            <td className="dash-table-amount">{fmtCurrency(it.stock_value ?? 0)}</td>
                                            <td>{Number(it.days_inactive ?? 0)}</td>
                                            <td>{it.last_sold_date ? new Date(it.last_sold_date).toLocaleDateString('en-IN') : '—'}</td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan="9" style={{ textAlign: 'center', padding: '20px', color: '#9ca3af' }}>
                                            No dead stock items found
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* ── Sales Trends Analytics (GET /api/v1/analytics/sales-trends) ── */}
            {activeTab === 'Sales & Revenue' && salesTrendsAnalytics && (
                <div className="dash-card" style={{ padding: '20px 22px', marginBottom: 20 }}>
                    <div style={{ marginBottom: 14 }}>
                        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Sales Trends Analytics</h3>
                        <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>Daily sales trends for this month</p>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 16 }}>
                        {[
                            { label: 'Store ID', value: salesTrendsAnalytics.store_id ?? 'All Stores' },
                            { label: 'Interval', value: salesTrendsAnalytics.interval ?? 'daily' },
                            { label: 'Total Revenue', value: fmtCurrency(salesTrendsAnalytics.total_revenue ?? 0) },
                            { label: 'Total Orders', value: Number(salesTrendsAnalytics.total_orders ?? 0).toLocaleString('en-IN') },
                            { label: 'Overall AOV', value: fmtCurrency(salesTrendsAnalytics.overall_aov ?? 0) },
                        ].map((item) => (
                            <div key={item.label} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 14px' }}>
                                <div style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>{item.label}</div>
                                <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a' }}>{item.value}</div>
                            </div>
                        ))}
                    </div>
                    <div className="rep-table-scroll">
                        <table className="dash-table ec-table">
                            <thead>
                                <tr>
                                    <th>Period Label</th>
                                    <th>Order Count</th>
                                    <th>Total Revenue</th>
                                    <th>Total COGS</th>
                                    <th>Gross Profit</th>
                                    <th>Average Order Value</th>
                                </tr>
                            </thead>
                            <tbody>
                                {Array.isArray(salesTrendsAnalytics.trends) && salesTrendsAnalytics.trends.length > 0 ? (
                                    salesTrendsAnalytics.trends.map((tr) => (
                                        <tr key={tr.period_label}>
                                            <td className="dash-table-id">{tr.period_label}</td>
                                            <td>{Number(tr.order_count ?? 0).toLocaleString('en-IN')}</td>
                                            <td className="dash-table-amount">{fmtCurrency(tr.total_revenue ?? 0)}</td>
                                            <td>{fmtCurrency(tr.total_cogs ?? 0)}</td>
                                            <td>{fmtCurrency(tr.gross_profit ?? 0)}</td>
                                            <td>{fmtCurrency(tr.average_order_value ?? 0)}</td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan="6" style={{ textAlign: 'center', padding: '20px', color: '#9ca3af' }}>
                                            No sales trends found
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* ── Customer Segments Analytics (GET /api/v1/analytics/customer-segments) ── */}
            {activeTab === 'Sales & Revenue' && customerSegmentsAnalytics && (
                <div className="dash-card" style={{ padding: '20px 22px', marginBottom: 20 }}>
                    <div style={{ marginBottom: 14 }}>
                        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Customer Segments</h3>
                        <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>Customer segmentation breakdown</p>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 16 }}>
                        {[
                            { label: 'Store ID', value: customerSegmentsAnalytics.store_id ?? 'All Stores' },
                            { label: 'Total Customers', value: Number(customerSegmentsAnalytics.total_customers ?? 0).toLocaleString('en-IN') },
                        ].map((item) => (
                            <div key={item.label} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 14px' }}>
                                <div style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>{item.label}</div>
                                <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a' }}>{item.value}</div>
                            </div>
                        ))}
                    </div>
                    <div className="rep-table-scroll">
                        <table className="dash-table ec-table">
                            <thead>
                                <tr>
                                    <th>Segment</th>
                                    <th>Customer Count</th>
                                    <th>Percentage of Total</th>
                                    <th>Total Revenue</th>
                                    <th>Average Spend</th>
                                </tr>
                            </thead>
                            <tbody>
                                {Array.isArray(customerSegmentsAnalytics.segments) && customerSegmentsAnalytics.segments.length > 0 ? (
                                    customerSegmentsAnalytics.segments.map((seg) => (
                                        <tr key={seg.segment}>
                                            <td style={{ fontWeight: 600, color: '#111827' }}>{seg.segment}</td>
                                            <td>{Number(seg.customer_count ?? 0).toLocaleString('en-IN')}</td>
                                            <td>{Number(seg.percentage_of_total ?? 0)}%</td>
                                            <td className="dash-table-amount">{fmtCurrency(seg.total_revenue ?? 0)}</td>
                                            <td>{fmtCurrency(seg.average_spend ?? 0)}</td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan="5" style={{ textAlign: 'center', padding: '20px', color: '#9ca3af' }}>
                                            No customer segments found
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* ── Sales Forecast Analytics (GET /api/v1/analytics/forecast) ── */}
            {activeTab === 'Sales & Revenue' && forecastAnalytics && (
                <div className="dash-card" style={{ padding: '20px 22px', marginBottom: 20 }}>
                    <div style={{ marginBottom: 14 }}>
                        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Sales Forecast</h3>
                        <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>Predicted revenue and orders</p>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 16 }}>
                        {[
                            { label: 'Store ID', value: forecastAnalytics.store_id ?? 'All Stores' },
                            { label: 'Days Ahead', value: Number(forecastAnalytics.days_ahead ?? 7) },
                            { label: 'Historical Days Analyzed', value: Number(forecastAnalytics.historical_days_analyzed ?? 0) },
                            { label: 'Daily Average Revenue', value: fmtCurrency(forecastAnalytics.daily_average_revenue ?? 0) },
                            { label: 'Daily Average Orders', value: Number(forecastAnalytics.daily_average_orders ?? 0) },
                            { label: 'Growth Rate (%)', value: `${Number(forecastAnalytics.growth_rate_percentage ?? 0)}%` },
                            { label: 'Total Forecasted Revenue', value: fmtCurrency(forecastAnalytics.total_forecasted_revenue ?? 0) },
                            { label: 'Total Forecasted Orders', value: Number(forecastAnalytics.total_forecasted_orders ?? 0).toLocaleString('en-IN') },
                        ].map((item) => (
                            <div key={item.label} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 14px' }}>
                                <div style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>{item.label}</div>
                                <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a' }}>{item.value}</div>
                            </div>
                        ))}
                    </div>
                    <div className="rep-table-scroll">
                        <table className="dash-table ec-table">
                            <thead>
                                <tr>
                                    <th>Date</th>
                                    <th>Predicted Revenue</th>
                                    <th>Predicted Orders</th>
                                    <th>Confidence Score</th>
                                </tr>
                            </thead>
                            <tbody>
                                {Array.isArray(forecastAnalytics.forecast) && forecastAnalytics.forecast.length > 0 ? (
                                    forecastAnalytics.forecast.map((fc) => (
                                        <tr key={fc.date}>
                                            <td className="dash-table-id">{fc.date}</td>
                                            <td className="dash-table-amount">{fmtCurrency(fc.predicted_revenue ?? 0)}</td>
                                            <td>{Number(fc.predicted_orders ?? 0).toLocaleString('en-IN')}</td>
                                            <td>{Number(fc.confidence_score ?? 0)}</td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan="4" style={{ textAlign: 'center', padding: '20px', color: '#9ca3af' }}>
                                            No forecast data found
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* ── Profit & Loss Report (GET /api/v1/reports/profit-loss) ── */}
            {activeTab === 'Sales & Revenue' && profitLossApi && (
                <div className="dash-card" style={{ padding: '20px 22px', marginBottom: 20 }}>
                    <div style={{ marginBottom: 14 }}>
                        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Profit &amp; Loss Report</h3>
                        <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
                            {profitLossApi.start_date} to {profitLossApi.end_date}
                        </p>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                        {[
                            { label: 'Start Date', value: profitLossApi.start_date || '—' },
                            { label: 'End Date', value: profitLossApi.end_date || '—' },
                            { label: 'Store ID', value: profitLossApi.store_id ?? 'All Stores' },
                            { label: 'Gross Sales', value: fmtCurrency(profitLossApi.gross_sales ?? 0) },
                            { label: 'Discounts', value: fmtCurrency(profitLossApi.discounts ?? 0) },
                            { label: 'Tax Amount', value: fmtCurrency(profitLossApi.tax_amount ?? 0) },
                            { label: 'Invoiced Revenue', value: fmtCurrency(profitLossApi.invoiced_revenue ?? 0) },
                            { label: 'Net Revenue (Tax Excl.)', value: fmtCurrency(profitLossApi.net_revenue_tax_exclusive ?? 0) },
                            { label: 'Refund Amount', value: fmtCurrency(profitLossApi.refund_amount ?? 0) },
                            { label: 'COGS', value: fmtCurrency(profitLossApi.cogs ?? 0) },
                            { label: 'Operating Expenses', value: fmtCurrency(profitLossApi.operating_expenses ?? 0) },
                            { label: 'Gross Profit', value: fmtCurrency(profitLossApi.gross_profit ?? 0) },
                            { label: 'Net Profit', value: fmtCurrency(profitLossApi.net_profit ?? 0) },
                        ].map((item) => (
                            <div key={item.label} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 14px' }}>
                                <div style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>{item.label}</div>
                                <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>{item.value}</div>
                            </div>
                        ))}
                    </div>
                    {profitLossApi.cogs_data_limitation && (
                        <div style={{ marginTop: 12, fontSize: 12, color: '#64748b' }}>
                            <strong>COGS Data Limitation:</strong> {profitLossApi.cogs_data_limitation}
                        </div>
                    )}
                </div>
            )}

            {/* ── Sales Report (GET /api/v1/reports/sales) ── */}
            {activeTab === 'Sales & Revenue' && salesReport && (
                <div className="dash-card" style={{ padding: '20px 22px', marginBottom: 20 }}>
                    <div style={{ marginBottom: 14 }}>
                        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Sales Report</h3>
                        <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
                            GET /api/v1/reports/sales (store_id: {salesReport.store_id ?? '—'})
                        </p>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 16 }}>
                        {[
                            { label: 'year', value: salesReport.year ?? '—' },
                            { label: 'month', value: salesReport.month ?? '—' },
                            { label: 'order_count', value: salesReport.order_count ?? 0 },
                            { label: 'gross_sales', value: salesReport.gross_sales ?? '0.00' },
                            { label: 'discount_amount', value: salesReport.discount_amount ?? '0.00' },
                            { label: 'tax_amount', value: salesReport.tax_amount ?? '0.00' },
                            { label: 'total_sales', value: salesReport.total_sales ?? '0.00' },
                            { label: 'refund_amount', value: salesReport.refund_amount ?? '0.00' },
                            { label: 'net_sales', value: salesReport.net_sales ?? '0.00' },
                            { label: 'growth_rate_pct', value: salesReport.growth_rate_pct ?? 'null' },
                            { label: 'store_id', value: salesReport.store_id ?? '—' },
                        ].map((item) => (
                            <div key={item.label} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 14px' }}>
                                <div style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>{item.label}</div>
                                <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a' }}>{item.value}</div>
                            </div>
                        ))}
                    </div>
                    <div className="dash-table-wrap">
                        <table className="dash-table">
                            <thead>
                                <tr>
                                    <th>product_id</th>
                                    <th>product_name</th>
                                    <th>quantity_sold</th>
                                    <th>revenue</th>
                                </tr>
                            </thead>
                            <tbody>
                                {!Array.isArray(salesReport.top_products) || salesReport.top_products.length === 0 ? (
                                    <tr>
                                        <td colSpan={4} style={{ textAlign: 'center', color: '#9ca3af', padding: '20px' }}>
                                            No top_products data
                                        </td>
                                    </tr>
                                ) : (
                                    salesReport.top_products.map((tp) => (
                                        <tr key={tp.product_id}>
                                            <td className="dash-table-id">{tp.product_id}</td>
                                            <td style={{ fontWeight: 600, color: '#111827' }}>{tp.product_name}</td>
                                            <td>{tp.quantity_sold}</td>
                                            <td className="dash-table-amount">{tp.revenue}</td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {activeTab === 'Monthly & Yearly' && (
                <>
                    <div className="rep-charts-2col">
                        <div className="chart-card">
                            <div className="chart-card-header">
                                <h2 className="chart-title">Gross Sales vs Net Sales ({dateWindow.year})</h2>
                            </div>
                            <ResponsiveContainer width="100%" height={260}>
                                <BarChart data={monthlyLedgerRows} margin={{ top: 15, right: 12, bottom: 5, left: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                                    <XAxis dataKey="shortMonth" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                                    <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} tickFormatter={fmtAxisCurrency} />
                                    <Tooltip content={<CustomTooltip />} />
                                    <Legend verticalAlign="top" align="right" iconType="circle" />
                                    <Bar dataKey="grossSales" name="Gross Sales" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                                    <Bar dataKey="netSales" name="Net Sales" fill="#6366f1" radius={[4, 4, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>

                        <div className="chart-card">
                            <div className="chart-card-header">
                                <h2 className="chart-title">Monthly Order Volume ({dateWindow.year})</h2>
                            </div>
                            <ResponsiveContainer width="100%" height={260}>
                                <LineChart data={monthlyLedgerRows} margin={{ top: 15, right: 12, bottom: 5, left: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                                    <XAxis dataKey="shortMonth" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                                    <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} allowDecimals={false} />
                                    <Tooltip content={<CustomTooltip />} />
                                    <Line type="monotone" dataKey="orders" name="Orders" stroke="#10b981" strokeWidth={2.5} dot={{ r: 3.5, fill: '#10b981' }} />
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    <div className="chart-card">
                        <div className="chart-card-header">
                            <div>
                                <h2 className="chart-title">Month-by-Month Sales Ledger ({dateWindow.year})</h2>
                                <p style={{ margin: '2px 0 0 0', fontSize: 12, color: '#6b7280' }}>
                                    Annual breakdown across all 12 calendar months
                                </p>
                            </div>
                            <button type="button" className="adm-btn-secondary" onClick={exportTableCsv}>
                                <BsDownload size={13} /> Export CSV
                            </button>
                        </div>
                        <div className="rep-table-scroll">
                            <table className="dash-table ec-table">
                                <thead>
                                    <tr>
                                        <th>Month</th>
                                        <th>Orders</th>
                                        <th>Gross Sales</th>
                                        <th>Total Sales</th>
                                        <th>Net Sales</th>
                                        <th>Annual Share</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {monthlyLedgerRows.map((row, idx) => (
                                        <tr key={idx}>
                                            <td style={{ fontWeight: 700, color: '#111827' }}>{row.month}</td>
                                            <td>{row.orders.toLocaleString('en-IN')}</td>
                                            <td>{fmtCurrency(row.grossSales)}</td>
                                            <td>{fmtCurrency(row.totalSales)}</td>
                                            <td className="dash-table-amount">{fmtCurrency(row.netSales)}</td>
                                            <td>
                                                <span className="rep-status-pill" style={{ background: '#eef2ff', color: '#4f46e5' }}>
                                                    {row.sharePct}%
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </>
            )}

            {/* ── TAB 3: Product Sales Report ──────────────────────────────────────── */}
            {activeTab === 'Product Sales' && (
                <>
                    <div className="rep-charts-2col">
                        <div className="chart-card">
                            <div className="chart-card-header">
                                <h2 className="chart-title">Category Revenue Share</h2>
                            </div>
                            {categoryMix.length === 0 ? (
                                <div style={{ textAlign: 'center', padding: '48px 0', color: '#9ca3af', fontSize: 13 }}>
                                    No category breakdown available
                                </div>
                            ) : (
                                <div className="rep-donut-wrap">
                                    <div className="rep-donut-chart">
                                        <ResponsiveContainer width="100%" height={220}>
                                            <PieChart>
                                                <Pie data={categoryMix} cx="50%" cy="50%" innerRadius={52} outerRadius={80} paddingAngle={3} dataKey="value">
                                                    {categoryMix.map((c, idx) => (
                                                        <Cell key={idx} fill={c.color} />
                                                    ))}
                                                </Pie>
                                                <Tooltip formatter={(val) => `${val}%`} />
                                            </PieChart>
                                        </ResponsiveContainer>
                                    </div>
                                    <div className="rep-donut-legend">
                                        {categoryMix.map((c, idx) => (
                                            <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 600, color: '#374151' }}>
                                                    <span style={{ width: 9, height: 9, borderRadius: '50%', background: c.color }} />
                                                    {c.name}
                                                </span>
                                                <span style={{ fontSize: 12.5, fontWeight: 700, color: '#111827' }}>{c.value}%</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="chart-card">
                            <div className="chart-card-header">
                                <h2 className="chart-title">Top Products Revenue Comparison</h2>
                            </div>
                            <ResponsiveContainer width="100%" height={235}>
                                <BarChart data={productReportRows.slice(0, 6)} margin={{ top: 10, right: 12, bottom: 5, left: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                                    <XAxis
                                        dataKey="name"
                                        tick={{ fontSize: 10.5, fill: '#94a3b8' }}
                                        axisLine={false}
                                        tickLine={false}
                                        tickFormatter={(v) => (String(v).length > 12 ? `${String(v).slice(0, 12)}…` : v)}
                                    />
                                    <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} tickFormatter={fmtAxisCurrency} />
                                    <Tooltip content={<CustomTooltip />} />
                                    <Bar dataKey="revenue" name="Revenue" fill="#6366f1" radius={[5, 5, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    <div className="chart-card">
                        <div className="rep-table-toolbar">
                            <div>
                                <h2 className="chart-title" style={{ margin: 0 }}>Top Selling Products Leaderboard</h2>
                                <p style={{ margin: '2px 0 0 0', fontSize: 12, color: '#6b7280' }}>
                                    {filteredProducts.length} products ranked by revenue
                                </p>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                                <div className="rep-search-box">
                                    <BsSearch size={13} color="#94a3b8" />
                                    <input
                                        type="text"
                                        placeholder="Search product or category..."
                                        value={prodSearch}
                                        onChange={(e) => {
                                            setProdSearch(e.target.value);
                                            setProdPage(1);
                                        }}
                                    />
                                </div>
                                <button type="button" className="adm-btn-secondary" onClick={exportTableCsv}>
                                    <BsDownload size={13} /> Export CSV
                                </button>
                            </div>
                        </div>

                        <div className="rep-table-scroll">
                            <table className="dash-table ec-table">
                                <thead>
                                    <tr>
                                        <th>Rank</th>
                                        <th>Product Name</th>
                                        <th>Category</th>
                                        <th>Units Sold</th>
                                        <th>Avg. Price</th>
                                        <th>Revenue</th>
                                        <th>Revenue Share</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {paginatedProducts.length === 0 ? (
                                        <tr>
                                            <td colSpan="7" style={{ textAlign: 'center', padding: '28px 16px', color: '#9ca3af' }}>
                                                No product sales match your filter
                                            </td>
                                        </tr>
                                    ) : (
                                        paginatedProducts.map((p) => (
                                            <tr key={`${p.rank}-${p.name}`}>
                                                <td className="dash-table-id">#{p.rank}</td>
                                                <td style={{ fontWeight: 600, color: '#111827' }}>{p.name}</td>
                                                <td style={{ color: '#6b7280' }}>{p.category}</td>
                                                <td>{p.units.toLocaleString('en-IN')}</td>
                                                <td>{fmtCurrency(p.avgPrice)}</td>
                                                <td className="dash-table-amount">{fmtCurrency(p.revenue)}</td>
                                                <td>
                                                    <span className="rep-status-pill" style={{ background: '#ecfdf5', color: '#059669' }}>
                                                        {p.sharePct}%
                                                    </span>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {filteredProducts.length > 0 && (
                            <div className="rep-pagination">
                                <span>
                                    Showing {(safeProdPage - 1) * PROD_PAGE_SIZE + 1} to{' '}
                                    {Math.min(safeProdPage * PROD_PAGE_SIZE, filteredProducts.length)} of{' '}
                                    {filteredProducts.length} records
                                </span>
                                <div className="rep-page-btns">
                                    <button
                                        type="button"
                                        className="rep-page-btn"
                                        disabled={safeProdPage <= 1}
                                        onClick={() => setProdPage((p) => Math.max(1, p - 1))}
                                    >
                                        <BsChevronLeft size={11} />
                                    </button>
                                    <span style={{ fontWeight: 700, padding: '0 6px' }}>
                                        Page {safeProdPage} / {prodTotalPages}
                                    </span>
                                    <button
                                        type="button"
                                        className="rep-page-btn"
                                        disabled={safeProdPage >= prodTotalPages}
                                        onClick={() => setProdPage((p) => Math.min(prodTotalPages, p + 1))}
                                    >
                                        <BsChevronRight size={11} />
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </>
            )}

            {/* ── TAB 4: Sales Transactions Ledger ─────────────────────────────────── */}
            {activeTab === 'Transactions Ledger' && (
                <div className="chart-card">
                    <div className="rep-table-toolbar">
                        <div>
                            <h2 className="chart-title" style={{ margin: 0 }}>Sales & Invoice Transactions</h2>
                            <p style={{ margin: '2px 0 0 0', fontSize: 12, color: '#6b7280' }}>
                                Complete ledger for {dateWindow.label} · {filteredTransactions.length} records
                            </p>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <div className="rep-search-box">
                                <BsSearch size={13} color="#94a3b8" />
                                <input
                                    type="text"
                                    placeholder="Search invoice, customer, payment..."
                                    value={txSearch}
                                    onChange={(e) => {
                                        setTxSearch(e.target.value);
                                        setTxPage(1);
                                    }}
                                />
                            </div>
                            <select
                                className="rep-select"
                                aria-label="Channel filter"
                                value={txChannelFilter}
                                onChange={(e) => {
                                    setTxChannelFilter(e.target.value);
                                    setTxPage(1);
                                }}
                            >
                                <option value="All">All Channels</option>
                                <option value="POS">POS</option>
                                <option value="Online">Online</option>
                            </select>
                            <select
                                className="rep-select"
                                aria-label="Status filter"
                                value={txStatusFilter}
                                onChange={(e) => {
                                    setTxStatusFilter(e.target.value);
                                    setTxPage(1);
                                }}
                            >
                                <option value="All">All Statuses</option>
                                <option value="Completed">Completed / Paid</option>
                                <option value="Returned / Cancelled">Returned / Cancelled</option>
                            </select>
                            <button type="button" className="adm-btn-secondary" onClick={exportTableCsv}>
                                <BsDownload size={13} /> Export CSV
                            </button>
                        </div>
                    </div>

                    <div className="rep-table-scroll">
                        <table className="dash-table ec-table">
                            <thead>
                                <tr>
                                    <th>Reference ID</th>
                                    <th>Date</th>
                                    <th>Customer</th>
                                    <th>Channel</th>
                                    <th>Payment</th>
                                    <th>Tax</th>
                                    <th>Net Total</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paginatedTransactions.length === 0 ? (
                                    <tr>
                                        <td colSpan="8" style={{ textAlign: 'center', padding: '32px 16px', color: '#9ca3af' }}>
                                            No transactions found for the selected filters
                                        </td>
                                    </tr>
                                ) : (
                                    paginatedTransactions.map((t, idx) => (
                                        <tr key={`${t.id}-${idx}`}>
                                            <td className="dash-table-id">{t.id}</td>
                                            <td style={{ color: '#6b7280', whiteSpace: 'nowrap' }}>{t.dateFormatted}</td>
                                            <td style={{ fontWeight: 600, color: '#111827' }}>{t.customer}</td>
                                            <td>
                                                <span
                                                    className="rep-status-pill"
                                                    style={{
                                                        background: t.channel === 'Online' ? '#eef2ff' : '#ecfdf5',
                                                        color: t.channel === 'Online' ? '#4f46e5' : '#059669',
                                                    }}
                                                >
                                                    {t.channel}
                                                </span>
                                            </td>
                                            <td><span className="adm-mode-tag">{t.paymentMode}</span></td>
                                            <td style={{ color: '#6b7280' }}>{fmtCurrency(t.tax)}</td>
                                            <td className="dash-table-amount">{fmtCurrency(t.total)}</td>
                                            <td>
                                                <span
                                                    className="rep-status-pill"
                                                    style={{
                                                        background: t.negative ? '#fef2f2' : '#ecfdf5',
                                                        color: t.negative ? '#dc2626' : '#059669',
                                                    }}
                                                >
                                                    {t.status}
                                                </span>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    {filteredTransactions.length > 0 && (
                        <Pagination
                            page={safeTxPage}
                            totalPages={txTotalPages}
                            totalItems={filteredTransactions.length}
                            pageSize={txPageSize}
                            onPageChange={setTxPage}
                            onPageSizeChange={(newSize) => {
                                setTxPageSize(newSize);
                                setTxPage(1);
                            }}
                        />
                    )}
                </div>
            )}
        </div>
    );
};

export default Reports;
