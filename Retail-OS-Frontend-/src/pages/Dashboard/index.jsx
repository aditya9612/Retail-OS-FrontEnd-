import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import '../../components/Categories/CategoryCards.css';
import { PageContainer, PageHeader, KpiGrid, KpiCard } from '../../components/Common/PageComponents';
import { getCustomerStats } from '../../services/customer';
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip,
    CartesianGrid,
    Cell,
} from 'recharts';
import {
    BsShop,
    BsGrid1X2Fill,
    BsCalendar3,
    BsChevronLeft,
    BsChevronRight,
    BsEye,
    BsBarChartFill,
    BsCart3,
    BsPeopleFill,
    BsBoxSeam,
    BsArrowUp,
    BsReceiptCutoff,
    BsTrophyFill,
    BsArrowRepeat,
    BsExclamationCircleFill,
    BsBox,
    BsTagFill,
    BsGraphUpArrow,
    BsPercent,
    BsCashStack,
    BsTags,
    BsPrinterFill,
    BsX,
    BsCheckCircleFill,
    BsArrowRight,
} from 'react-icons/bs';

import {
    getDashboardSummary,
    getDashboardOverview,
    getRevenueVsCost,
    getTopProducts,
    getRecentTransactions,
    getStores,
    getStoreSummary,
    getAnalyticsProducts,
    getInventoryValuationBreakdown,
    getSales,
    buildDateFilterParams,
} from '../../services/dashboard';
import { getOrders, getOrderById } from '../../services/orderService';
import { getInvoices, getInvoiceById, getInvoiceByOrderId } from '../../services/invoiceService';
import { getSalesReport } from '../../services/reportService';
import './dashboard.css';

/* ==========================================================================
   CONSTANTS & FORMATTING UTILITIES
   ========================================================================== */

const PERIOD_LABELS = {
    this_year: 'This Year',
    this_month: 'This Month',
    last_month: 'Last Month',
};

const CALENDAR_MONTHS = [
    { short: 'Jan', full: 'January' },
    { short: 'Feb', full: 'February' },
    { short: 'Mar', full: 'March' },
    { short: 'Apr', full: 'April' },
    { short: 'May', full: 'May' },
    { short: 'Jun', full: 'June' },
    { short: 'Jul', full: 'July' },
    { short: 'Aug', full: 'August' },
    { short: 'Sep', full: 'September' },
    { short: 'Oct', full: 'October' },
    { short: 'Nov', full: 'November' },
    { short: 'Dec', full: 'December' },
];

const parseMetric = (val) => {
    if (val === null || val === undefined) return null;
    const num = Number(val);
    return isNaN(num) ? null : num;
};

export const formatCurrency = (val) => {
    if (val === null || val === undefined || isNaN(Number(val))) return '—';
    const num = Number(val);
    return '₹' + num.toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
};

export const formatCompactCurrency = (val) => {
    if (val === null || val === undefined || isNaN(Number(val))) return '—';
    const num = Number(val);
    if (num === 0) return '₹0';
    const abs = Math.abs(num);
    const sign = num < 0 ? '-' : '';
    if (abs >= 10000000) {
        const cr = abs / 10000000;
        const crStr = Number(cr.toFixed(2)).toString();
        return `${sign}₹${crStr}Cr`;
    }
    if (abs >= 100000) {
        const l = abs / 100000;
        const lStr = Number(l.toFixed(2)).toString();
        return `${sign}₹${lStr}L`;
    }
    if (abs >= 1000) {
        const k = abs / 1000;
        const kStr = Number(k.toFixed(1)).toString();
        return `${sign}₹${kStr}K`;
    }
    return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
};

export const formatCompactValue = (val, isCurrency = true) => {
    if (val === null || val === undefined || isNaN(Number(val))) return '—';
    const num = Number(val);
    if (num === 0) return isCurrency ? '₹0' : '0';
    const abs = Math.abs(num);
    const sign = num < 0 ? '-' : '';
    const prefix = isCurrency ? '₹' : '';

    if (abs >= 10000000) {
        const cr = abs / 10000000;
        const crStr = Number(cr.toFixed(2)).toString();
        return `${sign}${prefix}${crStr}Cr`;
    }
    if (abs >= 100000) {
        const l = abs / 100000;
        const lStr = Number(l.toFixed(2)).toString();
        return `${sign}${prefix}${lStr}L`;
    }
    if (abs >= 1000) {
        const k = abs / 1000;
        const kStr = Number(k.toFixed(1)).toString();
        return `${sign}${prefix}${kStr}K`;
    }
    return `${sign}${prefix}${Math.round(abs).toLocaleString('en-IN')}`;
};

export const formatExactCurrency = (val) => {
    if (val === null || val === undefined || isNaN(Number(val))) return '₹0.00';
    const num = Number(val);
    return '₹' + num.toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
};

export const formatShortIndianCurrency = (val) => {
    if (val === null || val === undefined || isNaN(Number(val))) return '—';
    const num = Number(val);
    if (num === 0) return '₹0';
    const abs = Math.abs(num);
    const sign = num < 0 ? '-' : '';
    const trimDecimals = (n) => Number(n.toFixed(2)).toString();

    if (abs >= 10000000) {
        return `${sign}₹${trimDecimals(abs / 10000000)}Cr`;
    }
    if (abs >= 100000) {
        return `${sign}₹${trimDecimals(abs / 100000)}L`;
    }
    if (abs >= 1000) {
        return `${sign}₹${trimDecimals(abs / 1000)}K`;
    }
    const formattedSmall = Number(abs.toFixed(2)).toLocaleString('en-IN', {
        maximumFractionDigits: 2,
    });
    return `${sign}₹${formattedSmall}`;
};

export const formatExactNumber = (val) => {
    if (val === null || val === undefined || isNaN(Number(val))) return '0';
    return Number(val).toLocaleString('en-IN');
};

const getNiceAxisMax = (val, defaultMax = 1000) => {
    const num = Number(val);
    if (!num || isNaN(num) || num <= 0) return defaultMax;
    const target = num * 1.2;
    const power = Math.floor(Math.log10(target));
    const magnitude = Math.pow(10, power);
    const fraction = target / magnitude;

    let niceFactor = 10;
    if (fraction <= 1) niceFactor = 1;
    else if (fraction <= 1.2) niceFactor = 1.2;
    else if (fraction <= 1.5) niceFactor = 1.5;
    else if (fraction <= 2) niceFactor = 2;
    else if (fraction <= 2.5) niceFactor = 2.5;
    else if (fraction <= 3) niceFactor = 3;
    else if (fraction <= 4) niceFactor = 4;
    else if (fraction <= 5) niceFactor = 5;
    else if (fraction <= 6) niceFactor = 6;
    else if (fraction <= 8) niceFactor = 8;

    return Math.round(niceFactor * magnitude);
};

export const formatInteger = (val) => {
    if (val === null || val === undefined || isNaN(Number(val))) return '—';
    return Number(val).toLocaleString('en-IN');
};

const formatPercentage = (val) => {
    if (val === null || val === undefined || isNaN(Number(val))) return '—';
    const num = Number(val);
    return `${num.toFixed(2)}%`;
};

const formatSyncTime = (date) => {
    if (!date || !(date instanceof Date) || isNaN(date.getTime())) return null;
    return date.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
    });
};

const getStatusClass = (status) => {
    if (!status) return 'status-default';
    const s = String(status).toLowerCase().trim();
    if (['paid', 'completed', 'active', 'delivered', 'confirmed'].includes(s)) {
        return 'status-success';
    }
    if (['pending', 'draft', 'in_progress', 'processing'].includes(s)) {
        return 'status-warning';
    }
    if (['failed', 'cancelled', 'canceled', 'returned', 'void', 'inactive'].includes(s)) {
        return 'status-danger';
    }
    if (['partially_returned', 'partially returned', 'partial'].includes(s)) {
        return 'status-info';
    }
    return 'status-default';
};

const getPaymentStatusClass = (status) => {
    if (!status) return 'payment-default';
    const s = String(status).toLowerCase().trim().replace(/[_-]+/g, ' ');
    if (['paid', 'completed', 'settled', 'success'].includes(s)) {
        return 'payment-paid';
    }
    if (['pending', 'unpaid', 'due', 'awaiting payment', 'initiated'].includes(s)) {
        return 'payment-pending';
    }
    if (['failed', 'declined', 'rejected', 'error'].includes(s)) {
        return 'payment-failed';
    }
    if (['partially paid', 'partial', 'partial paid'].includes(s)) {
        return 'payment-partially-paid';
    }
    if (['refunded', 'partially refunded', 'returned'].includes(s)) {
        return 'payment-refunded';
    }
    if (['cancelled', 'canceled', 'void', 'voided'].includes(s)) {
        return 'payment-cancelled';
    }
    return 'payment-default';
};

const parseTransactionStatuses = (ord) => {
    if (!ord) return { order: 'Completed', payment: 'Paid' };

    const rawOrder = ord.order_status || '';
    const rawPayment = ord.payment_status || '';
    const rawCombined = String(ord.status || '').toLowerCase().trim();

    const combinedMap = {
        draftpending: { order: 'Draft', payment: 'Pending' },
        confirmedpending: { order: 'Confirmed', payment: 'Pending' },
        partially_returnedpending: { order: 'Partially Returned', payment: 'Pending' },
        partiallyreturnedpending: { order: 'Partially Returned', payment: 'Pending' },
        confirmedpaid: { order: 'Confirmed', payment: 'Paid' },
        completedpaid: { order: 'Completed', payment: 'Paid' },
        draftpaid: { order: 'Draft', payment: 'Paid' },
        cancelledpaid: { order: 'Cancelled', payment: 'Paid' },
        cancelledpending: { order: 'Cancelled', payment: 'Pending' },
        pendingpending: { order: 'Pending', payment: 'Pending' },
        returnedpaid: { order: 'Returned', payment: 'Paid' },
        returnedpending: { order: 'Returned', payment: 'Pending' },
    };

    if (combinedMap[rawCombined]) {
        return combinedMap[rawCombined];
    }

    const capitalize = (str) => {
        if (!str) return '';
        return String(str)
            .replace(/[_-]+/g, ' ')
            .split(' ')
            .filter(Boolean)
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
            .join(' ');
    };

    return {
        order: capitalize(rawOrder) || 'Completed',
        payment: capitalize(rawPayment) || 'Paid',
    };
};

const getCalendarMonthIndex = (val) => {
    if (val === null || val === undefined) return -1;
    if (typeof val === 'number') {
        if (val >= 1 && val <= 12) return val - 1;
        if (val >= 0 && val <= 11) return val;
        return -1;
    }
    const str = String(val).trim().toLowerCase();
    if (!str) return -1;
    const num = parseInt(str, 10);
    if (!isNaN(num) && /^\d+$/.test(str)) {
        if (num >= 1 && num <= 12) return num - 1;
        if (num >= 0 && num <= 11) return num;
    }
    const idx = CALENDAR_MONTHS.findIndex(
        (m) => m.short.toLowerCase() === str || m.full.toLowerCase() === str
    );
    return idx;
};

export const formatDate = (isoStr) => {
    if (!isoStr) return '—';
    try {
        const d = new Date(isoStr);
        if (isNaN(d.getTime())) return String(isoStr).slice(0, 10);
        return d.toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
        });
    } catch (_) {
        return String(isoStr).slice(0, 10);
    }
};

export const formatTxDate = (val) => {
    if (!val) return '—';
    try {
        const d = new Date(val);
        if (isNaN(d.getTime())) return String(val).slice(0, 10);
        return d.toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
        });
    } catch (_) {
        return String(val).slice(0, 10);
    }
};

export const formatTxTime = (val) => {
    if (!val) return '—';
    try {
        const d = new Date(val);
        if (isNaN(d.getTime())) return '';
        return d.toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
        });
    } catch (_) {
        return '';
    }
};

const parseCalendarDay = (val) => {
    if (val === null || val === undefined) return null;
    const str = String(val).trim();
    if (!str) return null;

    const isoMatch = str.match(/^\d{4}-\d{2}-(\d{1,2})/);
    if (isoMatch) return parseInt(isoMatch[1], 10);

    const dayMonthMatch = str.match(/^(\d{1,2})[\s\-_/]/);
    if (dayMonthMatch) return parseInt(dayMonthMatch[1], 10);

    const num = parseInt(str, 10);
    if (!isNaN(num) && num >= 1 && num <= 31) return num;

    return null;
};

export const getCurrentCalendarYear = () => new Date().getFullYear();

export const getMonthMeta = (periodType, yearVal, refDate = new Date()) => {
    const now = refDate instanceof Date ? refDate : new Date();
    const currentYear = now.getFullYear();
    const refYear = Number(yearVal) || currentYear;
    const currentMonthIdx = now.getMonth();

    if (periodType === 'last_month') {
        const lastMonthDate = new Date(refYear, currentMonthIdx - 1, 1);
        const y = lastMonthDate.getFullYear();
        const mIdx = lastMonthDate.getMonth();
        const days = new Date(y, mIdx + 1, 0).getDate();
        return {
            year: y,
            monthIndex: mIdx,
            short: CALENDAR_MONTHS[mIdx].short,
            full: CALENDAR_MONTHS[mIdx].full,
            daysInMonth: days,
            label: `${CALENDAR_MONTHS[mIdx].full} ${y}`,
        };
    }

    if (periodType === 'this_month') {
        const y = refYear;
        const mIdx = currentMonthIdx;
        const days = new Date(y, mIdx + 1, 0).getDate();
        return {
            year: y,
            monthIndex: mIdx,
            short: CALENDAR_MONTHS[mIdx].short,
            full: CALENDAR_MONTHS[mIdx].full,
            daysInMonth: days,
            label: `${CALENDAR_MONTHS[mIdx].full} ${y}`,
        };
    }

    // Default: 'this_year'
    const y = refYear;
    return {
        year: y,
        monthIndex: 0,
        short: 'Year',
        full: `Year ${y}`,
        daysInMonth: 365,
        label: `${y}`,
    };
};

const getMilestoneTicks = (daysInMonth) => {
    const milestones = [1, 5, 10, 15, 20, 25];
    const ticks = milestones.filter((m) => m < daysInMonth).map((m) => String(m).padStart(2, '0'));
    ticks.push(String(daysInMonth).padStart(2, '0'));
    return ticks;
};

export const getDateFilterBounds = (filterKey, yearVal, refDate = new Date()) => {
    const today = refDate instanceof Date ? refDate : new Date();
    const currentYear = today.getFullYear();
    const pad = (n) => String(n).padStart(2, '0');
    const toYMD = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    const refYear = Number(yearVal) || currentYear;
    const currentMonth = today.getMonth();

    if (filterKey === 'this_month') {
        const firstDay = new Date(refYear, currentMonth, 1);
        const lastDay = new Date(refYear, currentMonth + 1, 0);
        const monthName = CALENDAR_MONTHS[currentMonth].full;
        return {
            startDate: toYMD(firstDay),
            endDate: toYMD(lastDay),
            backendPeriod: 'this_month',
            year: refYear,
            monthIndex: currentMonth,
            label: `${monthName} ${refYear}`,
            chartPeriod: 'this_month',
        };
    }

    if (filterKey === 'last_month') {
        const firstDay = new Date(refYear, currentMonth - 1, 1);
        const lastDay = new Date(refYear, currentMonth, 0);
        const lmYear = firstDay.getFullYear();
        const lmMonthIdx = firstDay.getMonth();
        const monthName = CALENDAR_MONTHS[lmMonthIdx].full;
        return {
            startDate: toYMD(firstDay),
            endDate: toYMD(lastDay),
            backendPeriod: 'last_month',
            year: lmYear,
            monthIndex: lmMonthIdx,
            label: `${monthName} ${lmYear}`,
            chartPeriod: 'last_month',
        };
    }

    // Default: 'this_year'
    const firstDay = new Date(refYear, 0, 1);
    const lastDay = new Date(refYear, 11, 31);
    return {
        startDate: toYMD(firstDay),
        endDate: toYMD(lastDay),
        backendPeriod: 'this_year',
        year: refYear,
        monthIndex: undefined,
        label: refYear === currentYear ? 'This Year' : `Year ${refYear}`,
        chartPeriod: 'this_year',
    };
};

export const extractYearFromValue = (val) => {
    if (!val) return null;
    if (typeof val === 'number') {
        if (val >= 1970 && val <= 3000) return val;
        const d = new Date(val > 1e11 ? val : val * 1000);
        if (!isNaN(d.getTime())) {
            const y = d.getFullYear();
            if (y >= 1970 && y <= 3000) return y;
        }
        return null;
    }
    if (typeof val === 'string') {
        const str = val.trim();
        if (!str) return null;
        if (/^\d{4}$/.test(str)) {
            const y = parseInt(str, 10);
            if (y >= 1970 && y <= 3000) return y;
        }
        const isoMatch = str.match(/^(\d{4})[-\/]/);
        if (isoMatch) {
            const y = parseInt(isoMatch[1], 10);
            if (y >= 1970 && y <= 3000) return y;
        }
        const d = new Date(str);
        if (!isNaN(d.getTime())) {
            const y = d.getFullYear();
            if (y >= 1970 && y <= 3000) return y;
        }
    }
    return null;
};

/**
 * Dynamically computes available years for the Dashboard Year dropdown:
 * - Automatically includes the current year from new Date().getFullYear().
 * - In 2027 shows 2027 as latest year; in 2028 shows 2028 as latest year.
 * - Generates previous years dynamically based on the earliest year available in backend records.
 * - Never hardcodes a fixed year array or permanent minimum (such as 2020).
 * - Preserves user-selected historical year.
 */
export const computeAvailableYears = (
    currentSystemYear = new Date().getFullYear(),
    backendItems = [],
    selectedYear = null
) => {
    const currentYear = Number(currentSystemYear) || new Date().getFullYear();
    const foundBackendYears = new Set();

    const scan = (item) => {
        if (!item) return;
        if (typeof item === 'number' || typeof item === 'string') {
            const yr = extractYearFromValue(item);
            if (yr) foundBackendYears.add(yr);
            return;
        }
        if (typeof item === 'object') {
            const directYr = extractYearFromValue(item.year || item.sales_year || item.fiscal_year);
            if (directYr) foundBackendYears.add(directYr);

            const dateKeys = [
                'created_at', 'order_date', 'date', 'invoice_date',
                'updated_at', 'timestamp', 'bill_date', 'sale_date',
                'start_date', 'end_date', 'expense_date',
            ];
            for (const k of dateKeys) {
                if (item[k]) {
                    const yr = extractYearFromValue(item[k]);
                    if (yr) foundBackendYears.add(yr);
                }
            }
        }
    };

    (backendItems || []).forEach(scan);

    let minBackendYear = currentYear;
    let maxBackendYear = currentYear;

    if (foundBackendYears.size > 0) {
        minBackendYear = Math.min(...foundBackendYears);
        maxBackendYear = Math.max(...foundBackendYears);
    }

    let latestYear = Math.max(currentYear, maxBackendYear);
    let earliestYear = Math.min(currentYear, minBackendYear);

    if (selectedYear) {
        const sy = Number(selectedYear);
        if (!isNaN(sy) && sy >= 1970 && sy <= 3000) {
            if (sy > latestYear) latestYear = sy;
            if (sy < earliestYear) earliestYear = sy;
        }
    }

    const yearsList = [];
    for (let y = latestYear; y >= earliestYear; y--) {
        yearsList.push(y);
    }

    return yearsList.length > 0 ? yearsList : [currentYear];
};

/* ==========================================================================
   DASHBOARD MAIN COMPONENT
   ========================================================================== */

const Dashboard = () => {
    const navigate = useNavigate();

    // ── Global & Dropdown Selectors ──
    const [stores, setStores] = useState([]);
    const [storesSummary, setStoresSummary] = useState([]);
    const [selectedStore, setSelectedStore] = useState(''); // '' means All Stores
    const [selectedStoreSummary, setSelectedStoreSummary] = useState(null);
    const [dateFilter, setDateFilter] = useState('this_year');
    const [storePage, setStorePage] = useState(1);
    const STORES_PER_PAGE = 5;

    // Automatically detect calendar year change (e.g. at midnight or simulated dates)
    const [calendarYear, setCalendarYear] = useState(() => new Date().getFullYear());

    useEffect(() => {
        const syncCurrentYear = () => {
            const liveYear = new Date().getFullYear();
            setCalendarYear((prevYear) => {
                if (prevYear !== liveYear) {
                    setSelectedYear((prevSelected) => (prevSelected === prevYear ? liveYear : prevSelected));
                    return liveYear;
                }
                return prevYear;
            });
        };
        const timer = setInterval(syncCurrentYear, 30000);
        window.addEventListener('focus', syncCurrentYear);
        return () => {
            clearInterval(timer);
            window.removeEventListener('focus', syncCurrentYear);
        };
    }, []);

    // Internal chart periods driven by the common date filter
    const [period, setPeriod] = useState('this_year');
    const [overviewChartPeriod, setOverviewChartPeriod] = useState('this_year');
    const [revCostChartPeriod, setRevCostChartPeriod] = useState('this_year');
    const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear());

    // ── Metric Drilldown Modal State ──
    const [activeMetricModal, setActiveMetricModal] = useState(null); // 'cost' | 'profit' | 'margin' | null

    // ── Receipt Modal State ──
    const [receiptModalOpen, setReceiptModalOpen] = useState(false);
    const [selectedReceiptTx, setSelectedReceiptTx] = useState(null);
    const [receiptInvoiceData, setReceiptInvoiceData] = useState(null);
    const [receiptLoading, setReceiptLoading] = useState(false);
    const [receiptError, setReceiptError] = useState(null);

    // ── API State ──
    const [summary, setSummary] = useState(null);
    const [overviewData, setOverviewData] = useState([]);
    const [yearlyOverviewData, setYearlyOverviewData] = useState([]);
    const [rcOverviewData, setRcOverviewData] = useState(null);
    const [revenueVsCost, setRevenueVsCost] = useState(null);
    const [topProducts, setTopProducts] = useState([]);
    const [transactions, setTransactions] = useState([]);
    const [historicalRecords, setHistoricalRecords] = useState([]);

    // ── Recent Transactions Pagination & Amount Tooltip State ──
    const [txPage, setTxPage] = useState(1);
    const [txPageSize, setTxPageSize] = useState(10); // 10, 20, 50, 100
    const [amountTooltip, setAmountTooltip] = useState(null);

    const showAmountTooltip = useCallback((e, text) => {
        const rect = e?.currentTarget?.getBoundingClientRect?.();
        if (!rect) return;
        setAmountTooltip({
            text,
            top: rect.top - 8,
            left: rect.left + rect.width / 2,
        });
    }, []);

    const hideAmountTooltip = useCallback(() => {
        setAmountTooltip(null);
    }, []);

    const renderShortAmountTrigger = useCallback((val, className = 'tx-amount-trigger') => {
        const shortVal = formatShortIndianCurrency(val);
        const exactVal = formatExactCurrency(val);
        return (
            <span
                className={className}
                tabIndex={0}
                title={exactVal}
                aria-label={`${shortVal} (${exactVal})`}
                onMouseEnter={(e) => showAmountTooltip(e, exactVal)}
                onMouseLeave={hideAmountTooltip}
                onFocus={(e) => showAmountTooltip(e, exactVal)}
                onBlur={hideAmountTooltip}
            >
                {shortVal}
            </span>
        );
    }, [showAmountTooltip, hideAmountTooltip]);

    // ── Inventory Valuation Breakdown State ──
    const [valuationData, setValuationData] = useState(null);
    const [valuationError, setValuationError] = useState(null);
    const [valuationActiveTab, setValuationActiveTab] = useState('categories'); // 'categories' | 'stores'

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [lastSyncTime, setLastSyncTime] = useState(null);
    const [error, setError] = useState(null);

    const reqSeqRef = useRef(0);
    const isRefreshingRef = useRef(false);
    const [selectedKpiChart, setSelectedKpiChart] = useState(null); // null | 'sales' | 'revenue'
    const salesChartRef = useRef(null);
    const revCostChartRef = useRef(null);

    const handleKpiChartSelect = useCallback((kpiKey) => {
        const next = selectedKpiChart === kpiKey ? null : kpiKey;
        setSelectedKpiChart(next);
        if (next) {
            const targetEl = next === 'sales' ? salesChartRef.current : revCostChartRef.current;
            if (targetEl && typeof targetEl.scrollIntoView === 'function') {
                const runScroll = () => targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
                    window.requestAnimationFrame(runScroll);
                } else {
                    runScroll();
                }
            }
        }
    }, [selectedKpiChart]);

    // Computed date boundaries for common filter and selected year
    const activeDateBounds = useMemo(() => {
        return getDateFilterBounds(dateFilter, selectedYear);
    }, [dateFilter, selectedYear]);

    // Available years dynamically populated from backend records and current year
    const availableYears = useMemo(() => {
        const allItems = [
            ...(historicalRecords || []),
            ...(transactions || []),
            ...(overviewData || []),
            ...(yearlyOverviewData || []),
            ...(stores || []),
        ];
        return computeAvailableYears(calendarYear, allItems, selectedYear);
    }, [calendarYear, historicalRecords, transactions, overviewData, yearlyOverviewData, stores, selectedYear]);

    // Close modals on Escape key
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                setActiveMetricModal(null);
                setReceiptModalOpen(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    // Smooth scroll to Revenue vs Cost chart from metric modal
    const scrollToRevCostChart = useCallback(() => {
        setActiveMetricModal(null);
        setTimeout(() => {
            const chartCard = document.getElementById('revenue-vs-cost-card');
            if (chartCard) {
                chartCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
                chartCard.classList.add('highlight-pulse');
                setTimeout(() => chartCard.classList.remove('highlight-pulse'), 2200);
            }
        }, 120);
    }, []);

    // Load Authorized Stores
    useEffect(() => {
        let mounted = true;
        const fetchStoreList = async () => {
            try {
                const storeList = await getStores();
                if (mounted && Array.isArray(storeList)) {
                    setStores(storeList);
                }
            } catch (err) {
                console.warn('Could not load stores list:', err?.message || err);
            }
        };
        fetchStoreList();
        return () => { mounted = false; };
    }, []);

    // Load Historical Records (Orders, Invoices, Sales) across oldest and newest pages
    useEffect(() => {
        let mounted = true;
        const fetchHistoricalData = async () => {
            try {
                const [ordersRes, invoicesRes, salesRes] = await Promise.allSettled([
                    getOrders({ page: 1, page_size: 100 }),
                    getInvoices({ page: 1, limit: 100 }),
                    getSales({ page: 1, page_size: 100 }),
                ]);
                if (!mounted) return;
                const records = [];
                if (ordersRes.status === 'fulfilled' && ordersRes.value) {
                    const list = Array.isArray(ordersRes.value)
                        ? ordersRes.value
                        : (ordersRes.value?.items || ordersRes.value?.data || []);
                    records.push(...list);

                    // If more than 1 page exists, fetch oldest page to capture earliest historical records
                    const totalPages = Number(ordersRes.value?.total_pages || 1);
                    if (totalPages > 1) {
                        try {
                            const oldestOrders = await getOrders({ page: totalPages, page_size: 100 });
                            const oldestList = Array.isArray(oldestOrders)
                                ? oldestOrders
                                : (oldestOrders?.items || oldestOrders?.data || []);
                            records.push(...oldestList);
                        } catch (_) {}
                    }
                }
                if (invoicesRes.status === 'fulfilled' && invoicesRes.value) {
                    const list = Array.isArray(invoicesRes.value)
                        ? invoicesRes.value
                        : (invoicesRes.value?.items || invoicesRes.value?.data || []);
                    records.push(...list);

                    const totalPages = Number(invoicesRes.value?.total_pages || 1);
                    if (totalPages > 1) {
                        try {
                            const oldestInvoices = await getInvoices({ page: totalPages, limit: 100 });
                            const oldestList = Array.isArray(oldestInvoices)
                                ? oldestInvoices
                                : (oldestInvoices?.items || oldestInvoices?.data || []);
                            records.push(...oldestList);
                        } catch (_) {}
                    }
                }
                if (salesRes.status === 'fulfilled' && salesRes.value) {
                    const list = Array.isArray(salesRes.value)
                        ? salesRes.value
                        : (salesRes.value?.items || salesRes.value?.data || []);
                    records.push(...list);
                }

                if (records.length > 0) {
                    setHistoricalRecords((prev) => {
                        const existingIds = new Set(prev.map(p => p.id || p.order_id || p.order_number || p.invoice_number));
                        const additions = records.filter(r => !existingIds.has(r.id || r.order_id || r.order_number || r.invoice_number));
                        return additions.length > 0 ? [...prev, ...additions] : prev;
                    });
                }
            } catch (err) {
                console.warn('Could not fetch historical data records:', err?.message || err);
            }
        };
        fetchHistoricalData();
        return () => { mounted = false; };
    }, []);

    // ── Fetch All Dashboard Data ──
    const fetchAllDashboardData = useCallback(async (storeIdVal, filterKey, yearVal, isSilent = false) => {
        if (isRefreshingRef.current) return;
        isRefreshingRef.current = true;

        const currentSeq = ++reqSeqRef.current;
        if (!isSilent) setLoading(true);
        setRefreshing(true);
        setError(null);

        const storeFilter = storeIdVal ? Number(storeIdVal) : null;
        const currentYear = new Date().getFullYear();
        const targetYear = Number(yearVal) || currentYear;
        const bounds = getDateFilterBounds(filterKey, targetYear);
        const apiPeriod = bounds.backendPeriod;

        // Synchronize internal chart periods with the common date filter
        setPeriod(apiPeriod);
        setOverviewChartPeriod(bounds.chartPeriod);
        setRevCostChartPeriod(bounds.chartPeriod);

        try {
            const [
                summaryResult,
                overviewResult,
                revCostResult,
                topProductsResult,
                recentTxResult,
                ordersResult,
                analyticsProductsResult,
                customerStatsResult,
                salesReportResult,
                tenantSummaryResult,
                storeSummaryDetailResult,
                valuationResult,
            ] = await Promise.allSettled([
                getDashboardSummary(apiPeriod, storeFilter, targetYear),
                getDashboardOverview(apiPeriod, storeFilter, targetYear),
                getRevenueVsCost(apiPeriod, storeFilter, targetYear),
                getTopProducts(10, storeFilter, apiPeriod, targetYear),
                getRecentTransactions(100, storeFilter, apiPeriod, targetYear),
                getOrders({
                    store_id: storeFilter || undefined,
                    page: 1,
                    page_size: 100,
                    start_date: bounds.startDate,
                    end_date: bounds.endDate,
                    date_from: bounds.startDate,
                    date_to: bounds.endDate,
                    ...buildDateFilterParams(apiPeriod, targetYear),
                }),
                getAnalyticsProducts({
                    store_id: storeFilter || undefined,
                    start_date: bounds.startDate,
                    end_date: bounds.endDate,
                    date_from: bounds.startDate,
                    date_to: bounds.endDate,
                    ...buildDateFilterParams(apiPeriod, targetYear),
                }),
                getCustomerStats().catch(() => null),
                getSalesReport({
                    period: apiPeriod === 'this_year' ? 'yearly' : 'monthly',
                    year: targetYear,
                    month: bounds.monthIndex !== undefined ? bounds.monthIndex + 1 : undefined,
                    store_id: storeFilter || undefined,
                }),
                // When filtering by a single store, fetch tenant summary in parallel to guarantee store-wise sales summary is never null
                storeFilter ? getDashboardSummary(apiPeriod, null, targetYear) : Promise.resolve(null),
                // Fetch store-specific summary from /api/v1/stores/{store_id}/summary for deep metrics verification
                storeFilter ? getStoreSummary(storeFilter) : Promise.resolve(null),
                getInventoryValuationBreakdown(storeFilter),
            ]);

            if (currentSeq !== reqSeqRef.current) return;

            let hadError = false;
            let errorMsg = '';

            const isHistoricalYear = targetYear !== currentYear;
            let matchingOrders = [];
            if (ordersResult.status === 'fulfilled' && ordersResult.value) {
                const raw = ordersResult.value;
                const list = Array.isArray(raw) ? raw : (raw?.items || raw?.data || []);
                const sTime = new Date(`${bounds.startDate}T00:00:00`).getTime();
                const eTime = new Date(`${bounds.endDate}T23:59:59`).getTime();
                matchingOrders = list.filter((o) => {
                    const rawD = o.created_at || o.order_date || o.date;
                    if (!rawD) return false;
                    const t = new Date(rawD).getTime();
                    return !isNaN(t) && t >= sTime && t <= eTime;
                });
            }

            // Sales Report from backend /reports/sales
            const salesReport = (salesReportResult.status === 'fulfilled' && salesReportResult.value)
                ? salesReportResult.value
                : null;
            const reportTotalSales = salesReport ? parseMetric(salesReport.total_sales) : null;
            const reportOrdersCount = salesReport ? Number(salesReport.total_orders ?? salesReport.total_sales_count ?? 0) : 0;
            const reportMonthlyBreakdown = salesReport && Array.isArray(salesReport.monthly_breakdown)
                ? salesReport.monthly_breakdown
                : [];

            // Extract fresh stores_summary: prefer direct summary, then tenant summary, then existing state
            let freshStoresSummary = null;
            if (summaryResult.status === 'fulfilled' && Array.isArray(summaryResult.value?.stores_summary) && summaryResult.value.stores_summary.length > 0) {
                freshStoresSummary = summaryResult.value.stores_summary;
            } else if (tenantSummaryResult && tenantSummaryResult.status === 'fulfilled' && Array.isArray(tenantSummaryResult.value?.stores_summary) && tenantSummaryResult.value.stores_summary.length > 0) {
                freshStoresSummary = tenantSummaryResult.value.stores_summary;
            }

            if (freshStoresSummary) {
                setStoresSummary(freshStoresSummary);
                setStores((prevStores) => {
                    const mergedMap = new Map();
                    (prevStores || []).forEach((s) => {
                        if (s?.id) mergedMap.set(String(s.id), s);
                    });
                    freshStoresSummary.forEach((s) => {
                        const existing = mergedMap.get(String(s.store_id));
                        mergedMap.set(String(s.store_id), {
                            id: s.store_id,
                            name: s.store_name || existing?.name || `Store #${s.store_id}`,
                            is_active: s.is_active !== false,
                            ...(existing || {}),
                        });
                    });
                    return Array.from(mergedMap.values());
                });
            }

            // 1. Dashboard Summary
            if (summaryResult.status === 'fulfilled' && summaryResult.value) {
                const val = summaryResult.value;
                window.dispatchEvent(new CustomEvent('retail-os:dashboard-summary', { detail: val }));

                // Authoritative Total Customer count from Customer Service
                let authoritativeCustomers = parseMetric(val.total_customers);
                if (customerStatsResult && customerStatsResult.status === 'fulfilled' && customerStatsResult.value) {
                    const cStats = customerStatsResult.value;
                    const cTotal = cStats?.total_customers ?? cStats?.total ?? cStats?.data?.total_customers;
                    if (cTotal !== undefined && cTotal !== null && !isNaN(Number(cTotal))) {
                        authoritativeCustomers = Number(cTotal);
                    }
                }

                let finalTodaySales = parseMetric(val.today_sales);
                let finalMonthlySales = parseMetric(val.monthly_sales);
                let finalTotalSales = parseMetric(val.total_sales);
                let finalTotalRevenue = parseMetric(val.total_revenue);
                let finalProductsSold = parseMetric(val.products_sold);
                let finalTotalCost = parseMetric(val.total_cost);
                let finalGrossProfit = parseMetric(val.gross_profit);
                let finalGrossMargin = parseMetric(val.gross_margin_percentage);

                if (isHistoricalYear) {
                    if (matchingOrders.length > 0) {
                        const sumSales = matchingOrders.reduce((acc, o) => acc + Number(o.total_amount ?? o.amount ?? 0), 0);
                        const sumProds = matchingOrders.reduce((acc, o) => {
                            const items = o.items || o.order_items || [];
                            const q = items.reduce((iq, it) => iq + Number(it.quantity || 1), 0);
                            return acc + (q || 1);
                        }, 0);
                        finalTodaySales = 0;
                        finalMonthlySales = sumSales;
                        finalTotalSales = (reportTotalSales !== null && reportTotalSales > 0) ? reportTotalSales : sumSales;
                        finalTotalRevenue = finalTotalSales;
                        finalProductsSold = sumProds;
                    } else if (reportTotalSales !== null && reportTotalSales > 0) {
                        finalTodaySales = 0;
                        finalMonthlySales = reportTotalSales;
                        finalTotalSales = reportTotalSales;
                        finalTotalRevenue = reportTotalSales;
                        finalProductsSold = reportOrdersCount;
                        finalTotalCost = 0;
                        finalGrossProfit = reportTotalSales;
                        finalGrossMargin = 100;
                    } else {
                        finalTodaySales = 0;
                        finalMonthlySales = 0;
                        finalTotalSales = 0;
                        finalTotalRevenue = 0;
                        finalProductsSold = 0;
                        finalTotalCost = 0;
                        finalGrossProfit = 0;
                        finalGrossMargin = 0;
                    }
                }

                setSummary((prevSummary) => {
                    const resolvedStoresSummary =
                        freshStoresSummary ||
                        (Array.isArray(prevSummary?.stores_summary) && prevSummary.stores_summary.length > 0
                            ? prevSummary.stores_summary
                            : (storesSummary.length > 0 ? storesSummary : []));

                    return {
                        mode: val.mode || 'all_stores',
                        store_id: val.store_id ?? null,
                        store_name: val.store_name ?? null,
                        today_sales: finalTodaySales,
                        monthly_sales: finalMonthlySales,
                        total_customers: authoritativeCustomers,
                        total_revenue: finalTotalRevenue,
                        low_stock_products: parseMetric(val.low_stock_products),
                        stores_summary: resolvedStoresSummary,
                        total_sales: finalTotalSales,
                        sales_target: parseMetric(val.sales_target),
                        sales_achievement_percentage: parseMetric(val.sales_achievement_percentage),
                        total_cost: finalTotalCost,
                        cost_target: parseMetric(val.cost_target),
                        cost_achievement_percentage: parseMetric(val.cost_achievement_percentage),
                        products_sold: finalProductsSold,
                        products_target: parseMetric(val.products_target),
                        products_achievement_percentage: parseMetric(val.products_achievement_percentage),
                        gross_profit: finalGrossProfit,
                        gross_margin_percentage: finalGrossMargin,
                        recent_transactions: Array.isArray(val.recent_transactions) ? val.recent_transactions : [],
                    };
                });
            } else {
                hadError = true;
                errorMsg = summaryResult.reason?.message || 'Failed to load dashboard summary';
            }

            // Store summary detail result from /api/v1/stores/{store_id}/summary
            if (storeSummaryDetailResult && storeSummaryDetailResult.status === 'fulfilled' && storeSummaryDetailResult.value) {
                setSelectedStoreSummary(storeSummaryDetailResult.value);
            } else if (!storeFilter) {
                setSelectedStoreSummary(null);
            }

            // 2. Sales Overview Chart
            if (overviewResult.status === 'fulfilled' && overviewResult.value) {
                const rawVal = overviewResult.value;
                let list = Array.isArray(rawVal)
                    ? rawVal
                    : Array.isArray(rawVal.overview)
                    ? rawVal.overview
                    : Array.isArray(rawVal.data)
                    ? rawVal.data
                    : Array.isArray(rawVal.items)
                    ? rawVal.items
                    : [];

                if (isHistoricalYear) {
                    if (apiPeriod === 'this_year' && reportMonthlyBreakdown.length > 0) {
                        list = reportMonthlyBreakdown.map((m) => ({
                            date: m.month_name || m.month,
                            month: m.month_name || m.month,
                            sales: Number(m.total_sales ?? 0),
                        }));
                    } else if (matchingOrders.length > 0) {
                        list = matchingOrders.map((o) => ({
                            date: o.created_at || o.order_date || o.date,
                            sales: Number(o.total_amount ?? o.amount ?? 0),
                        }));
                    } else {
                        list = [];
                    }
                }

                setOverviewData(list);
                if (apiPeriod === 'this_year') {
                    setYearlyOverviewData(list);
                }
            } else {
                setOverviewData([]);
            }

            // 3. Revenue vs Cost Chart
            if (revCostResult.status === 'fulfilled' && revCostResult.value) {
                const val = revCostResult.value;
                let rev = parseMetric(val.revenue);
                let cst = parseMetric(val.cost);
                let gp = val.gross_profit !== undefined && val.gross_profit !== null
                    ? parseMetric(val.gross_profit)
                    : (rev !== null && cst !== null ? rev - cst : null);
                let gm = val.gross_margin_percentage !== undefined && val.gross_margin_percentage !== null
                    ? parseMetric(val.gross_margin_percentage)
                    : (rev !== null && rev > 0 && gp !== null ? (gp / rev) * 100 : (rev === 0 ? 0 : null));
                let monthlyData = Array.isArray(val.monthly) ? val.monthly : undefined;

                if (isHistoricalYear) {
                    if (matchingOrders.length > 0) {
                        rev = matchingOrders.reduce((acc, o) => acc + Number(o.total_amount ?? o.amount ?? 0), 0);
                        if (reportTotalSales !== null && reportTotalSales > 0) {
                            rev = reportTotalSales;
                        }
                        cst = 0;
                        gp = rev - cst;
                        gm = rev > 0 ? (gp / rev) * 100 : 0;
                        if (apiPeriod === 'this_year' && reportMonthlyBreakdown.length > 0) {
                            monthlyData = reportMonthlyBreakdown.map((m) => ({
                                date: m.month_name || m.month,
                                month: m.month_name || m.month,
                                revenue: Number(m.total_sales ?? 0),
                                cost: 0,
                            }));
                        } else {
                            monthlyData = matchingOrders.map((o) => ({
                                date: o.created_at || o.order_date || o.date,
                                revenue: Number(o.total_amount ?? o.amount ?? 0),
                                cost: 0,
                            }));
                        }
                    } else if (reportTotalSales !== null && reportTotalSales > 0) {
                        rev = reportTotalSales;
                        cst = 0;
                        gp = rev;
                        gm = 100;
                        if (apiPeriod === 'this_year' && reportMonthlyBreakdown.length > 0) {
                            monthlyData = reportMonthlyBreakdown.map((m) => ({
                                date: m.month_name || m.month,
                                month: m.month_name || m.month,
                                revenue: Number(m.total_sales ?? 0),
                                cost: 0,
                            }));
                        } else {
                            monthlyData = [];
                        }
                    } else {
                        rev = 0;
                        cst = 0;
                        gp = 0;
                        gm = 0;
                        monthlyData = [];
                    }
                }

                setRevenueVsCost({
                    revenue: rev,
                    cost: cst,
                    gross_profit: gp,
                    gross_margin_percentage: gm,
                    monthly: monthlyData,
                });
            } else {
                setRevenueVsCost(null);
            }

            // 4. Top Selling Products
            if (topProductsResult.status === 'fulfilled' && topProductsResult.value) {
                let prods = Array.isArray(topProductsResult.value.top_products)
                    ? topProductsResult.value.top_products
                    : [];

                if (isHistoricalYear) {
                    if (matchingOrders.length > 0) {
                        const prodMap = new Map();
                        matchingOrders.forEach((o) => {
                            const items = o.items || o.order_items || [];
                            items.forEach((it) => {
                                const name = it.product_name || it.name || 'Product';
                                const existing = prodMap.get(name) || { product_name: name, sku: it.sku, quantity_sold: 0, revenue: 0 };
                                existing.quantity_sold += Number(it.quantity || 1);
                                existing.revenue += Number(it.total_amount || it.price || 0);
                                prodMap.set(name, existing);
                            });
                        });
                        prods = Array.from(prodMap.values());
                    } else {
                        prods = [];
                    }
                }

                const sorted = [...prods].sort((a, b) => Number(b.revenue || 0) - Number(a.revenue || 0));
                setTopProducts(sorted);
            } else {
                setTopProducts([]);
            }

            // 5. Recent Transactions
            let txList = [];
            if (isHistoricalYear) {
                txList = matchingOrders;
            } else if (recentTxResult.status === 'fulfilled' && recentTxResult.value?.transactions && recentTxResult.value.transactions.length > 0) {
                txList = recentTxResult.value.transactions;
            } else if (summaryResult.status === 'fulfilled' && Array.isArray(summaryResult.value?.recent_transactions) && summaryResult.value.recent_transactions.length > 0) {
                txList = summaryResult.value.recent_transactions;
            } else if (ordersResult.status === 'fulfilled' && ordersResult.value) {
                const rawOrders = ordersResult.value;
                const ordList = Array.isArray(rawOrders)
                    ? rawOrders
                    : Array.isArray(rawOrders?.items)
                    ? rawOrders.items
                    : Array.isArray(rawOrders?.data)
                    ? rawOrders.data
                    : [];
                txList = ordList;
            }
            setTransactions(txList);

            // 6. Inventory Valuation Breakdown (Real Backend Integration)
            if (valuationResult.status === 'fulfilled' && valuationResult.value) {
                const rawVal = valuationResult.value;
                const valObj = rawVal?.data ?? rawVal;
                setValuationData(valObj);
                setValuationError(null);
            } else if (valuationResult.status === 'rejected') {
                console.warn('Inventory Valuation Breakdown API notice:', valuationResult.reason);
                setValuationError(valuationResult.reason?.message || 'Failed to load inventory valuation breakdown');
                setValuationData(null);
            }

            if (hadError && errorMsg) {
                setError(errorMsg);
            } else {
                setLastSyncTime(new Date());
            }
        } catch (err) {
            if (currentSeq === reqSeqRef.current) {
                setError(err?.message || 'Unable to connect to dashboard API');
            }
        } finally {
            if (currentSeq === reqSeqRef.current) {
                setLoading(false);
                setRefreshing(false);
                isRefreshingRef.current = false;
            }
        }
    }, []);

    // Initial load and filter/year change trigger
    useEffect(() => {
        fetchAllDashboardData(selectedStore, dateFilter, selectedYear);
    }, [selectedStore, dateFilter, selectedYear, fetchAllDashboardData]);

    const handleCommonFilterChange = (val) => {
        setDateFilter(val);
        setTxPage(1);
    };

    const handleYearChange = (yr) => {
        setSelectedYear(Number(yr));
        setTxPage(1);
    };

    const handleManualRefresh = () => {
        if (refreshing || isRefreshingRef.current) return;
        fetchAllDashboardData(selectedStore, dateFilter, selectedYear, true);
    };

    // Store label
    const selectedStoreLabel = useMemo(() => {
        if (!selectedStore) return 'All Stores';
        const found = stores.find((s) => String(s.id) === String(selectedStore));
        return found ? found.name : `Store #${selectedStore}`;
    }, [selectedStore, stores]);

    // Store list for Store-wise Sales Summary table
    const effectiveStoresSummary = useMemo(() => {
        if (Array.isArray(summary?.stores_summary) && summary.stores_summary.length > 0) {
            return summary.stores_summary;
        }
        if (Array.isArray(storesSummary) && storesSummary.length > 0) {
            return storesSummary;
        }
        return [];
    }, [summary?.stores_summary, storesSummary]);

    const totalStoreCount = effectiveStoresSummary.length;

    // Calculate today's orders count from selectedStoreSummary or stores_summary if available
    const todayOrdersCount = useMemo(() => {
        if (selectedStore && selectedStoreSummary?.today_orders_count !== undefined && selectedStoreSummary?.today_orders_count !== null) {
            return Number(selectedStoreSummary.today_orders_count);
        }
        if (!effectiveStoresSummary || effectiveStoresSummary.length === 0) {
            return null;
        }
        if (!selectedStore) {
            return effectiveStoresSummary.reduce((acc, curr) => acc + Number(curr.orders_count || 0), 0);
        }
        const current = effectiveStoresSummary.find((s) => String(s.store_id) === String(selectedStore));
        return current ? Number(current.orders_count || 0) : null;
    }, [selectedStore, effectiveStoresSummary, selectedStoreSummary]);

    // Reset pagination when data count changes
    useEffect(() => {
        setStorePage(1);
    }, [totalStoreCount]);

    useEffect(() => {
        setTxPage(1);
    }, [transactions, selectedStore]);

    const totalStorePages = Math.max(1, Math.ceil(totalStoreCount / STORES_PER_PAGE));
    const paginatedStores = useMemo(() => {
        const start = (storePage - 1) * STORES_PER_PAGE;
        return effectiveStoresSummary.slice(start, start + STORES_PER_PAGE);
    }, [effectiveStoresSummary, storePage]);

    // ── Inventory Valuation Breakdown Data Extraction ──
    const valuationSummary = useMemo(() => {
        if (!valuationData) return null;
        const s = valuationData.summary || {};
        const totalItems = s.total_items ?? s.totalItems ?? s.item_count ?? s.items_count;
        const totalQuantity = s.total_quantity ?? s.totalQuantity ?? s.quantity;
        const totalCostValue = s.total_cost_value ?? s.totalCostValue ?? s.cost_value;
        const totalRetailValue = s.total_retail_value ?? s.totalRetailValue ?? s.retail_value;
        const grossProfit = s.potential_gross_profit ?? s.potentialGrossProfit ?? 
            (totalRetailValue !== null && totalCostValue !== null ? Number(totalRetailValue) - Number(totalCostValue) : null);
        const marginPct = s.potential_margin_percentage ?? s.potentialMarginPercentage ?? s.potential_margin_percent ??
            (totalRetailValue && Number(totalRetailValue) > 0 && grossProfit !== null ? (Number(grossProfit) / Number(totalRetailValue)) * 100 : null);

        return {
            total_items: totalItems != null ? Number(totalItems) : null,
            total_quantity: totalQuantity != null ? Number(totalQuantity) : null,
            total_cost_value: totalCostValue != null ? Number(totalCostValue) : null,
            total_retail_value: totalRetailValue != null ? Number(totalRetailValue) : null,
            potential_gross_profit: grossProfit != null ? Number(grossProfit) : null,
            potential_margin_percentage: marginPct != null ? Number(marginPct) : null,
        };
    }, [valuationData]);

    const valuationStores = useMemo(() => {
        if (!valuationData) return [];
        const list = Array.isArray(valuationData.stores_breakdown)
            ? valuationData.stores_breakdown
            : Array.isArray(valuationData.stores)
            ? valuationData.stores
            : [];
        return list;
    }, [valuationData]);

    const valuationCategories = useMemo(() => {
        if (!valuationData) return [];
        const list = Array.isArray(valuationData.categories_breakdown)
            ? valuationData.categories_breakdown
            : Array.isArray(valuationData.categories)
            ? valuationData.categories
            : [];
        return list;
    }, [valuationData]);

    const getCategoryDisplayName = useCallback((cat) => {
        const rawName = cat?.category_name ?? cat?.categoryName ?? cat?.name;
        if (typeof rawName === 'string') {
            const trimmed = rawName.trim();
            if (trimmed && trimmed.toLowerCase() !== 'null' && trimmed.toLowerCase() !== 'undefined' && trimmed !== '—' && trimmed !== '-') {
                return trimmed;
            }
        }
        const catId = cat?.category_id ?? cat?.categoryId ?? cat?.id;
        if (catId !== null && catId !== undefined && Number(catId) > 0) {
            return `Category #${catId}`;
        }
        return 'Uncategorized';
    }, []);

    // Financial Metrics Calculation
    const financialMetrics = useMemo(() => {
        let revenue = 0;
        if (revenueVsCost?.revenue !== null && revenueVsCost?.revenue !== undefined) {
            revenue = Number(revenueVsCost.revenue);
        } else if (summary?.total_sales !== null && summary?.total_sales !== undefined) {
            revenue = Number(summary.total_sales);
        } else if (summary?.total_revenue !== null && summary?.total_revenue !== undefined) {
            revenue = Number(summary.total_revenue);
        }

        let cost = 0;
        if (revenueVsCost?.cost !== null && revenueVsCost?.cost !== undefined) {
            cost = Number(revenueVsCost.cost);
        } else if (summary?.total_cost !== null && summary?.total_cost !== undefined) {
            cost = Number(summary.total_cost);
        }

        const grossProfit = revenueVsCost?.gross_profit !== undefined && revenueVsCost?.gross_profit !== null
            ? Number(revenueVsCost.gross_profit)
            : (summary?.gross_profit !== undefined && summary?.gross_profit !== null
                ? Number(summary.gross_profit)
                : Math.round((revenue - cost) * 100) / 100);

        const grossMargin = revenueVsCost?.gross_margin_percentage !== undefined && revenueVsCost?.gross_margin_percentage !== null
            ? Number(revenueVsCost.gross_margin_percentage)
            : (summary?.gross_margin_percentage !== undefined && summary?.gross_margin_percentage !== null
                ? Number(summary.gross_margin_percentage)
                : (revenue > 0 ? Math.round(((grossProfit / revenue) * 100) * 100) / 100 : 0));

        const markup = cost > 0 ? Math.round(((grossProfit / cost) * 100) * 100) / 100 : 0;

        return {
            revenue,
            cost,
            grossProfit,
            grossMargin,
            markup,
        };
    }, [revenueVsCost, summary]);

    // Period metadata for charts
    const overviewMeta = useMemo(() => {
        return getMonthMeta(overviewChartPeriod, selectedYear);
    }, [overviewChartPeriod, selectedYear]);

    const revCostMeta = useMemo(() => {
        return getMonthMeta(revCostChartPeriod, selectedYear);
    }, [revCostChartPeriod, selectedYear]);

    // ── Monthly Sales Chart Data (12 Months for Yearly, or 1–DaysInMonth for Monthly) ──
    const sortedOverviewData = useMemo(() => {
        if (overviewChartPeriod === 'this_year' || (typeof overviewChartPeriod === 'string' && /^\d{4}$/.test(overviewChartPeriod.trim()))) {
            const yearlyData = CALENDAR_MONTHS.map((m) => ({
                month: m.short,
                shortMonth: m.short,
                fullMonth: m.full,
                monthName: m.full,
                name: m.short,
                sales: 0,
            }));

            if (Array.isArray(overviewData)) {
                overviewData.forEach((item) => {
                    if (!item) return;
                    const rawMonth = item.month ?? item.date ?? item.name;
                    const idx = getCalendarMonthIndex(rawMonth);
                    if (idx >= 0 && idx < 12) {
                        const rawSales = item.sales ?? item.revenue ?? item.total ?? item.amount;
                        const numSales = Number(rawSales);
                        if (!isNaN(numSales) && numSales >= 0) {
                            yearlyData[idx].sales = numSales;
                        }
                    }
                });
            }

            return yearlyData;
        }

        const { year, monthIndex, short: monthShort, daysInMonth } = overviewMeta;
        const dailyData = [];

        for (let d = 1; d <= daysInMonth; d++) {
            const dayPad = String(d).padStart(2, '0');
            dailyData.push({
                day: d,
                month: dayPad,
                shortMonth: dayPad,
                fullMonth: `${dayPad} ${monthShort} ${year}`,
                monthName: `${dayPad} ${monthShort}`,
                name: dayPad,
                date: `${year}-${String(monthIndex + 1).padStart(2, '0')}-${dayPad}`,
                sales: 0,
            });
        }

        if (Array.isArray(overviewData) && overviewData.length > 0) {
            overviewData.forEach((item) => {
                if (!item) return;
                let dayNum = null;
                const rawDate = item.date ?? item.created_at;
                if (rawDate) {
                    try {
                        const dt = new Date(rawDate);
                        if (!isNaN(dt.getTime()) && dt.getFullYear() === year && dt.getMonth() === monthIndex) {
                            dayNum = dt.getDate();
                        }
                    } catch (_) {}
                }
                if (dayNum === null) {
                    dayNum = parseCalendarDay(item.month ?? item.day ?? item.name ?? item.date);
                }
                if (dayNum !== null && dayNum >= 1 && dayNum <= daysInMonth) {
                    const s = Number(item.sales ?? item.revenue ?? item.total ?? item.amount ?? 0);
                    if (!isNaN(s) && s > 0) {
                        dailyData[dayNum - 1].sales += s;
                    }
                }
            });
        }

        const totalDailySales = dailyData.reduce((acc, d) => acc + d.sales, 0);
        if (totalDailySales === 0 && overviewChartPeriod === 'this_month' && summary?.monthly_sales > 0) {
            const today = Math.min(new Date().getDate(), daysInMonth);
            dailyData[today - 1].sales = Number(summary.monthly_sales);
        }

        return dailyData;
    }, [overviewChartPeriod, overviewData, overviewMeta, summary]);

    const overviewXAxisTicks = useMemo(() => {
        if (overviewChartPeriod === 'this_year' || (typeof overviewChartPeriod === 'string' && /^\d{4}$/.test(overviewChartPeriod.trim()))) {
            return undefined;
        }
        return getMilestoneTicks(overviewMeta.daysInMonth);
    }, [overviewChartPeriod, overviewMeta]);

    const annualSalesTotal = useMemo(() => {
        return sortedOverviewData.reduce((acc, curr) => acc + (Number(curr.sales) || 0), 0);
    }, [sortedOverviewData]);

    // ── Monthly Revenue vs Cost Chart Data (12 Months or 1-DaysInMonth Grouped Bars) ──
    const monthlyRevVsCostData = useMemo(() => {
        const activeRcOverview = rcOverviewData !== null ? rcOverviewData : overviewData;

        // 1. When viewing "This Year" or specific year: 12 Calendar Months (Jan – Dec)
        if (revCostChartPeriod === 'this_year' || (typeof revCostChartPeriod === 'string' && /^\d{4}$/.test(revCostChartPeriod.trim()))) {
            const monthlyData = CALENDAR_MONTHS.map((m) => ({
                month: m.short,
                shortMonth: m.short,
                fullMonth: m.full,
                monthName: m.full,
                name: m.short,
                revenue: 0,
                cost: 0,
                grossProfit: 0,
                grossMargin: 0,
            }));

            const rawMonthly = Array.isArray(revenueVsCost?.monthly)
                ? revenueVsCost.monthly
                : Array.isArray(revenueVsCost?.data)
                ? revenueVsCost.data
                : [];

            if (rawMonthly.length > 0) {
                rawMonthly.forEach((item) => {
                    if (!item) return;
                    const idx = getCalendarMonthIndex(item.month ?? item.date ?? item.name);
                    if (idx >= 0 && idx < 12) {
                        const c = Number(item.cost ?? item.cogs ?? 0);
                        if (!isNaN(c) && c >= 0) {
                            monthlyData[idx].cost = c;
                        }
                        const r = Number(item.revenue ?? item.sales ?? 0);
                        if (!isNaN(r) && r >= 0) {
                            monthlyData[idx].revenue = r;
                        }
                    }
                });
            } else {
                const candidates = [yearlyOverviewData, activeRcOverview, sortedOverviewData];
                let populated = false;

                for (const list of candidates) {
                    if (Array.isArray(list) && list.length > 0) {
                        list.forEach((item) => {
                            if (!item) return;
                            const idx = getCalendarMonthIndex(item.month ?? item.date ?? item.name);
                            if (idx >= 0 && idx < 12) {
                                const s = Number(item.sales ?? item.revenue ?? item.total ?? item.amount ?? 0);
                                if (!isNaN(s) && s > 0) {
                                    monthlyData[idx].revenue += s;
                                    populated = true;
                                }
                            }
                        });
                        if (populated) break;
                    }
                }

                let totalYearRevenue = monthlyData.reduce((sum, d) => sum + d.revenue, 0);
                const totalYearCost = financialMetrics.cost;

                if (totalYearRevenue === 0 && financialMetrics.revenue > 0) {
                    const currentMonthIdx = Math.min(Math.max(0, new Date().getMonth()), 11);
                    monthlyData[currentMonthIdx].revenue = financialMetrics.revenue;
                    totalYearRevenue = financialMetrics.revenue;
                }

                if (totalYearRevenue > 0 && totalYearCost > 0) {
                    const hasExplicitCosts = monthlyData.some((d) => d.cost > 0);
                    if (!hasExplicitCosts) {
                        monthlyData.forEach((d) => {
                            if (d.revenue > 0) {
                                d.cost = Math.round(((d.revenue / totalYearRevenue) * totalYearCost) * 100) / 100;
                            } else {
                                d.cost = 0;
                            }
                        });

                        const sumCosts = monthlyData.reduce((sum, d) => sum + d.cost, 0);
                        const drift = Math.round((totalYearCost - sumCosts) * 100) / 100;
                        if (drift !== 0) {
                            const topRevMonth = monthlyData.reduce((prev, curr) => (curr.revenue > prev.revenue ? curr : prev), monthlyData[0]);
                            if (topRevMonth && topRevMonth.revenue > 0) {
                                topRevMonth.cost = Math.round((topRevMonth.cost + drift) * 100) / 100;
                            }
                        }
                    }
                } else if (totalYearRevenue === 0 && totalYearCost > 0) {
                    const currentMonthIdx = Math.min(Math.max(0, new Date().getMonth()), 11);
                    monthlyData[currentMonthIdx].cost = totalYearCost;
                }
            }

            monthlyData.forEach((d) => {
                d.grossProfit = Math.round((d.revenue - d.cost) * 100) / 100;
                d.grossMargin = d.revenue > 0 ? Math.round(((d.grossProfit / d.revenue) * 100) * 100) / 100 : 0;
            });

            return monthlyData;
        }

        // 2. When viewing "This Month" or "Last Month": Complete calendar dates
        const { year, monthIndex, short: monthShort, daysInMonth } = revCostMeta;
        const dailyData = [];

        for (let d = 1; d <= daysInMonth; d++) {
            const dayPad = String(d).padStart(2, '0');
            dailyData.push({
                day: d,
                month: dayPad,
                shortMonth: dayPad,
                fullMonth: `${dayPad} ${monthShort} ${year}`,
                monthName: `${dayPad} ${monthShort}`,
                name: dayPad,
                date: `${year}-${String(monthIndex + 1).padStart(2, '0')}-${dayPad}`,
                revenue: 0,
                cost: 0,
                grossProfit: 0,
                grossMargin: 0,
            });
        }

        const rawDaily = Array.isArray(revenueVsCost?.daily)
            ? revenueVsCost.daily
            : Array.isArray(revenueVsCost?.data)
            ? revenueVsCost.data
            : [];

        if (rawDaily.length > 0) {
            rawDaily.forEach((item) => {
                if (!item) return;
                const dayNum = parseCalendarDay(item.date ?? item.day ?? item.month ?? item.name);
                if (dayNum !== null && dayNum >= 1 && dayNum <= daysInMonth) {
                    const r = Number(item.revenue ?? item.sales ?? 0);
                    if (!isNaN(r) && r >= 0) dailyData[dayNum - 1].revenue = r;
                    const c = Number(item.cost ?? item.cogs ?? 0);
                    if (!isNaN(c) && c >= 0) dailyData[dayNum - 1].cost = c;
                }
            });
        } else {
            const candidateList = Array.isArray(activeRcOverview) && activeRcOverview.length > 0
                ? activeRcOverview
                : (revCostChartPeriod === overviewChartPeriod ? sortedOverviewData : []);

            if (Array.isArray(candidateList) && candidateList.length > 0) {
                candidateList.forEach((item) => {
                    if (!item) return;
                    let dayNum = null;
                    const rawDate = item.date ?? item.created_at;
                    if (rawDate) {
                        try {
                            const dt = new Date(rawDate);
                            if (!isNaN(dt.getTime()) && dt.getFullYear() === year && dt.getMonth() === monthIndex) {
                                dayNum = dt.getDate();
                            }
                        } catch (_) {}
                    }
                    if (dayNum === null) {
                        dayNum = parseCalendarDay(item.month ?? item.day ?? item.name ?? item.date);
                    }
                    if (dayNum !== null && dayNum >= 1 && dayNum <= daysInMonth) {
                        const s = Number(item.sales ?? item.revenue ?? item.total ?? item.amount ?? 0);
                        if (!isNaN(s) && s > 0) {
                            dailyData[dayNum - 1].revenue += s;
                        }
                    }
                });
            }

            let totalPeriodRev = dailyData.reduce((sum, d) => sum + d.revenue, 0);
            const periodCost = Number(revenueVsCost?.cost !== null && revenueVsCost?.cost !== undefined ? revenueVsCost.cost : financialMetrics.cost);

            if (totalPeriodRev === 0 && financialMetrics.revenue > 0) {
                const targetDay = revCostChartPeriod === 'this_month' ? Math.min(new Date().getDate(), daysInMonth) : daysInMonth;
                dailyData[targetDay - 1].revenue = financialMetrics.revenue;
                totalPeriodRev = financialMetrics.revenue;
            }

            if (totalPeriodRev > 0 && periodCost > 0) {
                const hasExplicitCosts = dailyData.some((d) => d.cost > 0);
                if (!hasExplicitCosts) {
                    dailyData.forEach((d) => {
                        if (d.revenue > 0) {
                            d.cost = Math.round(((d.revenue / totalPeriodRev) * periodCost) * 100) / 100;
                        } else {
                            d.cost = 0;
                        }
                    });

                    const sumCosts = dailyData.reduce((sum, d) => sum + d.cost, 0);
                    const drift = Math.round((periodCost - sumCosts) * 100) / 100;
                    if (drift !== 0) {
                        const topRevDay = dailyData.reduce((prev, curr) => (curr.revenue > prev.revenue ? curr : prev), dailyData[0]);
                        if (topRevDay && topRevDay.revenue > 0) {
                            topRevDay.cost = Math.round((topRevDay.cost + drift) * 100) / 100;
                        }
                    }
                }
            } else if (totalPeriodRev === 0 && periodCost > 0) {
                const targetDay = revCostChartPeriod === 'this_month' ? Math.min(new Date().getDate(), daysInMonth) : daysInMonth;
                dailyData[targetDay - 1].cost = periodCost;
            }
        }

        dailyData.forEach((d) => {
            d.grossProfit = Math.round((d.revenue - d.cost) * 100) / 100;
            d.grossMargin = d.revenue > 0 ? Math.round(((d.grossProfit / d.revenue) * 100) * 100) / 100 : 0;
        });

        return dailyData;
    }, [revCostChartPeriod, rcOverviewData, overviewData, sortedOverviewData, yearlyOverviewData, revenueVsCost, financialMetrics, revCostMeta]);

    const revCostXAxisTicks = useMemo(() => {
        if (revCostChartPeriod === 'this_year' || (typeof revCostChartPeriod === 'string' && /^\d{4}$/.test(revCostChartPeriod.trim()))) {
            return undefined;
        }
        return getMilestoneTicks(revCostMeta.daysInMonth);
    }, [revCostChartPeriod, revCostMeta]);

    const effectiveRevCostMetrics = useMemo(() => {
        const sumRev = monthlyRevVsCostData.reduce((acc, d) => acc + (Number(d.revenue) || 0), 0);
        const sumCost = monthlyRevVsCostData.reduce((acc, d) => acc + (Number(d.cost) || 0), 0);

        let rev = sumRev;
        let cost = sumCost;

        if (rev === 0 && financialMetrics.revenue > 0) {
            rev = financialMetrics.revenue;
        }
        if (cost === 0 && financialMetrics.cost > 0) {
            cost = financialMetrics.cost;
        }

        const grossProfit = Math.round((rev - cost) * 100) / 100;
        const grossMargin = rev > 0 ? Math.round(((grossProfit / rev) * 100) * 100) / 100 : 0;
        const markup = cost > 0 ? Math.round(((grossProfit / cost) * 100) * 100) / 100 : 0;

        return {
            revenue: rev,
            cost: cost,
            grossProfit,
            grossMargin,
            markup,
        };
    }, [monthlyRevVsCostData, financialMetrics]);

    const revAxisMax = useMemo(() => {
        const dataMax = Math.max(...monthlyRevVsCostData.map((d) => Number(d.revenue) || 0), 0);
        return getNiceAxisMax(dataMax > 0 ? dataMax : (effectiveRevCostMetrics.revenue || 1000), 1000);
    }, [monthlyRevVsCostData, effectiveRevCostMetrics.revenue]);

    const costAxisMax = useMemo(() => {
        const dataMax = Math.max(...monthlyRevVsCostData.map((d) => Number(d.cost) || 0), 0);
        return getNiceAxisMax(dataMax > 0 ? dataMax : (effectiveRevCostMetrics.cost || 500), 500);
    }, [monthlyRevVsCostData, effectiveRevCostMetrics.cost]);

    const isRevCostYearly = useMemo(() => {
        return revCostChartPeriod === 'this_year' || (typeof revCostChartPeriod === 'string' && /^\d{4}$/.test(revCostChartPeriod.trim()));
    }, [revCostChartPeriod]);

    const revCostChartLayout = useMemo(() => {
        const isYearly = isRevCostYearly;
        const count = monthlyRevVsCostData?.length || (isYearly ? 12 : 31);

        if (isYearly) {
            return {
                isYearly: true,
                barGap: 2,
                barCategoryGap: '16%',
                maxBarSize: 22,
                minPointSize: 2,
            };
        }

        return {
            isYearly: false,
            barGap: 1,
            barCategoryGap: count > 28 ? 2 : 4,
            maxBarSize: 14,
            minPointSize: 3,
        };
    }, [isRevCostYearly, monthlyRevVsCostData?.length]);

    // ── Dedicated Tooltip Display for Revenue vs Cost Chart ──
    const renderRevCostTooltip = useCallback(({ active, payload, label }) => {
        if (!active || !payload || !payload.length) return null;
        const dataItem = payload[0]?.payload;
        const dateLabel = dataItem?.fullMonth || dataItem?.date || (dataItem?.month ? `${dataItem.month}` : label);
        const revVal = Number(dataItem?.revenue ?? 0);
        const costVal = Number(dataItem?.cost ?? 0);

        return (
            <div
                style={{
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: 8,
                    boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                    padding: '10px 14px',
                    fontSize: 12,
                    lineHeight: 1.5,
                    minWidth: 170,
                }}
            >
                <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: 6, borderBottom: '1px solid #f1f5f9', paddingBottom: 4 }}>
                    {dateLabel}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, color: '#2563eb', marginBottom: 3 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#2563eb', display: 'inline-block' }} />
                        <span>Revenue:</span>
                    </span>
                    <span style={{ fontWeight: 700 }}>{formatCurrency(revVal)}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, color: '#ef4444' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444', display: 'inline-block' }} />
                        <span>Cost:</span>
                    </span>
                    <span style={{ fontWeight: 700 }}>{formatCurrency(costVal)}</span>
                </div>
            </div>
        );
    }, []);

    // Dynamic Subtitles and Headings
    const totalSalesSubtitle = useMemo(() => {
        return activeDateBounds.label;
    }, [activeDateBounds.label]);

    const totalRevenueSubtitle = useMemo(() => {
        return activeDateBounds.label;
    }, [activeDateBounds.label]);

    const overviewChartHeading = useMemo(() => {
        const isCurrentYear = selectedYear === calendarYear;
        if (overviewChartPeriod === 'this_month') {
            return isCurrentYear ? 'This Month Sales' : `${overviewMeta.full} Sales`;
        }
        if (overviewChartPeriod === 'last_month') {
            return isCurrentYear ? 'Last Month Sales' : `${overviewMeta.full} Sales`;
        }
        return isCurrentYear ? 'This Year Sales' : `${selectedYear} Sales`;
    }, [overviewChartPeriod, selectedYear, calendarYear, overviewMeta.full]);

    const revCostChartHeading = useMemo(() => {
        const isCurrentYear = selectedYear === calendarYear;
        if (revCostChartPeriod === 'this_month') {
            return isCurrentYear ? 'This Month Revenue vs Cost' : `${revCostMeta.full} Revenue vs Cost`;
        }
        if (revCostChartPeriod === 'last_month') {
            return isCurrentYear ? 'Last Month Revenue vs Cost' : `${revCostMeta.full} Revenue vs Cost`;
        }
        return isCurrentYear ? 'This Year Revenue vs Cost' : `${selectedYear} Revenue vs Cost`;
    }, [revCostChartPeriod, selectedYear, calendarYear, revCostMeta.full]);

    const totalSalesKpiAmount = useMemo(() => {
        const overviewSum = sortedOverviewData.reduce((acc, curr) => acc + (Number(curr.sales) || 0), 0);
        if (overviewChartPeriod === 'this_year') {
            if (overviewSum > 0) return overviewSum;
            if (summary?.total_sales !== null && summary?.total_sales !== undefined) {
                return Number(summary.total_sales);
            }
            return overviewSum;
        }
        if (overviewChartPeriod === 'this_month') {
            if (overviewSum > 0) return overviewSum;
            if (summary?.monthly_sales !== null && summary?.monthly_sales !== undefined) {
                return Number(summary.monthly_sales);
            }
            return overviewSum;
        }
        return overviewSum;
    }, [overviewChartPeriod, sortedOverviewData, summary]);

    const totalRevenueKpiAmount = useMemo(() => {
        return effectiveRevCostMetrics.revenue;
    }, [effectiveRevCostMetrics]);

    // ── Filter Transactions based on Common Date Filter and Year ──
    const filteredTransactions = useMemo(() => {
        if (!transactions || transactions.length === 0) return [];

        const { startDate, endDate } = activeDateBounds;
        if (!startDate || !endDate) return transactions;

        const startTimestamp = new Date(`${startDate}T00:00:00`).getTime();
        const endTimestamp = new Date(`${endDate}T23:59:59`).getTime();

        return transactions.filter((tx) => {
            const raw = tx.created_at || tx.order_date || tx.date || tx.updated_at;
            if (!raw) return false;
            const t = new Date(raw).getTime();
            if (isNaN(t)) return false;
            return t >= startTimestamp && t <= endTimestamp;
        });
    }, [transactions, activeDateBounds]);

    const totalTxPages = Math.max(1, Math.ceil(filteredTransactions.length / txPageSize));
    const safeTxPage = Math.min(txPage, totalTxPages);

    useEffect(() => {
        if (txPage > totalTxPages) {
            setTxPage(totalTxPages);
        }
    }, [txPage, totalTxPages]);

    const paginatedTransactions = useMemo(() => {
        const start = (safeTxPage - 1) * txPageSize;
        return filteredTransactions.slice(start, start + txPageSize);
    }, [filteredTransactions, safeTxPage, txPageSize]);

    // ── Invoice Receipt View Handler ──
    const handleOpenReceipt = async (tx) => {
        setSelectedReceiptTx(tx);
        setReceiptModalOpen(true);
        setReceiptLoading(true);
        setReceiptError(null);
        setReceiptInvoiceData(null);

        const invoiceId = tx.invoice_id || tx.id;
        const orderId = tx.order_id || tx.id;

        try {
            let invData = null;
            if (invoiceId) {
                try {
                    invData = await getInvoiceById(invoiceId);
                } catch (e) {
                    console.warn('Could not fetch invoice by invoiceId, trying orderId...', e);
                }
            }
            if (!invData && orderId) {
                try {
                    invData = await getInvoiceByOrderId(orderId);
                } catch (e) {
                    console.warn('Could not fetch invoice by orderId, trying getOrderById...', e);
                }
            }
            if (!invData && orderId) {
                try {
                    const ord = await getOrderById(orderId);
                    if (ord) invData = ord;
                } catch (e) {
                    console.warn('Could not fetch order by orderId...', e);
                }
            }
            setReceiptInvoiceData(invData || tx);
        } catch (err) {
            setReceiptError(err?.message || 'Failed to fetch invoice details');
            setReceiptInvoiceData(tx);
        } finally {
            setReceiptLoading(false);
        }
    };

    const receiptLineItems = useMemo(() => {
        if (!receiptInvoiceData && !selectedReceiptTx) return [];
        const source = receiptInvoiceData || selectedReceiptTx;
        const items = source.items || source.order_items || source.order?.items;
        if (Array.isArray(items) && items.length > 0) {
            return items;
        }
        const fallbackAmt = Number(source.amount ?? source.total_amount ?? 0);
        return [
            {
                product_name: 'Retail Goods / Invoice Order',
                sku: 'GEN-ITEM',
                quantity: 1,
                unit_price: fallbackAmt,
                total_amount: fallbackAmt,
            },
        ];
    }, [receiptInvoiceData, selectedReceiptTx]);

    const receiptAmounts = useMemo(() => {
        const source = receiptInvoiceData || selectedReceiptTx || {};
        const grandTotal = Number(source.amount ?? source.total_amount ?? 0);
        const subtotal = Number(source.subtotal ?? source.sub_total ?? (grandTotal > 0 ? grandTotal * 0.847 : 0));
        const discount = Number(source.discount_amount ?? source.discount ?? 0);
        const cgst = Number(source.cgst_amount ?? (grandTotal > 0 ? (grandTotal - subtotal) / 2 : 0));
        const sgst = Number(source.sgst_amount ?? (grandTotal > 0 ? (grandTotal - subtotal) / 2 : 0));
        const igst = Number(source.igst_amount ?? 0);

        return {
            subtotal,
            discount,
            cgst,
            sgst,
            igst,
            grandTotal: grandTotal || subtotal,
        };
    }, [receiptInvoiceData, selectedReceiptTx]);

    const receiptStatus = useMemo(() => {
        return parseTransactionStatuses(receiptInvoiceData || selectedReceiptTx);
    }, [receiptInvoiceData, selectedReceiptTx]);

    return (
        <PageContainer className="dashboard-page">
            {/* ── Top Header Area with Common Date Filter & Controls ── */}
            <PageHeader
                title="Dashboard"
                subtitle="Overview of your store performance and key metrics"
                icon={<BsGrid1X2Fill />}
                actions={
                    <div className="dashboard-header-controls">
                        {/* Store Selector */}
                        {stores.length > 0 && (
                            <div className="dashboard-header-control-item store-selector-wrapper">
                                <BsShop className="control-icon" />
                                <select
                                    className="dashboard-header-select"
                                    value={selectedStore}
                                    onChange={(e) => setSelectedStore(e.target.value)}
                                    aria-label="Filter by store"
                                >
                                    <option value="">All Stores</option>
                                    {stores.map((s) => (
                                        <option key={s.id} value={s.id}>
                                            {s.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {/* Common Date Range Dropdown */}
                        <div className="dashboard-header-control-item date-filter-wrapper">
                            <BsCalendar3 className="control-icon" />
                            <select
                                id="common-date-filter-select"
                                className="dashboard-header-select date-range-select"
                                value={dateFilter}
                                onChange={(e) => handleCommonFilterChange(e.target.value)}
                                aria-label="Select Date Filter"
                            >
                                <option value="this_year">This Year</option>
                                <option value="this_month">This Month</option>
                                <option value="last_month">Last Month</option>
                            </select>
                        </div>

                        {/* Year Dropdown */}
                        <div className="dashboard-header-control-item year-filter-wrapper">
                            <BsCalendar3 className="control-icon" />
                            <select
                                id="dashboard-year-select"
                                className="dashboard-header-select year-select"
                                value={selectedYear}
                                onChange={(e) => handleYearChange(Number(e.target.value))}
                                aria-label="Select Year"
                            >
                                {availableYears.map((yr) => (
                                    <option key={yr} value={yr}>
                                        {yr}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Refresh Button */}
                        <button
                            type="button"
                            className={`dashboard-sync-btn ${refreshing ? 'spinning' : ''}`}
                            onClick={handleManualRefresh}
                            disabled={refreshing}
                            aria-busy={refreshing}
                            title={refreshing ? 'Refreshing dashboard data...' : (lastSyncTime ? `Last refreshed: ${formatSyncTime(lastSyncTime)}` : 'Click to refresh data')}
                            aria-label="Refresh Dashboard Data"
                        >
                            <BsArrowRepeat />
                            <span className="sync-text">{refreshing ? 'Refreshing...' : 'Refresh'}</span>
                        </button>
                    </div>
                }
            />

            {/* Error Banner */}
            {error && (
                <div className="dashboard-error-banner">
                    <div className="dashboard-error-text">
                        <BsExclamationCircleFill size={16} />
                        <span>{error}</span>
                    </div>
                    <button
                        type="button"
                        className="dashboard-retry-btn"
                        onClick={handleManualRefresh}
                    >
                        Retry
                    </button>
                </div>
            )}

            {/* ── Financial Performance Summary Cards (5 Cards) ── */}
            <KpiGrid columns={5} ariaLabel="Financial Performance Indicators">
                {/* 1. Total Sales */}
                <KpiCard
                    variant="total-sales"
                    title="Total Sales"
                    value={formatCompactValue(totalSalesKpiAmount, true)}
                    subtitle={totalSalesSubtitle}
                    subtitleIcon={<BsCalendar3 style={{ display: 'inline', fontSize: 10 }} />}
                    subtitleColor="#2563eb"
                    icon={<BsCashStack />}
                    loading={loading}
                    active={selectedKpiChart === 'sales'}
                    onClick={() => handleKpiChartSelect('sales')}
                    aria-pressed={selectedKpiChart === 'sales'}
                    tooltip={`Total Sales: ${formatExactCurrency(totalSalesKpiAmount)} (${totalSalesSubtitle}) — Click to highlight Sales chart`}
                />

                {/* 2. Total Revenue */}
                <KpiCard
                    variant="revenue"
                    title="Total Revenue"
                    value={formatCompactValue(totalRevenueKpiAmount, true)}
                    subtitle={totalRevenueSubtitle}
                    subtitleIcon={<BsArrowUp style={{ display: 'inline' }} />}
                    subtitleColor="#10b981"
                    icon={<BsCashStack />}
                    loading={loading}
                    active={selectedKpiChart === 'revenue'}
                    onClick={() => handleKpiChartSelect('revenue')}
                    aria-pressed={selectedKpiChart === 'revenue'}
                    tooltip={`Total Revenue: ${formatExactCurrency(totalRevenueKpiAmount)} (${totalRevenueSubtitle}) — Click to highlight Revenue vs Cost chart`}
                />

                {/* 3. Total Cost (COGS) */}
                <KpiCard
                    variant="cost"
                    title="Total Cost (COGS)"
                    value={formatCompactValue(financialMetrics.cost, true)}
                    subtitle="Click for Details"
                    subtitleColor="#64748b"
                    icon={<BsTagFill />}
                    loading={loading}
                    onClick={() => setActiveMetricModal('cost')}
                    tooltip={`Total Cost (COGS): ${formatExactCurrency(financialMetrics.cost)} (${totalRevenueSubtitle})`}
                />

                {/* 4. Gross Profit */}
                <KpiCard
                    variant="profit"
                    title="Gross Profit"
                    value={formatShortIndianCurrency(financialMetrics.grossProfit)}
                    valueColor={financialMetrics.grossProfit >= 0 ? '#059669' : '#dc2626'}
                    subtitle="Click for Details"
                    subtitleColor="#64748b"
                    icon={<BsGraphUpArrow />}
                    loading={loading}
                    onClick={() => setActiveMetricModal('profit')}
                    onMouseEnter={(e) => showAmountTooltip(e, formatExactCurrency(financialMetrics.grossProfit))}
                    onMouseLeave={hideAmountTooltip}
                    onFocus={(e) => showAmountTooltip(e, formatExactCurrency(financialMetrics.grossProfit))}
                    onBlur={hideAmountTooltip}
                    aria-label={`Gross Profit ${formatShortIndianCurrency(financialMetrics.grossProfit)} (${formatExactCurrency(financialMetrics.grossProfit)})`}
                    tooltip={`Gross Profit: ${formatExactCurrency(financialMetrics.grossProfit)} (${totalRevenueSubtitle})`}
                />

                {/* 5. Gross Profit Margin (%) */}
                <KpiCard
                    variant="margin"
                    title="Gross Profit Margin"
                    value={`${financialMetrics.grossMargin.toFixed(1)}%`}
                    subtitle="Click for Details"
                    subtitleColor="#64748b"
                    icon={<BsPercent />}
                    loading={loading}
                    onClick={() => setActiveMetricModal('margin')}
                    tooltip={`Gross Profit Margin: ${financialMetrics.grossMargin.toFixed(2)}% (Markup: ${financialMetrics.markup.toFixed(2)}%) (${totalRevenueSubtitle})`}
                />
            </KpiGrid>

            {/* ── Operational Quick Metrics Strip ── */}
            <section className="operational-strip" aria-label="Operational Metrics">
                <Link
                    to="/invoices"
                    className="op-card"
                    title={`Today's Sales: ${formatExactCurrency(summary?.today_sales ?? 0)}`}
                >
                    <div className="op-icon sales"><BsCart3 /></div>
                    <div className="op-info">
                        <span className="op-label">Today's Sales</span>
                        <span className="op-val">{formatCompactValue(summary?.today_sales ?? 0, true)}</span>
                        <span className="op-sub">Today</span>
                    </div>
                </Link>

                <Link
                    to="/reports"
                    className="op-card"
                    title={`Monthly Sales: ${formatExactCurrency(summary?.monthly_sales ?? 0)}`}
                >
                    <div className="op-icon monthly"><BsCashStack /></div>
                    <div className="op-info">
                        <span className="op-label">Monthly Sales</span>
                        <span className="op-val">{formatCompactValue(summary?.monthly_sales ?? 0, true)}</span>
                        <span className="op-sub">{dateFilter === 'this_year' ? (selectedYear === calendarYear ? 'Current month' : `${selectedYear} monthly`) : overviewMeta.full}</span>
                    </div>
                </Link>

                <Link
                    to="/products"
                    className="op-card"
                    title={`Products Sold: ${formatExactNumber(summary?.products_sold ?? 0)} units`}
                >
                    <div className="op-icon products"><BsBox /></div>
                    <div className="op-info">
                        <span className="op-label">Products Sold</span>
                        <span className="op-val">{formatCompactValue(summary?.products_sold ?? 0, false)}</span>
                        <span className="op-sub">Units sold</span>
                    </div>
                </Link>

                <Link
                    to="/customers"
                    className="op-card"
                    title={`Total Customers: ${formatExactNumber(summary?.total_customers ?? 0)} registered`}
                >
                    <div className="op-icon customers"><BsPeopleFill /></div>
                    <div className="op-info">
                        <span className="op-label">Total Customers</span>
                        <span className="op-val">{formatCompactValue(summary?.total_customers ?? 0, false)}</span>
                        <span className="op-sub">Registered customers</span>
                    </div>
                </Link>

                <Link
                    to="/inventory"
                    className="op-card"
                    title={`Low Stock Products: ${formatExactNumber(summary?.low_stock_products ?? 0)} items`}
                >
                    <div className="op-icon lowstock"><BsBoxSeam /></div>
                    <div className="op-info">
                        <span className="op-label">Low Stock Products</span>
                        <span className="op-val">{formatCompactValue(summary?.low_stock_products ?? 0, false)}</span>
                        <span className="op-sub">Manage inventory &rarr;</span>
                    </div>
                </Link>
            </section>

            {/* ── Charts Row (2 Columns) ── */}
            <section className="charts-row">
                {/* 1. Monthly Sales Chart */}
                <div
                    ref={salesChartRef}
                    id="sales-revenue-card"
                    className={`dashboard-card ${selectedKpiChart === 'sales' ? 'chart-card-active chart-card-active-sales' : ''}`.trim()}
                    data-chart-selected={selectedKpiChart === 'sales' ? 'true' : 'false'}
                >
                    <div className="dashboard-card-header">
                        <div className="card-title-group">
                            <div className="card-header-icon blue">
                                <BsBarChartFill />
                            </div>
                            <div>
                                <h3 className="card-title">{overviewChartHeading}</h3>
                            </div>
                        </div>
                        {selectedKpiChart === 'sales' && (
                            <span className="chart-active-badge sales">Selected: Total Sales</span>
                        )}
                    </div>

                    <div className="chart-content-wrap">
                        {loading ? (
                            <div className="skeleton-box" style={{ width: '100%', height: '100%' }} />
                        ) : sortedOverviewData.length === 0 ? (
                            <div className="empty-state-card">
                                <BsBarChartFill className="empty-state-icon" />
                                <p className="empty-state-title">No Sales Data</p>
                                <p className="empty-state-sub">No sales recorded for the selected period.</p>
                            </div>
                        ) : (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                    data={sortedOverviewData}
                                    margin={{ top: 36, right: 16, left: 24, bottom: 8 }}
                                >
                                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                                    <XAxis
                                        dataKey="month"
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fill: '#64748b', fontSize: 11 }}
                                        ticks={overviewXAxisTicks}
                                        interval={0}
                                        tickFormatter={(val) => {
                                            if (overviewChartPeriod === 'this_year' || /^\d{4}$/.test(overviewChartPeriod)) return val;
                                            if (overviewXAxisTicks && overviewXAxisTicks.length > 0) {
                                                return overviewXAxisTicks.includes(val) ? val : '';
                                            }
                                            return val;
                                        }}
                                    />
                                    <YAxis
                                        axisLine={false}
                                        tickLine={false}
                                        width={68}
                                        tick={{ fill: '#64748b', fontSize: 11 }}
                                        tickFormatter={formatCompactCurrency}
                                        domain={[0, (dataMax) => (dataMax > 0 ? Math.ceil(dataMax * 1.35) : 100)]}
                                    />
                                    <Tooltip
                                        cursor={{ fill: 'rgba(37, 99, 235, 0.05)' }}
                                        labelFormatter={(label, payload) => payload?.[0]?.payload?.fullMonth || payload?.[0]?.payload?.monthName || label}
                                        formatter={(val) => [formatCurrency(val), 'Sales Revenue']}
                                        contentStyle={{
                                            borderRadius: 8,
                                            border: '1px solid #e2e8f0',
                                            boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                                            fontSize: 12,
                                        }}
                                    />
                                    <Bar
                                        dataKey="sales"
                                        radius={[4, 4, 0, 0]}
                                        maxBarSize={(overviewChartPeriod === 'this_year' || /^\d{4}$/.test(overviewChartPeriod)) ? 32 : 14}
                                        minPointSize={2}
                                        onClick={() => navigate('/invoices')}
                                        style={{ cursor: 'pointer' }}
                                    >
                                        {sortedOverviewData.map((entry, index) => (
                                            <Cell
                                                key={`month-cell-${index}`}
                                                fill={entry.sales > 0 ? '#2563eb' : '#e2e8f0'}
                                                stroke={entry.sales > 0 ? '#1d4ed8' : '#cbd5e1'}
                                                strokeWidth={1}
                                            />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        )}

                        {/* Accessible screen-reader data table */}
                        {(overviewChartPeriod === 'this_year' || /^\d{4}$/.test(overviewChartPeriod)) && (
                            <div className="sr-only" aria-label="12-Month Yearly Sales Data Table">
                                <table>
                                    <caption>Yearly sales revenue by calendar month</caption>
                                    <thead>
                                        <tr>
                                            {CALENDAR_MONTHS.map((m) => (
                                                <th key={m.short} scope="col">{m.full}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr>
                                            {sortedOverviewData.map((d) => (
                                                <td key={d.month}>{formatCurrency(d.sales)}</td>
                                            ))}
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>

                    <div className="chart-legend">
                        <span className="legend-item">
                            <span className="legend-dot" style={{ backgroundColor: '#2563eb' }} />
                            <span>Sales Revenue</span>
                        </span>
                        <span className="legend-item legend-total">
                            <span>{(overviewChartPeriod === 'this_year' || /^\d{4}$/.test(overviewChartPeriod)) ? 'Annual Total: ' : `${overviewMeta.short} Total: `}<strong>{formatCurrency(totalSalesKpiAmount)}</strong></span>
                        </span>
                    </div>
                </div>

                {/* 2. Monthly Revenue vs Cost Grouped Bar Chart (Restored Exactly) */}
                <div
                    ref={revCostChartRef}
                    className={`dashboard-card ${selectedKpiChart === 'revenue' ? 'chart-card-active chart-card-active-revenue' : ''}`.trim()}
                    id="revenue-vs-cost-card"
                    data-chart-selected={selectedKpiChart === 'revenue' ? 'true' : 'false'}
                >
                    <div className="dashboard-card-header">
                        <div className="card-title-group">
                            <div className="card-header-icon blue">
                                <BsBarChartFill />
                            </div>
                            <div>
                                <h3 className="card-title">{revCostChartHeading}</h3>
                            </div>
                        </div>
                        {selectedKpiChart === 'revenue' && (
                            <span className="chart-active-badge revenue">Selected: Total Revenue</span>
                        )}
                    </div>

                    <div className="chart-content-wrap">
                        {loading ? (
                            <div className="skeleton-box" style={{ width: '100%', height: '100%' }} />
                        ) : monthlyRevVsCostData.length === 0 ? (
                            <div className="empty-state-card">
                                <BsBarChartFill className="empty-state-icon" />
                                <p className="empty-state-title">No Revenue vs Cost Data</p>
                                <p className="empty-state-sub">No financial transactions recorded for the selected period.</p>
                            </div>
                        ) : (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                    data={monthlyRevVsCostData}
                                    margin={{ top: 36, right: 28, left: 24, bottom: 8 }}
                                    barGap={revCostChartLayout.barGap}
                                    barCategoryGap={revCostChartLayout.barCategoryGap}
                                >
                                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                                    <XAxis
                                        dataKey="month"
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fill: '#64748b', fontSize: 11 }}
                                        ticks={revCostXAxisTicks}
                                    />
                                    {/* Primary Left Y-Axis for Revenue */}
                                    <YAxis
                                        yAxisId="left"
                                        orientation="left"
                                        axisLine={false}
                                        tickLine={false}
                                        domain={[0, revAxisMax]}
                                        tick={{ fill: '#2563eb', fontSize: 11 }}
                                        tickFormatter={formatCompactCurrency}
                                    />
                                    {/* Secondary Right Y-Axis for Cost */}
                                    <YAxis
                                        yAxisId="right"
                                        orientation="right"
                                        axisLine={false}
                                        tickLine={false}
                                        domain={[0, costAxisMax]}
                                        tick={{ fill: '#ef4444', fontSize: 11 }}
                                        tickFormatter={formatCompactCurrency}
                                    />
                                    <Tooltip content={renderRevCostTooltip} />
                                    <Bar
                                        yAxisId="left"
                                        dataKey="revenue"
                                        fill="#2563eb"
                                        radius={[4, 4, 0, 0]}
                                        maxBarSize={revCostChartLayout.maxBarSize}
                                        minPointSize={revCostChartLayout.minPointSize}
                                        onClick={() => navigate('/reports')}
                                        style={{ cursor: 'pointer' }}
                                    />
                                    <Bar
                                        yAxisId="right"
                                        dataKey="cost"
                                        fill="#ef4444"
                                        radius={[4, 4, 0, 0]}
                                        maxBarSize={revCostChartLayout.maxBarSize}
                                        minPointSize={revCostChartLayout.minPointSize}
                                        onClick={() => navigate('/reports')}
                                        style={{ cursor: 'pointer' }}
                                    />
                                </BarChart>
                            </ResponsiveContainer>
                        )}

                        {/* Accessible screen-reader data table */}
                        {(revCostChartPeriod === 'this_year' || /^\d{4}$/.test(revCostChartPeriod)) && (
                            <div className="sr-only" aria-label="12-Month Revenue vs Cost Data Table">
                                <table>
                                    <caption>12-Month Revenue, Cost, Gross Profit and Margin</caption>
                                    <thead>
                                        <tr>
                                            <th scope="col">Month</th>
                                            <th scope="col">Revenue</th>
                                            <th scope="col">Cost (COGS)</th>
                                            <th scope="col">Gross Profit</th>
                                            <th scope="col">Margin (%)</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {monthlyRevVsCostData.map((d) => (
                                            <tr key={d.month}>
                                                <td>{d.fullMonth}</td>
                                                <td>{formatCurrency(d.revenue)}</td>
                                                <td>{formatCurrency(d.cost)}</td>
                                                <td>{formatCurrency(d.grossProfit)}</td>
                                                <td>{`${d.grossMargin.toFixed(2)}%`}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>

                    <div className="rev-cost-footer">
                        <div className="chart-legend">
                            <span className="legend-item">
                                <span className="legend-dot" style={{ backgroundColor: '#2563eb' }} />
                                <span>Revenue (Left Axis): {renderShortAmountTrigger(effectiveRevCostMetrics.revenue)}</span>
                            </span>
                            <span className="legend-item">
                                <span className="legend-dot" style={{ backgroundColor: '#ef4444' }} />
                                <span>Cost (Right Axis): {renderShortAmountTrigger(effectiveRevCostMetrics.cost)}</span>
                            </span>
                        </div>

                        <div className="rev-cost-metrics-row">
                            <div
                                className="rev-cost-metric-card rev-cost-metric"
                                title={`Gross Profit: ${formatExactCurrency(effectiveRevCostMetrics.grossProfit)}`}
                            >
                                <span className="rev-cost-metric-label">Gross Profit</span>
                                <span
                                    className={`rev-cost-metric-value ${
                                        effectiveRevCostMetrics.grossProfit >= 0 ? 'profit-positive' : 'profit-negative'
                                    }`}
                                >
                                    {renderShortAmountTrigger(effectiveRevCostMetrics.grossProfit)}
                                </span>
                            </div>
                            <div
                                className="rev-cost-metric-card rev-cost-metric"
                                title={`Gross Margin: ${effectiveRevCostMetrics.grossMargin.toFixed(2)}%`}
                            >
                                <span className="rev-cost-metric-label">Gross Margin</span>
                                <span
                                    className={`rev-cost-metric-value ${
                                        effectiveRevCostMetrics.grossMargin >= 0 ? 'profit-positive' : 'profit-negative'
                                    }`}
                                >
                                    {`${effectiveRevCostMetrics.grossMargin.toFixed(2)}%`}
                                </span>
                            </div>
                            <div
                                className="rev-cost-metric-card rev-cost-metric"
                                title={`Markup: ${effectiveRevCostMetrics.markup.toFixed(2)}%`}
                            >
                                <span className="rev-cost-metric-label">Markup</span>
                                <span
                                    className={`rev-cost-metric-value ${
                                        effectiveRevCostMetrics.markup >= 0 ? 'profit-positive' : 'profit-negative'
                                    }`}
                                >
                                    {`${effectiveRevCostMetrics.markup.toFixed(2)}%`}
                                </span>
                            </div>
                        </div>

                        <p className="cost-transparency-note">
                            Cost represents Cost of Goods Sold (COGS: quantity sold × unit cost price). Gross Profit = Net Sales Revenue − COGS ({formatCurrency(effectiveRevCostMetrics.revenue)} − {formatCurrency(effectiveRevCostMetrics.cost)} = {formatCurrency(effectiveRevCostMetrics.grossProfit)}). Gross Margin = (Gross Profit ÷ Net Sales Revenue) × 100 ({effectiveRevCostMetrics.grossMargin.toFixed(2)}%). Markup = (Gross Profit ÷ COGS) × 100 ({effectiveRevCostMetrics.markup.toFixed(2)}%).
                        </p>
                    </div>
                </div>
            </section>

            {/* ── Store-wise Sales Summary ── */}
            {totalStoreCount > 0 && (
                <section className="dashboard-section store-summary-section" aria-label="Store Summary">
                    <div className="dashboard-card">
                        <div className="dashboard-card-header">
                            <div className="card-title-group">
                                <div className="card-header-icon green">
                                    <BsShop />
                                </div>
                                <div>
                                    <h3 className="card-title">Store-wise Sales Summary</h3>
                                </div>
                            </div>
                        </div>

                        <div className="dashboard-table-wrap">
                            <table className="dashboard-table store-summary-table">
                                <thead>
                                    <tr>
                                        <th className="col-store">Store</th>
                                        <th className="col-today-sales">Today's Sales</th>
                                        <th className="col-monthly-sales">Monthly Sales</th>
                                        <th className="col-orders">Orders</th>
                                        <th className="col-low-stock">Low Stock</th>
                                        <th className="col-status">Status</th>
                                        <th className="col-action">Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {paginatedStores.map((st) => {
                                        const storeName = st.store_name || stores.find(s => String(s.id) === String(st.store_id))?.name || (st.store_id ? `Store #${st.store_id}` : '—');
                                        const isSelected = String(selectedStore) === String(st.store_id);
                                        return (
                                            <tr key={st.store_id} style={isSelected ? { background: '#f8fafc' } : {}}>
                                                <td className="col-store" style={{ fontWeight: 600 }}>{storeName}</td>
                                                <td className="col-today-sales" style={{ fontWeight: 600 }}>{formatCurrency(st.today_sales)}</td>
                                                <td className="col-monthly-sales" style={{ fontWeight: 600 }}>{formatCurrency(st.monthly_sales)}</td>
                                                <td className="col-orders">{formatInteger(st.orders_count)}</td>
                                                <td className="col-low-stock">
                                                    {st.low_stock_count > 0 ? (
                                                        <span style={{ color: '#ef4444', fontWeight: 700 }}>{st.low_stock_count}</span>
                                                    ) : (
                                                        <span style={{ color: '#10b981' }}>0</span>
                                                    )}
                                                </td>
                                                <td className="col-status">
                                                    <span className={`status-pill ${st.is_active !== false ? 'completed' : 'cancelled'}`}>
                                                        {st.is_active !== false ? 'Active' : 'Inactive'}
                                                    </span>
                                                </td>
                                                <td className="col-action" style={{ verticalAlign: 'middle' }}>
                                                    <button
                                                        type="button"
                                                        className="adm-btn-secondary"
                                                        style={{
                                                            padding: '6px 8px',
                                                            borderRadius: 6,
                                                            border: isSelected ? '1.5px solid #6366f1' : '1px solid #e5e7eb',
                                                            background: isSelected ? '#eef2ff' : '#ffffff',
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            transition: 'all 0.15s ease'
                                                        }}
                                                        onClick={() => setSelectedStore(prev => String(prev) === String(st.store_id) ? '' : String(st.store_id))}
                                                        title={isSelected ? `Currently viewing ${storeName} (click to clear filter)` : `View metrics for ${storeName}`}
                                                        aria-label={isSelected ? `Currently viewing ${storeName}. Click to reset to all stores.` : `View dashboard for ${storeName}`}
                                                        aria-pressed={isSelected}
                                                    >
                                                        <BsEye size={14} color={isSelected ? '#4f46e5' : '#6366f1'} />
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {totalStoreCount > 0 && (
                            <div className="dashboard-pagination">
                                <span className="dashboard-pagination-info">
                                    Showing {(storePage - 1) * STORES_PER_PAGE + 1}–{Math.min(storePage * STORES_PER_PAGE, totalStoreCount)} of {totalStoreCount}
                                    &nbsp;|&nbsp; Page {storePage} of {totalStorePages}
                                </span>
                                <div className="dashboard-pagination-controls">
                                    <button
                                        type="button"
                                        className="adm-btn-secondary dashboard-pagination-nav-btn"
                                        style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid #e5e7eb', background: '#fff', cursor: storePage === 1 ? 'not-allowed' : 'pointer' }}
                                        disabled={storePage === 1}
                                        onClick={() => setStorePage((p) => p - 1)}
                                    >
                                        <BsChevronLeft size={12} />
                                    </button>
                                    {Array.from({ length: totalStorePages }, (_, i) => i + 1).map((n) => (
                                        <button
                                            key={n}
                                            type="button"
                                            className={`dashboard-pagination-num-btn ${n === storePage ? 'active' : ''}`}
                                            onClick={() => setStorePage(n)}
                                            style={{
                                                width: 30,
                                                height: 30,
                                                borderRadius: 6,
                                                border: `1.5px solid ${n === storePage ? '#6366f1' : '#e5e7eb'}`,
                                                background: n === storePage ? '#eef2ff' : '#fff',
                                                color: n === storePage ? '#6366f1' : '#6b7280',
                                                fontSize: 12,
                                                fontWeight: 600,
                                                cursor: 'pointer',
                                            }}
                                        >
                                            {n}
                                        </button>
                                    ))}
                                    <button
                                        type="button"
                                        className="adm-btn-secondary dashboard-pagination-nav-btn"
                                        style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid #e5e7eb', background: '#fff', cursor: storePage === totalStorePages ? 'not-allowed' : 'pointer' }}
                                        disabled={storePage === totalStorePages}
                                        onClick={() => setStorePage((p) => p + 1)}
                                    >
                                        <BsChevronRight size={12} />
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </section>
            )}

            {/* ── Inventory Valuation & Breakdown Section ── */}
            <section className="dashboard-section inventory-valuation-section" aria-label="Inventory Valuation Breakdown">
                <div className="dashboard-card valuation-card">
                    {/* Header */}
                    <div className="dashboard-card-header valuation-card-header">
                        <div className="card-title-group">
                            <div className="card-header-icon indigo">
                                <BsBoxSeam />
                            </div>
                            <div>
                                <div className="valuation-title-row">
                                    <h3 className="card-title">Inventory Valuation Breakdown</h3>
                                    <span className="valuation-live-pill">
                                        <BsShop style={{ marginRight: 5 }} />
                                        {selectedStoreLabel}
                                    </span>
                                </div>
                                <p className="card-subtitle">
                                    {selectedStore
                                        ? `Real-time asset valuation, stock quantity, cost basis, and category breakdown for ${selectedStoreLabel}`
                                        : 'Consolidated asset valuation, potential margins, store distribution, and category breakdown across all inventory'}
                                </p>
                            </div>
                        </div>

                        {/* View Tabs: Categories vs Stores */}
                        <div className="valuation-tab-group" role="tablist">
                            <button
                                type="button"
                                className={`valuation-tab-btn ${valuationActiveTab === 'categories' ? 'active' : ''}`}
                                onClick={() => setValuationActiveTab('categories')}
                                role="tab"
                                aria-selected={valuationActiveTab === 'categories'}
                            >
                                <BsTags style={{ marginRight: 6 }} />
                                Category Breakdown
                                {valuationCategories.length > 0 && (
                                    <span className="valuation-tab-count">{valuationCategories.length}</span>
                                )}
                            </button>
                            <button
                                type="button"
                                className={`valuation-tab-btn ${valuationActiveTab === 'stores' ? 'active' : ''}`}
                                onClick={() => setValuationActiveTab('stores')}
                                role="tab"
                                aria-selected={valuationActiveTab === 'stores'}
                            >
                                <BsShop style={{ marginRight: 6 }} />
                                Store Breakdown
                                {valuationStores.length > 0 && (
                                    <span className="valuation-tab-count">{valuationStores.length}</span>
                                )}
                            </button>
                        </div>
                    </div>

                    {/* Valuation Summary 6 Cards Grid */}
                    <div className="valuation-summary-grid">
                        {/* 1. Total Items */}
                        <div className="val-stat-card">
                            <div className="val-stat-icon blue">
                                <BsBoxSeam />
                            </div>
                            <div className="val-stat-content">
                                <span className="val-stat-label">Total Items</span>
                                <span className="val-stat-value">
                                    {loading ? <span className="skeleton-line sm" /> : formatInteger(valuationSummary?.total_items)}
                                </span>
                                <span className="val-stat-hint">Catalog product lines</span>
                            </div>
                        </div>

                        {/* 2. Total Quantity */}
                        <div className="val-stat-card">
                            <div className="val-stat-icon teal">
                                <BsBox />
                            </div>
                            <div className="val-stat-content">
                                <span className="val-stat-label">Total Quantity</span>
                                <span className="val-stat-value">
                                    {loading ? <span className="skeleton-line sm" /> : formatInteger(valuationSummary?.total_quantity)}
                                </span>
                                <span className="val-stat-hint">Total physical units in stock</span>
                            </div>
                        </div>

                        {/* 3. Total Cost Value */}
                        <div className="val-stat-card">
                            <div className="val-stat-icon indigo">
                                <BsCashStack />
                            </div>
                            <div className="val-stat-content">
                                <div className="val-stat-label-row">
                                    <span className="val-stat-label">Total Cost Value</span>
                                    <span className="val-badge cost">Cost Basis</span>
                                </div>
                                <span className="val-stat-value cost">
                                    {loading ? <span className="skeleton-line sm" /> : formatCurrency(valuationSummary?.total_cost_value)}
                                </span>
                                <span className="val-stat-hint">Purchased cost valuation</span>
                            </div>
                        </div>

                        {/* 4. Total Retail Value */}
                        <div className="val-stat-card">
                            <div className="val-stat-icon purple">
                                <BsTagFill />
                            </div>
                            <div className="val-stat-content">
                                <div className="val-stat-label-row">
                                    <span className="val-stat-label">Total Retail Value</span>
                                    <span className="val-badge retail">Retail Price</span>
                                </div>
                                <span className="val-stat-value retail">
                                    {loading ? <span className="skeleton-line sm" /> : formatCurrency(valuationSummary?.total_retail_value)}
                                </span>
                                <span className="val-stat-hint">Expected retail revenue</span>
                            </div>
                        </div>

                        {/* 5. Potential Gross Profit */}
                        <div className="val-stat-card">
                            <div className="val-stat-icon green">
                                <BsGraphUpArrow />
                            </div>
                            <div className="val-stat-content">
                                <div className="val-stat-label-row">
                                    <span className="val-stat-label">Potential Gross Profit</span>
                                    <span className="val-badge profit">Profit</span>
                                </div>
                                <span className="val-stat-value profit">
                                    {loading ? <span className="skeleton-line sm" /> : formatCurrency(valuationSummary?.potential_gross_profit)}
                                </span>
                                <span className="val-stat-hint">Retail value − cost basis</span>
                            </div>
                        </div>

                        {/* 6. Potential Margin Percentage */}
                        <div className="val-stat-card">
                            <div className="val-stat-icon amber">
                                <BsPercent />
                            </div>
                            <div className="val-stat-content">
                                <div className="val-stat-label-row">
                                    <span className="val-stat-label">Potential Margin</span>
                                    <span className="val-badge margin">Margin</span>
                                </div>
                                <span className="val-stat-value margin">
                                    {loading ? <span className="skeleton-line sm" /> : formatPercentage(valuationSummary?.potential_margin_percentage)}
                                </span>
                                <span className="val-stat-hint">Gross profit ÷ retail value</span>
                            </div>
                        </div>
                    </div>

                    {/* Notice if Valuation API had an issue */}
                    {valuationError && !valuationSummary && (
                        <div className="valuation-error-notice">
                            <BsExclamationCircleFill style={{ marginRight: 8, color: '#f59e0b', flexShrink: 0 }} />
                            <span>{valuationError}</span>
                        </div>
                    )}

                    {/* Breakdown Tables Container */}
                    <div className="valuation-tables-container">
                        {/* TAB 1: CATEGORY-WISE BREAKDOWN */}
                        {valuationActiveTab === 'categories' && (
                            <div className="valuation-table-view">
                                <div className="valuation-table-subhead">
                                    <div className="valuation-subhead-info">
                                        <h4 className="valuation-subhead-title">Category-wise Valuation Breakdown</h4>
                                        <p className="valuation-subhead-desc">
                                            Inventory assets, quantity, and valuation distributed by product category
                                        </p>
                                    </div>
                                    <Link to="/inventory" className="card-view-all">
                                        Open Inventory
                                    </Link>
                                </div>

                                <div className="dashboard-table-wrap">
                                    <table className="dashboard-table valuation-table">
                                        <thead>
                                            <tr>
                                                <th>Category Name</th>
                                                <th style={{ textAlign: 'center' }}>Item Count</th>
                                                <th style={{ textAlign: 'center' }}>Total Quantity</th>
                                                <th style={{ textAlign: 'right' }}>Total Cost Value</th>
                                                <th style={{ textAlign: 'right' }}>Total Retail Value</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {loading ? (
                                                Array.from({ length: 4 }).map((_, i) => (
                                                    <tr key={`val-cat-skel-${i}`}>
                                                        <td><span className="skeleton-line md" /></td>
                                                        <td style={{ textAlign: 'center' }}><span className="skeleton-line sm" /></td>
                                                        <td style={{ textAlign: 'center' }}><span className="skeleton-line sm" /></td>
                                                        <td style={{ textAlign: 'right' }}><span className="skeleton-line sm" /></td>
                                                        <td style={{ textAlign: 'right' }}><span className="skeleton-line sm" /></td>
                                                    </tr>
                                                ))
                                            ) : valuationCategories.length === 0 ? (
                                                <tr>
                                                    <td colSpan={5} className="valuation-empty-cell">
                                                        No category breakdown data available for the selected store.
                                                    </td>
                                                </tr>
                                            ) : (
                                                valuationCategories.map((cat, idx) => {
                                                    const displayName = getCategoryDisplayName(cat);
                                                    const isUncategorized = displayName === 'Uncategorized';
                                                    const catId = cat.category_id ?? cat.categoryId ?? cat.id;

                                                    return (
                                                        <tr key={catId ?? `cat-${idx}`}>
                                                            <td>
                                                                <div className="val-cat-name-cell">
                                                                    <span className={`valuation-cat-badge ${isUncategorized ? 'uncategorized' : ''}`}>
                                                                        {displayName}
                                                                    </span>
                                                                    {catId && !isUncategorized && (
                                                                        <span className="val-cat-id">ID: #{catId}</span>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td style={{ textAlign: 'center', fontWeight: 600 }}>
                                                                {formatInteger(cat.item_count ?? cat.itemCount ?? cat.total_items)}
                                                            </td>
                                                            <td style={{ textAlign: 'center', fontWeight: 600 }}>
                                                                {formatInteger(cat.total_quantity ?? cat.totalQuantity)}
                                                            </td>
                                                            <td style={{ textAlign: 'right', fontWeight: 600, color: '#334155' }}>
                                                                {formatCurrency(cat.total_cost_value ?? cat.totalCostValue)}
                                                            </td>
                                                            <td style={{ textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>
                                                                {formatCurrency(cat.total_retail_value ?? cat.totalRetailValue)}
                                                            </td>
                                                        </tr>
                                                    );
                                                })
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {/* TAB 2: STORE-WISE BREAKDOWN */}
                        {valuationActiveTab === 'stores' && (
                            <div className="valuation-table-view">
                                <div className="valuation-table-subhead">
                                    <div className="valuation-subhead-info">
                                        <h4 className="valuation-subhead-title">Store-wise Valuation Breakdown</h4>
                                        <p className="valuation-subhead-desc">
                                            Asset value, quantities, and potential margins across individual retail stores
                                        </p>
                                    </div>
                                    <Link to="/stores" className="card-view-all">
                                        Manage Stores
                                    </Link>
                                </div>

                                <div className="dashboard-table-wrap">
                                    <table className="dashboard-table valuation-table">
                                        <thead>
                                            <tr>
                                                <th>Store Name</th>
                                                <th style={{ textAlign: 'center' }}>Item Count</th>
                                                <th style={{ textAlign: 'center' }}>Total Quantity</th>
                                                <th style={{ textAlign: 'right' }}>Total Cost Value</th>
                                                <th style={{ textAlign: 'right' }}>Total Retail Value</th>
                                                <th style={{ textAlign: 'right' }}>Potential Gross Profit</th>
                                                <th style={{ textAlign: 'center' }}>Potential Margin %</th>
                                                <th style={{ textAlign: 'right' }}>Action</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {loading ? (
                                                Array.from({ length: 3 }).map((_, i) => (
                                                    <tr key={`val-st-skel-${i}`}>
                                                        <td><span className="skeleton-line md" /></td>
                                                        <td style={{ textAlign: 'center' }}><span className="skeleton-line sm" /></td>
                                                        <td style={{ textAlign: 'center' }}><span className="skeleton-line sm" /></td>
                                                        <td style={{ textAlign: 'right' }}><span className="skeleton-line sm" /></td>
                                                        <td style={{ textAlign: 'right' }}><span className="skeleton-line sm" /></td>
                                                        <td style={{ textAlign: 'right' }}><span className="skeleton-line sm" /></td>
                                                        <td style={{ textAlign: 'center' }}><span className="skeleton-line sm" /></td>
                                                        <td style={{ textAlign: 'right' }}><span className="skeleton-line sm" /></td>
                                                    </tr>
                                                ))
                                            ) : valuationStores.length === 0 ? (
                                                <tr>
                                                    <td colSpan={8} className="valuation-empty-cell">
                                                        No store breakdown data available for the selected store.
                                                    </td>
                                                </tr>
                                            ) : (
                                                valuationStores.map((st, idx) => {
                                                    const stName = st.store_name ?? st.storeName ?? (st.store_id ? `Store #${st.store_id}` : 'Store');
                                                    const isCurrentlyFiltered = String(selectedStore) === String(st.store_id);

                                                    return (
                                                        <tr key={st.store_id ?? `st-${idx}`}>
                                                            <td style={{ fontWeight: 600 }}>
                                                                <div className="val-store-name-cell">
                                                                    <span>{stName}</span>
                                                                    {st.store_id && (
                                                                        <span className="val-store-id-tag">#{st.store_id}</span>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td style={{ textAlign: 'center', fontWeight: 600 }}>
                                                                {formatInteger(st.item_count ?? st.itemCount ?? st.total_items)}
                                                            </td>
                                                            <td style={{ textAlign: 'center', fontWeight: 600 }}>
                                                                {formatInteger(st.total_quantity ?? st.totalQuantity)}
                                                            </td>
                                                            <td style={{ textAlign: 'right', fontWeight: 600, color: '#334155' }}>
                                                                {formatCurrency(st.total_cost_value ?? st.totalCostValue)}
                                                            </td>
                                                            <td style={{ textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>
                                                                {formatCurrency(st.total_retail_value ?? st.totalRetailValue)}
                                                            </td>
                                                            <td style={{ textAlign: 'right', fontWeight: 700, color: '#059669' }}>
                                                                {formatCurrency(st.potential_gross_profit ?? st.potentialGrossProfit)}
                                                            </td>
                                                            <td style={{ textAlign: 'center' }}>
                                                                <span className="val-margin-pill">
                                                                    {formatPercentage(st.potential_margin_percentage ?? st.potentialMarginPercentage ?? st.potential_margin_percent)}
                                                                </span>
                                                            </td>
                                                            <td style={{ textAlign: 'right' }}>
                                                                {isCurrentlyFiltered ? (
                                                                    <span className="val-current-store-tag">Active Filter</span>
                                                                ) : (
                                                                    <button
                                                                        type="button"
                                                                        className="store-filter-btn"
                                                                        onClick={() => setSelectedStore(String(st.store_id))}
                                                                        title={`Filter dashboard for ${stName}`}
                                                                    >
                                                                        Filter Store
                                                                    </button>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    );
                                                })
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </section>

            {/* ── Recent Transactions ── */}
            <section className="dashboard-section recent-tx-fullwidth-section" aria-label="Recent Transactions">
                <div className="dashboard-card">
                    <div className="dashboard-card-header">
                        <div className="card-title-group">
                            <div className="card-header-icon blue">
                                <BsReceiptCutoff />
                            </div>
                            <div>
                                <h3 className="card-title">Recent Transactions</h3>
                            </div>
                        </div>

                        <div className="recent-tx-header-actions">
                            <Link to="/invoices" className="card-view-all" title="View all invoices in Billing module">
                                View All
                            </Link>
                        </div>
                    </div>

                    <div className="dashboard-table-wrap">
                        {loading ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 16 }}>
                                {[0, 1, 2, 3, 4].map((i) => (
                                    <div key={i} className="skeleton-box" style={{ width: '100%', height: 42 }} />
                                ))}
                            </div>
                        ) : filteredTransactions.length === 0 ? (
                            <div className="empty-state-card" style={{ padding: '40px 20px', textAlign: 'center' }}>
                                <BsReceiptCutoff className="empty-state-icon" style={{ fontSize: 36, color: '#94a3b8', marginBottom: 12 }} />
                                <p className="empty-state-title" style={{ fontWeight: 600, color: '#1e293b' }}>No transactions found</p>
                                <p className="empty-state-sub" style={{ fontSize: 13, color: '#64748b' }}>No sales records match the selected date filter.</p>
                            </div>
                        ) : (
                            <table className="dashboard-table recent-tx-table">
                                <thead>
                                    <tr>
                                        <th style={{ textAlign: 'left', minWidth: 140 }}>Invoice Number</th>
                                        <th style={{ textAlign: 'left', minWidth: 110 }}>Date</th>
                                        <th style={{ textAlign: 'left', minWidth: 95 }}>Time</th>
                                        <th style={{ textAlign: 'left', minWidth: 160 }}>Customer</th>
                                        <th style={{ textAlign: 'right', minWidth: 120 }}>Amount</th>
                                        <th style={{ textAlign: 'center', minWidth: 125 }}>Order Status</th>
                                        <th style={{ textAlign: 'center', minWidth: 125 }}>Payment Status</th>
                                        <th style={{ textAlign: 'center', width: 90 }}>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {paginatedTransactions.map((ord, idx) => {
                                        const orderId = ord.order_id || ord.id || idx;
                                        const invoiceNo = ord.invoice_number || ord.order_number || `ORD-${orderId}`;
                                        const customerName = ord.customer_name || ord.customer?.name || (ord.customer_id ? `Customer #${ord.customer_id}` : 'Walk-in Customer');
                                        const amount = Number(ord.amount ?? ord.total_amount ?? 0);
                                        const { order: orderStatus, payment: paymentStatus } = parseTransactionStatuses(ord);

                                        return (
                                            <tr key={orderId}>
                                                <td style={{ verticalAlign: 'middle', fontWeight: 600 }}>
                                                    <button
                                                        type="button"
                                                        className="table-invoice-link"
                                                        onClick={() => handleOpenReceipt(ord)}
                                                        title={`Open invoice receipt for ${invoiceNo}`}
                                                    >
                                                        {invoiceNo}
                                                    </button>
                                                </td>
                                                <td style={{ verticalAlign: 'middle', color: '#475569', whiteSpace: 'nowrap' }}>
                                                    {formatTxDate(ord.created_at || ord.order_date || ord.date)}
                                                </td>
                                                <td style={{ verticalAlign: 'middle', color: '#64748b', fontSize: 12, whiteSpace: 'nowrap' }}>
                                                    {formatTxTime(ord.created_at || ord.order_date || ord.date)}
                                                </td>
                                                <td style={{ verticalAlign: 'middle', fontWeight: 500, color: '#1e293b' }}>
                                                    {customerName}
                                                </td>
                                                <td style={{ verticalAlign: 'middle', textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>
                                                    {renderShortAmountTrigger(amount)}
                                                </td>
                                                <td style={{ verticalAlign: 'middle', textAlign: 'center' }}>
                                                    <span className={`status-pill ${getStatusClass(orderStatus)}`}>
                                                        {orderStatus}
                                                    </span>
                                                </td>
                                                <td style={{ verticalAlign: 'middle', textAlign: 'center' }}>
                                                    <span className={`status-pill ${getPaymentStatusClass(paymentStatus)}`}>
                                                        {paymentStatus}
                                                    </span>
                                                </td>
                                                <td style={{ verticalAlign: 'middle', textAlign: 'center' }}>
                                                    <button
                                                        type="button"
                                                        className="action-view-btn"
                                                        onClick={() => handleOpenReceipt(ord)}
                                                        title={`View Receipt for ${invoiceNo}`}
                                                        aria-label={`View Receipt for ${invoiceNo}`}
                                                    >
                                                        <BsEye size={14} />
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        )}
                    </div>

                    {/* Pagination Bar (Consistent with Product Master) */}
                    {filteredTransactions.length > 0 && (() => {
                        const txStart = (safeTxPage - 1) * txPageSize + 1;
                        const txEnd = Math.min(safeTxPage * txPageSize, filteredTransactions.length);
                        const txPages = [];
                        if (totalTxPages <= 7) {
                            for (let i = 1; i <= totalTxPages; i++) txPages.push(i);
                        } else {
                            txPages.push(1);
                            const left = Math.max(2, safeTxPage - 1);
                            const right = Math.min(totalTxPages - 1, safeTxPage + 1);
                            if (left > 2) txPages.push('...');
                            for (let i = left; i <= right; i++) txPages.push(i);
                            if (right < totalTxPages - 1) txPages.push('...');
                            txPages.push(totalTxPages);
                        }

                        return (
                            <div className="dashboard-pagination">
                                <div className="dashboard-pagination-left">
                                    <div className="entries-per-page-control">
                                        <label htmlFor="tx-entries-select" className="entries-label">Show</label>
                                        <select
                                            id="tx-entries-select"
                                            className="entries-select"
                                            value={txPageSize}
                                            onChange={(e) => {
                                                setTxPageSize(Number(e.target.value));
                                                setTxPage(1);
                                            }}
                                            aria-label="Entries per page"
                                        >
                                            <option value={10}>10</option>
                                            <option value={20}>20</option>
                                            <option value={50}>50</option>
                                            <option value={100}>100</option>
                                        </select>
                                        <span className="entries-label">entries</span>
                                    </div>

                                    <span className="dashboard-pagination-info">
                                        Showing {txStart}&ndash;{txEnd} of {filteredTransactions.length} entries &bull; Page {safeTxPage} of {totalTxPages}
                                    </span>
                                </div>

                                <div className="dashboard-pagination-controls">
                                    <button
                                        type="button"
                                        className="dashboard-pagination-nav-btn"
                                        disabled={safeTxPage === 1}
                                        onClick={() => setTxPage((p) => Math.max(1, p - 1))}
                                        aria-label="Previous Page"
                                        title="Previous Page"
                                    >
                                        <BsChevronLeft size={12} />
                                    </button>
                                    {txPages.map((n, idx) => n === '...' ? (
                                        <span key={`tx-ellipsis-${idx}`} className="dashboard-pagination-ellipsis">&hellip;</span>
                                    ) : (
                                        <button
                                            key={n}
                                            type="button"
                                            className={`dashboard-pagination-num-btn ${n === safeTxPage ? 'active' : ''}`}
                                            onClick={() => setTxPage(n)}
                                        >
                                            {n}
                                        </button>
                                    ))}
                                    <button
                                        type="button"
                                        className="dashboard-pagination-nav-btn"
                                        disabled={safeTxPage === totalTxPages}
                                        onClick={() => setTxPage((p) => Math.min(totalTxPages, p + 1))}
                                        aria-label="Next Page"
                                        title="Next Page"
                                    >
                                        <BsChevronRight size={12} />
                                    </button>
                                </div>
                            </div>
                        );
                    })()}
                </div>
            </section>

            {/* ── Top Selling Products (Below Recent Transactions) ── */}
            <section className="dashboard-section top-products-section" aria-label="Top Selling Products">
                <div className="dashboard-card top-products-card">
                    <div className="dashboard-card-header">
                        <div className="card-title-group">
                            <div className="card-header-icon yellow">
                                <BsTrophyFill />
                            </div>
                            <div>
                                <h3 className="card-title">Top Selling Products</h3>
                            </div>
                        </div>
                    </div>

                    <div className="dashboard-table-wrap">
                        {loading ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 16 }}>
                                {[0, 1, 2].map((i) => (
                                    <div key={i} className="skeleton-box" style={{ width: '100%', height: 38 }} />
                                ))}
                            </div>
                        ) : topProducts.length === 0 ? (
                            <div className="empty-state-card" style={{ padding: '30px 20px', textAlign: 'center' }}>
                                <BsBox className="empty-state-icon" style={{ fontSize: 32, color: '#94a3b8', marginBottom: 10 }} />
                                <p className="empty-state-title" style={{ fontWeight: 600 }}>No products sold yet</p>
                                <p className="empty-state-sub" style={{ fontSize: 13, color: '#64748b' }}>Top selling products will appear once customer orders are placed.</p>
                            </div>
                        ) : (
                            <table className="dashboard-table top-products-table">
                                <thead>
                                    <tr>
                                        <th style={{ textAlign: 'left' }}>Product</th>
                                        <th style={{ textAlign: 'center', width: 180, whiteSpace: 'nowrap' }}>Quantity Sold</th>
                                        <th style={{ textAlign: 'right', width: 200, whiteSpace: 'nowrap' }}>Revenue</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {topProducts.map((p, idx) => (
                                        <tr
                                            key={idx}
                                            onClick={() => navigate('/products')}
                                            style={{ cursor: 'pointer' }}
                                            title="Click to view in Products module"
                                        >
                                            <td style={{ textAlign: 'left' }}>
                                                <div className="top-product-row-info">
                                                    <div className="product-thumb">
                                                        <BsBox />
                                                    </div>
                                                    <div className="product-name-sku">
                                                        <span className="product-name">{p.product_name}</span>
                                                        {p.sku && <span className="product-sku">SKU: {p.sku}</span>}
                                                    </div>
                                                </div>
                                            </td>
                                            <td style={{ textAlign: 'center', fontWeight: 600, color: '#334155', whiteSpace: 'nowrap' }}>
                                                {formatExactNumber(p.quantity_sold)}
                                            </td>
                                            <td style={{ textAlign: 'right', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                                                {formatExactCurrency(p.revenue)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div>
            </section>

            {/* ── Recent Transactions Amount Tooltip (Hover & Keyboard Focus) ── */}
            {amountTooltip && typeof document !== 'undefined' && createPortal(
                <div
                    role="tooltip"
                    className="tx-amount-floating-tooltip"
                    style={{
                        top: amountTooltip.top,
                        left: amountTooltip.left,
                    }}
                >
                    {amountTooltip.text}
                </div>,
                document.body
            )}

            {/* ── View Invoice Receipt Modal ── */}
            {receiptModalOpen && typeof document !== 'undefined' && createPortal(
                <div
                    className="receipt-modal-backdrop"
                    onClick={() => setReceiptModalOpen(false)}
                    role="presentation"
                >
                    <div
                        className="receipt-modal-dialog"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="receipt-dialog-title"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Top Bar with Print & Close Buttons */}
                        <div className="receipt-modal-header no-print">
                            <div className="receipt-modal-title-group">
                                <BsReceiptCutoff className="receipt-header-icon" />
                                <div>
                                    <h3 id="receipt-dialog-title" className="receipt-modal-title">Tax Invoice Receipt</h3>
                                    <span className="receipt-modal-subtitle">
                                        {receiptInvoiceData?.invoice_number || receiptInvoiceData?.order_number || selectedReceiptTx?.order_number || 'Transaction Details'}
                                    </span>
                                </div>
                            </div>
                            <div className="receipt-modal-actions">
                                <button
                                    type="button"
                                    className="receipt-print-btn"
                                    onClick={() => window.print()}
                                    title="Print Receipt"
                                >
                                    <BsPrinterFill />
                                    <span>Print Receipt</span>
                                </button>
                                <button
                                    type="button"
                                    className="receipt-close-btn"
                                    onClick={() => setReceiptModalOpen(false)}
                                    aria-label="Close invoice receipt"
                                >
                                    <BsX size={24} />
                                </button>
                            </div>
                        </div>

                        {/* Printable Receipt Body */}
                        <div className="receipt-modal-body">
                            {receiptLoading ? (
                                <div className="receipt-loading-box">
                                    <div className="dashboard-sync-btn spinning" style={{ fontSize: 24, margin: '20px auto' }}>
                                        <BsArrowRepeat />
                                    </div>
                                    <p>Loading invoice receipt details...</p>
                                </div>
                            ) : (
                                <div id="invoice-receipt-printable" className="invoice-receipt-sheet">
                                    {/* Store Details Header */}
                                    <div className="receipt-store-header">
                                        <h2 className="receipt-store-name">
                                            {receiptInvoiceData?.store?.name || selectedReceiptTx?.store_name || (selectedStoreLabel !== 'All Stores' ? selectedStoreLabel : 'Retail OS Store')}
                                        </h2>
                                        <p className="receipt-store-address">
                                            {receiptInvoiceData?.store?.address || 'Main Commercial Center, Retail Hub'}
                                        </p>
                                        <div className="receipt-store-meta">
                                            <span>Phone: {receiptInvoiceData?.store?.phone || '+91 98765 43210'}</span>
                                            {receiptInvoiceData?.store?.gstin && (
                                                <span> &bull; GSTIN: {receiptInvoiceData.store.gstin}</span>
                                            )}
                                        </div>
                                        <div className="receipt-dashed-line" />
                                        <div className="receipt-badge-title">TAX INVOICE / CASH RECEIPT</div>
                                    </div>

                                    {/* Invoice & Customer Meta Grid */}
                                    <div className="receipt-meta-grid">
                                        <div className="receipt-meta-col">
                                            <div className="receipt-meta-row">
                                                <span className="receipt-label">Invoice No:</span>
                                                <span className="receipt-val font-mono">
                                                    {receiptInvoiceData?.invoice_number || receiptInvoiceData?.order_number || selectedReceiptTx?.order_number || 'INV-0000'}
                                                </span>
                                            </div>
                                            <div className="receipt-meta-row">
                                                <span className="receipt-label">Date:</span>
                                                <span className="receipt-val">
                                                    {formatTxDate(receiptInvoiceData?.created_at || selectedReceiptTx?.created_at)}
                                                </span>
                                            </div>
                                            <div className="receipt-meta-row">
                                                <span className="receipt-label">Time:</span>
                                                <span className="receipt-val">
                                                    {formatTxTime(receiptInvoiceData?.created_at || selectedReceiptTx?.created_at)}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="receipt-meta-col">
                                            <div className="receipt-meta-row">
                                                <span className="receipt-label">Customer:</span>
                                                <span className="receipt-val">
                                                    {receiptInvoiceData?.customer?.name || receiptInvoiceData?.customer_name || selectedReceiptTx?.customer_name || 'Walk-in Customer'}
                                                </span>
                                            </div>
                                            <div className="receipt-meta-row">
                                                <span className="receipt-label">Contact:</span>
                                                <span className="receipt-val">
                                                    {receiptInvoiceData?.customer?.phone || receiptInvoiceData?.mobile || 'N/A'}
                                                </span>
                                            </div>
                                            <div className="receipt-meta-row">
                                                <span className="receipt-label">Payment Mode:</span>
                                                <span className="receipt-val capitalize">
                                                    {receiptInvoiceData?.payments?.[0]?.payment_mode || receiptInvoiceData?.payment_mode || 'Cash / Electronic'}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Status Indicator */}
                                    <div className="receipt-status-banner">
                                        <span>Order: <strong>{receiptStatus.order}</strong></span>
                                        <span>Payment: <span className={`status-pill ${getPaymentStatusClass(receiptStatus.payment)}`}>{receiptStatus.payment}</span></span>
                                    </div>

                                    {/* Line Items Table */}
                                    <div className="receipt-table-wrapper">
                                        <table className="receipt-table">
                                            <thead>
                                                <tr>
                                                    <th style={{ width: '6%', textAlign: 'center' }}>#</th>
                                                    <th style={{ width: '42%', textAlign: 'left' }}>Item Description</th>
                                                    <th style={{ width: '18%', textAlign: 'center' }}>SKU / Barcode</th>
                                                    <th style={{ width: '10%', textAlign: 'center' }}>Qty</th>
                                                    <th style={{ width: '12%', textAlign: 'right' }}>Price</th>
                                                    <th style={{ width: '12%', textAlign: 'right' }}>Total</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {receiptLineItems.map((item, idx) => {
                                                    const qty = Number(item.quantity ?? item.qty ?? 1);
                                                    const unitPrice = Number(item.unit_price ?? item.price ?? 0);
                                                    const total = Number(item.total_amount ?? item.total ?? item.subtotal ?? (qty * unitPrice));
                                                    return (
                                                        <tr key={idx}>
                                                            <td style={{ textAlign: 'center' }}>{idx + 1}</td>
                                                            <td style={{ textAlign: 'left', fontWeight: 500 }}>
                                                                {item.product_name || item.name || item.product?.name || `Item #${idx + 1}`}
                                                            </td>
                                                            <td style={{ textAlign: 'center', fontSize: 11, color: '#64748b' }}>
                                                                {item.sku || item.barcode || item.product?.sku || '—'}
                                                            </td>
                                                            <td style={{ textAlign: 'center', fontWeight: 600 }}>{qty}</td>
                                                            <td style={{ textAlign: 'right' }}>{formatExactCurrency(unitPrice)}</td>
                                                            <td style={{ textAlign: 'right', fontWeight: 600 }}>{formatExactCurrency(total)}</td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>

                                    {/* Financial Totals Breakdown */}
                                    <div className="receipt-totals-container">
                                        <div className="receipt-totals-card">
                                            <div className="receipt-totals-line">
                                                <span>Subtotal:</span>
                                                <span>{formatExactCurrency(receiptAmounts.subtotal)}</span>
                                            </div>
                                            {receiptAmounts.discount > 0 && (
                                                <div className="receipt-totals-line discount">
                                                    <span>Discount:</span>
                                                    <span>- {formatExactCurrency(receiptAmounts.discount)}</span>
                                                </div>
                                            )}
                                            {receiptAmounts.cgst > 0 && (
                                                <div className="receipt-totals-line tax">
                                                    <span>CGST:</span>
                                                    <span>{formatExactCurrency(receiptAmounts.cgst)}</span>
                                                </div>
                                            )}
                                            {receiptAmounts.sgst > 0 && (
                                                <div className="receipt-totals-line tax">
                                                    <span>SGST:</span>
                                                    <span>{formatExactCurrency(receiptAmounts.sgst)}</span>
                                                </div>
                                            )}
                                            {receiptAmounts.igst > 0 && (
                                                <div className="receipt-totals-line tax">
                                                    <span>IGST:</span>
                                                    <span>{formatExactCurrency(receiptAmounts.igst)}</span>
                                                </div>
                                            )}
                                            <div className="receipt-solid-line" />
                                            <div className="receipt-totals-line grand-total">
                                                <span>Grand Total:</span>
                                                <span>{formatExactCurrency(receiptAmounts.grandTotal)}</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Footer Notes */}
                                    <div className="receipt-footer">
                                        <p>Thank you for shopping with us!</p>
                                        <p className="receipt-sub-note">Please retain this receipt for returns or customer service.</p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* ── Financial Metric Details Modal ── */}
            {activeMetricModal &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div
                        className="financial-modal-backdrop"
                        onClick={() => setActiveMetricModal(null)}
                        role="presentation"
                    >
                        <div
                            className="financial-modal-dialog"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="financial-modal-title"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="financial-modal-header">
                                <div className="financial-modal-title-group">
                                    <div className={`financial-modal-icon-wrap ${activeMetricModal}`}>
                                        {activeMetricModal === 'cost' && <BsTagFill />}
                                        {activeMetricModal === 'profit' && <BsGraphUpArrow />}
                                        {activeMetricModal === 'margin' && <BsPercent />}
                                    </div>
                                    <div>
                                        <h3 id="financial-modal-title" className="financial-modal-title">
                                            {activeMetricModal === 'cost' && 'Total Cost of Goods Sold (COGS)'}
                                            {activeMetricModal === 'profit' && 'Gross Profit Performance'}
                                            {activeMetricModal === 'margin' && 'Gross Profit Margin & Markup'}
                                        </h3>
                                        <span className="financial-modal-badge">
                                            Period: {activeDateBounds.label} &bull; {selectedStoreLabel}
                                        </span>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    className="financial-modal-close-btn"
                                    onClick={() => setActiveMetricModal(null)}
                                    aria-label="Close metric modal"
                                >
                                    <BsX size={20} />
                                </button>
                            </div>

                            <div className="financial-modal-body">
                                <div className="financial-modal-value-card">
                                    <span className="financial-modal-value-label">Current Metric Value</span>
                                    <div className="financial-modal-primary-value">
                                        {activeMetricModal === 'cost' && formatExactCurrency(financialMetrics.cost)}
                                        {activeMetricModal === 'profit' && (
                                            <span className={financialMetrics.grossProfit >= 0 ? 'profit-positive' : 'profit-negative'}>
                                                {formatExactCurrency(financialMetrics.grossProfit)}
                                            </span>
                                        )}
                                        {activeMetricModal === 'margin' && (
                                            <div className="financial-modal-dual-rates">
                                                <div>
                                                    <span className="rate-num">{financialMetrics.grossMargin.toFixed(2)}%</span>
                                                    <span className="rate-sub">Margin on Sales</span>
                                                </div>
                                                <div className="rate-divider" />
                                                <div>
                                                    <span className="rate-num">{financialMetrics.markup.toFixed(2)}%</span>
                                                    <span className="rate-sub">Markup on Cost</span>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="financial-modal-formula-box">
                                    <h4 className="financial-modal-section-title">Accounting Breakdown</h4>
                                    {activeMetricModal === 'cost' && (
                                        <>
                                            <div className="financial-modal-formula-tag">
                                                <code>COGS = &Sigma; (Sold Quantity &times; Unit Cost Price)</code>
                                            </div>
                                            <div className="financial-modal-calc-row">
                                                <span>Total Net Sales Revenue:</span>
                                                <strong>{formatExactCurrency(financialMetrics.revenue)}</strong>
                                            </div>
                                            <div className="financial-modal-calc-row">
                                                <span>Total Cost of Goods Sold (COGS):</span>
                                                <strong style={{ color: '#dc2626' }}>{formatExactCurrency(financialMetrics.cost)}</strong>
                                            </div>
                                        </>
                                    )}

                                    {activeMetricModal === 'profit' && (
                                        <>
                                            <div className="financial-modal-formula-tag">
                                                <code>Gross Profit = Net Sales Revenue &minus; Cost of Goods Sold</code>
                                            </div>
                                            <div className="financial-modal-calc-row">
                                                <span>Net Sales Revenue:</span>
                                                <strong>{formatExactCurrency(financialMetrics.revenue)}</strong>
                                            </div>
                                            <div className="financial-modal-calc-row">
                                                <span>Cost of Goods Sold (COGS):</span>
                                                <strong style={{ color: '#dc2626' }}>- {formatExactCurrency(financialMetrics.cost)}</strong>
                                            </div>
                                            <div className="financial-modal-calc-row total-highlight">
                                                <span>Calculated Gross Profit:</span>
                                                <strong className={financialMetrics.grossProfit >= 0 ? 'profit-positive' : 'profit-negative'}>
                                                    {formatExactCurrency(financialMetrics.grossProfit)}
                                                </strong>
                                            </div>
                                        </>
                                    )}

                                    {activeMetricModal === 'margin' && (
                                        <>
                                            <div className="financial-modal-formula-tag">
                                                <code>Gross Margin (%) = (Gross Profit &divide; Net Sales Revenue) &times; 100</code>
                                            </div>
                                            <div className="financial-modal-calc-row">
                                                <span>Revenue Denominator:</span>
                                                <strong>{formatExactCurrency(financialMetrics.revenue)}</strong>
                                            </div>
                                            <div className="financial-modal-calc-row">
                                                <span>Gross Profit Numerator:</span>
                                                <strong>{formatExactCurrency(financialMetrics.grossProfit)}</strong>
                                            </div>
                                            <div className="financial-modal-calc-row total-highlight">
                                                <span>Gross Profit Margin:</span>
                                                <strong className="profit-positive">{financialMetrics.grossMargin.toFixed(2)}%</strong>
                                            </div>
                                            <div className="financial-modal-calc-row">
                                                <span>Markup Ratio:</span>
                                                <strong>{financialMetrics.markup.toFixed(2)}%</strong>
                                            </div>
                                        </>
                                    )}
                                </div>
                            </div>

                            <div className="financial-modal-footer">
                                {activeMetricModal === 'cost' ? (
                                    <Link
                                        to="/purchases"
                                        className="financial-modal-btn primary"
                                        onClick={() => setActiveMetricModal(null)}
                                    >
                                        <span>View Purchase Orders</span>
                                        <BsArrowRight style={{ marginLeft: 6 }} />
                                    </Link>
                                ) : (
                                    <Link
                                        to="/reports"
                                        className="financial-modal-btn primary"
                                        onClick={() => setActiveMetricModal(null)}
                                    >
                                        <span>View Financial Reports</span>
                                        <BsArrowRight style={{ marginLeft: 6 }} />
                                    </Link>
                                )}
                            </div>
                        </div>
                    </div>,
                    document.body
                )}
        </PageContainer>
    );
};

export default Dashboard;
