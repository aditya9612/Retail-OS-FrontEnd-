import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import '../../components/Categories/CategoryCards.css';
import { PageContainer, PageHeader, KpiGrid, KpiCard, Pagination } from '../../components/Common/PageComponents';
import '../../components/Common/PageComponents.css';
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
    BsXCircleFill,
    BsHourglassSplit,
    BsCreditCard2Front,
    BsQrCode,
    BsExclamationTriangleFill,
    BsClockHistory,
    BsBagCheck,
    BsTruck,
    BsArrowUpRight,
    BsArrowDownRight,
    BsCurrencyRupee,
    BsShopWindow,
    BsCashCoin,
} from 'react-icons/bs';

import {
    getDashboardSummary,
    getDashboardOverview,
    getRevenueVsCost,
    getTopProducts,
    getRecentTransactions,
    getStores,
    getStoreSummary,
    getDashboardPayments,
    getDashboardOrders,
    getDashboardInvoices,
    getDashboardSalesReport,
    getDashboardStoreById,
    getDashboardInvoiceByNumber,
    getDashboardProductById,
    getDashboardStoreInventory,
    getDashboardProductsSearch,
    getSales,
    getProfitLoss,
    getInventoryValuationBreakdown,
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
    const matchedPayment = (orderIdKey && lookups.paymentByOrderId?.get(orderIdKey)) || (numKey && lookups.paymentByNum?.get(numKey));
    const rawMode = extractTxPaymentModeRaw(tx, lookups);
    const mergedPayments =
        (Array.isArray(tx.payments) && tx.payments.length > 0 ? tx.payments : null) ||
        (Array.isArray(matchedInv?.payments) && matchedInv.payments.length > 0 ? matchedInv.payments : null) ||
        (Array.isArray(matchedOrd?.payments) && matchedOrd.payments.length > 0 ? matchedOrd.payments : null) ||
        (matchedPayment ? [matchedPayment] : undefined);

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
        order_status: tx.order_status ?? matchedOrd?.order_status ?? matchedInv?.order_status,
        payment_status: tx.payment_status ?? matchedInv?.payment_status ?? matchedOrd?.payment_status ?? matchedPayment?.status,
        paid_amount: tx.paid_amount ?? tx.amount_paid ?? matchedInv?.paid_amount ?? matchedInv?.amount_paid ?? matchedOrd?.paid_amount ?? matchedOrd?.amount_paid,
        due_amount: tx.due_amount ?? tx.balance_due ?? matchedInv?.due_amount ?? matchedInv?.balance_due ?? matchedOrd?.due_amount ?? matchedOrd?.balance_due,
        is_paid: tx.is_paid ?? matchedInv?.is_paid ?? matchedOrd?.is_paid,
        ...(mergedPayments ? { payments: mergedPayments } : {}),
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
    if (val === null || val === undefined || isNaN(Number(val))) return '—';
    const num = Number(val);
    return '₹' + num.toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
};

export const computeRevenueVsCostFinancials = ({
    revenue,
    cost,
    grossProfit = null,
    grossMargin = null,
    markup = null,
} = {}) => {
    const revNum = parseMetric(revenue);
    const costNum = parseMetric(cost);
    const apiGp = parseMetric(grossProfit);
    const apiMargin = parseMetric(grossMargin);
    const apiMarkup = parseMetric(markup);

    // Prefer exact backend values when present; only fall back to formulas when omitted
    const resolvedGp = apiGp !== null
        ? apiGp
        : (revNum !== null && costNum !== null ? round2(revNum - costNum) : null);

    const resolvedMargin = apiMargin !== null
        ? apiMargin
        : (revNum !== null && resolvedGp !== null
            ? (revNum !== 0 ? round2((resolvedGp / revNum) * 100) : (resolvedGp === 0 ? 0 : null))
            : null);

    const resolvedMarkup = apiMarkup !== null
        ? apiMarkup
        : (costNum !== null && resolvedGp !== null
            ? (costNum !== 0 ? round2((resolvedGp / costNum) * 100) : (resolvedGp === 0 ? 0 : null))
            : null);

    return {
        revenue: revNum,
        cost: costNum,
        grossProfit: resolvedGp,
        grossMargin: resolvedMargin,
        markup: resolvedMarkup,
    };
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
    if (val === null || val === undefined || isNaN(Number(val))) return '—';
    return Number(val).toLocaleString('en-IN');
};

/**
 * Resolves the authoritative GST-exclusive Product Master selling price for a Top-Selling Product.
 * Strictly reads `selling_price` / `price` (never `mrp`, `cost_price`, or `purchase_price`).
 */
export const resolveTopProductSellingPrice = (topItem, masterProduct = null) => {
    if (topItem && typeof topItem === 'object') {
        const netRev = parseMetric(topItem.revenue ?? topItem.total_revenue);
        const qty = parseMetric(topItem.quantity_sold ?? topItem.total_quantity_sold);
        const isAuthoritativeTopItem =
            topItem.effective_selling_price != null ||
            topItem.product_selling_price != null ||
            topItem.product_id != null ||
            topItem._computedFromTransactions === true;

        if (isAuthoritativeTopItem) {
            const apiAvg = parseMetric(topItem.effective_selling_price ?? topItem.selling_price);
            if (apiAvg !== null) return apiAvg;
            if (netRev !== null && qty !== null && qty > 0) {
                return round2(netRev / qty);
            }
        }
    }
    if (masterProduct && typeof masterProduct === 'object') {
        if (topItem?.sku && Array.isArray(masterProduct.variants)) {
            const skuKey = String(topItem.sku).trim().toLowerCase();
            const matchedVariant = masterProduct.variants.find(
                (v) => v && v.sku && String(v.sku).trim().toLowerCase() === skuKey
            );
            if (matchedVariant) {
                const variantSp = parseMetric(matchedVariant.selling_price ?? matchedVariant.price);
                if (variantSp !== null) return variantSp;
            }
        }
        const masterSp = parseMetric(masterProduct.selling_price ?? masterProduct.price);
        if (masterSp !== null) return masterSp;
    }
    if (!topItem || typeof topItem !== 'object') return null;
    const netRev = parseMetric(topItem.revenue ?? topItem.total_revenue);
    const qty = parseMetric(topItem.quantity_sold ?? topItem.total_quantity_sold);
    if (netRev !== null && qty !== null && qty > 0) {
        return round2(netRev / qty);
    }
    return parseMetric(
        topItem.selling_price ??
        topItem.product_selling_price ??
        topItem.master_selling_price
    );
};

const TOP_EXCLUDED_ORDER_STATUSES = new Set([
    'draft', 'pending', 'cancelled', 'canceled', 'void', 'deleted', 'returned', 'refunded',
]);
const TOP_EXCLUDED_PAYMENT_STATUSES = new Set([
    'failed', 'refunded', 'cancelled', 'canceled', 'void',
]);
const TOP_EXCLUDED_INVOICE_STATUSES = new Set([
    'cancelled', 'canceled', 'void', 'refunded',
]);

const toIstDateYmd = (rawDate) => {
    if (!rawDate) return null;
    const str = String(rawDate).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    const parsed = new Date(str);
    if (isNaN(parsed.getTime())) return null;
    const ist = new Date(parsed.getTime() + 5.5 * 60 * 60 * 1000);
    const y = ist.getUTCFullYear();
    const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
    const d = String(ist.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

/**
 * Reconstructs GST-exclusive Net Revenue, Net Quantity Sold, and Effective Average Selling Price
 * from actual sales transaction line items (orders + invoices deduplicated by order_id).
 */
export const aggregateTopProductsFromTransactions = (
    ordersList = [],
    invoicesList = [],
    { storeId = null, startDate = null, endDate = null, limit = 10 } = {}
) => {
    const orders = Array.isArray(ordersList) ? ordersList : [];
    const invoices = Array.isArray(invoicesList) ? invoicesList : [];

    const invoiceByOrderId = new Map();
    invoices.forEach((inv) => {
        if (!inv || inv.order_id == null) return;
        const key = String(inv.order_id);
        if (!invoiceByOrderId.has(key)) {
            invoiceByOrderId.set(key, inv);
        }
    });

    const seenOrderIds = new Set();
    const bucketByProduct = new Map();

    const processTx = (ord, inv) => {
        if (ord?.id != null) {
            const ordKey = String(ord.id);
            if (seenOrderIds.has(ordKey)) return;
            seenOrderIds.add(ordKey);
        } else if (inv?.order_id != null) {
            const ordKey = String(inv.order_id);
            if (seenOrderIds.has(ordKey)) return;
            seenOrderIds.add(ordKey);
        }

        const effectiveStoreId = ord?.store_id ?? inv?.store_id ?? null;
        if (storeId !== null && storeId !== undefined && storeId !== '') {
            if (Number(effectiveStoreId) !== Number(storeId)) return;
        }

        const ymd = toIstDateYmd(ord?.created_at ?? inv?.created_at);
        if (startDate && (!ymd || ymd < startDate)) return;
        if (endDate && (!ymd || ymd > endDate)) return;

        const ordStatus = String(ord?.status || '').trim().toLowerCase();
        if (ordStatus && TOP_EXCLUDED_ORDER_STATUSES.has(ordStatus)) return;

        const payStatus = String(ord?.payment_status || '').trim().toLowerCase();
        if (payStatus && TOP_EXCLUDED_PAYMENT_STATUSES.has(payStatus)) return;

        const invStatus = String(inv?.status || '').trim().toLowerCase();
        if (invStatus && TOP_EXCLUDED_INVOICE_STATUSES.has(invStatus)) return;

        const invItems = Array.isArray(inv?.items) && inv.items.length > 0 ? inv.items : null;
        const ordItems = Array.isArray(ord?.items) && ord.items.length > 0 ? ord.items : null;
        const items = invItems || ordItems;
        if (!items || items.length === 0) return;

        // If using Order.items, still check matching Invoice.items for returned_quantity by product/sku
        const retByProdKey = new Map();
        if (!invItems && inv?.items) {
            inv.items.forEach((iit) => {
                const k = iit?.product_id != null ? `id:${iit.product_id}` : normalizeCatalogKey(iit?.product_name);
                retByProdKey.set(k, (retByProdKey.get(k) || 0) + (Number(iit?.returned_quantity) || 0));
            });
        }

        const rawLineTaxableSum = items.reduce((sum, it) => {
            const qty = Number(it?.quantity) || 0;
            const unitPrice = Number(it?.unit_price) || 0;
            const lineDisc = Number(it?.discount_amount ?? it?.discount) || 0;
            return sum + Math.max(0, unitPrice * qty - lineDisc);
        }, 0);

        const ordSubRaw = Number(ord?.subtotal) || 0;
        const invSubRaw = Number(inv?.subtotal) || 0;
        const orderSub = ordSubRaw > 0 ? ordSubRaw : (invSubRaw > 0 ? invSubRaw : rawLineTaxableSum);

        const invDiscRaw = Number(inv?.discount_amount) || 0;
        const ordDiscRaw = Number(ord?.discount_amount) || 0;
        const orderDisc = invDiscRaw > 0 ? invDiscRaw : ordDiscRaw;

        let orderDiscountFactor = 1;
        if (orderSub > 0 && orderDisc > 0) {
            orderDiscountFactor = orderDisc < orderSub ? (orderSub - orderDisc) / orderSub : 0;
        }

        items.forEach((it) => {
            const origQty = Number(it?.quantity) || 0;
            if (origQty <= 0) return;

            const pidNum = Number(it?.product_id);
            const hasPid = Number.isInteger(pidNum) && pidNum > 0;
            const fallbackRetKey = hasPid ? `id:${pidNum}` : normalizeCatalogKey(it?.product_name);
            const rawRet = it?.returned_quantity != null
                ? (Number(it.returned_quantity) || 0)
                : (retByProdKey.get(fallbackRetKey) || 0);
            const effectiveRet = Math.min(origQty, Math.max(0, rawRet));
            const netQty = Math.max(0, origQty - effectiveRet);
            if (netQty <= 0) return;

            const unitPrice = Number(it?.unit_price) || 0;
            const lineDisc = Number(it?.discount_amount ?? it?.discount) || 0;
            const lineTaxable = Math.max(0, unitPrice * origQty - lineDisc);
            const netLineRev = lineTaxable * orderDiscountFactor * (netQty / origQty);

            const groupKey = hasPid
                ? `id:${pidNum}`
                : (normalizeCatalogKey(it?.sku) ? `sku:${normalizeCatalogKey(it?.sku)}` : `name:${normalizeCatalogKey(it?.product_name)}`);
            if (!groupKey) return;

            const existing = bucketByProduct.get(groupKey) || {
                product_id: hasPid ? pidNum : null,
                sku: it?.sku || null,
                product_name: it?.product_name || 'Unknown Product',
                quantity_sold: 0,
                revenue: 0,
                _computedFromTransactions: true,
            };
            existing.quantity_sold += netQty;
            existing.revenue += netLineRev;
            if (!existing.sku && it?.sku) existing.sku = it.sku;
            if ((!existing.product_name || existing.product_name === 'Unknown Product') && it?.product_name) {
                existing.product_name = it.product_name;
            }
            bucketByProduct.set(groupKey, existing);
        });
    };

    orders.forEach((ord) => {
        if (!ord) return;
        const inv = ord.id != null ? invoiceByOrderId.get(String(ord.id)) : null;
        processTx(ord, inv);
    });

    invoices.forEach((inv) => {
        if (!inv) return;
        processTx(null, inv);
    });

    return Array.from(bucketByProduct.values())
        .filter((item) => item.quantity_sold > 0)
        .map((item) => {
            const qty = Math.round(item.quantity_sold);
            const rev = round2(item.revenue);
            const effSp = qty > 0 ? round2(rev / qty) : 0;
            return {
                ...item,
                quantity_sold: qty,
                revenue: rev,
                selling_price: effSp,
                effective_selling_price: effSp,
            };
        })
        .sort((a, b) => (b.revenue - a.revenue) || (b.quantity_sold - a.quantity_sold))
        .slice(0, limit);
};

export const resolveTopProductRevenue = (
    topItem,
    authoritativeSellingPrice = null,
    qtySold = null,
    masterProduct = null,
    storeObj = null
) => {
    if (!topItem || typeof topItem !== 'object') return null;
    const rawRev = parseMetric(topItem.revenue ?? topItem.total_revenue);

    // Updated backend (`product_selling_price` or `product_id` returned) computes
    // authoritative GST-exclusive net revenue (after discounts and returns).
    const isUpdatedBackend =
        topItem.product_selling_price != null ||
        topItem.master_selling_price != null ||
        topItem.product_id != null;

    if (isUpdatedBackend && rawRev !== null) {
        return round2(rawRev);
    }

    const sp = authoritativeSellingPrice ?? resolveTopProductSellingPrice(topItem, masterProduct);
    const qty = qtySold ?? parseMetric(topItem.quantity_sold ?? topItem.total_quantity_sold);
    const expectedBase = sp !== null && qty !== null ? round2(sp * qty) : null;

    if (rawRev === null) {
        return expectedBase;
    }

    // Legacy backend returned SUM(OrderItem.total_amount) (GST-inclusive).
    // When the store charges GST and rawRev exceeds GST-exclusive SP * Qty, strip GST.
    const storeIsNonGst = storeObj && (storeObj.gst_registered === false || storeObj.is_gst_registered === false);
    const gstRate = parseMetric(
        masterProduct?.effective_gst_rate ??
        masterProduct?.gst_rate ??
        masterProduct?.tax_rate ??
        topItem?.gst_rate ??
        topItem?.tax_rate
    );

    if (!storeIsNonGst && gstRate !== null && gstRate > 0) {
        const gstMultiplier = 1 + gstRate / 100;
        if (expectedBase !== null) {
            const expectedIncl = round2(expectedBase * gstMultiplier);
            if (
                (Math.abs(rawRev - expectedIncl) <= Math.max(1, expectedBase * 0.02) && Math.abs(rawRev - expectedBase) > 0.05) ||
                rawRev > expectedBase + 0.05
            ) {
                return round2(rawRev / gstMultiplier);
            }
            return round2(rawRev);
        }
        return round2(rawRev / gstMultiplier);
    }

    return round2(rawRev);
};

const normalizeCatalogKey = (val) => String(val || '').trim().replace(/\s+/g, ' ').toLowerCase();

export const createTopProductCatalogIndex = (records = []) => {
    const masterById = new Map();
    const masterBySku = new Map();
    const masterByName = new Map();
    const discoveredIdBySku = new Map();
    const discoveredIdByName = new Map();

    const indexRecord = (rec) => {
        if (!rec || typeof rec !== 'object') return;
        const recPid = Number(rec.product_id ?? rec.id);
        const validPid = Number.isInteger(recPid) && recPid > 0 ? recPid : null;
        const skuVal = normalizeCatalogKey(rec.sku || rec.product_sku);
        const nameVal = normalizeCatalogKey(rec.name || rec.product_name);

        if (validPid) {
            if (skuVal && !discoveredIdBySku.has(skuVal)) discoveredIdBySku.set(skuVal, validPid);
            if (nameVal && !discoveredIdByName.has(nameVal)) discoveredIdByName.set(nameVal, validPid);
        }

        const recSp = parseMetric(rec.selling_price ?? rec.price);
        const hasVariantSp = Array.isArray(rec.variants) && rec.variants.some(
            (v) => v && parseMetric(v.selling_price ?? v.price) !== null
        );
        // Never index records without an authoritative selling_price/price so unpriced inventory rows don't short-circuit master lookup
        if (recSp === null && !hasVariantSp) return;

        if (validPid && !masterById.has(validPid)) {
            masterById.set(validPid, rec);
        }
        if (skuVal && !masterBySku.has(skuVal)) {
            masterBySku.set(skuVal, rec);
        }
        if (Array.isArray(rec.variants)) {
            rec.variants.forEach((v) => {
                const vSku = normalizeCatalogKey(v?.sku);
                if (vSku && !masterBySku.has(vSku)) {
                    masterBySku.set(vSku, rec);
                }
            });
        }
        if (nameVal && !masterByName.has(nameVal)) {
            masterByName.set(nameVal, rec);
        }
    };

    (Array.isArray(records) ? records : []).forEach(indexRecord);

    const findMasterForTopItem = (item) => {
        if (!item || typeof item !== 'object') return null;
        const pid = Number(item.product_id);
        if (Number.isInteger(pid) && pid > 0 && masterById.has(pid)) {
            return masterById.get(pid);
        }
        const skuKey = normalizeCatalogKey(item.sku);
        if (skuKey && masterBySku.has(skuKey)) {
            return masterBySku.get(skuKey);
        }
        const nameKey = normalizeCatalogKey(item.product_name || item.name);
        if (nameKey && masterByName.has(nameKey)) {
            return masterByName.get(nameKey);
        }
        return null;
    };

    const resolveDiscoveredId = (item) => {
        if (!item || typeof item !== 'object') return null;
        const pid = Number(item.product_id);
        if (Number.isInteger(pid) && pid > 0) return pid;
        const skuKey = normalizeCatalogKey(item.sku);
        if (skuKey && discoveredIdBySku.has(skuKey)) return discoveredIdBySku.get(skuKey);
        const nameKey = normalizeCatalogKey(item.product_name || item.name);
        if (nameKey && discoveredIdByName.has(nameKey)) return discoveredIdByName.get(nameKey);
        return null;
    };

    return { indexRecord, findMasterForTopItem, resolveDiscoveredId };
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

export const parseTransactionStatuses = (ord) => {
    if (!ord) return { order: 'Pending', payment: 'Pending' };

    const capitalize = (str) => {
        if (!str) return '';
        return String(str)
            .replace(/[_-]+/g, ' ')
            .split(' ')
            .filter(Boolean)
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
            .join(' ');
    };

    const normalizeKey = (str) => String(str || '').toLowerCase().trim().replace(/[\s_-]+/g, '');
    const normalizeWord = (str) => String(str || '').toLowerCase().trim().replace(/[_-]+/g, ' ');

    const combinedMap = {
        draftpending: { order: 'Draft', payment: 'Pending' },
        confirmedpending: { order: 'Confirmed', payment: 'Pending' },
        completedpending: { order: 'Completed', payment: 'Pending' },
        processingpending: { order: 'Processing', payment: 'Pending' },
        partiallyreturnedpending: { order: 'Partially Returned', payment: 'Pending' },
        confirmedpaid: { order: 'Confirmed', payment: 'Paid' },
        completedpaid: { order: 'Completed', payment: 'Paid' },
        draftpaid: { order: 'Draft', payment: 'Paid' },
        cancelledpaid: { order: 'Cancelled', payment: 'Paid' },
        canceledpaid: { order: 'Cancelled', payment: 'Paid' },
        cancelledpending: { order: 'Cancelled', payment: 'Pending' },
        canceledpending: { order: 'Cancelled', payment: 'Pending' },
        pendingpending: { order: 'Pending', payment: 'Pending' },
        returnedpaid: { order: 'Returned', payment: 'Paid' },
        returnedpending: { order: 'Returned', payment: 'Pending' },
        partiallyreturnedpaid: { order: 'Partially Returned', payment: 'Paid' },
    };

    const rawOrder = ord.order_status ? String(ord.order_status).trim() : '';
    const rawPayment = ord.payment_status ? String(ord.payment_status).trim() : '';
    const rawStatusStr = ord.status ? String(ord.status).trim() : '';
    const combinedKey = normalizeKey(rawStatusStr);
    const matchedCombined = combinedMap[combinedKey] || null;

    // Infer payment state strictly from explicit payment evidence, never from order completion.
    const resolvePaymentFromEvidence = () => {
        const paymentsArr = Array.isArray(ord.payments) && ord.payments.length > 0
            ? ord.payments
            : (Array.isArray(ord.__payments) && ord.__payments.length > 0 ? ord.__payments : []);

        if (paymentsArr.length > 0) {
            const payStatuses = paymentsArr
                .map((p) => normalizeWord(p?.payment_status ?? p?.status))
                .filter(Boolean);
            const hasPaidRecord = payStatuses.some((s) => ['paid', 'completed', 'settled', 'success'].includes(s));
            const hasPendingRecord = payStatuses.some((s) => ['pending', 'unpaid', 'due', 'initiated', 'awaiting payment'].includes(s));
            const hasFailedRecord = payStatuses.some((s) => ['failed', 'declined', 'rejected', 'error'].includes(s));
            const hasRefundedRecord = payStatuses.some((s) => ['refunded', 'partially refunded'].includes(s));

            if (hasFailedRecord && !hasPaidRecord && !hasPendingRecord) return 'Failed';
            if (hasRefundedRecord) return payStatuses.includes('partially refunded') ? 'Partially Refunded' : 'Refunded';
            if (hasPendingRecord && hasPaidRecord) return 'Partially Paid';
            if (hasPendingRecord) return 'Pending';
            if (hasPaidRecord) {
                const totalAmt = Number(ord.total_amount ?? ord.amount ?? 0);
                const sumPaid = paymentsArr.reduce((acc, p) => {
                    const ps = normalizeWord(p?.payment_status ?? p?.status);
                    return ['paid', 'completed', 'settled', 'success'].includes(ps) ? acc + (Number(p?.amount) || 0) : acc;
                }, 0);
                if (totalAmt > 0 && sumPaid > 0 && sumPaid + 0.01 < totalAmt) {
                    return 'Partially Paid';
                }
                return 'Paid';
            }
        }

        const dueNum = Number(ord.due_amount ?? ord.balance_due);
        const paidNum = Number(ord.paid_amount ?? ord.amount_paid);
        const totalNum = Number(ord.total_amount ?? ord.amount ?? 0);
        if (Number.isFinite(dueNum) && dueNum > 0.01) {
            return Number.isFinite(paidNum) && paidNum > 0.01 ? 'Partially Paid' : 'Pending';
        }
        if (ord.paid_amount != null || ord.amount_paid != null) {
            if (Number.isFinite(paidNum) && totalNum > 0) {
                if (paidNum <= 0.01) return 'Pending';
                if (paidNum + 0.01 < totalNum) return 'Partially Paid';
                return 'Paid';
            }
        }

        if (ord.is_paid === true) return 'Paid';
        if (ord.is_paid === false) return 'Pending';
        return null;
    };

    const paymentSingleTokens = new Set(['paid', 'pending', 'unpaid', 'partially paid', 'partial', 'partial paid', 'failed', 'refunded', 'partially refunded', 'due']);
    const statusAsWord = normalizeWord(rawStatusStr);

    let resolvedOrder = rawOrder
        ? capitalize(rawOrder)
        : (matchedCombined?.order || (!paymentSingleTokens.has(statusAsWord) && rawStatusStr ? capitalize(rawStatusStr) : '') || (statusAsWord === 'unpaid' ? 'Pending' : 'Pending'));

    let resolvedPayment = rawPayment
        ? capitalize(rawPayment)
        : (matchedCombined?.payment || resolvePaymentFromEvidence() || (paymentSingleTokens.has(statusAsWord) ? capitalize(rawStatusStr) : null));

    if (!resolvedPayment) {
        if (['cancelled', 'canceled', 'void', 'voided'].includes(statusAsWord)) {
            resolvedPayment = 'Cancelled';
        } else {
            // Never infer 'Paid' solely because order_status is 'Completed'
            resolvedPayment = 'Pending';
        }
    }

    if (['canceled', 'cancelled'].includes(normalizeWord(resolvedOrder))) resolvedOrder = 'Cancelled';
    if (normalizeWord(resolvedPayment) === 'partial') resolvedPayment = 'Partially Paid';

    return {
        order: resolvedOrder,
        payment: resolvedPayment,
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

const getIstCalendarRefDate = () => {
    const istNow = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    return new Date(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate());
};

export const getCurrentCalendarYear = () => getIstCalendarRefDate().getFullYear();

export const getMonthMeta = (periodType, yearVal, refDate = getIstCalendarRefDate()) => {
    const now = refDate instanceof Date ? refDate : getIstCalendarRefDate();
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

export const getDateFilterBounds = (filterKey, yearVal, refDate = getIstCalendarRefDate()) => {
    const today = refDate instanceof Date ? refDate : getIstCalendarRefDate();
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

const CANCELLED_OR_VOID_STATUSES = new Set([
    'cancelled',
    'canceled',
    'void',
    'voided',
    'deleted',
    'failed',
]);

const extractApiArray = (raw) => {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    if (Array.isArray(raw.items)) return raw.items;
    if (Array.isArray(raw.data)) return raw.data;
    if (Array.isArray(raw.results)) return raw.results;
    return [];
};

const isWithinYmdBounds = (rawTimestamp, startDate, endDate) => {
    if (!startDate && !endDate) return true;
    if (!rawTimestamp) return true;
    const str = String(rawTimestamp).trim();
    const ymdMatch = str.match(/^(\d{4}-\d{2}-\d{2})/);
    let ymd = ymdMatch ? ymdMatch[1] : '';
    if (!ymd) {
        const dt = new Date(str);
        if (isNaN(dt.getTime())) return true;
        const ist = new Date(dt.getTime() + 5.5 * 60 * 60 * 1000);
        ymd = ist.toISOString().slice(0, 10);
    }
    if (startDate && ymd < startDate) return false;
    if (endDate && ymd > endDate) return false;
    return true;
};

const normalizePaymentBucket = (rawMethod) => {
    const m = String(rawMethod || '').trim().toLowerCase();
    if (!m) return null;
    if (m.includes('cash')) return 'cash';
    if (m.includes('upi') || m === 'qr' || m.includes('gpay') || m.includes('phonepe') || m.includes('paytm')) return 'upi';
    if (m.includes('card') || m.includes('credit') || m.includes('debit') || m.includes('pos')) return 'card';
    return 'other';
};

export const computeDashboardExtendedMetrics = ({
    summary = null,
    profitLoss = null,
    salesReport = null,
    prevSalesReport = null,
    multiStoreRev = null,
    multiStoreProfit = null,
    multiStoreInv = null,
    productsSummary = null,
    inventoryDashboard = null,
    inventoryValuation = null,
    nearExpiryData = null,
    storeExpensesSummary = null,
    storeSummaryApi = null,
    ecommerceRevComparison = null,
    paymentSummary = null,
    purchaseOrderStats = null,
    purchaseOrdersList = [],
    orderReturnsList = [],
    ordersList = [],
    invoicesList = [],
    paymentsList = [],
    selectedStore = '',
    dateFilter = 'this_year',
    bounds = null,
    overviewData = [],
    yearlyOverviewData = [],
} = {}) => {
    const storeIdNum = selectedStore ? Number(selectedStore) : null;
    const isSingleStore = Number.isInteger(storeIdNum) && storeIdNum > 0;
    const startDate = bounds?.startDate || null;
    const endDate = bounds?.endDate || null;

    const filterByStoreAndDate = (list, getStoreId, getDate) =>
        (Array.isArray(list) ? list : []).filter((item) => {
            if (!item || typeof item !== 'object') return false;
            if (isSingleStore) {
                const sid = getStoreId(item);
                if (sid != null && Number(sid) !== storeIdNum) return false;
                if (sid == null) return false;
            }
            if (!isWithinYmdBounds(getDate(item), startDate, endDate)) return false;
            return true;
        });

    const scopedOrders = filterByStoreAndDate(
        ordersList,
        (o) => o.store_id ?? o.store?.id,
        (o) => o.created_at ?? o.order_date ?? o.date
    );
    const scopedInvoices = filterByStoreAndDate(
        invoicesList,
        (inv) => inv.store_id ?? inv.store?.id,
        (inv) => inv.created_at ?? inv.invoice_date ?? inv.date
    );

    const validOrders = scopedOrders.filter((o) => {
        const st = String(o.status ?? o.order_status ?? '').trim().toLowerCase();
        return !CANCELLED_OR_VOID_STATUSES.has(st);
    });
    const completedOrders = validOrders.filter((o) => {
        const st = String(o.status ?? o.order_status ?? '').trim().toLowerCase();
        return st !== 'draft' && st !== 'cancelled' && st !== 'canceled';
    });

    const multiRevStores = Array.isArray(multiStoreRev?.stores) ? multiStoreRev.stores : [];
    const matchedMultiRevStore = isSingleStore
        ? multiRevStores.find((s) => Number(s?.store_id) === storeIdNum) || null
        : null;

    const multiProfitStores = Array.isArray(multiStoreProfit?.stores) ? multiStoreProfit.stores : [];
    const matchedMultiProfitStore = isSingleStore
        ? multiProfitStores.find((s) => Number(s?.store_id) === storeIdNum) || null
        : null;

    const multiInvStores = Array.isArray(multiStoreInv?.stores) ? multiStoreInv.stores : [];
    const matchedMultiInvStore = isSingleStore
        ? multiInvStores.find((s) => Number(s?.store_id) === storeIdNum) || null
        : null;

    // 1. Net Revenue (Excl. GST)
    const netRevenue =
        parseMetric(profitLoss?.net_revenue_tax_exclusive) ??
        (isSingleStore
            ? parseMetric(matchedMultiProfitStore?.net_revenue)
            : parseMetric(multiStoreProfit?.total_tenant_net_revenue)) ??
        parseMetric(summary?.total_revenue);

    // 2. Gross Profit (Authoritative single source)
    const grossProfit =
        parseMetric(summary?.gross_profit) ??
        parseMetric(profitLoss?.gross_profit) ??
        (isSingleStore
            ? parseMetric(matchedMultiProfitStore?.gross_profit)
            : parseMetric(multiStoreProfit?.total_tenant_gross_profit));

    // 3. Operating Expenses
    const operatingExpenses =
        parseMetric(profitLoss?.operating_expenses) ??
        parseMetric(storeExpensesSummary?.total_expenses) ??
        (isSingleStore
            ? parseMetric(matchedMultiProfitStore?.operating_expenses)
            : parseMetric(multiStoreProfit?.total_tenant_expenses));

    // 4. Net Profit = Gross Profit - Operating Expenses (never clamp negative values)
    const netProfit =
        parseMetric(profitLoss?.net_profit) ??
        (grossProfit !== null && operatingExpenses !== null ? round2(grossProfit - operatingExpenses) : null);

    // 5. Orders Count
    const ordersCount =
        (isSingleStore
            ? parseMetric(matchedMultiRevStore?.order_count)
            : parseMetric(multiStoreRev?.total_tenant_orders)) ??
        parseMetric(salesReport?.order_count ?? salesReport?.total_orders) ??
        (completedOrders.length > 0 ? completedOrders.length : null);

    // 6. Average Order Value = Total Sales / Completed Orders
    const totalSalesVal = parseMetric(summary?.total_sales);
    const averageOrderValue =
        totalSalesVal !== null && ordersCount !== null && ordersCount > 0
            ? round2(totalSalesVal / ordersCount)
            : (isSingleStore
                ? parseMetric(matchedMultiRevStore?.average_order_value)
                : parseMetric(salesReport?.average_order_value));

    // 7. Sales Growth (%) = ((Current - Previous) / Previous) * 100
    let salesGrowthPct = parseMetric(salesReport?.growth_rate_pct);
    if (salesGrowthPct === null) {
        const currPeriodSales = totalSalesVal ?? parseMetric(salesReport?.total_sales ?? salesReport?.net_sales);
        let prevPeriodSales = parseMetric(prevSalesReport?.total_sales ?? prevSalesReport?.net_sales);

        if (prevPeriodSales === null && (dateFilter === 'this_month' || dateFilter === 'last_month')) {
            const yearlyList = Array.isArray(yearlyOverviewData) && yearlyOverviewData.length > 0 ? yearlyOverviewData : overviewData;
            if (Array.isArray(yearlyList) && yearlyList.length > 0 && bounds?.monthIndex != null && bounds.monthIndex > 0) {
                const prevIdx = bounds.monthIndex - 1;
                const foundPrev = yearlyList.find((m) => getCalendarMonthIndex(m?.month ?? m?.name ?? m?.date) === prevIdx);
                if (foundPrev) {
                    prevPeriodSales = parseMetric(foundPrev.sales ?? foundPrev.revenue ?? foundPrev.total);
                }
            }
        }

        if (currPeriodSales !== null && prevPeriodSales !== null && prevPeriodSales > 0) {
            salesGrowthPct = round2(((currPeriodSales - prevPeriodSales) / prevPeriodSales) * 100);
        }
    }

    // 8. Sales Channels (POS Sales vs Online Sales)
    let posSales = parseMetric(ecommerceRevComparison?.summary?.total_offline ?? ecommerceRevComparison?.total_offline);
    let onlineSales = parseMetric(ecommerceRevComparison?.summary?.total_online ?? ecommerceRevComparison?.total_online);

    if (posSales === null || onlineSales === null) {
        if (validOrders.length > 0) {
            let posAgg = 0;
            let onlineAgg = 0;
            validOrders.forEach((o) => {
                const amt = parseMetric(o.total_amount ?? o.amount) ?? 0;
                const ot = String(o.order_type || '').trim().toLowerCase();
                if (ot === 'online' || ot === 'ecommerce' || ot === 'web' || ot === 'app') {
                    onlineAgg += amt;
                } else {
                    posAgg += amt;
                }
            });
            if (posSales === null) posSales = round2(posAgg);
            if (onlineSales === null) onlineSales = round2(onlineAgg);
        }
    }

    // 9. Inventory Overview
    const totalInventoryValue =
        parseMetric(inventoryValuation?.summary?.total_cost_value) ??
        parseMetric(inventoryDashboard?.total_stock_value) ??
        parseMetric(productsSummary?.total_inventory_cost_value) ??
        (!isSingleStore ? parseMetric(multiStoreInv?.total_tenant_cost_valuation) : parseMetric(matchedMultiInvStore?.cost_valuation));

    const lowStockCount =
        parseMetric(summary?.low_stock_products) ??
        parseMetric(productsSummary?.low_stock_count) ??
        parseMetric(inventoryDashboard?.low_stock_items) ??
        parseMetric(storeSummaryApi?.low_stock_items_count) ??
        (isSingleStore
            ? parseMetric(matchedMultiInvStore?.low_stock_count)
            : (multiInvStores.length > 0 ? multiInvStores.reduce((s, r) => s + (parseMetric(r?.low_stock_count) ?? 0), 0) : null));

    const outOfStockCount =
        parseMetric(productsSummary?.out_of_stock_count) ??
        parseMetric(storeSummaryApi?.out_of_stock_items_count) ??
        (isSingleStore
            ? parseMetric(matchedMultiInvStore?.out_of_stock_count)
            : (multiInvStores.length > 0 ? multiInvStores.reduce((s, r) => s + (parseMetric(r?.out_of_stock_count) ?? 0), 0) : null));

    const nearExpiryCount =
        parseMetric(nearExpiryData?.count) ??
        (Array.isArray(nearExpiryData?.data) ? nearExpiryData.data.length : null) ??
        parseMetric(productsSummary?.expiring_soon_count) ??
        parseMetric(inventoryDashboard?.expired_products);

    // 10. Payment Summary (Store-isolated, date-filtered, no double counting)
    const methodTotals = { cash: 0, upi: 0, card: 0, other: 0 };
    let hasPaymentBreakdown = false;

    const addMethodAmount = (bucket, amt) => {
        if (!bucket || !Number.isFinite(amt) || amt < 0) return;
        methodTotals[bucket] = round2(methodTotals[bucket] + amt);
        hasPaymentBreakdown = true;
    };

    const paymentSummarySource =
        !isSingleStore && paymentSummary && typeof paymentSummary === 'object'
            ? (paymentSummary.payment_methods || paymentSummary.methods || paymentSummary.breakdown || paymentSummary)
            : (salesReport?.payment_methods && typeof salesReport.payment_methods === 'object' ? salesReport.payment_methods : null);

    if (paymentSummarySource && typeof paymentSummarySource === 'object' && !Array.isArray(paymentSummarySource)) {
        const ignoreKeys = new Set(['total', 'total_collected', 'total_amount', 'collected_amount', 'pending_amount', 'start_date', 'end_date', 'count']);
        Object.entries(paymentSummarySource).forEach(([k, v]) => {
            if (ignoreKeys.has(String(k).toLowerCase())) return;
            const amt = typeof v === 'object' && v !== null
                ? parseMetric(v.amount ?? v.total ?? v.total_amount ?? v.collected)
                : parseMetric(v);
            if (amt !== null) {
                addMethodAmount(normalizePaymentBucket(k), amt);
            }
        });
    } else if (Array.isArray(paymentSummarySource) && paymentSummarySource.length > 0) {
        paymentSummarySource.forEach((entry) => {
            if (!entry || typeof entry !== 'object') return;
            const amt = parseMetric(entry.amount ?? entry.total ?? entry.total_amount);
            const method = entry.payment_method ?? entry.method ?? entry.mode ?? entry.name;
            if (amt !== null && method) {
                addMethodAmount(normalizePaymentBucket(method), amt);
            }
        });
    }

    if (!hasPaymentBreakdown) {
        const orderStoreMap = new Map();
        (Array.isArray(ordersList) ? ordersList : []).forEach((o) => {
            if (o?.id != null && o?.store_id != null) orderStoreMap.set(String(o.id), Number(o.store_id));
        });
        (Array.isArray(invoicesList) ? invoicesList : []).forEach((inv) => {
            if (inv?.order_id != null && inv?.store_id != null && !orderStoreMap.has(String(inv.order_id))) {
                orderStoreMap.set(String(inv.order_id), Number(inv.store_id));
            }
        });

        const safePayments = (Array.isArray(paymentsList) ? paymentsList : []).filter((p) => {
            if (!p || typeof p !== 'object') return false;
            if (isSingleStore) {
                const sid = p.store_id ?? (p.order_id != null ? orderStoreMap.get(String(p.order_id)) : null);
                if (sid == null || Number(sid) !== storeIdNum) return false;
            }
            if (!isWithinYmdBounds(p.created_at ?? p.payment_date ?? p.date, startDate, endDate)) return false;
            const st = String(p.status || '').trim().toLowerCase();
            return !st || st === 'completed' || st === 'paid' || st === 'success' || st === 'settled';
        });

        safePayments.forEach((p) => {
            const amt = parseMetric(p.amount ?? p.total_amount);
            if (amt !== null) {
                addMethodAmount(normalizePaymentBucket(p.payment_method ?? p.method ?? p.mode), amt);
            }
        });
    }

    const collectedAmount = hasPaymentBreakdown
        ? round2(methodTotals.cash + methodTotals.upi + methodTotals.card + methodTotals.other)
        : (parseMetric(paymentSummary?.total_collected ?? paymentSummary?.collected_amount) ?? null);

    // 11. Unpaid Orders & Pending Amount (strictly store & date scoped, deduplicated across invoices & orders)
    let unpaidCount = 0;
    let pendingAmount = 0;
    const seenOrderIds = new Set();

    scopedInvoices.forEach((inv) => {
        if (inv.order_id != null) seenOrderIds.add(String(inv.order_id));
        const st = String(inv.status || '').trim().toLowerCase();
        if (CANCELLED_OR_VOID_STATUSES.has(st)) return;
        const paySt = String(inv.payment_status ?? inv.status ?? '').trim().toLowerCase();
        if (['unpaid', 'partial', 'pending', 'due', 'awaiting payment'].includes(paySt)) {
            unpaidCount += 1;
            const due = parseMetric(inv.balance_due ?? inv.due_amount ?? inv.remaining_amount);
            const total = parseMetric(inv.total_amount ?? inv.amount) ?? 0;
            const paid = parseMetric(inv.paid_amount ?? inv.amount_paid) ?? 0;
            pendingAmount += due !== null ? due : Math.max(0, total - paid);
        }
    });

    validOrders.forEach((o) => {
        if (o.id != null && seenOrderIds.has(String(o.id))) return;
        const paySt = String(o.payment_status || '').trim().toLowerCase();
        if (['unpaid', 'partial', 'pending', 'due', 'awaiting payment'].includes(paySt)) {
            unpaidCount += 1;
            const due = parseMetric(o.balance_due ?? o.due_amount);
            const total = parseMetric(o.total_amount ?? o.amount) ?? 0;
            const paid = parseMetric(o.paid_amount ?? o.amount_paid) ?? 0;
            pendingAmount += due !== null ? due : Math.max(0, total - paid);
        }
    });
    pendingAmount = round2(pendingAmount);

    // 12. Pending Returns Alert Count
    const orderStoreLookup = new Map();
    (Array.isArray(ordersList) ? ordersList : []).forEach((o) => {
        if (o?.id != null && o?.store_id != null) orderStoreLookup.set(String(o.id), Number(o.store_id));
    });
    const pendingReturnsCount = (Array.isArray(orderReturnsList) ? orderReturnsList : []).filter((ret) => {
        if (!ret || typeof ret !== 'object') return false;
        if (isSingleStore) {
            const sid = ret.store_id ?? (ret.order_id != null ? orderStoreLookup.get(String(ret.order_id)) : null);
            if (sid == null || Number(sid) !== storeIdNum) return false;
        }
        const st = String(ret.status || '').trim().toLowerCase();
        return ['requested', 'pending', 'open', 'initiated'].includes(st);
    }).length;

    // 13. Pending Purchase Orders Alert Count
    const scopedPOs = (Array.isArray(purchaseOrdersList) ? purchaseOrdersList : []).filter((po) => {
        if (!po || typeof po !== 'object') return false;
        if (isSingleStore) {
            const sid = po.store_id ?? po.store?.id;
            if (sid == null || Number(sid) !== storeIdNum) return false;
        }
        const st = String(po.status || '').trim().toLowerCase();
        return ['pending', 'draft', 'approved', 'partially_received', 'partial'].includes(st);
    });

    const pendingPurchaseOrdersCount = isSingleStore
        ? (parseMetric(inventoryDashboard?.pending_purchase_orders) ?? scopedPOs.length)
        : (purchaseOrderStats
            ? ((parseMetric(purchaseOrderStats.draft_orders) ?? 0) + (parseMetric(purchaseOrderStats.approved_orders) ?? 0) + (parseMetric(purchaseOrderStats.partially_received_orders) ?? 0))
            : (parseMetric(inventoryDashboard?.pending_purchase_orders) ?? scopedPOs.length));

    return {
        netRevenue,
        grossProfit,
        operatingExpenses,
        netProfit,
        ordersCount,
        averageOrderValue,
        salesGrowthPct,
        posSales,
        onlineSales,
        totalInventoryValue,
        lowStockCount,
        outOfStockCount,
        nearExpiryCount,
        collectedAmount,
        pendingAmount,
        paymentMethods: hasPaymentBreakdown ? methodTotals : null,
        unpaidOrdersCount: unpaidCount,
        pendingReturnsCount,
        pendingPurchaseOrdersCount,
    };
};

/* ==========================================================================
   DASHBOARD MAIN COMPONENT
   ========================================================================== */

const Dashboard = () => {
    const navigate = useNavigate();

    // ── Global & Dropdown Selectors ──
    const [stores, setStores] = useState([]);
    const { selectedStoreId: selectedStore, selectedStore: selectedStoreObj, setSelectedStoreId: setSelectedStore, setStores: setContextStores } = useStore();
    const [dateFilter, setDateFilter] = useState('this_year');

    // Automatically detect calendar year change (e.g. at midnight or simulated dates)
    const [calendarYear, setCalendarYear] = useState(() => getCurrentCalendarYear());

    useEffect(() => {
        const syncCurrentYear = () => {
            const liveYear = getCurrentCalendarYear();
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
    const [overviewChartPeriod, setOverviewChartPeriod] = useState('this_year');
    const [revCostChartPeriod, setRevCostChartPeriod] = useState('this_year');
    const [selectedYear, setSelectedYear] = useState(() => getCurrentCalendarYear());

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
    const [revenueVsCost, setRevenueVsCost] = useState(null);
    const [topProducts, setTopProducts] = useState([]);
    const [transactions, setTransactions] = useState([]);
    const [historicalRecords, setHistoricalRecords] = useState([]);
    const [extendedApiData, setExtendedApiData] = useState({});
    const [hiddenRevCostSeries, setHiddenRevCostSeries] = useState({ revenue: false, cost: false });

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
        if (val === null || val === undefined || isNaN(Number(val))) {
            return <span className={className} aria-label="Unavailable">—</span>;
        }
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

    // Sync body class while Receipt Modal is open so print CSS hides #root/sidebar cleanly across all browsers
    useEffect(() => {
        if (typeof document === 'undefined' || !document.body) return undefined;
        if (receiptModalOpen) {
            document.body.classList.add('dashboard-receipt-modal-open');
        } else {
            document.body.classList.remove('dashboard-receipt-modal-open');
        }
        return () => {
            document.body.classList.remove('dashboard-receipt-modal-open');
            document.body.classList.remove('printing-dashboard-receipt');
        };
    }, [receiptModalOpen]);

    const handlePrintReceipt = useCallback(() => {
        if (typeof window === 'undefined') return;
        if (typeof document !== 'undefined' && document.body) {
            document.body.classList.add('printing-dashboard-receipt');
            let cleanedUp = false;
            const cleanup = () => {
                if (cleanedUp) return;
                cleanedUp = true;
                document.body.classList.remove('printing-dashboard-receipt');
                window.removeEventListener('afterprint', cleanup);
            };
            window.addEventListener('afterprint', cleanup);
            window.print();
            setTimeout(cleanup, 1000);
        } else {
            window.print();
        }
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
        const currentYear = getCurrentCalendarYear();
        const targetYear = Number(yearVal) || currentYear;
        const bounds = getDateFilterBounds(filterKey, targetYear);
        const apiPeriod = bounds.backendPeriod;

        const scopeKey = `${storeFilter || 'all'}|${filterKey}|${targetYear}`;
        if (!retryOnlyKeys || lastRawResultsRef.current?.scopeKey !== scopeKey) {
            const isScopeChanged = lastRawResultsRef.current?.scopeKey !== scopeKey;
            lastRawResultsRef.current = { scopeKey, values: {} };
            if (isScopeChanged && !isSilent) {
                setSummary(null);
                setRevenueVsCost(null);
                setOverviewData([]);
                setYearlyOverviewData([]);
                setTopProducts([]);
                setExtendedApiData({});
            }
        }

        // Synchronize internal chart periods with the common date filter
        setOverviewChartPeriod(bounds.chartPeriod);
        setRevCostChartPeriod(bounds.chartPeriod);

        try {
            const sharedReqConfig = {
                signal,
                noCache: isManual,
                throwOnError: isManual,
            };
            const optionalReqConfig = {
                signal,
                noCache: isManual,
                throwOnError: false,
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
                runOrCached('topProducts', () => getTopProducts(5, storeFilter, apiPeriod, targetYear, sharedReqConfig)),
                runOrCached('orders', () => getDashboardOrders({
                    store_id: storeFilter || undefined,
                    page: 1,
                    page_size: 100,
                    start_date: bounds.startDate,
                    end_date: bounds.endDate,
                    date_from: bounds.startDate,
                    date_to: bounds.endDate,
                    ...buildDateFilterParams(apiPeriod, targetYear),
                }, optionalReqConfig)),
                runOrCached('payments', () => getDashboardPayments({ store_id: storeFilter || undefined }, optionalReqConfig)),
                runOrCached('invoices', () => getDashboardInvoices({
                    store_id: storeFilter || undefined,
                    date_from: bounds.startDate,
                    date_to: bounds.endDate,
                    page_size: 100,
                }, optionalReqConfig)),
                runOrCached('sales', () => getSales({
                    store_id: storeFilter || undefined,
                    start_date: bounds.startDate,
                    end_date: bounds.endDate,
                    page_size: 100,
                }, optionalReqConfig)),
                (isManual && shouldFetch('stores'))
                    ? fetchStoreList(signal, sharedReqConfig)
                    : Promise.resolve(prevValues.stores ?? null),
            ];

            const reportBounds = getEffectiveReportDateBounds(bounds);
            const salesReportPeriod = filterKey === 'this_year' ? 'yearly' : 'monthly';
            const salesReportMonth = bounds?.monthIndex != null ? bounds.monthIndex + 1 : undefined;
            const prevMonthAnchor = bounds?.monthIndex != null
                ? new Date(bounds.year, bounds.monthIndex - 1, 1)
                : null;

            const extFetchers = {
                profitLoss: () => getProfitLoss({
                    start_date: reportBounds.startDate,
                    end_date: reportBounds.endDate,
                    store_id: storeFilter || undefined,
                }, optionalReqConfig),
                salesReport: () => getDashboardSalesReport({
                    period: salesReportPeriod,
                    target_date: reportBounds.endDate,
                    year: bounds.year,
                    ...(salesReportPeriod === 'monthly' ? { month: salesReportMonth } : {}),
                    store_id: storeFilter || undefined,
                }, optionalReqConfig),
                prevSalesReport: () => {
                    if (salesReportPeriod === 'yearly') {
                        return getDashboardSalesReport({
                            period: 'yearly',
                            year: Number(bounds.year) - 1,
                            store_id: storeFilter || undefined,
                        }, optionalReqConfig);
                    }
                    if (prevMonthAnchor) {
                        return getDashboardSalesReport({
                            period: 'monthly',
                            year: prevMonthAnchor.getFullYear(),
                            month: prevMonthAnchor.getMonth() + 1,
                            store_id: storeFilter || undefined,
                        }, optionalReqConfig);
                    }
                    return Promise.resolve(null);
                },
                paymentSummary: () => (
                    !storeFilter
                        ? getPaymentSummaryDashboard({
                            start_date: reportBounds.startDate,
                            end_date: reportBounds.endDate,
                        }, optionalReqConfig)
                        : Promise.resolve(null)
                ),
                inventoryDashboard: () => getInventoryDashboardSummary(storeFilter, optionalReqConfig),
                inventoryValuation: () => getInventoryValuationBreakdown(storeFilter).catch(() => null),
                nearExpiryData: () => getInventoryNearExpirySummary({ days: 30, store_id: storeFilter }, optionalReqConfig),
                productsSummary: () => getProductsCatalogSummary(storeFilter, optionalReqConfig),
                storeExpensesSummary: () => getStoreExpensesSummary({
                    store_id: storeFilter || undefined,
                    start_date: reportBounds.startDate,
                    end_date: reportBounds.endDate,
                }, optionalReqConfig),
                ecommerceRevComparison: () => getEcommerceRevenueComparison({
                    period: apiPeriod,
                    store_id: storeFilter || undefined,
                }, optionalReqConfig),
                purchaseOrderStats: () => (
                    !storeFilter ? getPurchaseOrderStatsDashboard(optionalReqConfig) : Promise.resolve(null)
                ),
                purchaseOrders: () => getPurchaseOrdersDashboard({
                    store_id: storeFilter || undefined,
                    page: 1,
                    page_size: 100,
                }, optionalReqConfig),
                orderReturns: () => getOrderReturnsDashboard({ skip: 0, limit: 100 }, optionalReqConfig),
                storeSummaryApi: () => (
                    storeFilter ? getStoreSummary(storeFilter, optionalReqConfig) : Promise.resolve(null)
                ),
                multiStoreRev: () => getMultiStoreRevenueComparison({
                    start_date: reportBounds.startDate,
                    end_date: reportBounds.endDate,
                    store_id: storeFilter || undefined,
                }, optionalReqConfig),
                multiStoreProfit: () => getMultiStoreProfitComparison({
                    start_date: reportBounds.startDate,
                    end_date: reportBounds.endDate,
                    store_id: storeFilter || undefined,
                }, optionalReqConfig),
                multiStoreInv: () => getMultiStoreInventoryComparison(storeFilter || undefined, optionalReqConfig),
            };

            const mainSettledPromise = Promise.allSettled(requests);
            const extEntries = Object.entries(extFetchers);
            const extSettledPromise = Promise.allSettled(
                extEntries.map(([key, fn]) => runOrCached(key, fn))
            );

            const [
                summaryResult,
                overviewResult,
                revCostResult,
                topProductsResult,
                ordersResult,
                paymentsResult,
                invoicesResult,
                salesListResult,
                storesResult,
            ] = await mainSettledPromise;

            const extSettled = await extSettledPromise;
            const extValues = {};
            extEntries.forEach(([key], i) => {
                const res = extSettled[i];
                if (res?.status === 'fulfilled' && res.value !== undefined) {
                    extValues[key] = res.value;
                    lastRawResultsRef.current.values[key] = res.value;
                } else {
                    extValues[key] = null;
                }
            });

            if (signal.aborted || currentSeq !== reqSeqRef.current) return;

            // Update raw snapshot for any fulfilled endpoints so targeted Retry merges cleanly
            const settledEntries = {
                summary: summaryResult,
                overview: overviewResult,
                revCost: revCostResult,
                topProducts: topProductsResult,
                orders: ordersResult,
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

            const checkFailure = (key, res, label) => {
                if (res.status === 'rejected' && !isCanceledReason(res.reason)) {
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
                    ? (overviewErr || revCostErr || topProdErr || `Partial refresh failure (${failedSections[0]})`)
                    : `Partial refresh failure (${failedSections.join(', ')})`;
            }

            const extractList = (settled) => {
                if (settled?.status !== 'fulfilled' || !settled.value) return [];
                const raw = settled.value;
                return Array.isArray(raw) ? raw : (raw?.items || raw?.data || []);
            };

            const rawOrdersList = extractList(ordersResult);
            const rawInvoicesList = extractList(invoicesResult);
            const rawPaymentsList = extractList(paymentsResult);
            const rawSalesList = extractList(salesListResult);

            // Build lookup maps to enrich transaction Payment Mode & Customer from backend records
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
            upsertHistoricalRecords([...rawOrdersList, ...rawInvoicesList, ...rawSalesList]);

            const summaryVal = (summaryResult.status === 'fulfilled' && summaryResult.value && typeof summaryResult.value === 'object')
                ? summaryResult.value
                : null;
            const revCostVal = (revCostResult.status === 'fulfilled' && revCostResult.value && typeof revCostResult.value === 'object')
                ? revCostResult.value
                : null;

            // 1. Dashboard Summary (exact single source of truth from GET /api/v1/dashboard)
            if (summaryVal) {
                const val = summaryVal;
                setSummary({
                    mode: val.mode ?? null,
                    store_id: val.store_id ?? null,
                    store_name: val.store_name ?? null,
                    today_sales: parseMetric(val.today_sales),
                    monthly_sales: parseMetric(val.monthly_sales),
                    total_customers: parseMetric(val.total_customers),
                    total_revenue: parseMetric(val.total_revenue),
                    low_stock_products: parseMetric(val.low_stock_products),
                    stores_summary: Array.isArray(val.stores_summary) ? val.stores_summary : null,
                    total_sales: parseMetric(val.total_sales),
                    sales_target: parseMetric(val.sales_target),
                    sales_achievement_percentage: parseMetric(val.sales_achievement_percentage),
                    total_cost: parseMetric(val.total_cost),
                    cost_target: parseMetric(val.cost_target),
                    cost_achievement_percentage: parseMetric(val.cost_achievement_percentage),
                    products_sold: parseMetric(val.products_sold),
                    products_target: parseMetric(val.products_target),
                    products_achievement_percentage: parseMetric(val.products_achievement_percentage),
                    gross_profit: parseMetric(val.gross_profit),
                    gross_margin_percentage: parseMetric(val.gross_margin_percentage),
                    markup_percentage: parseMetric(val.markup_percentage),
                    recent_transactions: Array.isArray(val.recent_transactions) ? val.recent_transactions : null,
                });
            } else if (!isSilent && !isManual) {
                setSummary(null);
            }

            // 2. Sales Overview Chart (exact backend response from GET /api/v1/dashboard/overview)
            if (overviewResult.status === 'fulfilled' && overviewResult.value) {
                const rawVal = overviewResult.value;
                const list = Array.isArray(rawVal)
                    ? rawVal
                    : Array.isArray(rawVal.overview)
                        ? rawVal.overview
                        : Array.isArray(rawVal.data)
                            ? rawVal.data
                            : Array.isArray(rawVal.items)
                                ? rawVal.items
                                : [];

                setOverviewData(list);
                if (apiPeriod === 'this_year') {
                    setYearlyOverviewData(list);
                }
            } else if (!isSilent && !isManual) {
                setOverviewData([]);
            }

            // 3. Revenue vs Cost Chart (exact backend response from GET /api/v1/dashboard/revenue-vs-cost)
            if (revCostVal) {
                setRevenueVsCost({
                    period: revCostVal.period ?? apiPeriod,
                    revenue: parseMetric(revCostVal.revenue),
                    cost: parseMetric(revCostVal.cost),
                    gross_profit: parseMetric(revCostVal.gross_profit),
                    gross_margin_percentage: parseMetric(revCostVal.gross_margin_percentage),
                    markup_percentage: parseMetric(revCostVal.markup_percentage),
                    monthly: Array.isArray(revCostVal.monthly) ? revCostVal.monthly : null,
                    daily: Array.isArray(revCostVal.daily) ? revCostVal.daily : null,
                    data: Array.isArray(revCostVal.data) ? revCostVal.data : null,
                });
            } else if (!isSilent && !isManual) {
                setRevenueVsCost(null);
            }

            // 4. Top Selling Products (exact backend response + authoritative store/master selling_price)
            if (topProductsResult.status === 'fulfilled' && topProductsResult.value) {
                const rawTpPayload = topProductsResult.value;
                const prods = Array.isArray(rawTpPayload?.top_products)
                    ? rawTpPayload.top_products
                    : Array.isArray(rawTpPayload?.data?.top_products)
                        ? rawTpPayload.data.top_products
                        : Array.isArray(rawTpPayload?.products)
                            ? rawTpPayload.products
                            : Array.isArray(rawTpPayload?.items)
                                ? rawTpPayload.items
                                : Array.isArray(rawTpPayload)
                                    ? rawTpPayload
                                    : [];

                const isLegacyTopProducts =
                    prods.length > 0 &&
                    prods.every((p) => (
                        p &&
                        p.product_id == null &&
                        p.product_selling_price == null &&
                        p.effective_selling_price == null
                    ));

                let sourceProds = prods;

                // When running against legacy backend that omitted product_id & returned GST-inclusive OrderItem.total_amount,
                // aggregate exact GST-exclusive line-item revenue and effective average SP directly from transactions.
                if (isLegacyTopProducts) {
                    const allOrders = [...rawOrdersList];
                    const allInvoices = [...rawInvoicesList];

                    const ordTotalPages = Math.min(Number(ordersResult?.value?.total_pages || 1), 10);
                    const invTotalPages = Math.min(Number(invoicesResult?.value?.total_pages || 1), 10);

                    const extraRequests = [];
                    for (let pg = 2; pg <= ordTotalPages; pg++) {
                        extraRequests.push(
                            getDashboardOrders({
                                store_id: storeFilter || undefined,
                                page: pg,
                                page_size: 100,
                                start_date: bounds.startDate,
                                end_date: bounds.endDate,
                                date_from: bounds.startDate,
                                date_to: bounds.endDate,
                                ...buildDateFilterParams(apiPeriod, targetYear),
                            }, optionalReqConfig).then((res) => ({ kind: 'ord', res }))
                        );
                    }
                    for (let pg = 2; pg <= invTotalPages; pg++) {
                        extraRequests.push(
                            getDashboardInvoices({
                                store_id: storeFilter || undefined,
                                date_from: bounds.startDate,
                                date_to: bounds.endDate,
                                page: pg,
                                page_size: 100,
                            }, optionalReqConfig).then((res) => ({ kind: 'inv', res }))
                        );
                    }

                    if (extraRequests.length > 0) {
                        const extraSettled = await Promise.allSettled(extraRequests);
                        if (signal.aborted || currentSeq !== reqSeqRef.current) return;
                        extraSettled.forEach((s) => {
                            if (s.status === 'fulfilled' && s.value?.res) {
                                const list = Array.isArray(s.value.res)
                                    ? s.value.res
                                    : (s.value.res?.items || s.value.res?.data || []);
                                if (s.value.kind === 'ord') allOrders.push(...list);
                                else allInvoices.push(...list);
                            }
                        });
                    }

                    const txAggregated = aggregateTopProductsFromTransactions(allOrders, allInvoices, {
                        storeId: storeFilter,
                        startDate: bounds.startDate,
                        endDate: bounds.endDate,
                        limit: 5,
                    });
                    if (txAggregated.length > 0) {
                        sourceProds = txAggregated;
                    }
                }

                const catalogIndex = createTopProductCatalogIndex();

                const unresolvedItems = sourceProds.filter(
                    (p) => p && parseMetric(p.effective_selling_price ?? p.selling_price ?? p.product_selling_price) === null
                );

                if (unresolvedItems.length > 0) {
                    // A. Fetch exact product records by product_id (passing selected store_id) and store inventory
                    const idsToFetch = Array.from(new Set(
                        unresolvedItems
                            .map((p) => Number(p.product_id))
                            .filter((id) => Number.isInteger(id) && id > 0)
                    ));

                    const productReqCfg = {
                        ...optionalReqConfig,
                        ...(storeFilter ? { params: { store_id: Number(storeFilter) } } : {}),
                    };

                    const [byIdResults, storeInvResults] = await Promise.all([
                        idsToFetch.length > 0
                            ? Promise.allSettled(idsToFetch.map((pid) => getDashboardProductById(pid, productReqCfg)))
                            : Promise.resolve([]),
                        storeFilter && Number(storeFilter) > 0
                            ? getDashboardStoreInventory({ store_id: Number(storeFilter), page: 1, page_size: 100 }, optionalReqConfig)
                            : Promise.resolve([]),
                    ]);

                    if (signal.aborted || currentSeq !== reqSeqRef.current) return;

                    const fetchedIds = new Set(idsToFetch);
                    byIdResults.forEach((res) => {
                        if (res.status === 'fulfilled' && res.value) {
                            const rawProd = res.value?.selling_price == null && res.value?.data?.selling_price != null
                                ? res.value.data
                                : res.value;
                            catalogIndex.indexRecord(rawProd);
                        }
                    });

                    // Inventory rows may carry selling_price and/or missing product_ids for matching
                    if (Array.isArray(storeInvResults)) {
                        storeInvResults.forEach(catalogIndex.indexRecord);
                    }

                    // B. If store inventory revealed product_ids for previously id-less items without a priced match, fetch by id
                    const discoveredIds = Array.from(new Set(
                        unresolvedItems
                            .filter((p) => !catalogIndex.findMasterForTopItem(p))
                            .map((p) => catalogIndex.resolveDiscoveredId(p))
                            .filter((id) => Number.isInteger(id) && id > 0 && !fetchedIds.has(id))
                    ));

                    if (discoveredIds.length > 0) {
                        const extraById = await Promise.allSettled(
                            discoveredIds.map((pid) => getDashboardProductById(pid, productReqCfg))
                        );
                        if (signal.aborted || currentSeq !== reqSeqRef.current) return;
                        extraById.forEach((res) => {
                            if (res.status === 'fulfilled' && res.value) {
                                const rawProd = res.value?.selling_price == null && res.value?.data?.selling_price != null
                                    ? res.value.data
                                    : res.value;
                                catalogIndex.indexRecord(rawProd);
                            }
                        });
                    }

                    // C. Fallback to Product Master catalog list & targeted SKU/name search if still unresolved
                    const stillUnresolvedAfterById = unresolvedItems.filter((p) => !catalogIndex.findMasterForTopItem(p));
                    if (stillUnresolvedAfterById.length > 0) {
                        const catalogPage = await getDashboardProductsSearch(
                            { page: 1, page_size: 100, include_inactive: true },
                            optionalReqConfig
                        );
                        if (signal.aborted || currentSeq !== reqSeqRef.current) return;
                        if (Array.isArray(catalogPage)) {
                            catalogPage.forEach(catalogIndex.indexRecord);
                        }

                        const stillMissingTerms = Array.from(new Set(
                            stillUnresolvedAfterById
                                .filter((p) => !catalogIndex.findMasterForTopItem(p))
                                .map((p) => String(p.sku || p.product_name || '').trim())
                                .filter(Boolean)
                        ));

                        if (stillMissingTerms.length > 0) {
                            const searchResults = await Promise.allSettled(
                                stillMissingTerms.map((term) =>
                                    getDashboardProductsSearch(
                                        { search: term, page: 1, page_size: 20, include_inactive: true },
                                        optionalReqConfig
                                    )
                                )
                            );
                            if (signal.aborted || currentSeq !== reqSeqRef.current) return;
                            searchResults.forEach((res) => {
                                if (res.status === 'fulfilled' && Array.isArray(res.value)) {
                                    res.value.forEach(catalogIndex.indexRecord);
                                }
                            });
                        }
                    }
                }

                const freshStoresList = (storesResult?.status === 'fulfilled' && Array.isArray(storesResult.value))
                    ? storesResult.value
                    : stores;
                const currentStoreObj = storeFilter
                    ? (freshStoresList.find((s) => Number(s.id) === Number(storeFilter))
                        || (Number(selectedStoreObj?.id) === Number(storeFilter) ? selectedStoreObj : null))
                    : null;

                const normalized = sourceProds.map((p) => {
                    const masterProd = catalogIndex.findMasterForTopItem(p);
                    const qtySold = parseMetric(p.quantity_sold ?? p.total_quantity_sold);
                    const effectiveSellingPrice = resolveTopProductSellingPrice(p, masterProd);
                    const authoritativeRevenue = p._computedFromTransactions
                        ? parseMetric(p.revenue)
                        : resolveTopProductRevenue(
                            p,
                            effectiveSellingPrice,
                            qtySold,
                            masterProd,
                            currentStoreObj
                        );
                    const finalEffectiveSp = (authoritativeRevenue !== null && qtySold !== null && qtySold > 0)
                        ? round2(authoritativeRevenue / qtySold)
                        : effectiveSellingPrice;
                    return {
                        ...p,
                        quantity_sold: qtySold,
                        selling_price: finalEffectiveSp,
                        effective_selling_price: finalEffectiveSp,
                        revenue: authoritativeRevenue,
                    };
                });

                setTopProducts(normalized.slice(0, 5));
            } else if (!isSilent && !isManual) {
                setTopProducts([]);
            }

            // 5. Re-enrich already-loaded server-paginated transactions when auxiliary lookups arrive
            setTransactions((prev) =>
                Array.isArray(prev) && prev.length > 0
                    ? prev.map((tx) => normalizeDashboardTransaction(tx, txLookups))
                    : prev
            );

            // 6. Capture extended backend metrics & store breakdowns for additive KPI / Business Overview / Alerts / Store Summary cards
            setExtendedApiData({
                ...extValues,
                purchaseOrdersList: extractApiArray(extValues.purchaseOrders),
                orderReturnsList: extractApiArray(extValues.orderReturns),
                ordersList: rawOrdersList,
                invoicesList: rawInvoicesList,
                paymentsList: rawPaymentsList,
                bounds,
                dateFilter: filterKey,
                selectedStore: storeIdVal ? String(storeIdVal) : '',
            });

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

    const prevTxScopeRef = useRef(`${selectedStore || 'all'}|${dateFilter}|${selectedYear}`);

    // Server-side paginated Recent Transactions fetch trigger (resets to page 1 on StoreContext or filter change)
    useEffect(() => {
        const nextScope = `${selectedStore || 'all'}|${dateFilter}|${selectedYear}`;
        if (prevTxScopeRef.current !== nextScope) {
            prevTxScopeRef.current = nextScope;
            setTransactions([]);
            setTxTotal(0);
            setTxTotalPages(0);
            if (txPage !== 1) {
                setTxPage(1);
                return;
            }
        }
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

    // Store label (prefer backend summary.store_name directly when available)
    const selectedStoreLabel = useMemo(() => {
        if (summary?.store_name) return summary.store_name;
        if (summary?.mode === 'all_stores' && !selectedStore) return 'All Stores';
        if (!selectedStore) return 'All Stores';
        const found = stores.find((s) => String(s.id) === String(selectedStore));
        return found ? found.name : `Store #${selectedStore}`;
    }, [summary, selectedStore, stores]);

    // Financial Metrics (bound directly to GET /api/v1/dashboard; fills omitted derived metrics safely without overriding backend values)
    const financialMetrics = useMemo(() => {
        const totalSales = summary ? parseMetric(summary.total_sales) : null;
        const revenue = summary ? parseMetric(summary.total_revenue) : null;
        const cost = summary ? parseMetric(summary.total_cost) : null;
        const computedFinancials = summary
            ? computeRevenueVsCostFinancials({
                revenue,
                cost,
                grossProfit: summary.gross_profit,
                grossMargin: summary.gross_margin_percentage,
                markup: summary.markup_percentage ?? revenueVsCost?.markup_percentage,
            })
            : { revenue: null, cost: null, grossProfit: null, grossMargin: null, markup: null };

        return {
            revenue,
            cost,
            grossProfit: computedFinancials.grossProfit,
            grossMargin: computedFinancials.grossMargin,
            markup: computedFinancials.markup,
            totalSales,
            salesTarget: summary ? parseMetric(summary.sales_target) : null,
            salesAchievementPct: summary ? parseMetric(summary.sales_achievement_percentage) : null,
            costTarget: summary ? parseMetric(summary.cost_target) : null,
            costAchievementPct: summary ? parseMetric(summary.cost_achievement_percentage) : null,
            productsTarget: summary ? parseMetric(summary.products_target) : null,
            productsAchievementPct: summary ? parseMetric(summary.products_achievement_percentage) : null,
        };
    }, [summary, revenueVsCost]);

    // Period metadata for charts
    const overviewMeta = useMemo(() => {
        return getMonthMeta(overviewChartPeriod, selectedYear);
    }, [overviewChartPeriod, selectedYear]);

    const revCostMeta = useMemo(() => {
        return getMonthMeta(revCostChartPeriod, selectedYear);
    }, [revCostChartPeriod, selectedYear]);

    // ── Monthly Sales Chart Data (12 Months for Yearly, or 1–DaysInMonth for Monthly from GET /api/v1/dashboard/overview) ──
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
                        const numSales = parseMetric(item.sales ?? item.revenue ?? item.total ?? item.amount);
                        if (numSales !== null && numSales >= 0) {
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
                    const s = parseMetric(item.sales ?? item.revenue ?? item.total ?? item.amount);
                    if (s !== null && s >= 0) {
                        dailyData[dayNum - 1].sales += s;
                    }
                }
            });
        }

        return dailyData;
    }, [overviewChartPeriod, overviewData, overviewMeta]);

    const overviewXAxisTicks = useMemo(() => {
        if (overviewChartPeriod === 'this_year' || (typeof overviewChartPeriod === 'string' && /^\d{4}$/.test(overviewChartPeriod.trim()))) {
            return undefined;
        }
        return getMilestoneTicks(overviewMeta.daysInMonth);
    }, [overviewChartPeriod, overviewMeta]);

    // ── Monthly Revenue vs Cost Chart Data (12 Months or 1-DaysInMonth Grouped Bars from backend API) ──
    const monthlyRevVsCostData = useMemo(() => {
        if (!revenueVsCost) return [];

        const backendTargetRev = parseMetric(revenueVsCost.revenue);
        const backendTargetCost = parseMetric(revenueVsCost.cost);

        const scaleBucketsField = (buckets, key, targetTotal) => {
            if (targetTotal === null || targetTotal === undefined || !Number.isFinite(Number(targetTotal))) return;
            const currentSum = buckets.reduce((acc, b) => acc + (Number(b[key]) || 0), 0);
            if (currentSum > 0 && Math.abs(currentSum - targetTotal) > 0.01) {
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

        const distributeFallbackBuckets = (buckets, fallbackIdx) => {
            scaleBucketsField(buckets, 'revenue', backendTargetRev);
            const totalRevAfterScale = buckets.reduce((acc, b) => acc + (Number(b.revenue) || 0), 0);
            if (totalRevAfterScale === 0 && backendTargetRev !== null && backendTargetRev > 0 && buckets[fallbackIdx]) {
                buckets[fallbackIdx].revenue = round2(backendTargetRev);
            }

            const currentCostSum = buckets.reduce((acc, b) => acc + (Number(b.cost) || 0), 0);
            if (backendTargetCost !== null && backendTargetCost > 0 && currentCostSum === 0) {
                const revSum = buckets.reduce((acc, b) => acc + (Number(b.revenue) || 0), 0);
                if (revSum > 0) {
                    buckets.forEach((b) => {
                        b.cost = b.revenue > 0 ? round2((b.revenue / revSum) * backendTargetCost) : 0;
                    });
                    const sumCosts = buckets.reduce((acc, b) => acc + b.cost, 0);
                    const drift = round2(backendTargetCost - sumCosts);
                    if (drift !== 0) {
                        const topBucket = buckets.reduce((prev, curr) => (curr.revenue > prev.revenue ? curr : prev), buckets[0]);
                        if (topBucket && topBucket.revenue > 0) {
                            topBucket.cost = round2(topBucket.cost + drift);
                        }
                    }
                } else if (buckets[fallbackIdx]) {
                    buckets[fallbackIdx].cost = round2(backendTargetCost);
                }
            } else {
                scaleBucketsField(buckets, 'cost', backendTargetCost);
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
                        const c = parseMetric(item.cost ?? item.cogs);
                        const r = parseMetric(item.revenue ?? item.sales);
                        const gp = parseMetric(item.gross_profit);
                        const gm = parseMetric(item.gross_margin_percentage);
                        if (c !== null) monthlyData[idx].cost = c;
                        if (r !== null) monthlyData[idx].revenue = r;
                        const bucketFinancials = computeRevenueVsCostFinancials({
                            revenue: monthlyData[idx].revenue,
                            cost: monthlyData[idx].cost,
                            grossProfit: gp,
                            grossMargin: gm,
                        });
                        monthlyData[idx].grossProfit = bucketFinancials.grossProfit ?? 0;
                        monthlyData[idx].grossMargin = bucketFinancials.grossMargin ?? 0;
                    }
                });
                return monthlyData;
            }

            const candidates = [yearlyOverviewData, overviewData, sortedOverviewData];
            let populated = false;
            for (const list of candidates) {
                if (Array.isArray(list) && list.length > 0) {
                    list.forEach((item) => {
                        if (!item) return;
                        const idx = getCalendarMonthIndex(item.month ?? item.date ?? item.name);
                        if (idx >= 0 && idx < 12) {
                            const s = parseMetric(item.sales ?? item.revenue ?? item.total ?? item.amount);
                            if (s !== null && s > 0) {
                                monthlyData[idx].revenue += s;
                                populated = true;
                            }
                        }
                    });
                    if (populated) break;
                }
            }

            const currentMonthIdx = Math.min(Math.max(0, getIstCalendarRefDate().getMonth()), 11);
            return distributeFallbackBuckets(monthlyData, currentMonthIdx);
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
                    const r = parseMetric(item.revenue ?? item.sales);
                    const c = parseMetric(item.cost ?? item.cogs);
                    const gp = parseMetric(item.gross_profit);
                    const gm = parseMetric(item.gross_margin_percentage);
                    if (r !== null) dailyData[dayNum - 1].revenue = r;
                    if (c !== null) dailyData[dayNum - 1].cost = c;
                    const bucketFinancials = computeRevenueVsCostFinancials({
                        revenue: dailyData[dayNum - 1].revenue,
                        cost: dailyData[dayNum - 1].cost,
                        grossProfit: gp,
                        grossMargin: gm,
                    });
                    dailyData[dayNum - 1].grossProfit = bucketFinancials.grossProfit ?? 0;
                    dailyData[dayNum - 1].grossMargin = bucketFinancials.grossMargin ?? 0;
                }
            });
            return dailyData;
        }

        const candidateList = Array.isArray(overviewData) && overviewData.length > 0
            ? overviewData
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
                    const s = parseMetric(item.sales ?? item.revenue ?? item.total ?? item.amount);
                    if (s !== null && s > 0) {
                        dailyData[dayNum - 1].revenue += s;
                    }
                }
            });
        }

        const istTodayDate = getIstCalendarRefDate().getDate();
        const fallbackDayIdx = revCostChartPeriod === 'this_month'
            ? Math.min(Math.max(1, istTodayDate), daysInMonth) - 1
            : daysInMonth - 1;
        return distributeFallbackBuckets(dailyData, fallbackDayIdx);
    }, [revCostChartPeriod, overviewData, sortedOverviewData, yearlyOverviewData, revenueVsCost, summary, revCostMeta, overviewChartPeriod]);

    const revCostXAxisTicks = useMemo(() => {
        if (revCostChartPeriod === 'this_year' || (typeof revCostChartPeriod === 'string' && /^\d{4}$/.test(revCostChartPeriod.trim()))) {
            return undefined;
        }
        return getMilestoneTicks(revCostMeta.daysInMonth);
    }, [revCostChartPeriod, revCostMeta]);

    const effectiveRevCostMetrics = useMemo(() => {
        if (revenueVsCost) {
            return computeRevenueVsCostFinancials({
                revenue: revenueVsCost.revenue,
                cost: revenueVsCost.cost,
                grossProfit: revenueVsCost.gross_profit,
                grossMargin: revenueVsCost.gross_margin_percentage,
                markup: revenueVsCost.markup_percentage,
            });
        }
        if (summary) {
            return computeRevenueVsCostFinancials({
                revenue: summary.total_revenue,
                cost: summary.total_cost,
                grossProfit: summary.gross_profit,
                grossMargin: summary.gross_margin_percentage,
                markup: summary.markup_percentage,
            });
        }
        return {
            revenue: null,
            cost: null,
            grossProfit: null,
            grossMargin: null,
            markup: null,
        };
    }, [revenueVsCost, summary]);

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
        const revVal = parseMetric(dataItem?.revenue);
        const costVal = parseMetric(dataItem?.cost);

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
        return summary ? parseMetric(summary.total_sales) : null;
    }, [summary]);

    const totalRevenueKpiAmount = useMemo(() => {
        return summary ? parseMetric(summary.total_revenue) : null;
    }, [summary]);

    const storeNameByIdMap = useMemo(() => {
        const map = new Map();
        (Array.isArray(stores) ? stores : []).forEach((s) => {
            if (s?.id != null && s?.name) {
                map.set(String(s.id), s.name);
            }
        });
        if (Array.isArray(summary?.stores_summary)) {
            summary.stores_summary.forEach((s) => {
                if (s?.store_id != null && s?.store_name && !map.has(String(s.store_id))) {
                    map.set(String(s.store_id), s.store_name);
                }
            });
        }
        return map;
    }, [stores, summary]);

    const extendedMetrics = useMemo(() => {
        return computeDashboardExtendedMetrics({
            summary,
            profitLoss: extendedApiData.profitLoss,
            salesReport: extendedApiData.salesReport,
            prevSalesReport: extendedApiData.prevSalesReport,
            multiStoreRev: extendedApiData.multiStoreRev,
            multiStoreProfit: extendedApiData.multiStoreProfit,
            multiStoreInv: extendedApiData.multiStoreInv,
            productsSummary: extendedApiData.productsSummary,
            inventoryDashboard: extendedApiData.inventoryDashboard,
            inventoryValuation: extendedApiData.inventoryValuation,
            nearExpiryData: extendedApiData.nearExpiryData,
            storeExpensesSummary: extendedApiData.storeExpensesSummary,
            storeSummaryApi: extendedApiData.storeSummaryApi,
            ecommerceRevComparison: extendedApiData.ecommerceRevComparison,
            paymentSummary: extendedApiData.paymentSummary,
            purchaseOrderStats: extendedApiData.purchaseOrderStats,
            purchaseOrdersList: extendedApiData.purchaseOrdersList,
            orderReturnsList: extendedApiData.orderReturnsList,
            ordersList: extendedApiData.ordersList,
            invoicesList: extendedApiData.invoicesList,
            paymentsList: extendedApiData.paymentsList,
            selectedStore,
            dateFilter,
            bounds: activeDateBounds,
            overviewData,
            yearlyOverviewData,
        });
    }, [summary, extendedApiData, selectedStore, dateFilter, activeDateBounds, overviewData, yearlyOverviewData]);

    const toggleRevCostSeries = useCallback((seriesKey) => {
        setHiddenRevCostSeries((prev) => ({
            ...prev,
            [seriesKey]: !prev[seriesKey],
        }));
    }, []);

    const effectiveReportRange = useMemo(() => {
        return getEffectiveReportDateBounds(activeDateBounds);
    }, [activeDateBounds]);

    const handleOverviewBarClick = useCallback((barEntry) => {
        const payload = barEntry?.payload || barEntry;
        let fromDate = effectiveReportRange.startDate;
        let toDate = effectiveReportRange.endDate;
        if (payload?.date) {
            fromDate = String(payload.date).slice(0, 10);
            toDate = fromDate;
        } else if (payload?.month) {
            const idx = getCalendarMonthIndex(payload.month);
            if (idx >= 0 && idx < 12) {
                const yr = Number(selectedYear) || calendarYear;
                const mm = String(idx + 1).padStart(2, '0');
                const lastDay = new Date(yr, idx + 1, 0).getDate();
                fromDate = `${yr}-${mm}-01`;
                toDate = `${yr}-${mm}-${String(lastDay).padStart(2, '0')}`;
            }
        }
        const qs = new URLSearchParams();
        if (fromDate) qs.set('date_from', fromDate);
        if (toDate) qs.set('date_to', toDate);
        navigate(`/invoices${qs.toString() ? `?${qs.toString()}` : ''}`);
    }, [effectiveReportRange, selectedYear, calendarYear, navigate]);

    const handleRevCostBarClick = useCallback(() => {
        const qs = new URLSearchParams();
        qs.set('tab', 'Sales & Revenue');
        if (dateFilter) qs.set('period', dateFilter);
        if (effectiveReportRange.startDate) qs.set('start_date', effectiveReportRange.startDate);
        if (effectiveReportRange.endDate) qs.set('end_date', effectiveReportRange.endDate);
        navigate(`/reports?${qs.toString()}`);
    }, [dateFilter, effectiveReportRange, navigate]);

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
                const itemCgst = Number(it.cgst_amount ?? 0);
                const itemSgst = Number(it.sgst_amount ?? 0);
                const itemIgst = Number(it.igst_amount ?? 0);
                const itemGst = Number(it.gst_amount ?? it.tax_amount ?? (itemCgst + itemSgst + itemIgst));
                const taxableBase = Math.max(0, round2(qty * unitPrice - itemDiscount));
                const lineTotal = Number(it.total_amount ?? (taxableBase + itemGst));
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

        const cgst = source.cgst_amount != null ? Number(source.cgst_amount) : round2(itemTotals.cgst);
        const sgst = source.sgst_amount != null ? Number(source.sgst_amount) : round2(itemTotals.sgst);
        const igst = source.igst_amount != null ? Number(source.igst_amount) : round2(itemTotals.igst);
        const explicitTax = (cgst + sgst + igst) > 0
            ? round2(cgst + sgst + igst)
            : Number(source.tax_amount ?? itemTotals.gst ?? 0);

        const subtotal = source.subtotal != null
            ? Number(source.subtotal)
            : (source.sub_total != null
                ? Number(source.sub_total)
                : (itemTotals.taxable > 0 ? round2(itemTotals.taxable) : Math.max(0, round2(backendGrandTotal - explicitTax + discount))));

        const grandTotal = hasBackendGrandTotal ? backendGrandTotal : round2(subtotal - discount + explicitTax);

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
                    tooltip={
                        `Total Sales: ${formatExactCurrency(totalSalesKpiAmount)}` +
                        (financialMetrics.salesTarget !== null && financialMetrics.salesTarget > 0
                            ? ` • Target: ${formatExactCurrency(financialMetrics.salesTarget)} (${(financialMetrics.salesAchievementPct ?? 0).toFixed(2)}%)`
                            : '') +
                        ` (${totalSalesSubtitle}) — Click to highlight Sales chart`
                    }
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
                    tooltip={
                        `Total Cost (COGS): ${formatExactCurrency(financialMetrics.cost)}` +
                        (financialMetrics.costTarget !== null && financialMetrics.costTarget > 0
                            ? ` • Target: ${formatExactCurrency(financialMetrics.costTarget)} (${(financialMetrics.costAchievementPct ?? 0).toFixed(2)}%)`
                            : '') +
                        ` (${totalRevenueSubtitle})`
                    }
                />

                {/* 4. Gross Profit */}
                <KpiCard
                    variant="profit"
                    title="Gross Profit"
                    value={formatShortIndianCurrency(financialMetrics.grossProfit)}
                    valueColor={
                        financialMetrics.grossProfit === null
                            ? undefined
                            : (financialMetrics.grossProfit >= 0 ? '#059669' : '#dc2626')
                    }
                    subtitle="Click for Details"
                    subtitleColor="#64748b"
                    icon={<BsGraphUpArrow />}
                    loading={loading}
                    onClick={() => setActiveMetricModal('profit')}
                    onMouseEnter={(e) => {
                        if (financialMetrics.grossProfit !== null) {
                            showAmountTooltip(e, formatExactCurrency(financialMetrics.grossProfit));
                        }
                    }}
                    onMouseLeave={hideAmountTooltip}
                    onFocus={(e) => {
                        if (financialMetrics.grossProfit !== null) {
                            showAmountTooltip(e, formatExactCurrency(financialMetrics.grossProfit));
                        }
                    }}
                    onBlur={hideAmountTooltip}
                    aria-label={`Gross Profit ${formatShortIndianCurrency(financialMetrics.grossProfit)} (${formatExactCurrency(financialMetrics.grossProfit)})`}
                    tooltip={`Gross Profit: ${formatExactCurrency(financialMetrics.grossProfit)} (${totalRevenueSubtitle})`}
                />

                {/* 5. Gross Margin (%) */}
                <KpiCard
                    variant="margin"
                    title="Gross Margin"
                    value={financialMetrics.grossMargin !== null ? `${financialMetrics.grossMargin.toFixed(2)}%` : '—'}
                    subtitle={financialMetrics.grossMargin !== null ? 'Click for Details' : 'Unavailable'}
                    subtitleColor={financialMetrics.grossMargin !== null ? '#64748b' : '#b45309'}
                    icon={<BsPercent />}
                    loading={loading}
                    onClick={() => setActiveMetricModal('margin')}
                    tooltip={
                        financialMetrics.grossMargin !== null
                            ? `Gross Margin: ${financialMetrics.grossMargin.toFixed(2)}%${financialMetrics.markup !== null ? ` (Markup: ${financialMetrics.markup.toFixed(2)}%)` : ''} (${totalRevenueSubtitle})`
                            : 'Gross Margin unavailable from backend API'
                    }
                />
            </KpiGrid>

            {/* ── Operational Quick Metrics Strip ── */}
            <section className="operational-strip" aria-label="Operational Metrics">
                <Link
                    to="/invoices"
                    className="op-card"
                    title={`Today's Sales: ${formatExactCurrency(summary?.today_sales)}`}
                >
                    <div className="op-icon sales"><BsCart3 /></div>
                    <div className="op-info">
                        <span className="op-label">Today's Sales</span>
                        <span className="op-val">
                            {loading ? (
                                <span className="skeleton-box" style={{ width: 68, height: 22, display: 'inline-block' }} />
                            ) : (
                                formatCompactValue(summary?.today_sales, true)
                            )}
                        </span>
                        <span className="op-sub">Today</span>
                    </div>
                </Link>

                <Link
                    to="/reports"
                    className="op-card"
                    title={`Monthly Sales: ${formatExactCurrency(summary?.monthly_sales)}`}
                >
                    <div className="op-icon monthly"><BsCashStack /></div>
                    <div className="op-info">
                        <span className="op-label">Monthly Sales</span>
                        <span className="op-val">
                            {loading ? (
                                <span className="skeleton-box" style={{ width: 68, height: 22, display: 'inline-block' }} />
                            ) : (
                                formatCompactValue(summary?.monthly_sales, true)
                            )}
                        </span>
                        <span className="op-sub">{dateFilter === 'this_year' ? (selectedYear === calendarYear ? 'Current month' : `${selectedYear} monthly`) : overviewMeta.full}</span>
                    </div>
                </Link>

                <Link
                    to="/products"
                    className="op-card"
                    title={
                        `Products Sold: ${formatExactNumber(summary?.products_sold)} units` +
                        (financialMetrics.productsTarget !== null && financialMetrics.productsTarget > 0
                            ? ` • Target: ${formatExactNumber(financialMetrics.productsTarget)} (${(financialMetrics.productsAchievementPct ?? 0).toFixed(2)}%)`
                            : '')
                    }
                >
                    <div className="op-icon products"><BsBox /></div>
                    <div className="op-info">
                        <span className="op-label">Products Sold</span>
                        <span className="op-val">
                            {loading ? (
                                <span className="skeleton-box" style={{ width: 48, height: 22, display: 'inline-block' }} />
                            ) : (
                                formatCompactValue(summary?.products_sold, false)
                            )}
                        </span>
                        <span className="op-sub">Units sold</span>
                    </div>
                </Link>

                <Link
                    to="/customers"
                    className="op-card"
                    title={`Total Customers: ${formatExactNumber(summary?.total_customers)} registered`}
                >
                    <div className="op-icon customers"><BsPeopleFill /></div>
                    <div className="op-info">
                        <span className="op-label">Total Customers</span>
                        <span className="op-val">
                            {loading ? (
                                <span className="skeleton-box" style={{ width: 48, height: 22, display: 'inline-block' }} />
                            ) : (
                                formatCompactValue(summary?.total_customers, false)
                            )}
                        </span>
                        <span className="op-sub">Registered customers</span>
                    </div>
                </Link>

                <Link
                    to="/inventory?status=low_stock"
                    className="op-card"
                    title={`Low Stock Products: ${formatExactNumber(summary?.low_stock_products)} items`}
                >
                    <div className="op-icon lowstock"><BsBoxSeam /></div>
                    <div className="op-info">
                        <span className="op-label">Low Stock Products</span>
                        <span className="op-val">
                            {loading ? (
                                <span className="skeleton-box" style={{ width: 48, height: 22, display: 'inline-block' }} />
                            ) : (
                                formatCompactValue(summary?.low_stock_products, false)
                            )}
                        </span>
                        <span className="op-sub">Manage inventory &rarr;</span>
                    </div>
                </Link>
            </section>

            {/* ── Additional KPI Metrics Strip (Net Revenue, Orders, AOV, Growth, Stock Health) ── */}
            <section className="operational-strip extended-kpi-strip" aria-label="Extended Store KPIs">
                <Link
                    to={`/reports?tab=${encodeURIComponent('Sales & Revenue')}&period=${encodeURIComponent(dateFilter)}`}
                    className="op-card"
                    title={`Net Revenue (Excl. GST): ${formatExactCurrency(extendedMetrics.netRevenue)}`}
                >
                    <div className="op-icon netrev"><BsCurrencyRupee /></div>
                    <div className="op-info">
                        <span className="op-label">Net Revenue</span>
                        <span className="op-val">
                            {loading ? (
                                <span className="skeleton-box" style={{ width: 68, height: 22, display: 'inline-block' }} />
                            ) : (
                                formatCompactValue(extendedMetrics.netRevenue, true)
                            )}
                        </span>
                        <span className="op-sub">Excl. GST</span>
                    </div>
                </Link>

                <Link
                    to="/orders"
                    className="op-card"
                    title={`Orders Count: ${formatExactNumber(extendedMetrics.ordersCount)} (${activeDateBounds.label})`}
                >
                    <div className="op-icon orders"><BsBagCheck /></div>
                    <div className="op-info">
                        <span className="op-label">Orders Count</span>
                        <span className="op-val">
                            {loading ? (
                                <span className="skeleton-box" style={{ width: 48, height: 22, display: 'inline-block' }} />
                            ) : (
                                formatCompactValue(extendedMetrics.ordersCount, false)
                            )}
                        </span>
                        <span className="op-sub">{activeDateBounds.label}</span>
                    </div>
                </Link>

                <Link
                    to="/orders"
                    className="op-card"
                    title={`Average Order Value: ${formatExactCurrency(extendedMetrics.averageOrderValue)}`}
                >
                    <div className="op-icon aov"><BsReceiptCutoff /></div>
                    <div className="op-info">
                        <span className="op-label">Avg. Order Value</span>
                        <span className="op-val">
                            {loading ? (
                                <span className="skeleton-box" style={{ width: 64, height: 22, display: 'inline-block' }} />
                            ) : (
                                formatCompactValue(extendedMetrics.averageOrderValue, true)
                            )}
                        </span>
                        <span className="op-sub">Per completed order</span>
                    </div>
                </Link>

                <Link
                    to={`/reports?tab=${encodeURIComponent('Monthly & Yearly')}&period=${encodeURIComponent(dateFilter)}`}
                    className="op-card"
                    title={
                        extendedMetrics.salesGrowthPct !== null
                            ? `Sales Growth: ${extendedMetrics.salesGrowthPct >= 0 ? '+' : ''}${extendedMetrics.salesGrowthPct.toFixed(2)}% vs prior period`
                            : 'Previous period comparison unavailable'
                    }
                >
                    <div className={`op-icon ${extendedMetrics.salesGrowthPct !== null && extendedMetrics.salesGrowthPct < 0 ? 'growth-neg' : 'growth'}`}>
                        {extendedMetrics.salesGrowthPct !== null && extendedMetrics.salesGrowthPct < 0 ? <BsArrowDownRight /> : <BsArrowUpRight />}
                    </div>
                    <div className="op-info">
                        <span className="op-label">Sales Growth</span>
                        <span
                            className="op-val"
                            style={{
                                color: extendedMetrics.salesGrowthPct === null
                                    ? undefined
                                    : (extendedMetrics.salesGrowthPct >= 0 ? '#059669' : '#dc2626'),
                            }}
                        >
                            {loading ? (
                                <span className="skeleton-box" style={{ width: 56, height: 22, display: 'inline-block' }} />
                            ) : extendedMetrics.salesGrowthPct !== null ? (
                                `${extendedMetrics.salesGrowthPct >= 0 ? '+' : ''}${extendedMetrics.salesGrowthPct.toFixed(2)}%`
                            ) : (
                                '—'
                            )}
                        </span>
                        <span className="op-sub">Vs prior period</span>
                    </div>
                </Link>

                <Link
                    to="/inventory?status=out_of_stock"
                    className="op-card"
                    title={`Out of Stock Products: ${formatExactNumber(extendedMetrics.outOfStockCount)}`}
                >
                    <div className="op-icon outofstock"><BsXCircleFill /></div>
                    <div className="op-info">
                        <span className="op-label">Out of Stock</span>
                        <span className="op-val" style={{ color: extendedMetrics.outOfStockCount > 0 ? '#dc2626' : undefined }}>
                            {loading ? (
                                <span className="skeleton-box" style={{ width: 44, height: 22, display: 'inline-block' }} />
                            ) : (
                                formatCompactValue(extendedMetrics.outOfStockCount, false)
                            )}
                        </span>
                        <span className="op-sub">Restock needed &rarr;</span>
                    </div>
                </Link>

                <Link
                    to="/inventory?view=near_expiry"
                    className="op-card"
                    title={`Near Expiry Products (30 days): ${formatExactNumber(extendedMetrics.nearExpiryCount)}`}
                >
                    <div className="op-icon expiry"><BsClockHistory /></div>
                    <div className="op-info">
                        <span className="op-label">Near Expiry</span>
                        <span className="op-val" style={{ color: extendedMetrics.nearExpiryCount > 0 ? '#d97706' : undefined }}>
                            {loading ? (
                                <span className="skeleton-box" style={{ width: 44, height: 22, display: 'inline-block' }} />
                            ) : (
                                formatCompactValue(extendedMetrics.nearExpiryCount, false)
                            )}
                        </span>
                        <span className="op-sub">Next 30 days &rarr;</span>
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
                                        onClick={handleOverviewBarClick}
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
                                        hide={hiddenRevCostSeries.revenue}
                                        radius={[4, 4, 0, 0]}
                                        maxBarSize={revCostChartLayout.maxBarSize}
                                        minPointSize={revCostChartLayout.minPointSize}
                                        onClick={handleRevCostBarClick}
                                        style={{ cursor: 'pointer' }}
                                    />
                                    <Bar
                                        yAxisId="right"
                                        dataKey="cost"
                                        fill="#ef4444"
                                        hide={hiddenRevCostSeries.cost}
                                        radius={[4, 4, 0, 0]}
                                        maxBarSize={revCostChartLayout.maxBarSize}
                                        minPointSize={revCostChartLayout.minPointSize}
                                        onClick={handleRevCostBarClick}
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
                                                <td>{d.grossMargin !== null && d.grossMargin !== undefined ? `${d.grossMargin.toFixed(2)}%` : '—'}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>

                    <div className="rev-cost-footer">
                        <div className="chart-legend">
                            <button
                                type="button"
                                className={`legend-item legend-toggle-btn ${hiddenRevCostSeries.revenue ? 'is-muted' : ''}`}
                                onClick={() => toggleRevCostSeries('revenue')}
                                aria-pressed={!hiddenRevCostSeries.revenue}
                                title={hiddenRevCostSeries.revenue ? 'Show Revenue series' : 'Hide Revenue series'}
                            >
                                <span className="legend-dot" style={{ backgroundColor: '#2563eb' }} />
                                <span>Revenue: {renderShortAmountTrigger(effectiveRevCostMetrics.revenue)}</span>
                            </button>
                            <button
                                type="button"
                                className={`legend-item legend-toggle-btn ${hiddenRevCostSeries.cost ? 'is-muted' : ''}`}
                                onClick={() => toggleRevCostSeries('cost')}
                                aria-pressed={!hiddenRevCostSeries.cost}
                                title={hiddenRevCostSeries.cost ? 'Show Cost series' : 'Hide Cost series'}
                            >
                                <span className="legend-dot" style={{ backgroundColor: '#ef4444' }} />
                                <span>Cost: {renderShortAmountTrigger(effectiveRevCostMetrics.cost)}</span>
                            </button>
                        </div>

                        <div className="rev-cost-metrics-row">
                            <div
                                className="rev-cost-metric-card rev-cost-metric"
                                title={`Gross Profit: ${formatExactCurrency(effectiveRevCostMetrics.grossProfit)}`}
                            >
                                <span className="rev-cost-metric-label">Gross Profit</span>
                                <span
                                    className={`rev-cost-metric-value ${effectiveRevCostMetrics.grossProfit === null
                                        ? ''
                                        : (effectiveRevCostMetrics.grossProfit >= 0 ? 'profit-positive' : 'profit-negative')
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
                                        : 'Gross Margin unavailable from backend API'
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
                                        : '—'}
                                </span>
                            </div>
                            <div
                                className="rev-cost-metric-card rev-cost-metric"
                                title={
                                    effectiveRevCostMetrics.markup !== null
                                        ? `Markup: ${effectiveRevCostMetrics.markup.toFixed(2)}%`
                                        : 'Markup unavailable from backend API'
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
                                        : '—'}
                                </span>
                            </div>
                        </div>

                        <p className="cost-transparency-note">
                            Cost represents Cost of Goods Sold (COGS excl. GST). Gross Profit = Net Sales Revenue (Excl. GST) &minus; COGS ({formatCurrency(effectiveRevCostMetrics.revenue)} &minus; {formatCurrency(effectiveRevCostMetrics.cost)} = {formatCurrency(effectiveRevCostMetrics.grossProfit)}). Gross Margin = (Gross Profit &divide; Net Sales Revenue Excl. GST) &times; 100 ({effectiveRevCostMetrics.grossMargin !== null ? `${effectiveRevCostMetrics.grossMargin.toFixed(2)}%` : 'N/A'}). Markup = ((Net Sales Excl. GST &minus; COGS) &divide; COGS) &times; 100 ({effectiveRevCostMetrics.markup !== null ? `${effectiveRevCostMetrics.markup.toFixed(2)}%` : 'N/A'}).
                        </p>
                    </div>
                </div>
            </section>

            {/* ── Business Overview (Sales Channels, Profitability, Inventory Overview, Payment Summary) ── */}
            <section className="dashboard-section business-overview-section" aria-label="Business Overview">
                <div className="business-overview-grid">
                    {/* 1. Sales Channels */}
                    <div className="dashboard-card bo-card">
                        <div className="dashboard-card-header bo-card-header">
                            <div className="card-title-group">
                                <div className="card-header-icon blue">
                                    <BsShopWindow />
                                </div>
                                <div>
                                    <h3 className="card-title">Sales Channels</h3>
                                </div>
                            </div>
                        </div>
                        <div className="bo-list">
                            <button
                                type="button"
                                className="bo-row-btn"
                                onClick={() => navigate('/invoices')}
                                title={`POS Sales: ${formatExactCurrency(extendedMetrics.posSales)} — Open Billing Invoices`}
                            >
                                <span className="bo-row-label">
                                    <span className="bo-dot pos" />
                                    POS Sales
                                </span>
                                <span className="bo-row-value">
                                    {loading ? <span className="skeleton-box" style={{ width: 64, height: 18, display: 'inline-block' }} /> : renderShortAmountTrigger(extendedMetrics.posSales)}
                                </span>
                            </button>
                            <button
                                type="button"
                                className="bo-row-btn"
                                onClick={() => navigate('/ecommerce/orders')}
                                title={`Online Sales: ${formatExactCurrency(extendedMetrics.onlineSales)} — Open E-Commerce Orders`}
                            >
                                <span className="bo-row-label">
                                    <span className="bo-dot online" />
                                    Online Sales
                                </span>
                                <span className="bo-row-value">
                                    {loading ? <span className="skeleton-box" style={{ width: 64, height: 18, display: 'inline-block' }} /> : renderShortAmountTrigger(extendedMetrics.onlineSales)}
                                </span>
                            </button>
                        </div>
                    </div>

                    {/* 2. Profitability */}
                    <div className="dashboard-card bo-card">
                        <div className="dashboard-card-header bo-card-header">
                            <div className="card-title-group">
                                <div className="card-header-icon emerald">
                                    <BsGraphUpArrow />
                                </div>
                                <div>
                                    <h3 className="card-title">Profitability</h3>
                                </div>
                            </div>
                        </div>
                        <div className="bo-list">
                            <button
                                type="button"
                                className="bo-row-btn"
                                onClick={() => setActiveMetricModal('profit')}
                                title={`Gross Profit: ${formatExactCurrency(extendedMetrics.grossProfit)} — Open Gross Profit Breakdown`}
                            >
                                <span className="bo-row-label">Gross Profit</span>
                                <span
                                    className={`bo-row-value ${extendedMetrics.grossProfit === null ? '' : (extendedMetrics.grossProfit >= 0 ? 'profit-positive' : 'profit-negative')}`}
                                >
                                    {loading ? <span className="skeleton-box" style={{ width: 64, height: 18, display: 'inline-block' }} /> : renderShortAmountTrigger(extendedMetrics.grossProfit)}
                                </span>
                            </button>
                            <button
                                type="button"
                                className="bo-row-btn"
                                onClick={handleRevCostBarClick}
                                title={`Operating Expenses: ${formatExactCurrency(extendedMetrics.operatingExpenses)} — View P&L in Reports`}
                            >
                                <span className="bo-row-label">Operating Expenses</span>
                                <span className="bo-row-value">
                                    {loading ? <span className="skeleton-box" style={{ width: 64, height: 18, display: 'inline-block' }} /> : renderShortAmountTrigger(extendedMetrics.operatingExpenses)}
                                </span>
                            </button>
                            <button
                                type="button"
                                className="bo-row-btn bo-row-highlight"
                                onClick={handleRevCostBarClick}
                                title={`Net Profit: ${formatExactCurrency(extendedMetrics.netProfit)} — View P&L in Reports`}
                            >
                                <span className="bo-row-label"><strong>Net Profit</strong></span>
                                <span
                                    className={`bo-row-value ${extendedMetrics.netProfit === null ? '' : (extendedMetrics.netProfit >= 0 ? 'profit-positive' : 'profit-negative')}`}
                                >
                                    {loading ? <span className="skeleton-box" style={{ width: 64, height: 18, display: 'inline-block' }} /> : renderShortAmountTrigger(extendedMetrics.netProfit)}
                                </span>
                            </button>
                        </div>
                    </div>

                    {/* 3. Inventory Overview */}
                    <div className="dashboard-card bo-card">
                        <div className="dashboard-card-header bo-card-header">
                            <div className="card-title-group">
                                <div className="card-header-icon amber">
                                    <BsBoxSeam />
                                </div>
                                <div>
                                    <h3 className="card-title">Inventory Overview</h3>
                                </div>
                            </div>
                        </div>
                        <div className="bo-list">
                            <button
                                type="button"
                                className="bo-row-btn"
                                onClick={() => navigate('/inventory')}
                                title={`Total Inventory Value: ${formatExactCurrency(extendedMetrics.totalInventoryValue)} — Open Inventory`}
                            >
                                <span className="bo-row-label">Total Inventory Value</span>
                                <span className="bo-row-value">
                                    {loading ? <span className="skeleton-box" style={{ width: 64, height: 18, display: 'inline-block' }} /> : renderShortAmountTrigger(extendedMetrics.totalInventoryValue)}
                                </span>
                            </button>
                            <button
                                type="button"
                                className="bo-row-btn"
                                onClick={() => navigate('/inventory?status=low_stock')}
                                title="View Low Stock products in Inventory"
                            >
                                <span className="bo-row-label">Low Stock Products</span>
                                <span className="bo-row-value bo-count-warn">
                                    {loading ? <span className="skeleton-box" style={{ width: 32, height: 18, display: 'inline-block' }} /> : formatExactNumber(extendedMetrics.lowStockCount)}
                                </span>
                            </button>
                            <button
                                type="button"
                                className="bo-row-btn"
                                onClick={() => navigate('/inventory?status=out_of_stock')}
                                title="View Out of Stock products in Inventory"
                            >
                                <span className="bo-row-label">Out of Stock Products</span>
                                <span className="bo-row-value bo-count-danger">
                                    {loading ? <span className="skeleton-box" style={{ width: 32, height: 18, display: 'inline-block' }} /> : formatExactNumber(extendedMetrics.outOfStockCount)}
                                </span>
                            </button>
                            <button
                                type="button"
                                className="bo-row-btn"
                                onClick={() => navigate('/inventory?view=near_expiry')}
                                title="View Near Expiry products in Inventory"
                            >
                                <span className="bo-row-label">Near Expiry Products</span>
                                <span className="bo-row-value bo-count-amber">
                                    {loading ? <span className="skeleton-box" style={{ width: 32, height: 18, display: 'inline-block' }} /> : formatExactNumber(extendedMetrics.nearExpiryCount)}
                                </span>
                            </button>
                        </div>
                    </div>

                    {/* 4. Payment Summary */}
                    <div className="dashboard-card bo-card">
                        <div className="dashboard-card-header bo-card-header">
                            <div className="card-title-group">
                                <div className="card-header-icon indigo">
                                    <BsCreditCard2Front />
                                </div>
                                <div>
                                    <h3 className="card-title">Payment Summary</h3>
                                </div>
                            </div>
                        </div>
                        <div className="bo-list">
                            <button
                                type="button"
                                className="bo-row-btn"
                                onClick={() => navigate('/billing/payments?status=completed')}
                                title={`Collected Amount: ${formatExactCurrency(extendedMetrics.collectedAmount)} — View Payments`}
                            >
                                <span className="bo-row-label"><strong>Collected Amount</strong></span>
                                <span className="bo-row-value profit-positive">
                                    {loading ? <span className="skeleton-box" style={{ width: 64, height: 18, display: 'inline-block' }} /> : renderShortAmountTrigger(extendedMetrics.collectedAmount)}
                                </span>
                            </button>
                            <button
                                type="button"
                                className="bo-row-btn"
                                onClick={() => navigate('/invoices?payment_status=unpaid')}
                                title={`Pending Amount: ${formatExactCurrency(extendedMetrics.pendingAmount)} — View Unpaid Invoices`}
                            >
                                <span className="bo-row-label">Pending Amount</span>
                                <span className={`bo-row-value ${extendedMetrics.pendingAmount > 0 ? 'bo-count-danger' : ''}`}>
                                    {loading ? <span className="skeleton-box" style={{ width: 64, height: 18, display: 'inline-block' }} /> : renderShortAmountTrigger(extendedMetrics.pendingAmount)}
                                </span>
                            </button>
                            <div className="bo-payment-methods-grid">
                                <button
                                    type="button"
                                    className="bo-method-chip"
                                    onClick={() => navigate('/billing/payments?method=cash')}
                                    title={`Cash: ${formatExactCurrency(extendedMetrics.paymentMethods?.cash)}`}
                                >
                                    <span className="bo-method-name"><BsCashCoin size={12} /> Cash</span>
                                    <span className="bo-method-val">{loading ? '…' : formatShortIndianCurrency(extendedMetrics.paymentMethods?.cash)}</span>
                                </button>
                                <button
                                    type="button"
                                    className="bo-method-chip"
                                    onClick={() => navigate('/billing/payments?method=upi')}
                                    title={`UPI: ${formatExactCurrency(extendedMetrics.paymentMethods?.upi)}`}
                                >
                                    <span className="bo-method-name"><BsQrCode size={12} /> UPI</span>
                                    <span className="bo-method-val">{loading ? '…' : formatShortIndianCurrency(extendedMetrics.paymentMethods?.upi)}</span>
                                </button>
                                <button
                                    type="button"
                                    className="bo-method-chip"
                                    onClick={() => navigate('/billing/payments?method=card')}
                                    title={`Card: ${formatExactCurrency(extendedMetrics.paymentMethods?.card)}`}
                                >
                                    <span className="bo-method-name"><BsCreditCard2Front size={12} /> Card</span>
                                    <span className="bo-method-val">{loading ? '…' : formatShortIndianCurrency(extendedMetrics.paymentMethods?.card)}</span>
                                </button>
                                <button
                                    type="button"
                                    className="bo-method-chip"
                                    onClick={() => navigate('/billing/payments?method=other')}
                                    title={`Other: ${formatExactCurrency(extendedMetrics.paymentMethods?.other)}`}
                                >
                                    <span className="bo-method-name"><BsCashStack size={12} /> Other</span>
                                    <span className="bo-method-val">{loading ? '…' : formatShortIndianCurrency(extendedMetrics.paymentMethods?.other)}</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* ── Pending Alerts Strip ── */}
            <section className="dashboard-section pending-alerts-section" aria-label="Pending Alerts">
                <div className="pending-alerts-grid">
                    <Link
                        to="/invoices?payment_status=unpaid"
                        className="pending-alert-card alert-unpaid"
                        title={`Unpaid Orders: ${formatExactNumber(extendedMetrics.unpaidOrdersCount)} (${formatExactCurrency(extendedMetrics.pendingAmount)})`}
                    >
                        <div className="pending-alert-icon unpaid"><BsExclamationTriangleFill /></div>
                        <div className="pending-alert-body">
                            <span className="pending-alert-label">Unpaid Orders</span>
                            <span className="pending-alert-meta">
                                {loading ? 'Loading…' : `${formatExactNumber(extendedMetrics.unpaidOrdersCount)} orders • ${formatShortIndianCurrency(extendedMetrics.pendingAmount)} due`}
                            </span>
                        </div>
                        <span className="pending-alert-action">View <BsArrowRight size={12} /></span>
                    </Link>

                    <Link
                        to="/billing/returns?status=requested"
                        className="pending-alert-card alert-returns"
                        title={`Pending Returns: ${formatExactNumber(extendedMetrics.pendingReturnsCount)}`}
                    >
                        <div className="pending-alert-icon returns"><BsHourglassSplit /></div>
                        <div className="pending-alert-body">
                            <span className="pending-alert-label">Pending Returns</span>
                            <span className="pending-alert-meta">
                                {loading ? 'Loading…' : `${formatExactNumber(extendedMetrics.pendingReturnsCount)} awaiting review`}
                            </span>
                        </div>
                        <span className="pending-alert-action">View <BsArrowRight size={12} /></span>
                    </Link>

                    <Link
                        to="/purchases?status=Pending"
                        className="pending-alert-card alert-po"
                        title={`Pending Purchase Orders: ${formatExactNumber(extendedMetrics.pendingPurchaseOrdersCount)}`}
                    >
                        <div className="pending-alert-icon po"><BsTruck /></div>
                        <div className="pending-alert-body">
                            <span className="pending-alert-label">Pending Purchase Orders</span>
                            <span className="pending-alert-meta">
                                {loading ? 'Loading…' : `${formatExactNumber(extendedMetrics.pendingPurchaseOrdersCount)} open / pending receipt`}
                            </span>
                        </div>
                        <span className="pending-alert-action">View <BsArrowRight size={12} /></span>
                    </Link>
                </div>
            </section>

            {/* ── Recent Transactions (Full-Width Section) ── */}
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
                                        <th style={{ textAlign: 'left', width: '12%' }}>Invoice Number</th>
                                        <th style={{ textAlign: 'left', width: '9%' }}>Date</th>
                                        <th style={{ textAlign: 'left', width: '8%' }}>Time</th>
                                        <th style={{ textAlign: 'left', width: '12%' }}>Store</th>
                                        <th style={{ textAlign: 'left', width: '13%' }}>Customer</th>
                                        <th style={{ textAlign: 'center', width: '13%' }}>
                                            <div className="two-line-th">
                                                <span className="th-main-line">Total Amount</span>
                                                <span className="th-sub-line">(Tax Incl.)</span>
                                            </div>
                                        </th>
                                        <th style={{ textAlign: 'center', width: '10%' }}>Payment Mode</th>
                                        <th style={{ textAlign: 'center', width: '8%' }}>Order Status</th>
                                        <th style={{ textAlign: 'center', width: '9%' }}>Payment Status</th>
                                        <th style={{ textAlign: 'center', width: '6%' }}>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {paginatedTransactions.map((ord, idx) => {
                                        const orderId = ord.sale_id || ord.order_id || ord.id || idx;
                                        const invoiceNo = ord.invoice_number || ord.order_number || `ORD-${orderId}`;
                                        const txStoreName =
                                            ord.store_name ||
                                            ord.store?.name ||
                                            (ord.store_id != null ? storeNameByIdMap.get(String(ord.store_id)) : null) ||
                                            (selectedStore ? selectedStoreLabel : '—');
                                        const customerName = ord.customer_name || ord.customer?.name || (ord.customer_id ? `Customer #${ord.customer_id}` : 'Walk-in Customer');
                                        const amount = parseMetric(ord.total_amount ?? ord.amount);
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
                                                <td style={{ verticalAlign: 'middle', fontWeight: 500, color: '#334155' }}>
                                                    {txStoreName}
                                                </td>
                                                <td style={{ verticalAlign: 'middle', fontWeight: 500, color: '#1e293b' }}>
                                                    {customerName}
                                                </td>
                                                <td style={{ verticalAlign: 'middle', textAlign: 'center', fontWeight: 700, color: '#0f172a' }}>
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

                    {/* Standardized Pagination */}
                    {txTotal > 0 && !txError && (
                        <Pagination
                            page={safeTxPage}
                            totalPages={totalTxPages}
                            totalItems={txTotal}
                            pageSize={txPageSize}
                            onPageChange={setTxPage}
                            onPageSizeChange={(sz) => {
                                setTxPageSize(sz);
                                setTxPage(1);
                            }}
                            pageSizeOptions={[10, 20, 50, 100]}
                            disabled={txLoading}
                            itemLabel="records"
                        />
                    )}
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
                                        <th style={{ textAlign: 'left', width: '25%' }}>Product</th>
                                        <th style={{ textAlign: 'center', width: '25%' }}>Quantity Sold</th>
                                        <th style={{ textAlign: 'center', width: '25%' }}>Selling Price</th>
                                        <th style={{ textAlign: 'right', width: '25%' }}>Revenue</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {topProducts.slice(0, 5).map((p, idx) => {
                                        const qtySold = parseMetric(p.quantity_sold);
                                        const totalRev = parseMetric(p.revenue);
                                        const displaySellingPrice = resolveTopProductSellingPrice(p);
                                        return (
                                            <tr
                                                key={idx}
                                                onClick={() => navigate('/products')}
                                                style={{ cursor: 'pointer' }}
                                                title="Click to view in Products module"
                                            >
                                                <td style={{ textAlign: 'left', width: '25%' }}>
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
                                                <td style={{ textAlign: 'center', width: '25%', fontWeight: 600, color: '#334155', whiteSpace: 'nowrap' }}>
                                                    {formatExactNumber(qtySold)}
                                                </td>
                                                <td style={{ textAlign: 'center', width: '25%', fontWeight: 600, color: '#334155', whiteSpace: 'nowrap' }}>
                                                    {formatExactCurrency(displaySellingPrice)}
                                                </td>
                                                <td style={{ textAlign: 'right', width: '25%', fontWeight: 600, color: '#334155', whiteSpace: 'nowrap' }}>
                                                    {renderShortAmountTrigger(totalRev)}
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
                                        Tax Invoice Receipt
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
                                                <span className="receipt-gstin-missing">GSTIN: Not Provided</span>
                                            )}
                                        </div>
                                        <div className="receipt-dashed-line" />
                                        <div className="receipt-badge-title">
                                            TAX INVOICE / CASH RECEIPT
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
                                                    {formatTxDate(
                                                        receiptInvoiceData?.sale_date ||
                                                        receiptInvoiceData?.created_at ||
                                                        receiptInvoiceData?.invoice_date ||
                                                        selectedReceiptTx?.sale_date ||
                                                        selectedReceiptTx?.created_at ||
                                                        selectedReceiptTx?.order_date ||
                                                        selectedReceiptTx?.date
                                                    )}
                                                </span>
                                            </div>
                                            <div className="receipt-meta-row">
                                                <span className="receipt-label">Time:</span>
                                                <span className="receipt-val">
                                                    {formatTxTime(
                                                        receiptInvoiceData?.sale_date ||
                                                        receiptInvoiceData?.created_at ||
                                                        receiptInvoiceData?.invoice_date ||
                                                        selectedReceiptTx?.sale_date ||
                                                        selectedReceiptTx?.created_at ||
                                                        selectedReceiptTx?.order_date ||
                                                        selectedReceiptTx?.date
                                                    )}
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
                                            <div className="receipt-meta-row">
                                                <span className="receipt-label">Customer GSTIN:</span>
                                                <span className="receipt-val font-mono">
                                                    {receiptMetaDetails.customerGstin || 'Not Provided'}
                                                </span>
                                            </div>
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
                                                    <th style={{ textAlign: 'right' }}>Unit Price (Excl. GST)</th>
                                                    <th style={{ textAlign: 'center' }}>GST Rate</th>
                                                    <th style={{ textAlign: 'right' }}>Taxable Amount</th>
                                                    <th style={{ textAlign: 'right' }}>Total Amount (Incl. GST)</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {receiptLineItems.map((item, idx) => {
                                                    const qty = Number(item.quantity ?? item.qty ?? 1);
                                                    const unitPrice = Number(item.unit_price ?? item.price ?? 0);
                                                    const itemDisc = Number(item.discount_amount ?? item.discount ?? 0);
                                                    const taxableAmt = Math.max(0, round2(qty * unitPrice - itemDisc));
                                                    const itemGstRate = Number(item.gst_rate ?? item.tax_rate ?? 0);
                                                    const itemGstAmt = Number(
                                                        item.gst_amount ??
                                                        item.tax_amount ??
                                                        ((Number(item.cgst_amount ?? 0) + Number(item.sgst_amount ?? 0) + Number(item.igst_amount ?? 0)) ||
                                                            round2((taxableAmt * itemGstRate) / 100))
                                                    );
                                                    const total = Number(item.total_amount ?? item.total ?? round2(taxableAmt + itemGstAmt));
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
                                                            <td className="receipt-num-cell" style={{ textAlign: 'center' }}>{itemGstRate}%</td>
                                                            <td className="receipt-num-cell" style={{ textAlign: 'right' }}>{formatExactCurrency(taxableAmt)}</td>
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
                                    onClick={handlePrintReceipt}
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
                                            <span className={financialMetrics.grossProfit === null ? '' : (financialMetrics.grossProfit >= 0 ? 'profit-positive' : 'profit-negative')}>
                                                {formatExactCurrency(financialMetrics.grossProfit)}
                                            </span>
                                        )}
                                        {activeMetricModal === 'margin' && (
                                            <div className="financial-modal-dual-rates">
                                                <div>
                                                    <span className="rate-num">
                                                        {financialMetrics.grossMargin !== null ? `${financialMetrics.grossMargin.toFixed(2)}%` : '—'}
                                                    </span>
                                                    <span className="rate-sub">Gross Margin</span>
                                                </div>
                                                <div className="rate-divider" />
                                                <div>
                                                    <span className="rate-num">
                                                        {financialMetrics.markup !== null ? `${financialMetrics.markup.toFixed(2)}%` : '—'}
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
                                                <span>Total Revenue:</span>
                                                <strong>{formatExactCurrency(financialMetrics.revenue)}</strong>
                                            </div>
                                            <div className="financial-modal-calc-row">
                                                <span>Total Cost (COGS):</span>
                                                <strong style={{ color: '#dc2626' }}>{formatExactCurrency(financialMetrics.cost)}</strong>
                                            </div>
                                            {financialMetrics.costTarget !== null && (
                                                <div className="financial-modal-calc-row">
                                                    <span>Cost Target / Achievement:</span>
                                                    <strong>
                                                        {formatExactCurrency(financialMetrics.costTarget)} ({financialMetrics.costAchievementPct !== null ? `${financialMetrics.costAchievementPct.toFixed(2)}%` : '—'})
                                                    </strong>
                                                </div>
                                            )}
                                        </>
                                    )}

                                    {activeMetricModal === 'profit' && (
                                        <>
                                            <div className="financial-modal-formula-tag">
                                                <code>Gross Profit (from Backend Dashboard API)</code>
                                            </div>
                                            <div className="financial-modal-calc-row">
                                                <span>Total Revenue:</span>
                                                <strong>{formatExactCurrency(financialMetrics.revenue)}</strong>
                                            </div>
                                            <div className="financial-modal-calc-row">
                                                <span>Total Cost (COGS):</span>
                                                <strong style={{ color: '#dc2626' }}>- {formatExactCurrency(financialMetrics.cost)}</strong>
                                            </div>
                                            <div className="financial-modal-calc-row total-highlight">
                                                <span>Gross Profit:</span>
                                                <strong className={financialMetrics.grossProfit === null ? '' : (financialMetrics.grossProfit >= 0 ? 'profit-positive' : 'profit-negative')}>
                                                    {formatExactCurrency(financialMetrics.grossProfit)}
                                                </strong>
                                            </div>
                                        </>
                                    )}

                                    {activeMetricModal === 'margin' && (
                                        <>
                                            <div className="financial-modal-formula-tag">
                                                <code>Gross Margin (%) &amp; Markup (%) from Backend Dashboard API</code>
                                            </div>
                                            <div className="financial-modal-calc-row">
                                                <span>Total Sales:</span>
                                                <strong>{formatExactCurrency(financialMetrics.totalSales)}</strong>
                                            </div>
                                            <div className="financial-modal-calc-row">
                                                <span>Total Revenue:</span>
                                                <strong>{formatExactCurrency(financialMetrics.revenue)}</strong>
                                            </div>
                                            <div className="financial-modal-calc-row">
                                                <span>Total Cost (COGS):</span>
                                                <strong style={{ color: '#dc2626' }}>- {formatExactCurrency(financialMetrics.cost)}</strong>
                                            </div>
                                            <div className="financial-modal-calc-row">
                                                <span>Gross Profit:</span>
                                                <strong className={financialMetrics.grossProfit === null ? '' : (financialMetrics.grossProfit >= 0 ? 'profit-positive' : 'profit-negative')}>
                                                    {formatExactCurrency(financialMetrics.grossProfit)}
                                                </strong>
                                            </div>
                                            <div className="financial-modal-calc-row total-highlight">
                                                <span>Gross Margin:</span>
                                                <strong className={financialMetrics.grossMargin === null ? '' : (financialMetrics.grossMargin >= 0 ? 'profit-positive' : 'profit-negative')}>
                                                    {financialMetrics.grossMargin !== null ? `${financialMetrics.grossMargin.toFixed(2)}%` : '—'}
                                                </strong>
                                            </div>
                                            <div className="financial-modal-calc-row">
                                                <span>Markup (%):</span>
                                                <strong className={financialMetrics.markup === null ? '' : (financialMetrics.markup >= 0 ? 'profit-positive' : 'profit-negative')}>
                                                    {financialMetrics.markup !== null ? `${financialMetrics.markup.toFixed(2)}%` : '—'}
                                                </strong>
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
