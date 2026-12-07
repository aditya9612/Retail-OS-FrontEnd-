import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import '../../components/Categories/CategoryCards.css';
import { PageContainer, PageHeader, KpiGrid, KpiCard } from '../../components/Common/PageComponents';
import { useStore } from '../../context/StoreContext';
import { getCustomerById } from '../../services/customer';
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
    buildDateFilterParams,
} from '../../services/dashboard';
import { getOrderById } from '../../services/orderService';
import { getInvoices, getInvoiceById, getInvoiceByOrderId, updateInvoiceCustomer } from '../../services/invoiceService';
import { getDocumentSetting, getEffectiveBranding } from '../../services/documentSettingsService';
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
    if (val === null || val === undefined || val === '') return null;
    const num = Number(val);
    return Number.isFinite(num) ? num : null;
};

const round2 = (val) => Math.round((Number(val) || 0) * 100) / 100;

const formatCleanAddress = (...parts) => {
    const seen = new Set();
    const result = [];
    parts.forEach((raw) => {
        if (!raw) return;
        String(raw)
            .split(',')
            .forEach((token) => {
                const seg = token.trim().replace(/\s+/g, ' ');
                if (!seg) return;
                const norm = seg.toLowerCase();
                if (!seen.has(norm)) {
                    seen.add(norm);
                    result.push(seg);
                }
            });
    });
    return result.join(', ');
};

const CUSTOMER_PLACEHOLDER_VALUES = new Set([
    'walk-in customer',
    'walk in customer',
    'walkin customer',
    'customer',
    'n/a',
    'na',
    'not provided',
    'not recorded',
    'unknown',
    'null',
    'undefined',
    'none',
    '—',
    '-',
]);

export const isPlaceholderCustomerValue = (val) => {
    if (val === null || val === undefined) return true;
    const cleaned = String(val).trim();
    if (!cleaned) return true;
    const lower = cleaned.toLowerCase();
    return CUSTOMER_PLACEHOLDER_VALUES.has(lower) || /^customer\s*#?\d*$/i.test(cleaned);
};

const pickRealCustomerValue = (...candidates) => {
    for (const raw of candidates) {
        if (!isPlaceholderCustomerValue(raw)) {
            return String(raw).trim();
        }
    }
    return null;
};

const unwrapCustomerObject = (obj) => {
    if (!obj || typeof obj !== 'object') return null;
    if (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) {
        return obj.data;
    }
    if (obj.customer && typeof obj.customer === 'object' && !Array.isArray(obj.customer)) {
        return obj.customer;
    }
    return obj;
};

const mergeCustomerObjects = (...objs) => {
    const merged = {};
    objs.forEach((obj) => {
        const unwrapped = unwrapCustomerObject(obj);
        if (!unwrapped || typeof unwrapped !== 'object') return;
        Object.entries(unwrapped).forEach(([k, v]) => {
            if (v !== undefined && v !== null && String(v).trim() !== '' && !isPlaceholderCustomerValue(v)) {
                merged[k] = v;
            } else if (!(k in merged)) {
                merged[k] = v;
            }
        });
    });
    return Object.keys(merged).length > 0 ? merged : null;
};

const isCancelledOrVoidTx = (tx) => {
    if (!tx) return false;
    const fields = [tx.order_status, tx.status, tx.payment_status]
        .filter(Boolean)
        .map((s) => String(s).toLowerCase().trim());
    return fields.some((s) =>
        s.includes('cancel') ||
        s === 'void' ||
        s === 'voided' ||
        s === 'failed' ||
        s === 'rejected' ||
        s === 'returned' ||
        s === 'refunded'
    );
};

const PAYMENT_MODE_LABELS = {
    cash: 'Cash',
    upi: 'UPI',
    qr: 'UPI / QR',
    card: 'Card',
    credit_card: 'Credit Card',
    debit_card: 'Debit Card',
    net_banking: 'Net Banking',
    netbanking: 'Net Banking',
    bank_transfer: 'Net Banking',
    wallet: 'Wallet',
    cheque: 'Cheque',
    split: 'Split',
};

const formatPaymentMode = (rawMode) => {
    if (!rawMode) return null;
    const cleaned = String(rawMode).trim();
    if (!cleaned || cleaned === '—' || cleaned === '-' || cleaned.toLowerCase() === 'null' || cleaned.toLowerCase() === 'undefined') {
        return null;
    }
    if (cleaned.includes('+')) {
        const parts = cleaned
            .split('+')
            .map((part) => formatPaymentMode(part))
            .filter(Boolean);
        return parts.length > 0 ? parts.join(' + ') : null;
    }
    const key = cleaned.toLowerCase().replace(/[\s-]+/g, '_');
    if (PAYMENT_MODE_LABELS[key]) {
        return PAYMENT_MODE_LABELS[key];
    }
    return cleaned
        .replace(/[_-]+/g, ' ')
        .split(' ')
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
};

const getPaymentModeClass = (mode) => {
    if (!mode) return 'mode-default';
    const m = String(mode).toLowerCase();
    if (m.includes('cash')) return 'mode-cash';
    if (m.includes('upi') || m.includes('qr')) return 'mode-upi';
    if (m.includes('card')) return 'mode-card';
    if (m.includes('net') || m.includes('bank')) return 'mode-netbanking';
    if (m.includes('wallet')) return 'mode-wallet';
    return 'mode-default';
};

const extractTxPaymentModeRaw = (tx, lookups = {}) => {
    if (!tx) return '';
    const orderIdKey = tx.order_id != null ? String(tx.order_id) : (tx.id != null ? String(tx.id) : null);
    const numKeys = [tx.invoice_number, tx.order_number, tx.sale_number]
        .filter(Boolean)
        .map((k) => String(k).trim().toLowerCase());

    const matchedPayment =
        (orderIdKey && lookups.paymentByOrderId?.get(orderIdKey)) ||
        numKeys.map((k) => lookups.paymentByNum?.get(k)).find(Boolean);
    const matchedInvoice =
        (orderIdKey && lookups.invoiceByOrderId?.get(orderIdKey)) ||
        numKeys.map((k) => lookups.invoiceByNum?.get(k)).find(Boolean);
    const matchedOrder =
        (orderIdKey && lookups.orderById?.get(orderIdKey)) ||
        numKeys.map((k) => lookups.orderByNum?.get(k)).find(Boolean);
    const matchedSale =
        numKeys.map((k) => lookups.saleByNum?.get(k)).find(Boolean);

    const directPayments = Array.isArray(tx.payments) && tx.payments.length > 0 ? tx.payments : null;
    const invPayments = Array.isArray(matchedInvoice?.payments) && matchedInvoice.payments.length > 0 ? matchedInvoice.payments : null;

    if (directPayments && directPayments.length > 1) {
        const distinct = [...new Set(directPayments.map((p) => formatPaymentMode(p?.payment_mode || p?.payment_method)).filter(Boolean))];
        if (distinct.length > 1) return distinct.join(' + ');
    }
    if (invPayments && invPayments.length > 1) {
        const distinct = [...new Set(invPayments.map((p) => formatPaymentMode(p?.payment_mode || p?.payment_method)).filter(Boolean))];
        if (distinct.length > 1) return distinct.join(' + ');
    }

    return (
        tx.payment_mode ||
        tx.payment_method ||
        tx.mode ||
        directPayments?.[0]?.payment_mode ||
        directPayments?.[0]?.payment_method ||
        matchedPayment?.payment_mode ||
        matchedPayment?.payment_method ||
        invPayments?.[0]?.payment_mode ||
        invPayments?.[0]?.payment_method ||
        matchedInvoice?.payment_mode ||
        matchedInvoice?.payment_method ||
        matchedOrder?.payment_method ||
        matchedOrder?.payment_mode ||
        matchedSale?.payment_method ||
        matchedSale?.payment_mode ||
        ''
    );
};

const normalizeDashboardTransaction = (tx, lookups = {}) => {
    if (!tx) return tx;
    const orderIdKey = tx.order_id != null ? String(tx.order_id) : (tx.id != null ? String(tx.id) : null);
    const numKey = (tx.invoice_number || tx.order_number || tx.sale_number || '').trim().toLowerCase();
    const matchedInv = (orderIdKey && lookups.invoiceByOrderId?.get(orderIdKey)) || (numKey && lookups.invoiceByNum?.get(numKey));
    const matchedOrd = (orderIdKey && lookups.orderById?.get(orderIdKey)) || (numKey && lookups.orderByNum?.get(numKey));
    const rawMode = extractTxPaymentModeRaw(tx, lookups);

    const realName = pickRealCustomerValue(
        tx.customer_name,
        tx.customer?.name,
        matchedInv?.customer?.name,
        matchedInv?.customer_name,
        matchedOrd?.customer?.name,
        matchedOrd?.customer_name
    );
    const realPhone = pickRealCustomerValue(
        tx.customer_phone,
        tx.mobile,
        tx.customer?.phone,
        matchedInv?.customer?.phone,
        matchedInv?.customer_phone,
        matchedInv?.mobile,
        matchedOrd?.customer?.phone,
        matchedOrd?.customer_phone,
        matchedOrd?.mobile
    );
    const realAddress = pickRealCustomerValue(
        tx.billing_address,
        tx.customer_address,
        tx.customer?.address,
        matchedInv?.billing_address,
        matchedInv?.customer_address,
        matchedInv?.customer?.address,
        matchedOrd?.billing_address,
        matchedOrd?.customer_address,
        matchedOrd?.customer?.address
    );
    const realGstin = pickRealCustomerValue(
        tx.customer_gstin,
        tx.customer?.gstin,
        matchedInv?.customer_gstin,
        matchedInv?.customer?.gstin,
        matchedOrd?.customer_gstin,
        matchedOrd?.customer?.gstin
    );

    return {
        ...tx,
        sale_id: tx.sale_id ?? tx.order_id ?? tx.id ?? null,
        invoice_id: tx.invoice_id || matchedInv?.id || null,
        store_id: tx.store_id ?? matchedInv?.store_id ?? matchedOrd?.store_id ?? null,
        customer_id: tx.customer_id ?? matchedInv?.customer_id ?? matchedOrd?.customer_id ?? null,
        invoice_number: tx.invoice_number || matchedInv?.invoice_number || tx.order_number,
        customer_name: realName || 'Walk-in Customer',
        customer_phone: realPhone || tx.customer_phone || null,
        customer_address: realAddress || tx.customer_address || null,
        customer_gstin: realGstin || tx.customer_gstin || null,
        resolvedPaymentMode: formatPaymentMode(rawMode),
    };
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

/**
 * Clamps reporting start/end dates to today's IST date so report endpoints enforcing
 * past/current-day boundaries accept ongoing calendar year/month windows cleanly.
 */
export const getEffectiveReportDateBounds = (bounds, nowMs = Date.now()) => {
    const istDate = new Date(nowMs + 5.5 * 60 * 60 * 1000);
    const y = istDate.getUTCFullYear();
    const m = String(istDate.getUTCMonth() + 1).padStart(2, '0');
    const d = String(istDate.getUTCDate()).padStart(2, '0');
    const todayIst = `${y}-${m}-${d}`;
    const rawEnd = bounds?.endDate || todayIst;
    const rawStart = bounds?.startDate || rawEnd;
    const endDate = rawEnd > todayIst ? todayIst : rawEnd;
    const startDate = rawStart > endDate ? endDate : rawStart;
    return { startDate, endDate };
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
    const { selectedStoreId: selectedStore, setSelectedStoreId: setSelectedStore, setStores: setContextStores } = useStore();
    const [dateFilter, setDateFilter] = useState('this_year');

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
    const [receiptCustomerEditOpen, setReceiptCustomerEditOpen] = useState(false);
    const [receiptCustomerSaving, setReceiptCustomerSaving] = useState(false);
    const [receiptCustomerSaveError, setReceiptCustomerSaveError] = useState('');
    const [receiptCustomerForm, setReceiptCustomerForm] = useState({
        customer_name: '',
        customer_phone: '',
        billing_address: '',
        customer_gstin: '',
    });

    // ── API State ──
    const [summary, setSummary] = useState(null);
    const [overviewData, setOverviewData] = useState([]);
    const [yearlyOverviewData, setYearlyOverviewData] = useState([]);
    const [rcOverviewData, setRcOverviewData] = useState(null);
    const [revenueVsCost, setRevenueVsCost] = useState(null);
    const [topProducts, setTopProducts] = useState([]);
    const [transactions, setTransactions] = useState([]);
    const [historicalRecords, setHistoricalRecords] = useState([]);
    const [financialBreakdown, setFinancialBreakdown] = useState(null);

    // ── Recent Transactions Server-Side Pagination & Amount Tooltip State ──
    const [txPage, setTxPage] = useState(1);
    const [txPageSize, setTxPageSize] = useState(10); // 10, 20, 50, 100
    const [txTotal, setTxTotal] = useState(0);
    const [txTotalPages, setTxTotalPages] = useState(0);
    const [txLoading, setTxLoading] = useState(true);
    const [txError, setTxError] = useState(null);
    const [amountTooltip, setAmountTooltip] = useState(null);

    const txReqSeqRef = useRef(0);
    const txAbortControllerRef = useRef(null);
    const txLookupsRef = useRef({});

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

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [lastSyncTime, setLastSyncTime] = useState(null);
    const [error, setError] = useState(null);

    const reqSeqRef = useRef(0);
    const abortControllerRef = useRef(null);
    const manualRefreshLockRef = useRef(false);
    const manualRefreshSeqRef = useRef(0);
    const failedSectionKeysRef = useRef([]);
    const lastRawResultsRef = useRef(null);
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

    // Upsert historical records so existing orders/invoices update cleanly on refresh without stale entries
    const upsertHistoricalRecords = useCallback((records) => {
        if (!Array.isArray(records) || records.length === 0) return;
        setHistoricalRecords((prev) => {
            const byKey = new Map();
            const keyOf = (rec) => rec?.id || rec?.order_id || rec?.order_number || rec?.invoice_number || null;
            prev.forEach((p, idx) => {
                const k = keyOf(p) || `prev-${idx}`;
                byKey.set(String(k), p);
            });
            records.forEach((r, idx) => {
                const k = keyOf(r) || `new-${idx}`;
                byKey.set(String(k), r);
            });
            return Array.from(byKey.values());
        });
    }, []);

    // Load Authorized Stores
    const fetchStoreList = useCallback(async (signal, config = {}) => {
        try {
            const storeList = await getStores({ include_inactive: false }, { ...(signal ? { signal } : {}), ...config });
            if (Array.isArray(storeList)) {
                const activeStores = storeList.filter((s) => s && s.is_active === true);
                setStores(activeStores);
                setContextStores(activeStores);
            }
            return storeList;
        } catch (err) {
            if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') throw err;
            if (config?.throwOnError) throw err;
            console.warn('Could not load stores list:', err?.message || err);
            return null;
        }
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        fetchStoreList(controller.signal).catch((err) => {
            if (err?.name !== 'CanceledError' && err?.code !== 'ERR_CANCELED') {
                console.warn('Could not load stores list:', err?.message || err);
            }
        });
        return () => controller.abort();
    }, [fetchStoreList]);

    // Load Historical Records (Orders, Invoices, Sales) across oldest and newest pages on initial mount
    const fetchHistoricalData = useCallback(async (signal) => {
        try {
            const reqCfg = signal ? { signal } : {};
            const [ordersRes, invoicesRes, salesRes] = await Promise.allSettled([
                getDashboardOrders({ page: 1, page_size: 100 }, reqCfg),
                getDashboardInvoices({ page: 1, limit: 100 }, reqCfg),
                getSales({ page: 1, page_size: 100 }, reqCfg),
            ]);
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
                        const oldestOrders = await getDashboardOrders({ page: totalPages, page_size: 100 }, reqCfg);
                        const oldestList = Array.isArray(oldestOrders)
                            ? oldestOrders
                            : (oldestOrders?.items || oldestOrders?.data || []);
                        records.push(...oldestList);
                    } catch (_) { }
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
                        const oldestInvoices = await getDashboardInvoices({ page: totalPages, limit: 100 }, reqCfg);
                        const oldestList = Array.isArray(oldestInvoices)
                            ? oldestInvoices
                            : (oldestInvoices?.items || oldestInvoices?.data || []);
                        records.push(...oldestList);
                    } catch (_) { }
                }
            }
            if (salesRes.status === 'fulfilled' && salesRes.value) {
                const list = Array.isArray(salesRes.value)
                    ? salesRes.value
                    : (salesRes.value?.items || salesRes.value?.data || []);
                records.push(...list);
            }

            upsertHistoricalRecords(records);
        } catch (err) {
            if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
            console.warn('Could not fetch historical data records:', err?.message || err);
        }
    }, [upsertHistoricalRecords]);

    useEffect(() => {
        const controller = new AbortController();
        fetchHistoricalData(controller.signal);
        return () => controller.abort();
    }, [fetchHistoricalData]);

    // ── Fetch All Dashboard Data ──
    const fetchAllDashboardData = useCallback(async (storeIdVal, filterKey, yearVal, optionsOrSilent = false) => {
        const isSilent = typeof optionsOrSilent === 'object' ? Boolean(optionsOrSilent?.isSilent) : Boolean(optionsOrSilent);
        const isManual = typeof optionsOrSilent === 'object' ? Boolean(optionsOrSilent?.isManual) : isSilent;
        const manageLock = typeof optionsOrSilent === 'object' && optionsOrSilent?.manageLock !== undefined
            ? Boolean(optionsOrSilent.manageLock)
            : true;
        const retryOnlyKeys = typeof optionsOrSilent === 'object' && Array.isArray(optionsOrSilent?.retryOnlyKeys) && optionsOrSilent.retryOnlyKeys.length > 0
            ? new Set(optionsOrSilent.retryOnlyKeys)
            : null;

        if (isManual && manageLock && manualRefreshLockRef.current) return;
        if (isManual && manageLock) manualRefreshLockRef.current = true;

        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }
        const controller = new AbortController();
        abortControllerRef.current = controller;
        const { signal } = controller;

        const currentSeq = ++reqSeqRef.current;
        if (!isSilent) setLoading(true);
        if (manageLock) setRefreshing(true);
        setError(null);

        const storeFilter = storeIdVal ? Number(storeIdVal) : null;
        const currentYear = new Date().getFullYear();
        const targetYear = Number(yearVal) || currentYear;
        const bounds = getDateFilterBounds(filterKey, targetYear);
        const reportBounds = getEffectiveReportDateBounds(bounds);
        const apiPeriod = bounds.backendPeriod;

        const scopeKey = `${storeFilter || 'all'}|${filterKey}|${targetYear}`;
        if (!retryOnlyKeys || lastRawResultsRef.current?.scopeKey !== scopeKey) {
            lastRawResultsRef.current = { scopeKey, values: {} };
        }

        // Synchronize internal chart periods with the common date filter
        setPeriod(apiPeriod);
        setOverviewChartPeriod(bounds.chartPeriod);
        setRevCostChartPeriod(bounds.chartPeriod);

        try {
            const reportDateParams = {
                start_date: reportBounds.startDate,
                end_date: reportBounds.endDate,
                store_id: storeFilter || undefined,
            };

            const sharedReqConfig = {
                signal,
                noCache: isManual,
                throwOnError: isManual,
            };

            const prevValues = lastRawResultsRef.current?.values || {};
            const shouldFetch = (key) => !retryOnlyKeys || retryOnlyKeys.has(key);
            const runOrCached = (key, fetcher) => (
                shouldFetch(key) ? fetcher() : Promise.resolve(prevValues[key] ?? null)
            );

            const requests = [
                runOrCached('summary', () => getDashboardSummary(apiPeriod, storeFilter, targetYear, sharedReqConfig)),
                runOrCached('overview', () => getDashboardOverview(apiPeriod, storeFilter, targetYear, sharedReqConfig)),
                runOrCached('revCost', () => getRevenueVsCost(apiPeriod, storeFilter, targetYear, sharedReqConfig)),
                runOrCached('topProducts', () => getTopProducts(10, storeFilter, apiPeriod, targetYear, sharedReqConfig)),
                runOrCached('orders', () => getDashboardOrders({
                    store_id: storeFilter || undefined,
                    page: 1,
                    page_size: 100,
                    start_date: bounds.startDate,
                    end_date: bounds.endDate,
                    date_from: bounds.startDate,
                    date_to: bounds.endDate,
                    ...buildDateFilterParams(apiPeriod, targetYear),
                }, sharedReqConfig)),
                runOrCached('analyticsProducts', () => getAnalyticsProducts({
                    store_id: storeFilter || undefined,
                    start_date: reportBounds.startDate,
                    end_date: reportBounds.endDate,
                    date_from: reportBounds.startDate,
                    date_to: reportBounds.endDate,
                    ...buildDateFilterParams(apiPeriod, targetYear),
                }, sharedReqConfig)),
                runOrCached('customerStats', () => getDashboardCustomerStats({ store_id: storeFilter || undefined }, sharedReqConfig)),
                runOrCached('salesReport', () => getDashboardSalesReport({
                    period: apiPeriod === 'this_year' ? 'yearly' : 'monthly',
                    year: targetYear,
                    month: bounds.monthIndex !== undefined ? bounds.monthIndex + 1 : undefined,
                    store_id: storeFilter || undefined,
                }, sharedReqConfig)),
                runOrCached('profitLoss', () => getProfitLoss(reportDateParams, sharedReqConfig)),
                runOrCached('gstSummary', () => getGstSummary(reportDateParams, sharedReqConfig)),
                runOrCached('profitability', () => getProductProfitability(reportDateParams, sharedReqConfig)),
                runOrCached('salesSummary', () => getSalesSummary(reportDateParams, sharedReqConfig)),
                runOrCached('payments', () => getDashboardPayments({ store_id: storeFilter || undefined }, sharedReqConfig)),
                runOrCached('invoices', () => getDashboardInvoices({
                    store_id: storeFilter || undefined,
                    date_from: bounds.startDate,
                    date_to: bounds.endDate,
                    page_size: 100,
                }, sharedReqConfig)),
                runOrCached('sales', () => getSales({
                    store_id: storeFilter || undefined,
                    start_date: reportBounds.startDate,
                    end_date: reportBounds.endDate,
                    page_size: 100,
                }, sharedReqConfig)),
                (isManual && shouldFetch('stores'))
                    ? fetchStoreList(signal, sharedReqConfig)
                    : Promise.resolve(prevValues.stores ?? null),
                (storeFilter && shouldFetch('storeDetail'))
                    ? getDashboardStoreById(storeFilter, sharedReqConfig)
                    : Promise.resolve(null),
            ];

            const [
                summaryResult,
                overviewResult,
                revCostResult,
                topProductsResult,
                ordersResult,
                analyticsProductsResult,
                customerStatsResult,
                salesReportResult,
                profitLossResult,
                gstSummaryResult,
                profitabilityResult,
                salesSummaryResult,
                paymentsResult,
                invoicesResult,
                salesListResult,
                storesResult,
            ] = await Promise.allSettled(requests);

            if (signal.aborted || currentSeq !== reqSeqRef.current) return;

            // Update raw snapshot for any fulfilled endpoints so targeted Retry merges cleanly
            const settledEntries = {
                summary: summaryResult,
                overview: overviewResult,
                revCost: revCostResult,
                topProducts: topProductsResult,
                orders: ordersResult,
                analyticsProducts: analyticsProductsResult,
                customerStats: customerStatsResult,
                salesReport: salesReportResult,
                profitLoss: profitLossResult,
                gstSummary: gstSummaryResult,
                profitability: profitabilityResult,
                salesSummary: salesSummaryResult,
                payments: paymentsResult,
                invoices: invoicesResult,
                sales: salesListResult,
                stores: storesResult,
            };
            Object.entries(settledEntries).forEach(([k, res]) => {
                if (res?.status === 'fulfilled' && res.value !== undefined) {
                    lastRawResultsRef.current.values[k] = res.value;
                }
            });

            const isCanceledReason = (reason) =>
                reason?.name === 'CanceledError' || reason?.code === 'ERR_CANCELED';
            const extractErrMsg = (reason, fallback) => {
                const detail = reason?.response?.data?.detail;
                if (typeof detail === 'string' && detail) return detail;
                if (Array.isArray(detail) && detail.length > 0) {
                    return detail[0]?.msg || detail[0]?.message || fallback;
                }
                if (detail && typeof detail === 'object') {
                    return detail.message || fallback;
                }
                return reason?.response?.data?.message || reason?.message || fallback;
            };

            let hadError = false;
            let errorMsg = '';
            const failedSections = [];
            const nextFailedKeys = [];

            const checkFailure = (key, res, label, { ignore404 = false } = {}) => {
                if (res.status === 'rejected' && !isCanceledReason(res.reason)) {
                    if (ignore404 && res.reason?.response?.status === 404) return null;
                    failedSections.push(label);
                    nextFailedKeys.push(key);
                    return extractErrMsg(res.reason, `Failed to load ${label}`);
                }
                return null;
            };

            const summaryErr = checkFailure('summary', summaryResult, 'summary KPIs');
            const overviewErr = checkFailure('overview', overviewResult, 'sales overview');
            const revCostErr = checkFailure('revCost', revCostResult, 'revenue vs cost');
            const topProdErr = checkFailure('topProducts', topProductsResult, 'top products');
            checkFailure('orders', ordersResult, 'orders');
            checkFailure('analyticsProducts', analyticsProductsResult, 'product analytics', { ignore404: true });
            checkFailure('customerStats', customerStatsResult, 'customer stats', { ignore404: true });
            checkFailure('salesReport', salesReportResult, 'sales report');
            const profitLossErr = checkFailure('profitLoss', profitLossResult, 'profit & loss');
            checkFailure('gstSummary', gstSummaryResult, 'GST summary');
            const profitabilityErr = checkFailure('profitability', profitabilityResult, 'product profitability');
            checkFailure('salesSummary', salesSummaryResult, 'sales summary');
            checkFailure('payments', paymentsResult, 'payments');
            checkFailure('invoices', invoicesResult, 'invoices');
            checkFailure('sales', salesListResult, 'sales list');
            if (isManual) {
                checkFailure('stores', storesResult, 'stores');
            }

            failedSectionKeysRef.current = nextFailedKeys;

            if (summaryErr && failedSections.length === 1) {
                hadError = true;
                errorMsg = summaryErr;
            } else if (failedSections.length > 0) {
                hadError = true;
                errorMsg = failedSections.length === 1
                    ? (overviewErr || revCostErr || topProdErr || profitLossErr || profitabilityErr || `Partial refresh failure (${failedSections[0]})`)
                    : `Partial refresh failure (${failedSections.join(', ')})`;
            }

            const isHistoricalYear = targetYear !== currentYear;
            const sTime = new Date(`${bounds.startDate}T00:00:00`).getTime();
            const eTime = new Date(`${bounds.endDate}T23:59:59`).getTime();
            const inPeriod = (item) => {
                const rawD = item?.created_at || item?.order_date || item?.date || item?.updated_at;
                if (!rawD) return false;
                const t = new Date(rawD).getTime();
                return !isNaN(t) && t >= sTime && t <= eTime;
            };

            const extractList = (settled) => {
                if (settled?.status !== 'fulfilled' || !settled.value) return [];
                const raw = settled.value;
                return Array.isArray(raw) ? raw : (raw?.items || raw?.data || []);
            };

            const rawOrdersList = extractList(ordersResult);
            const rawInvoicesList = extractList(invoicesResult);
            const rawPaymentsList = extractList(paymentsResult);
            const rawSalesList = extractList(salesListResult);

            const matchingOrders = rawOrdersList.filter(inPeriod);
            const validOrders = matchingOrders.filter((o) => !isCancelledOrVoidTx(o));
            const matchingInvoices = rawInvoicesList.filter(inPeriod);
            const validInvoices = matchingInvoices.filter((inv) => !isCancelledOrVoidTx(inv));

            // Build lookup maps to enrich transaction Payment Mode & Customer from real backend records
            const paymentByOrderId = new Map();
            const paymentByNum = new Map();
            rawPaymentsList.forEach((p) => {
                if (!p) return;
                if (p.order_id != null && !paymentByOrderId.has(String(p.order_id))) {
                    paymentByOrderId.set(String(p.order_id), p);
                }
                [p.order_number, p.invoice_number].filter(Boolean).forEach((k) => {
                    const key = String(k).trim().toLowerCase();
                    if (!paymentByNum.has(key)) paymentByNum.set(key, p);
                });
            });

            const invoiceByOrderId = new Map();
            const invoiceByNum = new Map();
            rawInvoicesList.forEach((inv) => {
                if (!inv) return;
                if (inv.order_id != null && !invoiceByOrderId.has(String(inv.order_id))) {
                    invoiceByOrderId.set(String(inv.order_id), inv);
                }
                [inv.invoice_number, inv.order_number].filter(Boolean).forEach((k) => {
                    const key = String(k).trim().toLowerCase();
                    if (!invoiceByNum.has(key)) invoiceByNum.set(key, inv);
                });
            });

            const orderById = new Map();
            const orderByNum = new Map();
            rawOrdersList.forEach((ord) => {
                if (!ord) return;
                if (ord.id != null && !orderById.has(String(ord.id))) {
                    orderById.set(String(ord.id), ord);
                }
                if (ord.order_number) {
                    orderByNum.set(String(ord.order_number).trim().toLowerCase(), ord);
                }
            });

            const saleByNum = new Map();
            rawSalesList.forEach((sale) => {
                if (!sale) return;
                [sale.invoice_number, sale.sale_number, sale.order_number].filter(Boolean).forEach((k) => {
                    const key = String(k).trim().toLowerCase();
                    if (!saleByNum.has(key)) saleByNum.set(key, sale);
                });
            });

            const txLookups = {
                paymentByOrderId,
                paymentByNum,
                invoiceByOrderId,
                invoiceByNum,
                orderById,
                orderByNum,
                saleByNum,
            };

            txLookupsRef.current = txLookups;

            // Report data from backend endpoints
            const salesReport = (salesReportResult.status === 'fulfilled' && salesReportResult.value) ? salesReportResult.value : null;
            const profitLoss = (profitLossResult.status === 'fulfilled' && profitLossResult.value) ? profitLossResult.value : null;
            const gstSummary = (gstSummaryResult.status === 'fulfilled' && gstSummaryResult.value) ? gstSummaryResult.value : null;
            const profitability = (profitabilityResult.status === 'fulfilled' && profitabilityResult.value) ? profitabilityResult.value : null;
            const salesSummary = (salesSummaryResult.status === 'fulfilled' && salesSummaryResult.value) ? salesSummaryResult.value : null;

            const reportTotalSales = salesReport ? parseMetric(salesReport.total_sales) : null;
            const reportOrdersCount = salesReport ? Number(salesReport.total_orders ?? salesReport.total_sales_count ?? 0) : 0;
            const reportMonthlyBreakdown = salesReport && Array.isArray(salesReport.monthly_breakdown)
                ? salesReport.monthly_breakdown
                : [];

            // Unused analytics result guard (retained for future telemetry parity)
            void analyticsProductsResult;

            const summaryVal = (summaryResult.status === 'fulfilled' && summaryResult.value) ? summaryResult.value : null;
            const revCostVal = (revCostResult.status === 'fulfilled' && revCostResult.value) ? revCostResult.value : null;

            // Compute authoritative Tax (GST), Discounts, Refunds, Total Sales, Net Revenue (Excl. GST), and COGS
            const gstTotalTax = gstSummary
                ? (parseMetric(gstSummary.total_output_tax) ??
                    round2(
                        (parseMetric(gstSummary.output_cgst) || 0) +
                        (parseMetric(gstSummary.output_sgst) || 0) +
                        (parseMetric(gstSummary.output_igst) || 0)
                    ))
                : null;

            const docTaxSum = (() => {
                const sourceDocs = validInvoices.length > 0 ? validInvoices : validOrders;
                if (sourceDocs.length === 0) return null;
                let hasTaxField = false;
                let sum = 0;
                sourceDocs.forEach((doc) => {
                    const explicitTax = parseMetric(doc.tax_amount);
                    const splitTax =
                        (parseMetric(doc.cgst_amount) || 0) +
                        (parseMetric(doc.sgst_amount) || 0) +
                        (parseMetric(doc.igst_amount) || 0);
                    if (explicitTax !== null || doc.cgst_amount != null || doc.sgst_amount != null || doc.igst_amount != null) {
                        hasTaxField = true;
                        sum += explicitTax !== null ? explicitTax : splitTax;
                    }
                });
                return hasTaxField ? round2(sum) : null;
            })();

            const taxAmount =
                parseMetric(profitLoss?.tax_amount) ??
                (gstSummary?.data_found === false ? 0 : gstTotalTax) ??
                parseMetric(salesReport?.tax_amount) ??
                parseMetric(salesSummary?.total_tax) ??
                docTaxSum;

            const discounts =
                parseMetric(profitLoss?.discounts) ??
                parseMetric(salesReport?.discount_amount) ??
                parseMetric(salesSummary?.total_discount) ??
                null;

            const refunds =
                parseMetric(profitLoss?.refund_amount) ??
                parseMetric(salesReport?.refund_amount) ??
                null;

            // Total Sales (gross billed / invoiced sales per existing business definition, excluding cancelled)
            const summaryRawTotalSales = parseMetric(summaryVal?.total_sales);
            const ordersTotalSales = validOrders.length > 0
                ? round2(validOrders.reduce((acc, o) => acc + Number(o.total_amount ?? o.amount ?? 0), 0))
                : null;
            const invoicesTotalSales = validInvoices.length > 0
                ? round2(validInvoices.reduce((acc, inv) => acc + Number(inv.total_amount ?? inv.amount ?? 0), 0))
                : null;

            const authoritativeTotalSales = isHistoricalYear
                ? ((reportTotalSales !== null && reportTotalSales > 0)
                    ? reportTotalSales
                    : (parseMetric(profitLoss?.invoiced_revenue) ?? invoicesTotalSales ?? ordersTotalSales ?? 0))
                : (summaryRawTotalSales ??
                    reportTotalSales ??
                    parseMetric(profitLoss?.invoiced_revenue) ??
                    invoicesTotalSales ??
                    ordersTotalSales ??
                    0);

            // Net Sales Revenue Excluding GST (authoritative accounting denominator)
            const computeAuthoritativeNetRevenue = () => {
                // 1. Authoritative Profit & Loss endpoint: explicit tax-exclusive net revenue
                if (profitLoss) {
                    const plNetRev = parseMetric(profitLoss.net_revenue_tax_exclusive);
                    const plInvoiced = parseMetric(profitLoss.invoiced_revenue);
                    const plTax = parseMetric(profitLoss.tax_amount) ?? 0;
                    const plRefund = parseMetric(profitLoss.refund_amount) ?? 0;
                    if (plNetRev !== null && (plNetRev > 0 || !(plInvoiced > 0))) {
                        return Math.max(0, round2(plNetRev));
                    }
                    if (plInvoiced !== null) {
                        const taxExclBase = Math.max(0, plInvoiced - plTax);
                        const taxExclRatio = plInvoiced > 0 ? taxExclBase / plInvoiced : 1;
                        return Math.max(0, round2(taxExclBase - plRefund * taxExclRatio));
                    }
                }

                // 2. Sales report (Daily/Monthly/Yearly reports)
                if (salesReport) {
                    const srGross = parseMetric(salesReport.gross_sales);
                    const srDisc = parseMetric(salesReport.discount_amount) ?? 0;
                    const srNet = parseMetric(salesReport.net_sales);
                    const srTotal = parseMetric(salesReport.total_sales);
                    const srTax = parseMetric(salesReport.tax_amount);
                    const srRefund = parseMetric(salesReport.refund_amount) ?? 0;
                    if (srNet !== null) {
                        if (srTax !== null && srTax > 0 && srTotal !== null && Math.abs(srNet - (srTotal - srRefund)) <= 0.5) {
                            const netTaxable = Math.max(0, srTotal - srTax);
                            const ratio = srTotal > 0 ? netTaxable / srTotal : 1;
                            return Math.max(0, round2(netTaxable - srRefund * ratio));
                        }
                        if (srTax === null && gstSummary?.data_found && gstTotalTax !== null && gstTotalTax > 0 && srTotal !== null && srTotal > gstTotalTax) {
                            const netTaxable = Math.max(0, srTotal - gstTotalTax);
                            const ratio = srTotal > 0 ? netTaxable / srTotal : 1;
                            return Math.max(0, round2(netTaxable - srRefund * ratio));
                        }
                        if (srGross !== null && (srGross > 0 || !(srTotal > 0))) {
                            return Math.max(0, round2(srGross - srDisc));
                        }
                        return Math.max(0, round2(srNet));
                    }
                }

                // 3. Sales summary endpoint (subtotal net of discount)
                if (salesSummary) {
                    const ssSubtotal = parseMetric(salesSummary.total_subtotal);
                    const ssDiscount = parseMetric(salesSummary.total_discount) ?? 0;
                    const ssTotal = parseMetric(salesSummary.total_revenue);
                    const ssTax = parseMetric(salesSummary.total_tax) ?? 0;
                    if (ssSubtotal !== null && ssSubtotal > 0) {
                        return Math.max(0, round2(ssSubtotal - ssDiscount));
                    }
                    if (ssTotal !== null && ssTotal > 0) {
                        return Math.max(0, round2(ssTotal - ssTax));
                    }
                }

                // 4. Document-level taxable calculation (Invoices / non-cancelled Orders)
                const sourceDocs = validInvoices.length > 0 ? validInvoices : (isHistoricalYear ? validOrders : []);
                if (sourceDocs.length > 0) {
                    let hasExplicitTaxableOrTax = false;
                    let taxableSum = 0;
                    sourceDocs.forEach((doc) => {
                        const sub = parseMetric(doc.subtotal);
                        const disc = parseMetric(doc.discount_amount) ?? 0;
                        const docTax =
                            parseMetric(doc.tax_amount) ??
                            ((doc.cgst_amount != null || doc.sgst_amount != null || doc.igst_amount != null)
                                ? ((parseMetric(doc.cgst_amount) || 0) + (parseMetric(doc.sgst_amount) || 0) + (parseMetric(doc.igst_amount) || 0))
                                : null);
                        const tot = parseMetric(doc.total_amount ?? doc.amount) ?? 0;
                        if (sub !== null) {
                            hasExplicitTaxableOrTax = true;
                            taxableSum += Math.max(0, sub - disc);
                        } else if (docTax !== null) {
                            hasExplicitTaxableOrTax = true;
                            taxableSum += Math.max(0, tot - docTax);
                        }
                    });
                    if (hasExplicitTaxableOrTax) {
                        return Math.max(0, round2(taxableSum - (refunds || 0)));
                    }
                }

                // 5. Fallback to revenueVsCost / summary total_revenue, deducting GST once if raw equals GST-inclusive sales
                const rawRev = parseMetric(revCostVal?.revenue) ?? parseMetric(summaryVal?.total_revenue);
                if (rawRev !== null) {
                    if (
                        taxAmount !== null &&
                        taxAmount > 0 &&
                        rawRev > taxAmount &&
                        authoritativeTotalSales > 0 &&
                        Math.abs(rawRev - authoritativeTotalSales) <= 0.5
                    ) {
                        return Math.max(0, round2(rawRev - taxAmount));
                    }
                    return Math.max(0, round2(rawRev));
                }

                return null;
            };

            const authoritativeNetRevenue = computeAuthoritativeNetRevenue();

            // Authoritative COGS & coverage audit
            const plCogs = parseMetric(profitLoss?.cogs);
            const profCogs = parseMetric(profitability?.total_estimated_cost);
            const rcCogs = parseMetric(revCostVal?.cost);
            const sumCogs = parseMetric(summaryVal?.total_cost);

            const authoritativeCogs = (() => {
                if (plCogs !== null && (plCogs > 0 || !(profCogs > 0))) return plCogs;
                if (profCogs !== null && profCogs > 0) return profCogs;
                if (rcCogs !== null && (rcCogs > 0 || sumCogs === null || sumCogs === 0)) return rcCogs;
                if (sumCogs !== null) return sumCogs;
                return null;
            })();

            const profProducts = Array.isArray(profitability?.products) ? profitability.products : [];
            const totalProfRev = profProducts.reduce((acc, p) => acc + Math.max(0, Number(p.revenue || 0)), 0);
            const coveredProfRev = profProducts.reduce(
                (acc, p) => acc + (Number(p.estimated_cost || 0) > 0 ? Math.max(0, Number(p.revenue || 0)) : 0),
                0
            );
            const missingCostProducts = profProducts.filter(
                (p) => Number(p.revenue || 0) > 0 && !(Number(p.estimated_cost || 0) > 0)
            );
            const revenueCoveredRatio = totalProfRev > 0 ? coveredProfRev / totalProfRev : 1;

            let isCogsAvailable = true;
            let cogsLimitationNote = profitLoss?.cogs_data_limitation || profitability?.data_limitation_note || '';

            const effectiveRevenueForAudit = authoritativeNetRevenue ?? authoritativeTotalSales ?? 0;
            if (effectiveRevenueForAudit > 0) {
                if (authoritativeCogs === null || authoritativeCogs <= 0) {
                    isCogsAvailable = false;
                    cogsLimitationNote = 'Cost of Goods Sold (COGS) is ₹0 or missing from backend (`/reports/profit-loss` / product `cost_price`).';
                } else if (profProducts.length > 0 && totalProfRev > 0 && revenueCoveredRatio < 0.5) {
                    cogsLimitationNote = `Partial COGS: ${missingCostProducts.length} of ${profProducts.length} sold products have ₹0 product/variant/batch cost_price.`;
                } else if (missingCostProducts.length > 0) {
                    cogsLimitationNote = `Partial COGS: ${missingCostProducts.length} of ${profProducts.length} sold products have ₹0 cost_price.`;
                }
            } else if (authoritativeTotalSales > 0 && effectiveRevenueForAudit <= 0) {
                isCogsAvailable = false;
                cogsLimitationNote = 'Net sales excluding GST is ₹0 or negative after GST/returns.';
            }

            upsertHistoricalRecords([...rawOrdersList, ...rawInvoicesList, ...rawSalesList]);

            const hasAnyFinancialSource = Boolean(
                summaryVal || revCostVal || profitLoss || gstSummary || profitability ||
                salesReport || salesSummary || validInvoices.length > 0 || validOrders.length > 0
            );
            if (hasAnyFinancialSource || !isManual) {
                setFinancialBreakdown({
                    totalSales: authoritativeTotalSales,
                    netRevenueExclGst: authoritativeNetRevenue,
                    taxAmount,
                    discounts,
                    refunds,
                    cogs: authoritativeCogs,
                    isCogsAvailable,
                    cogsLimitationNote,
                    revenueCoveredRatio,
                    missingCostCount: missingCostProducts.length,
                    totalProductsCount: profProducts.length,
                });
            }

            // 1. Dashboard Summary
            if (summaryVal) {
                const val = summaryVal;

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
                let finalTotalSales = authoritativeTotalSales;
                let finalTotalRevenue = authoritativeNetRevenue ?? parseMetric(val.total_revenue) ?? 0;
                let finalProductsSold = parseMetric(val.products_sold);
                let finalTotalCost = authoritativeCogs;
                let finalGrossProfit = (isCogsAvailable && finalTotalCost !== null)
                    ? round2(finalTotalRevenue - finalTotalCost)
                    : null;
                let finalGrossMargin = (isCogsAvailable && finalGrossProfit !== null)
                    ? (finalTotalRevenue > 0 ? round2((finalGrossProfit / finalTotalRevenue) * 100) : (finalTotalSales === 0 ? 0 : null))
                    : null;

                if (isHistoricalYear) {
                    if (validOrders.length > 0) {
                        const sumSales = validOrders.reduce((acc, o) => acc + Number(o.total_amount ?? o.amount ?? 0), 0);
                        const sumProds = validOrders.reduce((acc, o) => {
                            const items = o.items || o.order_items || [];
                            const q = items.reduce((iq, it) => iq + Number(it.quantity || 1), 0);
                            return acc + (q || 1);
                        }, 0);
                        finalTodaySales = 0;
                        finalMonthlySales = (reportTotalSales !== null && reportTotalSales > 0) ? reportTotalSales : sumSales;
                        finalTotalSales = (reportTotalSales !== null && reportTotalSales > 0) ? reportTotalSales : sumSales;
                        finalProductsSold = sumProds;
                    } else if (reportTotalSales !== null && reportTotalSales > 0) {
                        finalTodaySales = 0;
                        finalMonthlySales = reportTotalSales;
                        finalTotalSales = reportTotalSales;
                        finalProductsSold = reportOrdersCount;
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

                setSummary({
                    mode: val.mode || 'all_stores',
                    store_id: val.store_id ?? null,
                    store_name: val.store_name ?? null,
                    today_sales: finalTodaySales,
                    monthly_sales: finalMonthlySales,
                    total_customers: authoritativeCustomers,
                    total_revenue: finalTotalRevenue,
                    low_stock_products: parseMetric(val.low_stock_products),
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
                });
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
                    } else if (validOrders.length > 0) {
                        list = validOrders.map((o) => ({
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
            } else if (!isSilent && !isManual) {
                setOverviewData([]);
            }

            // 3. Revenue vs Cost Chart
            if (revCostVal || authoritativeNetRevenue !== null) {
                const val = revCostVal || {};
                const rev = authoritativeNetRevenue ?? parseMetric(val.revenue) ?? 0;
                const cst = isCogsAvailable
                    ? (authoritativeCogs ?? parseMetric(val.cost) ?? 0)
                    : (authoritativeCogs ?? parseMetric(val.cost) ?? 0);
                const gp = isCogsAvailable ? round2(rev - cst) : null;
                const gm = isCogsAvailable
                    ? (rev > 0 ? round2((gp / rev) * 100) : (authoritativeTotalSales === 0 ? 0 : null))
                    : null;
                let monthlyData = Array.isArray(val.monthly) ? val.monthly : undefined;

                if (isHistoricalYear) {
                    if (apiPeriod === 'this_year' && reportMonthlyBreakdown.length > 0) {
                        monthlyData = reportMonthlyBreakdown.map((m) => ({
                            date: m.month_name || m.month,
                            month: m.month_name || m.month,
                            revenue: Number(m.net_sales ?? m.total_sales ?? 0),
                            cost: 0,
                        }));
                    } else if (validOrders.length > 0) {
                        monthlyData = validOrders.map((o) => ({
                            date: o.created_at || o.order_date || o.date,
                            revenue: Number(o.subtotal != null ? (Number(o.subtotal) - Number(o.discount_amount || 0)) : (o.total_amount ?? o.amount ?? 0)),
                            cost: 0,
                        }));
                    } else {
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
            } else if (!isSilent && !isManual) {
                setRevenueVsCost(null);
            }

            // 4. Top Selling Products
            if (topProductsResult.status === 'fulfilled' && topProductsResult.value) {
                let prods = Array.isArray(topProductsResult.value.top_products)
                    ? topProductsResult.value.top_products
                    : [];

                if (isHistoricalYear && prods.length === 0 && validOrders.length > 0) {
                    const prodMap = new Map();
                    validOrders.forEach((o) => {
                        const statusStr = String(o.status || '').toLowerCase();
                        if (['returned', 'refunded', 'cancelled', 'canceled', 'void', 'draft'].includes(statusStr)) return;
                        const items = o.items || o.order_items || [];
                        const ordSub = Number(o.subtotal ?? 0);
                        const ordDisc = Number(o.discount_amount ?? o.discount ?? 0);
                        const discFactor = ordSub > 0 && ordDisc > 0
                            ? Math.max(0, (ordSub - ordDisc) / ordSub)
                            : 1;
                        items.forEach((it) => {
                            const name = it.product_name || it.name || 'Product';
                            const existing = prodMap.get(name) || { product_name: name, sku: it.sku, quantity_sold: 0, selling_price: 0, revenue: 0 };
                            const q = Number(it.quantity ?? 1);
                            const up = Number(it.unit_price ?? it.price ?? 0);
                            const disc = Number(it.discount_amount ?? it.discount ?? 0);
                            const lineRev = Math.max(0, (q * up - disc) * discFactor);
                            existing.quantity_sold += q;
                            existing.revenue = round2(existing.revenue + lineRev);
                            existing.selling_price = existing.quantity_sold > 0
                                ? round2(existing.revenue / existing.quantity_sold)
                                : 0;
                            prodMap.set(name, existing);
                        });
                    });
                    prods = Array.from(prodMap.values());
                }

                const normalized = prods.map((p) => {
                    const qty = Number(p.quantity_sold ?? p.total_quantity_sold ?? 0);
                    const rev = Number(p.revenue ?? p.total_revenue ?? 0);
                    const sp = p.selling_price != null
                        ? Number(p.selling_price)
                        : (qty > 0 ? round2(rev / qty) : 0);
                    return {
                        ...p,
                        quantity_sold: qty,
                        selling_price: sp,
                        revenue: rev,
                    };
                });

                const sorted = [...normalized].sort((a, b) => Number(b.revenue || 0) - Number(a.revenue || 0));
                setTopProducts(sorted);
            } else if (!isSilent && !isManual) {
                setTopProducts([]);
            }

            // 5. Re-enrich already-loaded server-paginated transactions when auxiliary lookups arrive
            setTransactions((prev) =>
                Array.isArray(prev) && prev.length > 0
                    ? prev.map((tx) => normalizeDashboardTransaction(tx, txLookups))
                    : prev
            );

            if (hadError && errorMsg) {
                setError(errorMsg);
            } else {
                setLastSyncTime(new Date());
            }
        } catch (err) {
            if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
            if (currentSeq === reqSeqRef.current) {
                setError(err?.message || 'Unable to connect to dashboard API');
            }
        } finally {
            if (isManual && manageLock) manualRefreshLockRef.current = false;
            if (currentSeq === reqSeqRef.current) {
                setLoading(false);
                if (manageLock) setRefreshing(false);
            }
        }
    }, [fetchStoreList, upsertHistoricalRecords]);

    // Dedicated Server-Side Paginated Recent Transactions Fetcher
    const fetchRecentTransactionsPage = useCallback(async (pageNum, pageSizeVal, storeIdVal, filterKey, yearVal, requestOpts = {}) => {
        if (txAbortControllerRef.current) {
            txAbortControllerRef.current.abort();
        }
        const controller = new AbortController();
        txAbortControllerRef.current = controller;
        const { signal } = controller;
        const currentSeq = ++txReqSeqRef.current;

        setTxLoading(true);
        setTxError(null);

        const storeFilter = storeIdVal ? Number(storeIdVal) : null;
        const targetYear = Number(yearVal) || new Date().getFullYear();
        const bounds = getDateFilterBounds(filterKey, targetYear);

        try {
            const res = await getRecentTransactions(
                {
                    page: pageNum,
                    page_size: pageSizeVal,
                    store_id: storeFilter,
                    start_date: bounds.startDate,
                    end_date: bounds.endDate,
                    period: bounds.backendPeriod,
                    year: targetYear,
                },
                { signal, ...(requestOpts?.noCache ? { noCache: true } : {}) }
            );

            if (signal.aborted || currentSeq !== txReqSeqRef.current) return;

            const lookups = txLookupsRef.current || {};
            const rows = (res?.transactions || []).map((tx) => normalizeDashboardTransaction(tx, lookups));

            const totalRecords = Number(res?.total_records ?? res?.total ?? rows.length) || 0;
            const totalPages = Number(res?.total_pages ?? (totalRecords > 0 ? Math.ceil(totalRecords / pageSizeVal) : 0));

            setTransactions(rows);
            setTxTotal(totalRecords);
            setTxTotalPages(totalPages);
        } catch (err) {
            if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
            if (currentSeq === txReqSeqRef.current) {
                setTransactions([]);
                setTxTotal(0);
                setTxTotalPages(0);
                setTxError(
                    err?.response?.data?.detail ||
                    err?.response?.data?.message ||
                    err?.message ||
                    'Unable to load recent transactions'
                );
            }
        } finally {
            if (currentSeq === txReqSeqRef.current) {
                setTxLoading(false);
            }
        }
    }, []);

    // Initial load and filter/year change trigger
    useEffect(() => {
        manualRefreshSeqRef.current += 1;
        manualRefreshLockRef.current = false;
        fetchAllDashboardData(selectedStore, dateFilter, selectedYear);
        return () => {
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        };
    }, [selectedStore, dateFilter, selectedYear, fetchAllDashboardData]);

    // Server-side paginated Recent Transactions fetch trigger
    useEffect(() => {
        fetchRecentTransactionsPage(txPage, txPageSize, selectedStore, dateFilter, selectedYear);
        return () => {
            if (txAbortControllerRef.current) {
                txAbortControllerRef.current.abort();
            }
        };
    }, [txPage, txPageSize, selectedStore, dateFilter, selectedYear, fetchRecentTransactionsPage]);

    const handleStoreChange = (val) => {
        setSelectedStore(val);
        setTxPage(1);
    };

    const handleCommonFilterChange = (val) => {
        setDateFilter(val);
        setTxPage(1);
    };

    const handleYearChange = (yr) => {
        setSelectedYear(Number(yr));
        setTxPage(1);
    };

    const handleManualRefresh = useCallback(async () => {
        if (refreshing || manualRefreshLockRef.current) return;
        manualRefreshLockRef.current = true;
        failedSectionKeysRef.current = [];
        const refreshRunId = ++manualRefreshSeqRef.current;
        setRefreshing(true);

        try {
            await Promise.allSettled([
                fetchAllDashboardData(selectedStore, dateFilter, selectedYear, {
                    isSilent: false,
                    isManual: true,
                    manageLock: false,
                }),
                fetchRecentTransactionsPage(txPage, txPageSize, selectedStore, dateFilter, selectedYear, {
                    noCache: true,
                }),
            ]);
        } finally {
            if (refreshRunId === manualRefreshSeqRef.current) {
                manualRefreshLockRef.current = false;
                setRefreshing(false);
            }
        }
    }, [
        refreshing,
        selectedStore,
        dateFilter,
        selectedYear,
        txPage,
        txPageSize,
        fetchAllDashboardData,
        fetchRecentTransactionsPage,
    ]);

    // Retries only previously failed dashboard sections where possible instead of re-fetching healthy endpoints
    const handleRetryFailed = useCallback(async () => {
        if (refreshing || manualRefreshLockRef.current) return;
        const failedKeys = failedSectionKeysRef.current;
        if (!Array.isArray(failedKeys) || failedKeys.length === 0) {
            return handleManualRefresh();
        }

        manualRefreshLockRef.current = true;
        const refreshRunId = ++manualRefreshSeqRef.current;
        setRefreshing(true);

        try {
            await fetchAllDashboardData(selectedStore, dateFilter, selectedYear, {
                isSilent: false,
                isManual: true,
                manageLock: false,
                retryOnlyKeys: failedKeys,
            });
        } finally {
            if (refreshRunId === manualRefreshSeqRef.current) {
                manualRefreshLockRef.current = false;
                setRefreshing(false);
            }
        }
    }, [
        refreshing,
        selectedStore,
        dateFilter,
        selectedYear,
        fetchAllDashboardData,
        handleManualRefresh,
    ]);

    // Store label
    const selectedStoreLabel = useMemo(() => {
        if (!selectedStore) return 'All Stores';
        const found = stores.find((s) => String(s.id) === String(selectedStore));
        return found ? found.name : `Store #${selectedStore}`;
    }, [selectedStore, stores]);

    // Financial Metrics Calculation (Net Sales Excluding GST vs COGS)
    const financialMetrics = useMemo(() => {
        let revenue = 0;
        if (financialBreakdown?.netRevenueExclGst !== null && financialBreakdown?.netRevenueExclGst !== undefined) {
            revenue = Number(financialBreakdown.netRevenueExclGst);
        } else if (revenueVsCost?.revenue !== null && revenueVsCost?.revenue !== undefined) {
            revenue = Number(revenueVsCost.revenue);
        } else if (summary?.total_revenue !== null && summary?.total_revenue !== undefined) {
            revenue = Number(summary.total_revenue);
        } else if (summary?.total_sales !== null && summary?.total_sales !== undefined) {
            revenue = Number(summary.total_sales);
        }

        let cost = 0;
        if (financialBreakdown?.cogs !== null && financialBreakdown?.cogs !== undefined) {
            cost = Number(financialBreakdown.cogs);
        } else if (revenueVsCost?.cost !== null && revenueVsCost?.cost !== undefined) {
            cost = Number(revenueVsCost.cost);
        } else if (summary?.total_cost !== null && summary?.total_cost !== undefined) {
            cost = Number(summary.total_cost);
        }

        const totalSalesVal = financialBreakdown?.totalSales ?? parseMetric(summary?.total_sales) ?? revenue;
        const isCogsAvailable = financialBreakdown
            ? financialBreakdown.isCogsAvailable
            : (revenue <= 0 ? totalSalesVal === 0 : cost > 0);

        const grossProfit = round2(revenue - cost);
        const grossMargin = isCogsAvailable
            ? (revenue > 0 ? round2((grossProfit / revenue) * 100) : (totalSalesVal === 0 ? 0 : null))
            : null;
        const markup = isCogsAvailable && cost > 0 ? round2((grossProfit / cost) * 100) : null;

        return {
            revenue,
            cost,
            grossProfit,
            grossMargin,
            markup,
            isCogsAvailable,
            cogsLimitationNote: financialBreakdown?.cogsLimitationNote || '',
            taxAmount: financialBreakdown?.taxAmount ?? null,
            discounts: financialBreakdown?.discounts ?? null,
            refunds: financialBreakdown?.refunds ?? null,
            totalSales: totalSalesVal,
        };
    }, [financialBreakdown, revenueVsCost, summary]);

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
                    } catch (_) { }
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

        const scaleBucketsField = (buckets, key, targetTotal) => {
            if (targetTotal === null || targetTotal === undefined || !Number.isFinite(Number(targetTotal))) return;
            const currentSum = buckets.reduce((acc, b) => acc + (Number(b[key]) || 0), 0);
            if (currentSum > 0 && Math.abs(currentSum - targetTotal) > 0.5) {
                const ratio = targetTotal / currentSum;
                buckets.forEach((b) => {
                    b[key] = round2(b[key] * ratio);
                });
                const scaledSum = buckets.reduce((acc, b) => acc + b[key], 0);
                const drift = round2(targetTotal - scaledSum);
                if (drift !== 0) {
                    const topBucket = buckets.reduce((prev, curr) => (curr[key] > prev[key] ? curr : prev), buckets[0]);
                    if (topBucket && topBucket[key] > 0) {
                        topBucket[key] = round2(topBucket[key] + drift);
                    }
                }
            }
        };

        const reconcileSeriesTotals = (buckets) => {
            scaleBucketsField(buckets, 'revenue', financialBreakdown?.netRevenueExclGst);

            const targetCost = financialBreakdown?.cogs ?? financialMetrics.cost;
            const currentCostSum = buckets.reduce((acc, b) => acc + (Number(b.cost) || 0), 0);
            if (targetCost > 0 && currentCostSum === 0) {
                const revSum = buckets.reduce((acc, b) => acc + b.revenue, 0);
                if (revSum > 0) {
                    buckets.forEach((b) => {
                        b.cost = b.revenue > 0 ? round2((b.revenue / revSum) * targetCost) : 0;
                    });
                    const sumCosts = buckets.reduce((acc, b) => acc + b.cost, 0);
                    const drift = round2(targetCost - sumCosts);
                    if (drift !== 0) {
                        const topBucket = buckets.reduce((prev, curr) => (curr.revenue > prev.revenue ? curr : prev), buckets[0]);
                        if (topBucket && topBucket.revenue > 0) {
                            topBucket.cost = round2(topBucket.cost + drift);
                        }
                    }
                }
            } else {
                scaleBucketsField(buckets, 'cost', financialBreakdown?.cogs);
            }

            buckets.forEach((b) => {
                b.grossProfit = round2(b.revenue - b.cost);
                b.grossMargin = b.revenue > 0 ? round2((b.grossProfit / b.revenue) * 100) : 0;
            });
            return buckets;
        };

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

                const totalYearRevenue = monthlyData.reduce((sum, d) => sum + d.revenue, 0);
                const totalYearCost = financialMetrics.cost;

                if (totalYearRevenue === 0 && financialMetrics.revenue > 0) {
                    const currentMonthIdx = Math.min(Math.max(0, new Date().getMonth()), 11);
                    monthlyData[currentMonthIdx].revenue = financialMetrics.revenue;
                } else if (totalYearRevenue === 0 && totalYearCost > 0) {
                    const currentMonthIdx = Math.min(Math.max(0, new Date().getMonth()), 11);
                    monthlyData[currentMonthIdx].cost = totalYearCost;
                }
            }

            return reconcileSeriesTotals(monthlyData);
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
                        } catch (_) { }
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

            const totalPeriodRev = dailyData.reduce((sum, d) => sum + d.revenue, 0);
            const periodCost = Number(revenueVsCost?.cost !== null && revenueVsCost?.cost !== undefined ? revenueVsCost.cost : financialMetrics.cost);

            if (totalPeriodRev === 0 && financialMetrics.revenue > 0) {
                const targetDay = revCostChartPeriod === 'this_month' ? Math.min(new Date().getDate(), daysInMonth) : daysInMonth;
                dailyData[targetDay - 1].revenue = financialMetrics.revenue;
            } else if (totalPeriodRev === 0 && periodCost > 0) {
                const targetDay = revCostChartPeriod === 'this_month' ? Math.min(new Date().getDate(), daysInMonth) : daysInMonth;
                dailyData[targetDay - 1].cost = periodCost;
            }
        }

        return reconcileSeriesTotals(dailyData);
    }, [revCostChartPeriod, rcOverviewData, overviewData, sortedOverviewData, yearlyOverviewData, revenueVsCost, financialMetrics, financialBreakdown, revCostMeta]);

    const revCostXAxisTicks = useMemo(() => {
        if (revCostChartPeriod === 'this_year' || (typeof revCostChartPeriod === 'string' && /^\d{4}$/.test(revCostChartPeriod.trim()))) {
            return undefined;
        }
        return getMilestoneTicks(revCostMeta.daysInMonth);
    }, [revCostChartPeriod, revCostMeta]);

    const effectiveRevCostMetrics = useMemo(() => {
        const sumRev = monthlyRevVsCostData.reduce((acc, d) => acc + (Number(d.revenue) || 0), 0);
        const sumCost = monthlyRevVsCostData.reduce((acc, d) => acc + (Number(d.cost) || 0), 0);

        let rev = financialBreakdown?.netRevenueExclGst !== null && financialBreakdown?.netRevenueExclGst !== undefined
            ? financialMetrics.revenue
            : sumRev;
        let cost = financialBreakdown?.cogs !== null && financialBreakdown?.cogs !== undefined
            ? financialMetrics.cost
            : sumCost;

        if (rev === 0 && financialMetrics.revenue > 0) {
            rev = financialMetrics.revenue;
        }
        if (cost === 0 && financialMetrics.cost > 0) {
            cost = financialMetrics.cost;
        }

        const grossProfit = round2(rev - cost);
        const isCogsAvailable = financialMetrics.isCogsAvailable;
        const grossMargin = isCogsAvailable
            ? (rev > 0 ? round2((grossProfit / rev) * 100) : (financialMetrics.totalSales === 0 ? 0 : null))
            : null;
        const markup = isCogsAvailable && cost > 0 ? round2((grossProfit / cost) * 100) : null;

        return {
            revenue: rev,
            cost: cost,
            grossProfit,
            grossMargin,
            markup,
            isCogsAvailable,
        };
    }, [monthlyRevVsCostData, financialMetrics, financialBreakdown]);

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
        if (financialBreakdown?.totalSales !== null && financialBreakdown?.totalSales !== undefined) {
            return Number(financialBreakdown.totalSales);
        }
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
    }, [financialBreakdown?.totalSales, overviewChartPeriod, sortedOverviewData, summary]);

    const totalRevenueKpiAmount = useMemo(() => {
        return effectiveRevCostMetrics.revenue;
    }, [effectiveRevCostMetrics]);

    // ── Server-Side Recent Transactions Pagination Bounds ──
    const totalTxPages = Math.max(1, txTotalPages || (txTotal > 0 ? Math.ceil(txTotal / txPageSize) : 1));
    const safeTxPage = Math.min(txPage, totalTxPages);

    useEffect(() => {
        if (txTotalPages > 0 && txPage > txTotalPages) {
            setTxPage(txTotalPages);
        }
    }, [txPage, txTotalPages]);

    const paginatedTransactions = transactions;

    // ── Invoice Receipt View Handler ──
    const handleOpenReceipt = async (tx) => {
        setSelectedReceiptTx(tx);
        setReceiptModalOpen(true);
        setReceiptLoading(true);
        setReceiptError(null);
        setReceiptInvoiceData(null);
        setReceiptCustomerEditOpen(false);
        setReceiptCustomerSaveError('');

        const orderId = tx.order_id ?? tx.sale_id ?? (!tx.invoice_id && !tx.invoice_number ? tx.id : null);
        const explicitInvoiceId =
            tx.invoice_id ||
            (tx.invoice_number && !tx.order_id && !tx.sale_id ? tx.id : null);
        const initialStoreId = tx.store_id ?? (selectedStore ? Number(selectedStore) : null);

        try {
            const [invByIdRes, ordByIdRes, paymentsRes] = await Promise.allSettled([
                explicitInvoiceId ? getInvoiceById(explicitInvoiceId) : Promise.resolve(null),
                orderId ? getOrderById(orderId) : Promise.resolve(null),
                orderId ? getDashboardPayments({ order_id: orderId }) : Promise.resolve([]),
            ]);

            let invData = invByIdRes.status === 'fulfilled' ? invByIdRes.value : null;
            const ordData = ordByIdRes.status === 'fulfilled' ? ordByIdRes.value : null;
            const orderPayments = (paymentsRes.status === 'fulfilled' && Array.isArray(paymentsRes.value))
                ? paymentsRes.value
                : [];

            // Guard against mismatched invoice/order IDs
            if (invData && orderId && invData.order_id != null && Number(invData.order_id) !== Number(orderId)) {
                invData = null;
            }

            const invNumClean = String(tx.invoice_number || '').trim();
            const invNumUpper = invNumClean.toUpperCase();
            const hasRealInvoiceNumber = Boolean(
                invNumClean &&
                (invNumUpper.includes('INV-') || tx.invoice_id || (!invNumUpper.startsWith('ORD-') && !invNumUpper.startsWith('SALE-')))
            );

            if (!invData && hasRealInvoiceNumber) {
                invData = await getDashboardInvoiceByNumber(invNumClean);
                if (invData && orderId && invData.order_id != null && Number(invData.order_id) !== Number(orderId)) {
                    invData = null;
                }
            }

            if (!invData && (orderId || hasRealInvoiceNumber)) {
                try {
                    const invListRes = await getInvoices({
                        store_id: initialStoreId || undefined,
                        invoice_number: invNumClean || undefined,
                        page_size: 10,
                    });
                    const invItems = Array.isArray(invListRes) ? invListRes : (invListRes?.items || invListRes?.data || []);
                    const matched = invItems.find(
                        (inv) =>
                            (orderId && Number(inv?.order_id) === Number(orderId)) ||
                            (invNumClean && String(inv?.invoice_number || '').trim() === invNumClean)
                    );
                    if (matched?.id) {
                        invData = await getInvoiceById(matched.id);
                    }
                } catch (e) {
                    console.warn('Could not search invoice list by orderId:', e?.message || e);
                }
            }

            if (!invData && orderId && (!ordData || hasRealInvoiceNumber)) {
                try {
                    invData = await getInvoiceByOrderId(orderId);
                } catch (e) {
                    console.warn('Could not fetch invoice by orderId...', e);
                }
            }

            const baseDoc = invData || ordData || tx;
            const resolvedStoreId = invData?.store_id ?? ordData?.store_id ?? initialStoreId;
            const invNumLower = invNumClean.toLowerCase();
            const lookupOrd =
                (orderId ? txLookupsRef.current?.orderById?.get(String(orderId)) : null) ||
                (invNumLower ? txLookupsRef.current?.orderByNum?.get(invNumLower) : null);
            const lookupInv =
                (orderId ? txLookupsRef.current?.invoiceByOrderId?.get(String(orderId)) : null) ||
                (invNumLower ? txLookupsRef.current?.invoiceByNum?.get(invNumLower) : null);
            const resolvedCustomerId =
                invData?.customer_id ??
                ordData?.customer_id ??
                tx?.customer_id ??
                invData?.customer?.id ??
                ordData?.customer?.id ??
                lookupInv?.customer_id ??
                lookupOrd?.customer_id ??
                null;

            let storeDetail = resolvedStoreId != null
                ? stores.find((s) => String(s.id) === String(resolvedStoreId)) || null
                : (stores.length === 1 ? stores[0] : (stores.find((s) => s.is_main) || null));

            const [storeDetailRes, docSettingRes, brandingRes] = await Promise.allSettled([
                resolvedStoreId != null ? getDashboardStoreById(resolvedStoreId) : Promise.resolve(null),
                getDocumentSetting(resolvedStoreId),
                getEffectiveBranding(resolvedStoreId),
            ]);
            const fetchedStore = storeDetailRes.status === 'fulfilled' ? storeDetailRes.value : null;
            if (fetchedStore) storeDetail = { ...(storeDetail || {}), ...fetchedStore };
            const docSetting = docSettingRes.status === 'fulfilled' ? docSettingRes.value : null;
            const brandingSetting = brandingRes.status === 'fulfilled' ? brandingRes.value : null;

            let customerDetail = mergeCustomerObjects(
                lookupInv?.customer,
                lookupOrd?.customer,
                ordData?.customer,
                invData?.customer
            );
            const hasCompleteCust = Boolean(
                customerDetail &&
                !isPlaceholderCustomerValue(customerDetail.name) &&
                !isPlaceholderCustomerValue(customerDetail.phone || customerDetail.mobile) &&
                !isPlaceholderCustomerValue(customerDetail.billing_address || customerDetail.address) &&
                customerDetail.gstin !== undefined
            );
            if (resolvedCustomerId && !hasCompleteCust) {
                try {
                    const fetchedCust = await getCustomerById(resolvedCustomerId);
                    if (fetchedCust) {
                        customerDetail = mergeCustomerObjects(customerDetail, fetchedCust);
                    }
                } catch (e) {
                    console.warn('Could not fetch customer details for receipt:', e?.message || e);
                }
            }

            // Hydrate actual product/variant barcodes if missing from item payload (never using SKU as fallback)
            const rawItems = baseDoc?.items || baseDoc?.order_items || ordData?.items || [];
            const missingBarcodeProductIds = [...new Set(
                (Array.isArray(rawItems) ? rawItems : [])
                    .filter((it) => {
                        const existingBc =
                            it?.barcode ??
                            it?.product_barcode ??
                            it?.variant_barcode ??
                            it?.variant_rel?.barcode ??
                            it?.variant?.barcode ??
                            it?.product?.barcode ??
                            null;
                        return !existingBc && it?.product_id;
                    })
                    .map((it) => Number(it.product_id))
                    .filter((id) => Number.isFinite(id) && id > 0)
            )];

            const productMap = {};
            if (missingBarcodeProductIds.length > 0) {
                const fetchedProducts = await Promise.allSettled(
                    missingBarcodeProductIds.map((pid) => getDashboardProductById(pid))
                );
                fetchedProducts.forEach((res, idx) => {
                    if (res.status === 'fulfilled' && res.value) {
                        productMap[missingBarcodeProductIds[idx]] = res.value;
                    }
                });
            }

            const resolvedPayments =
                (Array.isArray(invData?.payments) && invData.payments.length > 0)
                    ? invData.payments
                    : (orderPayments.length > 0 ? orderPayments : []);

            setReceiptInvoiceData({
                ...baseDoc,
                __order: ordData,
                __store: storeDetail || baseDoc?.store || null,
                __docSetting: docSetting,
                __branding: brandingSetting,
                __customer: customerDetail,
                __payments: resolvedPayments,
                __productsById: productMap,
            });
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
        const productsById = source.__productsById || {};
        const items = source.items || source.order_items || source.__order?.items || source.order?.items;
        if (Array.isArray(items) && items.length > 0) {
            return items.map((it) => {
                const fetchedProd = it?.product_id ? productsById[Number(it.product_id)] : null;
                const variantMatch = (fetchedProd && it?.variant_id && Array.isArray(fetchedProd.variant_list))
                    ? fetchedProd.variant_list.find((v) => Number(v.id) === Number(it.variant_id))
                    : null;
                const resolvedBarcode =
                    it?.barcode ||
                    it?.product_barcode ||
                    it?.variant_barcode ||
                    it?.variant_rel?.barcode ||
                    it?.variant?.barcode ||
                    it?.product?.barcode ||
                    variantMatch?.barcode ||
                    fetchedProd?.barcode ||
                    null;
                const resolvedSku =
                    it?.sku ||
                    it?.variant_rel?.sku ||
                    it?.variant?.sku ||
                    it?.product?.sku ||
                    variantMatch?.sku ||
                    fetchedProd?.sku ||
                    null;
                const resolvedHsn =
                    it?.hsn_code ||
                    it?.product?.hsn_code ||
                    fetchedProd?.hsn_code ||
                    null;
                return {
                    ...it,
                    sku: resolvedSku,
                    barcode: resolvedBarcode || null,
                    hsn_code: resolvedHsn,
                };
            });
        }
        const fallbackAmt = Number(source.total_amount ?? source.amount ?? 0);
        return [
            {
                product_name: 'Retail Goods / Invoice Order',
                hsn_code: null,
                sku: null,
                barcode: null,
                quantity: 1,
                unit_price: fallbackAmt,
                total_amount: fallbackAmt,
            },
        ];
    }, [receiptInvoiceData, selectedReceiptTx]);

    const receiptMetaDetails = useMemo(() => {
        const source = receiptInvoiceData || selectedReceiptTx || {};
        const st = source.__store || source.store || null;
        const docSetting = source.__docSetting || null;
        const branding = source.__branding || null;
        const cust = source.__customer || source.customer || null;
        const ord = source.__order || null;

        const storeName =
            st?.name ||
            docSetting?.business_name ||
            branding?.business_name ||
            selectedReceiptTx?.store_name ||
            (selectedStoreLabel !== 'All Stores' ? selectedStoreLabel : 'Retail OS Store');
        const storeAddress =
            formatCleanAddress(st?.address, st?.city, st?.state, st?.pincode) ||
            formatCleanAddress(docSetting?.address || branding?.address) ||
            null;
        const storePhone = st?.phone || docSetting?.phone || branding?.phone || null;
        const rawStoreGstin = docSetting?.gstin || branding?.gstin || st?.gstin || null;
        const storeGstin = rawStoreGstin && String(rawStoreGstin).trim()
            ? String(rawStoreGstin).trim().toUpperCase()
            : null;
        const isGstRegistered =
            Boolean(storeGstin) &&
            st?.is_gst_registered !== false &&
            docSetting?.show_gstin !== false &&
            docSetting?.gst_invoice_enabled !== false &&
            branding?.is_gst_registered !== false;

        const customerId =
            source.customer_id ??
            cust?.id ??
            ord?.customer_id ??
            selectedReceiptTx?.customer_id ??
            null;
        const recordedCustomerName = pickRealCustomerValue(
            cust?.name,
            source.customer_name,
            ord?.customer_name,
            selectedReceiptTx?.customer_name
        );
        const customerName =
            recordedCustomerName ||
            (customerId ? `Customer #${customerId}` : 'Walk-in Customer');
        const customerPhone = pickRealCustomerValue(
            cust?.phone,
            cust?.mobile,
            cust?.phone_number,
            source.customer_phone,
            source.mobile,
            ord?.customer_phone,
            ord?.mobile,
            selectedReceiptTx?.customer_phone,
            selectedReceiptTx?.mobile
        );
        const custCompositeAddr = cust?.address
            ? formatCleanAddress(cust.address, cust.city, cust.state, cust.pincode)
            : '';
        const ordDeliveryAddr = ord?.delivery_address
            ? [ord.delivery_address, ord.delivery_pincode].filter(Boolean).join(' - ')
            : '';
        const customerAddress = pickRealCustomerValue(
            formatCleanAddress(cust?.billing_address),
            formatCleanAddress(cust?.address),
            custCompositeAddr,
            formatCleanAddress(source.billing_address),
            formatCleanAddress(source.customer_address),
            formatCleanAddress(ord?.billing_address),
            formatCleanAddress(ord?.customer_address),
            formatCleanAddress(selectedReceiptTx?.billing_address),
            formatCleanAddress(selectedReceiptTx?.customer_address),
            formatCleanAddress(ordDeliveryAddr)
        );
        const customerGstin = pickRealCustomerValue(
            cust?.gstin,
            source.customer_gstin,
            ord?.customer_gstin,
            selectedReceiptTx?.customer_gstin
        );

        return {
            storeName,
            storeAddress,
            storePhone,
            storeGstin: isGstRegistered ? storeGstin : null,
            isGstRegistered,
            customerId,
            customerName,
            customerPhone,
            customerAddress,
            customerGstin,
            hasRecordedName: Boolean(recordedCustomerName),
            hasRecordedPhone: Boolean(customerPhone),
            hasRecordedAddress: Boolean(customerAddress),
        };
    }, [receiptInvoiceData, selectedReceiptTx, selectedStoreLabel]);

    const receiptAmounts = useMemo(() => {
        const source = receiptInvoiceData || selectedReceiptTx || {};
        const isGstReg = receiptMetaDetails.isGstRegistered;
        const hasBackendGrandTotal = source.total_amount != null || source.amount != null;
        const backendGrandTotal = Number(source.total_amount ?? source.amount ?? 0);
        const discount = Number(source.discount_amount ?? source.discount ?? 0);

        const itemTotals = receiptLineItems.reduce(
            (acc, it) => {
                const qty = Number(it.quantity ?? it.qty ?? 1);
                const unitPrice = Number(it.unit_price ?? it.price ?? 0);
                const itemDiscount = Number(it.discount_amount ?? it.discount ?? 0);
                const itemCgst = isGstReg ? Number(it.cgst_amount ?? 0) : 0;
                const itemSgst = isGstReg ? Number(it.sgst_amount ?? 0) : 0;
                const itemIgst = isGstReg ? Number(it.igst_amount ?? 0) : 0;
                const itemGst = isGstReg ? Number(it.gst_amount ?? it.tax_amount ?? (itemCgst + itemSgst + itemIgst)) : 0;
                const taxableBase = Math.max(0, round2(qty * unitPrice - itemDiscount));
                const lineTotal = isGstReg
                    ? Number(it.total_amount ?? (taxableBase + itemGst))
                    : taxableBase;
                acc.cgst += itemCgst;
                acc.sgst += itemSgst;
                acc.igst += itemIgst;
                acc.gst += itemGst;
                acc.itemDiscount += itemDiscount;
                acc.taxable += taxableBase;
                acc.total += lineTotal;
                return acc;
            },
            { cgst: 0, sgst: 0, igst: 0, gst: 0, itemDiscount: 0, taxable: 0, total: 0 }
        );

        const cgst = isGstReg
            ? (source.cgst_amount != null ? Number(source.cgst_amount) : round2(itemTotals.cgst))
            : 0;
        const sgst = isGstReg
            ? (source.sgst_amount != null ? Number(source.sgst_amount) : round2(itemTotals.sgst))
            : 0;
        const igst = isGstReg
            ? (source.igst_amount != null ? Number(source.igst_amount) : round2(itemTotals.igst))
            : 0;
        const explicitTax = isGstReg
            ? ((cgst + sgst + igst) > 0
                ? round2(cgst + sgst + igst)
                : Number(source.tax_amount ?? itemTotals.gst ?? 0))
            : 0;

        const subtotal = source.subtotal != null
            ? Number(source.subtotal)
            : (source.sub_total != null
                ? Number(source.sub_total)
                : (itemTotals.taxable > 0 ? round2(itemTotals.taxable) : Math.max(0, round2(backendGrandTotal - explicitTax + discount))));

        const grandTotal = isGstReg
            ? (hasBackendGrandTotal ? backendGrandTotal : round2(subtotal - discount + explicitTax))
            : Math.max(0, round2(subtotal - discount));

        return {
            subtotal,
            discount,
            itemDiscount: round2(itemTotals.itemDiscount),
            cgst,
            sgst,
            igst,
            totalTax: explicitTax,
            grandTotal,
        };
    }, [receiptInvoiceData, selectedReceiptTx, receiptLineItems, receiptMetaDetails.isGstRegistered]);

    const receiptPaymentDetails = useMemo(() => {
        const source = receiptInvoiceData || selectedReceiptTx || {};
        const rawPayments = Array.isArray(source.__payments) && source.__payments.length > 0
            ? source.__payments
            : (Array.isArray(source.payments) && source.payments.length > 0 ? source.payments : []);

        const splits = rawPayments
            .map((p) => {
                const mode = formatPaymentMode(p?.payment_mode || p?.payment_method);
                if (!mode) return null;
                return {
                    mode,
                    amount: parseMetric(p?.amount),
                    ref: p?.transaction_reference || p?.transaction_id || null,
                };
            })
            .filter(Boolean);

        if (splits.length > 1) {
            const cashSplits = splits.filter((s) => s.mode.toLowerCase().includes('cash'));
            const includesCash = cashSplits.length > 0;
            const hasExplicitCashAmounts = cashSplits.some((s) => s.amount !== null);
            const cashAmount = includesCash
                ? (hasExplicitCashAmounts
                    ? cashSplits.reduce((sum, s) => sum + (s.amount !== null ? Number(s.amount) : 0), 0)
                    : receiptAmounts.grandTotal)
                : 0;
            return {
                isSplit: true,
                splits,
                summaryText: splits
                    .map((s) => (s.amount !== null ? `${s.mode}: ${formatExactCurrency(s.amount)}` : s.mode))
                    .join(' + '),
                includesCash,
                cashAmount,
                isHighValueCash: includesCash && cashAmount >= 200000,
            };
        }

        const singleMode =
            splits[0]?.mode ||
            formatPaymentMode(
                source.payment_mode ||
                source.payment_method ||
                source.__order?.payment_method ||
                source.__order?.payment_mode
            ) ||
            selectedReceiptTx?.resolvedPaymentMode ||
            null;
        const includesCash = Boolean(singleMode && singleMode.toLowerCase().includes('cash'));
        const singleAmount = splits[0]?.amount ?? receiptAmounts.grandTotal;
        const cashAmount = includesCash ? Number(singleAmount || 0) : 0;

        return {
            isSplit: false,
            splits: singleMode ? [{ mode: singleMode, amount: singleAmount }] : [],
            summaryText: singleMode || 'Not Recorded',
            includesCash,
            cashAmount,
            isHighValueCash: includesCash && cashAmount >= 200000,
        };
    }, [receiptInvoiceData, selectedReceiptTx, receiptAmounts.grandTotal]);

    const receiptComplianceWarning = useMemo(() => {
        if (receiptLoading || !receiptPaymentDetails.isHighValueCash) {
            return { show: false, missingFields: [], message: '' };
        }
        const missingFields = [
            !receiptMetaDetails.hasRecordedName ? 'Name' : null,
            !receiptMetaDetails.hasRecordedAddress ? 'Billing Address' : null,
            !receiptMetaDetails.hasRecordedPhone ? 'Mobile' : null,
        ].filter(Boolean);

        if (missingFields.length === 0) {
            return { show: false, missingFields: [], message: '' };
        }

        return {
            show: true,
            missingFields,
            message: `High-Value Cash Transaction Notice: Complete customer details (${missingFields.join(', ')}) are not recorded in the backend database for this invoice.`,
        };
    }, [
        receiptLoading,
        receiptPaymentDetails.isHighValueCash,
        receiptMetaDetails.hasRecordedName,
        receiptMetaDetails.hasRecordedAddress,
        receiptMetaDetails.hasRecordedPhone,
    ]);

    const receiptStatus = useMemo(() => {
        return parseTransactionStatuses(receiptInvoiceData || selectedReceiptTx);
    }, [receiptInvoiceData, selectedReceiptTx]);

    const openReceiptCustomerEditor = () => {
        setReceiptCustomerSaveError('');
        setReceiptCustomerForm({
            customer_name: receiptMetaDetails.hasRecordedName ? receiptMetaDetails.customerName : '',
            customer_phone: receiptMetaDetails.hasRecordedPhone ? receiptMetaDetails.customerPhone : '',
            billing_address: receiptMetaDetails.hasRecordedAddress ? receiptMetaDetails.customerAddress : '',
            customer_gstin: receiptMetaDetails.customerGstin || '',
        });
        setReceiptCustomerEditOpen((prev) => !prev);
    };

    const handleSaveReceiptCustomer = async (e) => {
        e.preventDefault();
        const invoiceId = receiptInvoiceData?.id ?? selectedReceiptTx?.invoice_id ?? null;
        if (!invoiceId) {
            setReceiptCustomerSaveError('Cannot save: backend Invoice ID is missing for this record.');
            return;
        }
        const cname = (receiptCustomerForm.customer_name || '').trim();
        const cphone = (receiptCustomerForm.customer_phone || '').trim();
        const caddr = (receiptCustomerForm.billing_address || '').trim();
        const cgstin = (receiptCustomerForm.customer_gstin || '').trim().toUpperCase();

        if (!cname || isPlaceholderCustomerValue(cname, { isName: true })) {
            setReceiptCustomerSaveError('Please enter a valid Customer Name.');
            return;
        }
        if (!/^(?:\+91)?[6-9]\d{9}$/.test(cphone)) {
            setReceiptCustomerSaveError('Please enter a valid 10-digit Indian Mobile Number (starting with 6-9).');
            return;
        }
        if (!caddr || caddr.length < 3 || isPlaceholderCustomerValue(caddr)) {
            setReceiptCustomerSaveError('Please enter a valid Billing Address (at least 3 characters).');
            return;
        }

        setReceiptCustomerSaving(true);
        setReceiptCustomerSaveError('');
        try {
            const updatedInv = await updateInvoiceCustomer(invoiceId, {
                customer_id: receiptInvoiceData?.customer_id ?? selectedReceiptTx?.customer_id ?? null,
                customer_name: cname,
                customer_phone: cphone,
                billing_address: caddr,
                ...(cgstin ? { customer_gstin: cgstin } : {}),
            });
            const resolvedCust = updatedInv?.customer || {
                id: updatedInv?.customer_id ?? receiptInvoiceData?.customer_id ?? null,
                name: updatedInv?.customer_name || cname,
                phone: updatedInv?.customer_phone || cphone,
                address: updatedInv?.customer_address || updatedInv?.billing_address || caddr,
                gstin: updatedInv?.customer_gstin || cgstin || null,
            };
            setReceiptInvoiceData((prev) => ({
                ...(prev || {}),
                ...(updatedInv || {}),
                __customer: resolvedCust,
                customer_id: updatedInv?.customer_id ?? resolvedCust.id ?? prev?.customer_id ?? null,
                customer_name: updatedInv?.customer_name || resolvedCust.name,
                customer_phone: updatedInv?.customer_phone || resolvedCust.phone,
                customer_address: updatedInv?.customer_address || resolvedCust.address,
                billing_address: updatedInv?.billing_address || resolvedCust.address,
                customer_gstin: updatedInv?.customer_gstin || resolvedCust.gstin,
            }));
            setSelectedReceiptTx((prev) => (prev ? {
                ...prev,
                customer_id: updatedInv?.customer_id ?? resolvedCust.id ?? prev.customer_id ?? null,
                customer_name: updatedInv?.customer_name || resolvedCust.name,
                customer_phone: updatedInv?.customer_phone || resolvedCust.phone,
                customer_address: updatedInv?.customer_address || resolvedCust.address,
                customer_gstin: updatedInv?.customer_gstin || resolvedCust.gstin,
            } : prev));
            setTransactions((prev) => prev.map((row) => (
                (row.invoice_id && Number(row.invoice_id) === Number(invoiceId)) ||
                    (selectedReceiptTx?.invoice_number && row.invoice_number === selectedReceiptTx.invoice_number)
                    ? {
                        ...row,
                        customer_id: updatedInv?.customer_id ?? resolvedCust.id ?? row.customer_id ?? null,
                        customer_name: updatedInv?.customer_name || resolvedCust.name,
                        customer_phone: updatedInv?.customer_phone || resolvedCust.phone,
                        customer_address: updatedInv?.customer_address || resolvedCust.address,
                        customer_gstin: updatedInv?.customer_gstin || resolvedCust.gstin,
                    }
                    : row
            )));
            setReceiptCustomerEditOpen(false);
        } catch (err) {
            setReceiptCustomerSaveError(err?.message || 'Failed to save customer details.');
        } finally {
            setReceiptCustomerSaving(false);
        }
    };

    return (
        <PageContainer className="dashboard-page">
            {/* ── Top Header Area with Common Date Filter & Controls ── */}
            <PageHeader
                title="Dashboard"
                subtitle="Overview of your store performance and key metrics"
                icon={<BsGrid1X2Fill />}
                actions={
                    <div className="dashboard-header-controls">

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
                        disabled={refreshing}
                        onClick={handleRetryFailed}
                    >
                        Retry
                    </button>
                </div>
            )}

            {/* ── Financial Performance Summary Cards (5 Cards) ── */}
            <KpiGrid columns={5} ariaLabel="Financial Performance Indicators">
                {/* 1. Total Amount (Tax Included) */}
                <KpiCard
                    variant="total-sales"
                    title="Total Amount (Tax Included)"
                    value={formatCompactValue(totalSalesKpiAmount, true)}
                    subtitle={totalSalesSubtitle}
                    subtitleIcon={<BsCalendar3 style={{ display: 'inline', fontSize: 10 }} />}
                    subtitleColor="#2563eb"
                    icon={<BsCashStack />}
                    loading={loading}
                    active={selectedKpiChart === 'sales'}
                    onClick={() => handleKpiChartSelect('sales')}
                    aria-pressed={selectedKpiChart === 'sales'}
                    tooltip={`Total Amount (Tax Included): ${formatExactCurrency(totalSalesKpiAmount)} (${totalSalesSubtitle}) — Click to highlight Sales chart`}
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
                    tooltip={
                        financialMetrics.taxAmount !== null && financialMetrics.taxAmount > 0
                            ? `Net Revenue (Excl. GST): ${formatExactCurrency(totalRevenueKpiAmount)} (GST Excluded: ${formatExactCurrency(financialMetrics.taxAmount)}) — Click to highlight Revenue vs Cost chart`
                            : `Total Revenue: ${formatExactCurrency(totalRevenueKpiAmount)} (${totalRevenueSubtitle}) — Click to highlight Revenue vs Cost chart`
                    }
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

                {/* 5. Gross Margin (%) */}
                <KpiCard
                    variant="margin"
                    title="Gross Margin"
                    value={financialMetrics.grossMargin !== null ? `${financialMetrics.grossMargin.toFixed(2)}%` : 'N/A'}
                    subtitle={financialMetrics.grossMargin !== null ? 'Click for Details' : 'COGS data unavailable'}
                    subtitleColor={financialMetrics.grossMargin !== null ? '#64748b' : '#b45309'}
                    icon={<BsPercent />}
                    loading={loading}
                    onClick={() => setActiveMetricModal('margin')}
                    tooltip={
                        financialMetrics.grossMargin !== null
                            ? `Gross Margin: ${financialMetrics.grossMargin.toFixed(2)}%${financialMetrics.markup !== null ? ` (Markup: ${financialMetrics.markup.toFixed(2)}%)` : ''}${financialMetrics.cogsLimitationNote ? ` — ${financialMetrics.cogsLimitationNote}` : ''} (${totalRevenueSubtitle})`
                            : (financialMetrics.cogsLimitationNote || 'COGS data unavailable from backend to compute Gross Margin')
                    }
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
                            <span className="chart-active-badge sales">Selected: Total Amount (Tax Included)</span>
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
                                    margin={{ top: 36, right: 16, left: 28, bottom: 22 }}
                                >
                                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                                    <XAxis
                                        dataKey="month"
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fill: '#64748b', fontSize: 11 }}
                                        ticks={overviewXAxisTicks}
                                        interval={0}
                                        label={{
                                            value: overviewChartPeriod === 'this_year' || /^\d{4}$/.test(overviewChartPeriod) ? 'Month' : 'Date',
                                            position: 'insideBottom',
                                            offset: -12,
                                            fill: '#64748b',
                                            fontSize: 11,
                                        }}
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
                                        width={76}
                                        tick={{ fill: '#64748b', fontSize: 11 }}
                                        tickFormatter={formatCompactCurrency}
                                        domain={[0, (dataMax) => (dataMax > 0 ? Math.ceil(dataMax * 1.35) : 100)]}
                                        label={{
                                            value: 'Sales Amount (₹)',
                                            angle: -90,
                                            position: 'insideLeft',
                                            offset: -14,
                                            style: { textAnchor: 'middle', fill: '#64748b', fontSize: 11 },
                                        }}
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
                                    margin={{ top: 36, right: 36, left: 32, bottom: 22 }}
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
                                        label={{
                                            value: revCostChartPeriod === 'this_year' || /^\d{4}$/.test(revCostChartPeriod) ? 'Month' : 'Date',
                                            position: 'insideBottom',
                                            offset: -12,
                                            fill: '#64748b',
                                            fontSize: 11,
                                        }}
                                    />
                                    {/* Primary Left Y-Axis for Revenue */}
                                    <YAxis
                                        yAxisId="left"
                                        orientation="left"
                                        axisLine={false}
                                        tickLine={false}
                                        width={76}
                                        domain={[0, revAxisMax]}
                                        tick={{ fill: '#2563eb', fontSize: 11 }}
                                        tickFormatter={formatCompactCurrency}
                                        label={{
                                            value: 'Revenue (₹)',
                                            angle: -90,
                                            position: 'insideLeft',
                                            offset: -14,
                                            style: { textAnchor: 'middle', fill: '#2563eb', fontSize: 11 },
                                        }}
                                    />
                                    {/* Secondary Right Y-Axis for Cost */}
                                    <YAxis
                                        yAxisId="right"
                                        orientation="right"
                                        axisLine={false}
                                        tickLine={false}
                                        width={76}
                                        domain={[0, costAxisMax]}
                                        tick={{ fill: '#ef4444', fontSize: 11 }}
                                        tickFormatter={formatCompactCurrency}
                                        label={{
                                            value: 'Cost (₹)',
                                            angle: 90,
                                            position: 'insideRight',
                                            offset: -14,
                                            style: { textAnchor: 'middle', fill: '#ef4444', fontSize: 11 },
                                        }}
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
                                <span>Revenue: {renderShortAmountTrigger(effectiveRevCostMetrics.revenue)}</span>
                            </span>
                            <span className="legend-item">
                                <span className="legend-dot" style={{ backgroundColor: '#ef4444' }} />
                                <span>Cost: {renderShortAmountTrigger(effectiveRevCostMetrics.cost)}</span>
                            </span>
                        </div>

                        <div className="rev-cost-metrics-row">
                            <div
                                className="rev-cost-metric-card rev-cost-metric"
                                title={`Gross Profit: ${formatExactCurrency(effectiveRevCostMetrics.grossProfit)}`}
                            >
                                <span className="rev-cost-metric-label">Gross Profit</span>
                                <span
                                    className={`rev-cost-metric-value ${effectiveRevCostMetrics.grossProfit >= 0 ? 'profit-positive' : 'profit-negative'
                                        }`}
                                >
                                    {renderShortAmountTrigger(effectiveRevCostMetrics.grossProfit)}
                                </span>
                            </div>
                            <div
                                className="rev-cost-metric-card rev-cost-metric"
                                title={
                                    effectiveRevCostMetrics.grossMargin !== null
                                        ? `Gross Margin: ${effectiveRevCostMetrics.grossMargin.toFixed(2)}%`
                                        : (financialMetrics.cogsLimitationNote || 'COGS data unavailable')
                                }
                            >
                                <span className="rev-cost-metric-label">Gross Margin</span>
                                <span
                                    className={`rev-cost-metric-value ${effectiveRevCostMetrics.grossMargin === null
                                        ? ''
                                        : (effectiveRevCostMetrics.grossMargin >= 0 ? 'profit-positive' : 'profit-negative')
                                        }`}
                                >
                                    {effectiveRevCostMetrics.grossMargin !== null
                                        ? `${effectiveRevCostMetrics.grossMargin.toFixed(2)}%`
                                        : 'N/A'}
                                </span>
                            </div>
                            <div
                                className="rev-cost-metric-card rev-cost-metric"
                                title={
                                    effectiveRevCostMetrics.markup !== null
                                        ? `Markup: ${effectiveRevCostMetrics.markup.toFixed(2)}%`
                                        : 'COGS data unavailable'
                                }
                            >
                                <span className="rev-cost-metric-label">Markup</span>
                                <span
                                    className={`rev-cost-metric-value ${effectiveRevCostMetrics.markup === null
                                        ? ''
                                        : (effectiveRevCostMetrics.markup >= 0 ? 'profit-positive' : 'profit-negative')
                                        }`}
                                >
                                    {effectiveRevCostMetrics.markup !== null
                                        ? `${effectiveRevCostMetrics.markup.toFixed(2)}%`
                                        : 'N/A'}
                                </span>
                            </div>
                        </div>

                        <p className="cost-transparency-note">
                            Cost represents Cost of Goods Sold (COGS excl. GST). Gross Profit = Net Sales Revenue (Excl. GST) − COGS ({formatCurrency(effectiveRevCostMetrics.revenue)} − {formatCurrency(effectiveRevCostMetrics.cost)} = {formatCurrency(effectiveRevCostMetrics.grossProfit)}). Gross Margin = (Gross Profit ÷ Net Sales Revenue Excl. GST) × 100 ({effectiveRevCostMetrics.grossMargin !== null ? `${effectiveRevCostMetrics.grossMargin.toFixed(2)}%` : 'N/A'}). Markup = ((Net Sales Excl. GST − COGS) ÷ COGS) × 100 ({effectiveRevCostMetrics.markup !== null ? `${effectiveRevCostMetrics.markup.toFixed(2)}%` : 'N/A'}).
                        </p>
                    </div>
                </div>
            </section>

            {/* ── Recent Transactions (Full-Width Section Replacing Store-wise Sales Summary) ── */}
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
                        {txLoading ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 16 }} aria-busy="true">
                                {[0, 1, 2, 3, 4].map((i) => (
                                    <div key={i} className="skeleton-box" style={{ width: '100%', height: 42 }} />
                                ))}
                            </div>
                        ) : txError ? (
                            <div className="empty-state-card" style={{ padding: '36px 20px', textAlign: 'center' }} role="alert">
                                <BsExclamationCircleFill style={{ fontSize: 32, color: '#dc2626', marginBottom: 10 }} />
                                <p className="empty-state-title" style={{ fontWeight: 600, color: '#991b1b' }}>Failed to load recent transactions</p>
                                <p className="empty-state-sub" style={{ fontSize: 13, color: '#64748b', marginBottom: 12 }}>{txError}</p>
                                <button
                                    type="button"
                                    className="dashboard-retry-btn"
                                    onClick={() => fetchRecentTransactionsPage(txPage, txPageSize, selectedStore, dateFilter, selectedYear, { noCache: true })}
                                >
                                    Retry
                                </button>
                            </div>
                        ) : paginatedTransactions.length === 0 ? (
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
                                        <th style={{ textAlign: 'right', minWidth: 170 }}>Total Amount (Tax Included)</th>
                                        <th style={{ textAlign: 'center', minWidth: 120 }}>Payment Mode</th>
                                        <th style={{ textAlign: 'center', minWidth: 125 }}>Order Status</th>
                                        <th style={{ textAlign: 'center', minWidth: 125 }}>Payment Status</th>
                                        <th style={{ textAlign: 'center', width: 90 }}>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {paginatedTransactions.map((ord, idx) => {
                                        const orderId = ord.sale_id || ord.order_id || ord.id || idx;
                                        const invoiceNo = ord.invoice_number || ord.order_number || `ORD-${orderId}`;
                                        const customerName = ord.customer_name || ord.customer?.name || (ord.customer_id ? `Customer #${ord.customer_id}` : 'Walk-in Customer');
                                        const amount = Number(ord.total_amount ?? ord.amount ?? 0);
                                        const txTimestamp = ord.sale_date || ord.created_at || ord.order_date || ord.date;
                                        const paymentMode =
                                            ord.resolvedPaymentMode ||
                                            formatPaymentMode(ord.payment_mode || ord.payment_method || ord.mode || ord.payments?.[0]?.payment_mode || ord.payments?.[0]?.payment_method);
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
                                                    {formatTxDate(txTimestamp)}
                                                </td>
                                                <td style={{ verticalAlign: 'middle', color: '#64748b', fontSize: 12, whiteSpace: 'nowrap' }}>
                                                    {formatTxTime(txTimestamp)}
                                                </td>
                                                <td style={{ verticalAlign: 'middle', fontWeight: 500, color: '#1e293b' }}>
                                                    {customerName}
                                                </td>
                                                <td style={{ verticalAlign: 'middle', textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>
                                                    {renderShortAmountTrigger(amount)}
                                                </td>
                                                <td style={{ verticalAlign: 'middle', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                                    {paymentMode ? (
                                                        <span className={`payment-mode-pill ${getPaymentModeClass(paymentMode)}`}>
                                                            {paymentMode}
                                                        </span>
                                                    ) : (
                                                        <span className="payment-mode-empty" title="Payment mode not recorded by backend">&mdash;</span>
                                                    )}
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

                    {/* Pagination Bar (Server-Side Pagination Consistent with Product Master) */}
                    {txTotal > 0 && !txError && (() => {
                        const txStart = (safeTxPage - 1) * txPageSize + 1;
                        const txEnd = Math.min((safeTxPage - 1) * txPageSize + paginatedTransactions.length, txTotal);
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
                                <div className="dashboard-pagination-left" style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                                    <span style={{ fontSize: 12, color: '#6b7280' }}>
                                        Showing {txStart}&ndash;{txEnd} of {txTotal}
                                        &nbsp;|&nbsp; Page {safeTxPage} of {totalTxPages}
                                    </span>

                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <span style={{ fontSize: 12, color: '#6b7280' }}>Entries per page:</span>
                                        <select
                                            id="tx-entries-select"
                                            value={txPageSize}
                                            disabled={txLoading}
                                            onChange={(e) => {
                                                setTxPageSize(Number(e.target.value));
                                                setTxPage(1);
                                            }}
                                            aria-label="Entries per page"
                                            style={{
                                                padding: '3px 8px',
                                                borderRadius: 6,
                                                border: '1px solid #d1d5db',
                                                background: '#fff',
                                                fontSize: 12,
                                                color: '#374151',
                                                cursor: 'pointer',
                                                outline: 'none',
                                                fontWeight: 500
                                            }}
                                        >
                                            <option value={10}>10</option>
                                            <option value={20}>20</option>
                                            <option value={50}>50</option>
                                            <option value={100}>100</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="dashboard-pagination-controls">
                                    <button
                                        type="button"
                                        className="dashboard-pagination-nav-btn"
                                        disabled={txLoading || safeTxPage === 1}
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
                                            disabled={txLoading}
                                            onClick={() => setTxPage(n)}
                                        >
                                            {n}
                                        </button>
                                    ))}
                                    <button
                                        type="button"
                                        className="dashboard-pagination-nav-btn"
                                        disabled={txLoading || safeTxPage === totalTxPages}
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
                                        <th style={{ textAlign: 'center', width: 150, whiteSpace: 'nowrap' }}>Quantity Sold</th>
                                        <th style={{ textAlign: 'right', width: 180, whiteSpace: 'nowrap' }}>Selling Price</th>
                                        <th style={{ textAlign: 'right', width: 200, whiteSpace: 'nowrap' }}>Revenue</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {topProducts.map((p, idx) => {
                                        const qtySold = Number(p.quantity_sold ?? 0);
                                        const totalRev = Number(p.revenue ?? 0);
                                        const avgSellingPrice = p.selling_price != null
                                            ? Number(p.selling_price)
                                            : (qtySold > 0 ? round2(totalRev / qtySold) : 0);
                                        return (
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
                                                    {formatExactNumber(qtySold)}
                                                </td>
                                                <td style={{ textAlign: 'right', fontWeight: 600, color: '#334155', whiteSpace: 'nowrap' }}>
                                                    {formatExactCurrency(avgSellingPrice)}
                                                </td>
                                                <td style={{ textAlign: 'right', fontWeight: 400, color: '#0f172a', whiteSpace: 'nowrap' }}>
                                                    {formatExactCurrency(totalRev)}
                                                </td>
                                            </tr>
                                        );
                                    })}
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
                                    <h3 id="receipt-dialog-title" className="receipt-modal-title">
                                        {receiptMetaDetails.isGstRegistered ? 'Tax Invoice Receipt' : 'Retail Bill / Cash Receipt'}
                                    </h3>
                                    <span className="receipt-modal-subtitle">
                                        {receiptInvoiceData?.invoice_number || receiptInvoiceData?.order_number || selectedReceiptTx?.order_number || 'Transaction Details'}
                                    </span>
                                </div>
                            </div>
                            <div className="receipt-modal-actions">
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
                                            {receiptMetaDetails.storeName}
                                        </h2>
                                        {receiptMetaDetails.storeAddress && (
                                            <p className="receipt-store-address">
                                                {receiptMetaDetails.storeAddress}
                                            </p>
                                        )}
                                        <div className="receipt-store-meta">
                                            {receiptMetaDetails.storePhone && (
                                                <span>Phone: {receiptMetaDetails.storePhone} &bull; </span>
                                            )}
                                            {receiptMetaDetails.isGstRegistered && receiptMetaDetails.storeGstin ? (
                                                <span className="receipt-store-gstin">GSTIN: {receiptMetaDetails.storeGstin}</span>
                                            ) : (
                                                <span className="receipt-gstin-missing">Non-GST Registered Store</span>
                                            )}
                                        </div>
                                        <div className="receipt-dashed-line" />
                                        <div className="receipt-badge-title">
                                            {receiptMetaDetails.isGstRegistered ? 'TAX INVOICE / CASH RECEIPT' : 'BILL OF SUPPLY / CASH RECEIPT'}
                                        </div>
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
                                            <div className="receipt-meta-row">
                                                <span className="receipt-label">Payment Method:</span>
                                                <span className="receipt-val">
                                                    {receiptPaymentDetails.isSplit ? (
                                                        <span className="receipt-split-payments">
                                                            {receiptPaymentDetails.splits.map((sp, i) => (
                                                                <span key={i} className="receipt-split-item">
                                                                    {sp.mode}{sp.amount !== null ? `: ${formatExactCurrency(sp.amount)}` : ''}
                                                                </span>
                                                            ))}
                                                        </span>
                                                    ) : (
                                                        receiptPaymentDetails.summaryText
                                                    )}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="receipt-meta-col">
                                            <div className="receipt-meta-row">
                                                <span className="receipt-label">Customer:</span>
                                                <span className="receipt-val">
                                                    {receiptMetaDetails.customerName}
                                                </span>
                                            </div>
                                            <div className="receipt-meta-row">
                                                <span className="receipt-label">Mobile:</span>
                                                <span className="receipt-val">
                                                    {receiptMetaDetails.customerPhone || 'Not Provided'}
                                                </span>
                                            </div>
                                            <div className="receipt-meta-row">
                                                <span className="receipt-label">Billing Address:</span>
                                                <span className="receipt-val">
                                                    {receiptMetaDetails.customerAddress || 'Not Provided'}
                                                </span>
                                            </div>
                                            {receiptMetaDetails.isGstRegistered && (
                                                <div className="receipt-meta-row">
                                                    <span className="receipt-label">Customer GSTIN:</span>
                                                    <span className="receipt-val font-mono">
                                                        {receiptMetaDetails.customerGstin || 'Not Provided'}
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Status Indicator */}
                                    <div className="receipt-status-banner">
                                        <span>Order: <strong>{receiptStatus.order}</strong></span>
                                        <span>Payment: <span className={`status-pill ${getPaymentStatusClass(receiptStatus.payment)}`}>{receiptStatus.payment}</span></span>
                                    </div>

                                    {/* High-Value Cash Missing Customer Details Warning (only when required DB fields are genuinely missing) */}
                                    {receiptComplianceWarning.show && (
                                        <div className="receipt-compliance-warning-wrap">
                                            <div className="receipt-compliance-warning" role="alert">
                                                <BsExclamationCircleFill size={15} className="receipt-compliance-icon" />
                                                <div className="receipt-compliance-body">
                                                    <span>{receiptComplianceWarning.message}</span>
                                                    {(receiptInvoiceData?.id || selectedReceiptTx?.invoice_id) && (
                                                        <div className="receipt-compliance-actions no-print">
                                                            <button
                                                                type="button"
                                                                className="receipt-complete-cust-btn"
                                                                onClick={openReceiptCustomerEditor}
                                                            >
                                                                {receiptCustomerEditOpen ? 'Cancel' : 'Complete Customer Details'}
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                            {receiptCustomerEditOpen && (
                                                <form className="receipt-customer-edit-form no-print" onSubmit={handleSaveReceiptCustomer}>
                                                    <div className="receipt-customer-edit-title">
                                                        Record Verified Customer Details for {receiptMetaDetails.invoiceNumber}
                                                    </div>
                                                    {receiptCustomerSaveError && (
                                                        <div className="receipt-customer-edit-error">{receiptCustomerSaveError}</div>
                                                    )}
                                                    <div className="receipt-customer-edit-grid">
                                                        <input
                                                            type="text"
                                                            placeholder="Customer Name *"
                                                            value={receiptCustomerForm.customer_name}
                                                            onChange={(e) => setReceiptCustomerForm((p) => ({ ...p, customer_name: e.target.value }))}
                                                        />
                                                        <input
                                                            type="tel"
                                                            placeholder="Mobile Number * (10 digits)"
                                                            value={receiptCustomerForm.customer_phone}
                                                            onChange={(e) => setReceiptCustomerForm((p) => ({ ...p, customer_phone: e.target.value }))}
                                                        />
                                                        <input
                                                            type="text"
                                                            placeholder="Billing Address *"
                                                            value={receiptCustomerForm.billing_address}
                                                            onChange={(e) => setReceiptCustomerForm((p) => ({ ...p, billing_address: e.target.value }))}
                                                        />
                                                        <input
                                                            type="text"
                                                            placeholder="Customer GSTIN (optional)"
                                                            value={receiptCustomerForm.customer_gstin}
                                                            onChange={(e) => setReceiptCustomerForm((p) => ({ ...p, customer_gstin: e.target.value }))}
                                                        />
                                                    </div>
                                                    <div className="receipt-customer-edit-footer">
                                                        <button
                                                            type="submit"
                                                            className="receipt-complete-cust-save-btn"
                                                            disabled={receiptCustomerSaving}
                                                        >
                                                            {receiptCustomerSaving ? 'Saving to Database…' : 'Save Customer Details'}
                                                        </button>
                                                    </div>
                                                </form>
                                            )}
                                        </div>
                                    )}

                                    {/* Line Items Table */}
                                    <div className="receipt-table-wrapper">
                                        <table className="receipt-table">
                                            <thead>
                                                <tr>
                                                    <th style={{ textAlign: 'center' }}>Sr. No.</th>
                                                    <th style={{ textAlign: 'left', minWidth: 150 }}>Item Description</th>
                                                    <th style={{ textAlign: 'center' }}>HSN/SAC Code</th>
                                                    <th style={{ textAlign: 'center' }}>SKU</th>
                                                    <th style={{ textAlign: 'center' }}>Barcode</th>
                                                    <th style={{ textAlign: 'center' }}>Qty</th>
                                                    <th style={{ textAlign: 'right' }}>
                                                        {receiptMetaDetails.isGstRegistered ? 'Unit Price (Excl. GST)' : 'Unit Price'}
                                                    </th>
                                                    {receiptMetaDetails.isGstRegistered && (
                                                        <>
                                                            <th style={{ textAlign: 'center' }}>GST Rate</th>
                                                            <th style={{ textAlign: 'right' }}>Taxable Amount</th>
                                                        </>
                                                    )}
                                                    <th style={{ textAlign: 'right' }}>
                                                        {receiptMetaDetails.isGstRegistered ? 'Total Amount (Incl. GST)' : 'Total Amount'}
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {receiptLineItems.map((item, idx) => {
                                                    const qty = Number(item.quantity ?? item.qty ?? 1);
                                                    const unitPrice = Number(item.unit_price ?? item.price ?? 0);
                                                    const itemDisc = Number(item.discount_amount ?? item.discount ?? 0);
                                                    const taxableAmt = Math.max(0, round2(qty * unitPrice - itemDisc));
                                                    const itemGstRate = receiptMetaDetails.isGstRegistered
                                                        ? Number(item.gst_rate ?? item.tax_rate ?? 0)
                                                        : 0;
                                                    const itemGstAmt = receiptMetaDetails.isGstRegistered
                                                        ? Number(
                                                            item.gst_amount ??
                                                            item.tax_amount ??
                                                            ((Number(item.cgst_amount ?? 0) + Number(item.sgst_amount ?? 0) + Number(item.igst_amount ?? 0)) ||
                                                                round2((taxableAmt * itemGstRate) / 100))
                                                        )
                                                        : 0;
                                                    const total = receiptMetaDetails.isGstRegistered
                                                        ? Number(item.total_amount ?? item.total ?? round2(taxableAmt + itemGstAmt))
                                                        : taxableAmt;
                                                    const itemHsn = item.hsn_code || item.product?.hsn_code || null;
                                                    const itemSku = item.sku || item.variant_rel?.sku || item.product?.sku || null;
                                                    const itemBarcode =
                                                        item.barcode ||
                                                        item.product_barcode ||
                                                        item.variant_barcode ||
                                                        item.variant_rel?.barcode ||
                                                        item.variant?.barcode ||
                                                        item.product?.barcode ||
                                                        null;
                                                    const variantLabel = item.variant_name || item.variant || null;
                                                    return (
                                                        <tr key={idx}>
                                                            <td className="receipt-num-cell" style={{ textAlign: 'center' }}>{idx + 1}</td>
                                                            <td style={{ textAlign: 'left', fontWeight: 500 }}>
                                                                <div>{item.product_name || item.name || item.product?.name || `Item #${idx + 1}`}</div>
                                                                {(variantLabel || itemDisc > 0) && (
                                                                    <div className="receipt-item-meta">
                                                                        {variantLabel && <span>{variantLabel}</span>}
                                                                        {itemDisc > 0 && <span>Disc -{formatExactCurrency(itemDisc)}</span>}
                                                                    </div>
                                                                )}
                                                            </td>
                                                            <td className="receipt-code-cell font-mono" style={{ textAlign: 'center' }}>
                                                                {itemHsn || '—'}
                                                            </td>
                                                            <td className="receipt-code-cell" style={{ textAlign: 'center' }}>
                                                                {itemSku || '—'}
                                                            </td>
                                                            <td className="receipt-code-cell font-mono" style={{ textAlign: 'center' }}>
                                                                {itemBarcode || '—'}
                                                            </td>
                                                            <td className="receipt-num-cell" style={{ textAlign: 'center', fontWeight: 600 }}>{qty}</td>
                                                            <td className="receipt-num-cell" style={{ textAlign: 'right' }}>{formatExactCurrency(unitPrice)}</td>
                                                            {receiptMetaDetails.isGstRegistered && (
                                                                <>
                                                                    <td className="receipt-num-cell" style={{ textAlign: 'center' }}>{itemGstRate}%</td>
                                                                    <td className="receipt-num-cell" style={{ textAlign: 'right' }}>{formatExactCurrency(taxableAmt)}</td>
                                                                </>
                                                            )}
                                                            <td className="receipt-num-cell" style={{ textAlign: 'right', fontWeight: 600 }}>{formatExactCurrency(total)}</td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>

                                    {/* Financial Totals Breakdown */}
                                    <div className="receipt-totals-container">
                                        <div className="receipt-totals-card">
                                            {receiptAmounts.itemDiscount > 0 && (
                                                <div className="receipt-totals-line discount">
                                                    <span>Item Discounts:</span>
                                                    <span>- {formatExactCurrency(receiptAmounts.itemDiscount)}</span>
                                                </div>
                                            )}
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
                                            {receiptMetaDetails.isGstRegistered && (
                                                <>
                                                    {receiptAmounts.igst > 0 ? (
                                                        <div className="receipt-totals-line tax">
                                                            <span>IGST:</span>
                                                            <span>{formatExactCurrency(receiptAmounts.igst)}</span>
                                                        </div>
                                                    ) : (
                                                        <>
                                                            <div className="receipt-totals-line tax">
                                                                <span>CGST:</span>
                                                                <span>{formatExactCurrency(receiptAmounts.cgst)}</span>
                                                            </div>
                                                            <div className="receipt-totals-line tax">
                                                                <span>SGST:</span>
                                                                <span>{formatExactCurrency(receiptAmounts.sgst)}</span>
                                                            </div>
                                                        </>
                                                    )}
                                                    <div className="receipt-totals-line tax" style={{ fontWeight: 600, color: '#334155' }}>
                                                        <span>Total GST:</span>
                                                        <span>{formatExactCurrency(receiptAmounts.totalTax)}</span>
                                                    </div>
                                                </>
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
                        {!receiptLoading && (
                            <div
                                className="receipt-modal-footer no-print"
                                style={{
                                    display: 'flex',
                                    justifyContent: 'flex-end',
                                    padding: '12px 20px',
                                    borderTop: '1px solid #e2e8f0',
                                    backgroundColor: '#f8fafc',
                                }}
                            >
                                <button
                                    type="button"
                                    className="receipt-print-btn"
                                    onClick={() => window.print()}
                                    title="Print Receipt"
                                >
                                    <BsPrinterFill />
                                    <span>Print Receipt</span>
                                </button>
                            </div>
                        )}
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
                                            {activeMetricModal === 'margin' && 'Gross Margin & Markup'}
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
                                                    <span className="rate-num">
                                                        {financialMetrics.grossMargin !== null ? `${financialMetrics.grossMargin.toFixed(2)}%` : 'N/A'}
                                                    </span>
                                                    <span className="rate-sub">Margin on Net Sales</span>
                                                </div>
                                                <div className="rate-divider" />
                                                <div>
                                                    <span className="rate-num">
                                                        {financialMetrics.markup !== null ? `${financialMetrics.markup.toFixed(2)}%` : 'N/A'}
                                                    </span>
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
                                                <code>Gross Margin (%) = ((Net Sales Excl. GST &minus; COGS) &divide; Net Sales Excl. GST) &times; 100</code>
                                            </div>
                                            {financialMetrics.taxAmount !== null && financialMetrics.taxAmount > 0 && (
                                                <>
                                                    <div className="financial-modal-calc-row">
                                                        <span>Total Amount (Tax Included):</span>
                                                        <strong>{formatExactCurrency(financialMetrics.totalSales)}</strong>
                                                    </div>
                                                    <div className="financial-modal-calc-row">
                                                        <span>Total GST Excluded:</span>
                                                        <strong>- {formatExactCurrency(financialMetrics.taxAmount)}</strong>
                                                    </div>
                                                </>
                                            )}
                                            <div className="financial-modal-calc-row">
                                                <span>Net Sales Revenue (Excl. GST):</span>
                                                <strong>{formatExactCurrency(financialMetrics.revenue)}</strong>
                                            </div>
                                            <div className="financial-modal-calc-row">
                                                <span>Cost of Goods Sold (COGS):</span>
                                                <strong style={{ color: '#dc2626' }}>- {formatExactCurrency(financialMetrics.cost)}</strong>
                                            </div>
                                            <div className="financial-modal-calc-row">
                                                <span>Markup Amount (Gross Profit):</span>
                                                <strong>{formatExactCurrency(financialMetrics.grossProfit)}</strong>
                                            </div>
                                            <div className="financial-modal-calc-row total-highlight">
                                                <span>Gross Margin:</span>
                                                <strong className={financialMetrics.grossMargin !== null && financialMetrics.grossMargin >= 0 ? 'profit-positive' : ''}>
                                                    {financialMetrics.grossMargin !== null ? `${financialMetrics.grossMargin.toFixed(2)}%` : 'N/A (COGS unavailable)'}
                                                </strong>
                                            </div>
                                            <div className="financial-modal-calc-row">
                                                <span>Markup (%) = ((Net Sales Excl. GST &minus; COGS) &divide; COGS) &times; 100:</span>
                                                <strong>{financialMetrics.markup !== null ? `${financialMetrics.markup.toFixed(2)}%` : 'N/A'}</strong>
                                            </div>
                                            {financialMetrics.cogsLimitationNote && (
                                                <p className="cost-transparency-note" style={{ marginTop: 10 }}>
                                                    Note: {financialMetrics.cogsLimitationNote}
                                                </p>
                                            )}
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
