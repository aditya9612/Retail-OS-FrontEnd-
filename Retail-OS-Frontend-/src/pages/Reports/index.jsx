import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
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
<<<<<<< HEAD
    BsDownload, BsBarChartFill, BsCalendar, BsArrowUpRight,
    BsArrowDownRight, BsFilter, BsPrinter, BsExclamationCircle,
=======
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
>>>>>>> priya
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
<<<<<<< HEAD
                <p key={i} style={{ color: p.color, margin: '2px 0' }}>
                    {p.name}: {typeof p.value === 'number' ? fmt(p.value) : p.value}
=======
                <p key={i} style={{ color: p.color || '#374151', margin: '2px 0', fontWeight: 600 }}>
                    {p.name}:{' '}
                    {String(p.name || '').toLowerCase().includes('order') || String(p.name || '').toLowerCase().includes('unit')
                        ? Number(p.value || 0).toLocaleString('en-IN')
                        : fmtCurrency(p.value)}
>>>>>>> priya
                </p>
            ))}
        </div>
    );
};

/* ── Main Reports Dashboard Component ────────────────────────────────────────── */

const isCancelledOrReturned = (status) => {
    const s = String(status || '').trim().toLowerCase();
    return s === 'cancelled' || s === 'returned' || s === 'void' || s === 'rejected';
};

const getInvoiceAmount = (inv) => {
    if (!inv) return 0;
    const val = inv.total_amount ?? inv.grand_total ?? inv.total ?? inv.amount ?? inv.final_amount ?? inv.net_amount ?? inv.subtotal ?? 0;
    const num = Number(val);
    return isNaN(num) ? 0 : num;
};

const getInvoiceDate = (inv) => {
    if (!inv) return null;
    const raw = inv.invoice_date || inv.created_at || inv.date || inv.createdAt || inv.order_date || inv.timestamp || inv.issue_date;
    if (!raw) return null;
    const d = new Date(raw);
    return isNaN(d.getTime()) ? null : d;
};

const filterInvoicesByPeriod = (invList, selectedPeriod) => {
    if (!selectedPeriod) return invList;
    const now = new Date();
    return invList.filter(inv => {
        const d = getInvoiceDate(inv);
        if (!d) return true;

        if (selectedPeriod === 'Today') {
            return (
                d.getDate() === now.getDate() &&
                d.getMonth() === now.getMonth() &&
                d.getFullYear() === now.getFullYear()
            );
        }
        if (selectedPeriod === 'This Week') {
            const dayOfWeek = (now.getDay() + 6) % 7; // Monday = 0
            const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek);
            startOfWeek.setHours(0, 0, 0, 0);
            return d >= startOfWeek;
        }
        if (selectedPeriod === 'This Month') {
            return (
                d.getMonth() === now.getMonth() &&
                d.getFullYear() === now.getFullYear()
            );
        }
        if (selectedPeriod === 'Last Month') {
            const lastMonth = now.getMonth() === 0 ? 11 : now.getMonth() - 1;
            const lastYear = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
            return (
                d.getMonth() === lastMonth &&
                d.getFullYear() === lastYear
            );
        }
        if (selectedPeriod === 'This Year') {
            return d.getFullYear() === now.getFullYear();
        }
        return true;
    });
};

const Reports = () => {
    const now = useMemo(() => new Date(), []);
    const defaultStart = useMemo(() => toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1)), [now]);
    const defaultEnd = useMemo(() => toIsoDate(now), [now]);

    const [period, setPeriod] = useState('This Month');
<<<<<<< HEAD
    const [activeReport, setActiveReport] = useState('Sales Overview');
    const [loading, setLoading] = useState(true);
    const [fetchError, setFetchError] = useState(null);
=======
    const [customStart, setCustomStart] = useState(defaultStart);
    const [customEnd, setCustomEnd] = useState(defaultEnd);
    const [selectedStoreId, setSelectedStoreId] = useState('');
    const [activeTab, setActiveTab] = useState('Sales & Revenue');
    const [chartStyle, setChartStyle] = useState('area');
>>>>>>> priya

    const [stores, setStores] = useState([]);
    const [invoices, setInvoices] = useState([]);
    const [orders, setOrders] = useState([]);
    const [catalogProducts, setCatalogProducts] = useState([]);

<<<<<<< HEAD
    // Fetch live invoices & products
    React.useEffect(() => {
        let isMounted = true;
        const loadReportData = async () => {
            setLoading(true);
            setFetchError(null);
            try {
                // 1. Fetch Invoices & Products with fallback
                const [invRes, prodRes] = await Promise.allSettled([
                    getInvoices(),
                    productService.getAll(),
                ]);

                let apiInvoices = [];
                if (invRes.status === 'fulfilled' && invRes.value) {
                    const data = invRes.value;
                    apiInvoices = Array.isArray(data) ? data : (data?.data || data?.items || data?.invoices || []);
                }

                // If getInvoices returned empty (e.g. store_id constraint), try direct /invoices without store constraint
                if (!apiInvoices.length) {
                    try {
                        const directRes = await apiClient.get('/invoices', { params: { page: 1, page_size: 500 } });
                        const raw = directRes.data?.data ?? directRes.data?.items ?? directRes.data?.invoices ?? directRes.data;
                        if (Array.isArray(raw) && raw.length > 0) {
                            apiInvoices = raw;
                        }
                    } catch (_) {
                        try {
                            const rawRes = await apiClient.get('/invoices');
                            const raw = rawRes.data?.data ?? rawRes.data?.items ?? rawRes.data?.invoices ?? rawRes.data;
                            if (Array.isArray(raw) && raw.length > 0) {
                                apiInvoices = raw;
                            }
                        } catch (err) {
                            if (invRes.status === 'rejected') {
                                console.warn('[Reports] Failed to fetch invoices:', err.message);
                            }
                        }
                    }
                }

                // Also fetch online orders from /orders to ensure ecommerce channel data is captured
                try {
                    const ordRes = await apiClient.get('/orders', { params: { page: 1, page_size: 500 } });
                    const ordData = ordRes.data?.data ?? ordRes.data?.items ?? ordRes.data?.orders ?? ordRes.data;
                    if (Array.isArray(ordData) && ordData.length > 0) {
                        ordData.forEach(o => {
                            const exists = apiInvoices.some(inv =>
                                String(inv.order_id || inv.id || '') === String(o.id || o.order_id || '') ||
                                String(inv.invoice_number || '') === String(o.order_number || '')
                            );
                            if (!exists) {
                                apiInvoices.push({
                                    id: `ORD-${o.id || o.order_number || Math.random()}`,
                                    order_id: o.id || o.order_id,
                                    order_number: o.order_number,
                                    channel: 'online',
                                    amount: Number(o.total_amount ?? o.grand_total ?? o.total ?? o.order_total ?? 0),
                                    total_amount: Number(o.total_amount ?? o.grand_total ?? o.total ?? o.order_total ?? 0),
                                    created_at: o.created_at || o.order_date || o.date,
                                    invoice_date: o.created_at || o.order_date || o.date,
                                    status: o.status || 'completed',
                                    mode: o.payment_method || o.payment_mode || 'online',
                                });
                            }
                        });
                    }
                } catch (_) {}

                // Merge with POS checkout invoices
                let localInvoices = [];
                try {
                    const stored = localStorage.getItem('gst_invoices');
                    if (stored) {
                        const parsed = JSON.parse(stored);
                        if (Array.isArray(parsed)) localInvoices = parsed;
                    }
                } catch (_) {}
=======
    const [salesReport, setSalesReport] = useState(null);
    const [yearlySalesReport, setYearlySalesReport] = useState(null);
    const [topProductsApi, setTopProductsApi] = useState([]);
    const [paymentSummaryApi, setPaymentSummaryApi] = useState(null);
    const [profitLossApi, setProfitLossApi] = useState(null);

    const [loading, setLoading] = useState(true);
    const [apiSynced, setApiSynced] = useState(false);
    const [exportMenuOpen, setExportMenuOpen] = useState(false);
    const [exportingFormat, setExportingFormat] = useState(null);
    const [feedbackMsg, setFeedbackMsg] = useState(null);

    // Table filters & pagination
    const [txSearch, setTxSearch] = useState('');
    const [txChannelFilter, setTxChannelFilter] = useState('All');
    const [txStatusFilter, setTxStatusFilter] = useState('All');
    const [txPage, setTxPage] = useState(1);
>>>>>>> priya

    const [prodSearch, setProdSearch] = useState('');
    const [prodPage, setProdPage] = useState(1);

<<<<<<< HEAD
                let prodList = [];
                if (prodRes.status === 'fulfilled' && prodRes.value) {
                    const data = prodRes.value;
                    prodList = Array.isArray(data) ? data : (data?.data || data?.items || []);
                }

                if (isMounted) {
                    setInvoices(allInvoices);
                    setProducts(prodList);
                }
            } catch (err) {
                console.warn('[Reports] Failed to load data:', err);
                if (isMounted) setFetchError(err.message || 'Failed to load report data');
            } finally {
                if (isMounted) setLoading(false);
=======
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
>>>>>>> priya
            }
        };
        document.addEventListener('mousedown', onDocClick);
        return () => document.removeEventListener('mousedown', onDocClick);
    }, []);

<<<<<<< HEAD
    // Active invoices (excluding cancelled and returned)
    const activeInvoices = React.useMemo(() => {
        return invoices.filter(inv => !isCancelledOrReturned(inv.status));
    }, [invoices]);

    // Financial KPIs
    const totalRevenue = React.useMemo(() => {
        return Math.round(activeInvoices.reduce((sum, inv) => sum + getInvoiceAmount(inv), 0) * 100) / 100;
    }, [activeInvoices]);

    const totalOrders = activeInvoices.length;
    const avgOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
    const returnedCount = invoices.filter(inv => isCancelledOrReturned(inv.status)).length;
    const returnRate = invoices.length > 0 ? ((returnedCount / invoices.length) * 100).toFixed(1) + '%' : '0.0%';

    const kpis = [
        { label: 'Total Revenue', value: fmt(totalRevenue), change: '+100%', up: true, icon: '💰' },
        { label: 'Total Orders', value: totalOrders.toLocaleString(), change: '+100%', up: true, icon: '📋' },
        { label: 'Avg. Order Value', value: fmt(avgOrderValue), change: '+100%', up: true, icon: '📊' },
        { label: 'Returns Rate', value: returnRate, change: '0.0%', up: true, icon: '🔄' },
    ];

    // Daily Sales calculation
    const salesData = React.useMemo(() => {
        const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const dayKeys = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        const map = {};
        dayKeys.forEach(k => {
            map[k] = { day: k, revenue: 0, online: 0, pos: 0, orders: 0 };
        });

        const periodInvoices = filterInvoicesByPeriod(activeInvoices, period);

        periodInvoices.forEach(inv => {
            const d = getInvoiceDate(inv);
            if (!d) return;
            const dayName = days[d.getDay()];
            if (map[dayName]) {
                const amt = getInvoiceAmount(inv);
                map[dayName].revenue = Math.round((map[dayName].revenue + amt) * 100) / 100;
                map[dayName].orders += 1;
                const isOnline = inv.channel === 'online' || inv.order_type === 'online' || Boolean(inv.order_id && !inv.store_id) || Boolean(inv.order_number && !inv.store_id);
                if (isOnline) {
                    map[dayName].online = Math.round((map[dayName].online + amt) * 100) / 100;
                } else {
                    map[dayName].pos = Math.round((map[dayName].pos + amt) * 100) / 100;
                }
            }
        });

        return dayKeys.map(k => map[k]);
    }, [activeInvoices, period]);

    const hasRevenueData = React.useMemo(() => {
        return salesData.some(d => (d.revenue > 0 || d.online > 0 || d.pos > 0));
    }, [salesData]);

    const periodStats = React.useMemo(() => {
        let pos = 0;
        let online = 0;
        salesData.forEach(d => {
            pos += d.pos || 0;
            online += d.online || 0;
        });
        return { pos, online, total: pos + online };
    }, [salesData]);

    // Monthly Sales vs Target (Last 6 Months)
    const monthlySales = React.useMemo(() => {
        const months = [];
        const now = new Date();
        for (let i = 5; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const key = d.toISOString().slice(0, 7);
            const label = d.toLocaleString('en-US', { month: 'short' });
            months.push({ key, month: label, revenue: 0, target: 0 });
        }

        activeInvoices.forEach(inv => {
            const d = getInvoiceDate(inv);
            if (!d) return;
            const key = d.toISOString().slice(0, 7);
            const m = months.find(item => item.key === key);
            if (m) {
                m.revenue += getInvoiceAmount(inv);
=======
    // Load base stores, invoices, orders, products once
    const loadBaseRecords = useCallback(async () => {
        const storeParam = selectedStoreId ? { store_id: Number(selectedStoreId) } : {};
        const [storesRes, invRes, ordRes, prodRes] = await Promise.allSettled([
            getStores(),
            getInvoices(storeParam),
            getOrders({ ...storeParam, page: 1, page_size: 200 }),
            productService.getAll(),
        ]);

        if (storesRes.status === 'fulfilled' && Array.isArray(storesRes.value)) {
            setStores(storesRes.value);
        }

        const apiInvoices = invRes.status === 'fulfilled' ? normalizeList(invRes.value) : [];
        let localInvoices = [];
        try {
            const stored = JSON.parse(localStorage.getItem('gst_invoices') || '[]');
            if (Array.isArray(stored)) localInvoices = stored;
        } catch (_) {}
        const mergedInvoices = [...apiInvoices];
        localInvoices.forEach((loc) => {
            const exists = mergedInvoices.some((inv) => String(inv.id || inv.invoice_number) === String(loc.id));
            if (!exists) mergedInvoices.push(loc);
        });
        setInvoices(mergedInvoices);

        const apiOrders = ordRes.status === 'fulfilled' ? normalizeList(ordRes.value) : [];
        setOrders(apiOrders);

        const prods = prodRes.status === 'fulfilled' ? normalizeList(prodRes.value) : [];
        setCatalogProducts(prods);
    }, [selectedStoreId]);

    // Load backend /api/v1/reports/* analytics for active window & store
    const loadReportsData = useCallback(async () => {
        setLoading(true);
        const storeIdNum = selectedStoreId ? Number(selectedStoreId) : undefined;
        const { startDate, endDate, targetDate, year, month, apiSalesPeriod } = dateWindow;

        try {
            const [salesRes, yearlyRes, topProdRes, payRes, pnlRes] = await Promise.allSettled([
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
>>>>>>> priya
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

        orders.forEach((ord, idx) => {
            const rawDate = ord.created_at || ord.createdAt || ord.order_date || ord.date;
            if (!isInDateWindow(rawDate, dateWindow.startDate, dateWindow.endDate)) return;
            const ref = String(ord.order_number || ('ORD-' + (ord.id || idx + 1)));
            if (seenKeys.has(ref) || (ord.id && seenKeys.has(`ORDID:${ord.id}`))) return;
            const total = toNum(ord.total_amount ?? ord.grand_total ?? ord.total ?? ord.amount);
            const tax = toNum(ord.tax_amount ?? ord.tax);
            const discount = toNum(ord.discount_amount ?? ord.discount);
            const isOnline = isOnlineOrderRecord(ord);
            const status = ord.status
                ? String(ord.status).charAt(0).toUpperCase() + String(ord.status).slice(1).toLowerCase()
                : 'Pending';

            rows.push({
                id: ref,
                dateRaw: rawDate,
                dateFormatted: (parseRecordDate(rawDate) || new Date()).toLocaleDateString('en-GB', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                }),
                customer:
                    ord.customer_name ||
                    (typeof ord.customer === 'object' ? ord.customer?.name : ord.customer) ||
                    'Customer',
                channel: isOnline ? 'Online' : 'POS',
                paymentMode: String(ord.payment_mode || (isOnline ? 'UPI' : 'Cash')).toUpperCase(),
                gross: Math.max(total + discount - tax, total),
                discount,
                tax,
                total,
                status,
                negative: isTerminalNegativeStatus(status),
                items: Array.isArray(ord.items) ? ord.items : (ord.order_items || []),
            });
        });

        return rows.sort((a, b) => {
            const da = parseRecordDate(a.dateRaw)?.getTime() || 0;
            const db = parseRecordDate(b.dateRaw)?.getTime() || 0;
            return db - da;
        });
    }, [invoices, orders, dateWindow]);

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
<<<<<<< HEAD
        activeInvoices.forEach(inv => {
            const amt = getInvoiceAmount(inv);
            const isOnline = inv.channel === 'online' || inv.order_type === 'online' || Boolean(inv.order_id && !inv.store_id) || Boolean(inv.order_number && !inv.store_id);
            if (isOnline) onlineRev += amt;
            else posRev += amt;
        });

        const total = posRev + onlineRev;
        const posPct = total > 0 ? Math.round((posRev / total) * 100) : 100;
        const onlinePct = total > 0 ? 100 - posPct : 0;

        return { posRev, onlineRev, posPct, onlinePct };
    }, [activeInvoices]);

    // Sales by Category
    const categoryData = React.useMemo(() => {
        const catMap = {};
        products.forEach(p => {
            const cat = p.category_name || p.category?.name || p.category || 'General';
            catMap[cat] = (catMap[cat] || 0) + 1;
        });

        const totalProds = products.length || 1;
        const entries = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
        if (entries.length === 0) {
            return [{ name: 'General', value: 100, color: '#6366f1' }];
        }

        return entries.slice(0, 6).map(([name, count], idx) => ({
            name,
            value: Math.round((count / totalProds) * 100),
            color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
        }));
    }, [products]);

    // Top Products by Revenue
    const topProducts = React.useMemo(() => {
        if (products.length === 0) return [];
        return products.slice(0, 5).map(p => {
            const price = Number(p.price || p.unit_price || 0);
            const sold = Number(p.sold || p.sales_count || 1);
            return {
                name: p.name || p.title || 'Product #' + p.id,
                revenue: price * sold,
                units: sold,
                growth: 5.0,
            };
        }).sort((a, b) => b.revenue - a.revenue);
    }, [products]);

    // Payment Data Distribution
    const paymentData = React.useMemo(() => {
        const modeMap = { UPI: 0, Cash: 0, Card: 0, Other: 0 };
        activeInvoices.forEach(inv => {
            const m = (inv.mode || inv.payment_mode || 'Cash').toUpperCase();
            if (m.includes('UPI')) modeMap.UPI += 1;
            else if (m.includes('CASH')) modeMap.Cash += 1;
            else if (m.includes('CARD')) modeMap.Card += 1;
            else modeMap.Other += 1;
        });

        const total = activeInvoices.length;
        if (total === 0) {
            return [
                { name: 'Cash', value: 50, color: '#10b981' },
                { name: 'UPI', value: 50, color: '#6366f1' },
            ];
        }

        return [
            { name: 'UPI', value: Math.round((modeMap.UPI / total) * 100), color: '#6366f1' },
            { name: 'Cash', value: Math.round((modeMap.Cash / total) * 100), color: '#10b981' },
            { name: 'Card', value: Math.round((modeMap.Card / total) * 100), color: '#f59e0b' },
            { name: 'Other', value: Math.round((modeMap.Other / total) * 100), color: '#8b5cf6' },
        ].filter(p => p.value > 0);
    }, [activeInvoices]);

    // Distinct customer analytics
    const customerStats = React.useMemo(() => {
        const custSet = new Set();
        invoices.forEach(inv => {
            if (inv.customer && inv.customer !== 'Walk-in Customer') {
                custSet.add(inv.customer);
=======
        let posCount = 0;
        let onlineCount = 0;
        activeTransactions.forEach((t) => {
            if (t.channel === 'Online') {
                onlineRev += t.total;
                onlineCount += 1;
            } else {
                posRev += t.total;
                posCount += 1;
>>>>>>> priya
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
    const txTotalPages = Math.max(1, Math.ceil(filteredTransactions.length / TX_PAGE_SIZE));
    const safeTxPage = Math.min(txPage, txTotalPages);
    const paginatedTransactions = useMemo(() => {
        const start = (safeTxPage - 1) * TX_PAGE_SIZE;
        return filteredTransactions.slice(start, start + TX_PAGE_SIZE);
    }, [filteredTransactions, safeTxPage]);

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

    const handleBackendExport = async (format) => {
        setExportingFormat(format);
        setExportMenuOpen(false);
        const reportType =
            activeTab === 'Product Sales' ? 'products_top_selling' : dateWindow.exportReportType;
        try {
            const { blob, filename } = await exportReportFile({
                report_type: reportType,
                format,
                start_date: dateWindow.startDate,
                end_date: dateWindow.endDate,
                target_date: dateWindow.targetDate,
                year: dateWindow.year,
                month: dateWindow.month,
                store_id: selectedStoreId ? Number(selectedStoreId) : undefined,
                limit: 50,
            });
            triggerBlobDownload(blob, filename);
            setFeedbackMsg({ type: 'success', text: `Exported ${filename}` });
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
                        <span
                            style={{
                                fontSize: 11,
                                fontWeight: 700,
                                padding: '3px 9px',
                                borderRadius: 12,
                                background: apiSynced ? '#ecfdf5' : '#f0f9ff',
                                color: apiSynced ? '#059669' : '#0284c7',
                                border: `1px solid ${apiSynced ? '#a7f3d0' : '#bae6fd'}`,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                            }}
                        >
                            <span
                                style={{
                                    width: 6,
                                    height: 6,
                                    borderRadius: '50%',
                                    background: loading ? '#f59e0b' : (apiSynced ? '#10b981' : '#0ea5e9'),
                                }}
                            />
                            {loading ? 'Syncing...' : (apiSynced ? 'Synced' : 'Live Invoices')}
                        </span>
                    </div>
                    <p className="adm-page-sub" style={{ margin: '4px 0 0 0' }}>
                        Sales performance, payment collections, product rankings & exports · {dateWindow.label}
                    </p>
                </div>

                <div className="adm-header-actions rep-controls">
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

                    {stores.length > 0 && (
                        <div className="rep-date-group" style={{ paddingRight: 4 }}>
                            <BsShop size={13} color="#6366f1" />
                            <select
                                aria-label="Filter by store"
                                value={selectedStoreId}
                                onChange={(e) => {
                                    setSelectedStoreId(e.target.value);
                                    setTxPage(1);
                                }}
                                style={{
                                    border: 'none',
                                    outline: 'none',
                                    background: 'transparent',
                                    fontSize: 12.5,
                                    fontWeight: 600,
                                    color: '#374151',
                                    cursor: 'pointer',
                                }}
                            >
                                <option value="">All Stores</option>
                                {stores.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.name || s.store_name || `Store #${s.id}`}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    <button
                        type="button"
                        className="adm-btn-secondary"
                        onClick={handleRefresh}
                        disabled={loading}
                        title="Refresh reports"
                    >
                        <BsArrowRepeat size={14} /> Refresh
                    </button>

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
                                <button
                                    type="button"
                                    className="rep-export-option"
                                    onClick={() => handleBackendExport('csv')}
                                >
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                                        <BsFiletypeCsv size={14} color="#10b981" /> Export CSV
                                    </span>
                                    <span style={{ fontSize: 10, color: '#9ca3af' }}>API</span>
                                </button>
                                <button
                                    type="button"
                                    className="rep-export-option"
                                    onClick={() => handleBackendExport('excel')}
                                >
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                                        <BsFileEarmarkSpreadsheet size={14} color="#059669" /> Export Excel
                                    </span>
                                    <span style={{ fontSize: 10, color: '#9ca3af' }}>.xlsx</span>
                                </button>
                                <button
                                    type="button"
                                    className="rep-export-option"
                                    onClick={() => handleBackendExport('pdf')}
                                >
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                                        <BsFileEarmarkPdf size={14} color="#ef4444" /> Export PDF
                                    </span>
                                    <span style={{ fontSize: 10, color: '#9ca3af' }}>.pdf</span>
                                </button>
                                <button
                                    type="button"
                                    className="rep-export-option"
                                    onClick={() => {
                                        setExportMenuOpen(false);
                                        exportTableCsv();
                                        setFeedbackMsg({ type: 'success', text: 'Downloaded current table view as CSV.' });
                                        setTimeout(() => setFeedbackMsg(null), 3500);
                                    }}
                                >
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                                        <BsDownload size={13} color="#6366f1" /> Table CSV
                                    </span>
                                    <span style={{ fontSize: 10, color: '#9ca3af' }}>Instant</span>
                                </button>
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
                        border: `1px solid ${
                            feedbackMsg.type === 'warning'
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
<<<<<<< HEAD
                                    <h2 className="chart-title">Daily Revenue Trend</h2>
                                    <p style={{ margin: '2px 0 0 0', fontSize: 12, color: '#6b7280' }}>
                                        POS: <strong style={{ color: '#10b981' }}>{fmt(periodStats.pos)}</strong> · Online: <strong style={{ color: '#6366f1' }}>{fmt(periodStats.online)}</strong> · Total: <strong style={{ color: '#111827' }}>{fmt(periodStats.total)}</strong>
                                    </p>
                                </div>
                                <span style={{ fontSize: 11, color: '#9ca3af', fontWeight: 600 }}>{period}</span>
                            </div>

                            {loading ? (
                                <div style={{ height: 320, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, color: '#6b7280' }}>
                                    <div className="spinner-border spinner-border-sm text-primary" role="status" style={{ width: 28, height: 28 }}>
                                        <span className="visually-hidden">Loading...</span>
                                    </div>
                                    <span style={{ fontSize: 13, fontWeight: 500, color: '#64748b' }}>Loading daily revenue trend...</span>
                                </div>
                            ) : fetchError && !activeInvoices.length ? (
                                <div style={{ height: 320, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, color: '#ef4444' }}>
                                    <div style={{ width: 44, height: 44, borderRadius: '50%', background: '#fee2e2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444' }}>
                                        <BsExclamationCircle size={22} />
                                    </div>
                                    <p style={{ fontSize: 14, fontWeight: 600, color: '#991b1b', margin: 0 }}>Unable to Load Revenue Data</p>
                                    <p style={{ fontSize: 12, color: '#6b7280', margin: 0, maxWidth: 300, textAlign: 'center' }}>{fetchError}</p>
                                </div>
                            ) : !hasRevenueData ? (
                                <div style={{ height: 320, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, color: '#9ca3af' }}>
                                    <div style={{ width: 48, height: 48, borderRadius: '50%', background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
                                        <BsBarChartFill size={22} />
                                    </div>
                                    <div style={{ textAlign: 'center' }}>
                                        <p style={{ fontSize: 14, fontWeight: 600, color: '#475569', margin: '0 0 4px 0' }}>No Data Available</p>
                                        <p style={{ fontSize: 12, color: '#94a3b8', margin: 0 }}>
                                            No revenue transactions recorded for {period.toLowerCase()}.
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <div style={{ width: '100%', height: 320, minHeight: 320, position: 'relative' }}>
                                    <ResponsiveContainer width="100%" height={320} minHeight={320}>
                                        <AreaChart data={salesData} margin={{ top: 10, right: 20, bottom: 20, left: 10 }}>
                                            <defs>
                                                <linearGradient id="gradOnline" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.18} />
                                                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                                                </linearGradient>
                                                <linearGradient id="gradPos" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.12} />
                                                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                                            <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} tickMargin={12} />
                                            <YAxis
                                                width={55}
                                                tickMargin={10}
                                                tick={{ fontSize: 11, fill: '#94a3b8' }}
                                                axisLine={false}
                                                tickLine={false}
                                                domain={[0, (dataMax) => dataMax > 0 ? Math.ceil(dataMax * 1.15) : 1000]}
                                                tickFormatter={v => {
                                                    if (v === 0) return '₹0';
                                                    if (v >= 100000) return `₹${(v / 100000).toFixed(1)}L`;
                                                    if (v >= 1000) return `₹${(v / 1000).toFixed(0)}k`;
                                                    return `₹${v}`;
                                                }}
                                            />
                                            <Tooltip content={<CustomTooltip />} />
                                            <Area
                                                type="monotone"
                                                dataKey="pos"
                                                name="POS Revenue"
                                                stroke="#10b981"
                                                strokeWidth={2}
                                                fill="url(#gradPos)"
                                                dot={{ r: 3, fill: '#10b981' }}
                                                activeDot={{ r: 6 }}
                                            />
                                            <Area
                                                type="monotone"
                                                dataKey="online"
                                                name="Online Revenue"
                                                stroke="#6366f1"
                                                strokeWidth={2}
                                                fill="url(#gradOnline)"
                                                dot={{ r: 3, fill: '#6366f1' }}
                                                activeDot={{ r: 6 }}
                                            />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
=======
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
>>>>>>> priya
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
                        <div className="rep-pagination">
                            <span>
                                Showing {(safeTxPage - 1) * TX_PAGE_SIZE + 1} to{' '}
                                {Math.min(safeTxPage * TX_PAGE_SIZE, filteredTransactions.length)} of{' '}
                                {filteredTransactions.length} records
                            </span>
                            <div className="rep-page-btns">
                                <button
                                    type="button"
                                    className="rep-page-btn"
                                    disabled={safeTxPage <= 1}
                                    onClick={() => setTxPage((p) => Math.max(1, p - 1))}
                                >
                                    <BsChevronLeft size={11} />
                                </button>
                                <span style={{ fontWeight: 700, padding: '0 6px' }}>
                                    Page {safeTxPage} / {txTotalPages}
                                </span>
                                <button
                                    type="button"
                                    className="rep-page-btn"
                                    disabled={safeTxPage >= txTotalPages}
                                    onClick={() => setTxPage((p) => Math.min(txTotalPages, p + 1))}
                                >
                                    <BsChevronRight size={11} />
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default Reports;
