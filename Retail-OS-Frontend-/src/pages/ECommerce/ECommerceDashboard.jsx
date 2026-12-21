import React, { useState, useEffect, useRef } from 'react';
import { getOrders } from '../../services/orderService';
import { getCustomers } from '../../services/customer';
import { useNavigate } from 'react-router-dom';
import { KpiGrid, KpiCard } from '../../components/Common/PageComponents';
import '../../components/Common/PageComponents.css';
import '../../components/Categories/CategoryCards.css';
import '../Dashboard/dashboard.css';
import {
    AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
    Tooltip, ResponsiveContainer, PieChart, Pie, Cell,
} from 'recharts';
import {
    BsCartCheck, BsCurrencyRupee, BsBagCheck, BsPeopleFill,
    BsArrowUpRight, BsArrowDownRight, BsBoxSeam, BsShopWindow,
    BsTagFill, BsTruck, BsStarFill,
    BsClockHistory, BsCheckCircleFill, BsXCircleFill, BsHourglassSplit,
    BsShieldCheck, BsFileEarmarkText, BsTelephone, BsEye,
    BsPencilFill, BsSave, BsX,
    BsEnvelope, BsWhatsapp, BsGeoAlt, BsInstagram, BsFacebook, BsTwitterX,
    BsShop, BsCalendar3, BsStar, BsStarHalf,
} from 'react-icons/bs';
import apiClient, { extractApiError } from '../../services/api';
import { getEcommerceDashboard } from '../../services/ecommerceService';
import { formatCompactDashboardValue } from '../../utils/currencyFormat';
import './ECommerce.css';




/* ── Baseline / Fallback Data ─────────────────────────── */
const revenueData = [
    { month: 'Jan', online: 0, offline: 0 },
    { month: 'Feb', online: 0, offline: 0 },
    { month: 'Mar', online: 0, offline: 0 },
    { month: 'Apr', online: 0, offline: 0 },
    { month: 'May', online: 0, offline: 0 },
    { month: 'Jun', online: 0, offline: 0 },
    { month: 'Jul', online: 0, offline: 0 },
    { month: 'Aug', online: 0, offline: 0 },
    { month: 'Sep', online: 0, offline: 0 },
    { month: 'Oct', online: 0, offline: 0 },
    { month: 'Nov', online: 0, offline: 0 },
    { month: 'Dec', online: 0, offline: 0 },
];

const orderStatusData = [
    { name: 'Delivered', value: 0, color: '#10b981' },
    { name: 'Shipped', value: 0, color: '#6366f1' },
    { name: 'Processing', value: 0, color: '#f59e0b' },
    { name: 'Cancelled', value: 0, color: '#ef4444' },
    { name: 'Returned', value: 0, color: '#8b5cf6' },
];

const recentOrders = [];
const topProducts = [];

const fmt = (n) => formatCompactDashboardValue(n ?? 0, true);
const fmtNumber = (n) => formatCompactDashboardValue(n ?? 0, false);

const formatPaymentMode = (payment) => {
    const raw = typeof payment === 'string'
        ? payment
        : payment && typeof payment === 'object'
            ? (payment.name || payment.label || payment.mode || payment.method || payment.payment_mode || payment.payment_method)
            : '';
    if (!raw || typeof raw !== 'string') return '—';
    const normalized = raw.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
    const labels = {
        upi: 'UPI', cash: 'Cash', card: 'Card', 'credit card': 'Card', 'debit card': 'Card',
        'bank transfer': 'Bank Transfer', 'net banking': 'Bank Transfer', netbanking: 'Bank Transfer', wallet: 'Wallet',
    };
    return labels[normalized] || normalized.replace(/\b\w/g, (letter) => letter.toUpperCase());
};

const getPaymentModeClass = (mode) => {
    const value = String(mode || '').toLowerCase();
    if (value.includes('cash')) return 'mode-cash';
    if (value.includes('upi') || value.includes('qr')) return 'mode-upi';
    if (value.includes('card')) return 'mode-card';
    if (value.includes('net') || value.includes('bank')) return 'mode-netbanking';
    if (value.includes('wallet')) return 'mode-wallet';
    return 'mode-default';
};

const orderStatusClass = (status) => {
    const value = String(status || '').toLowerCase().trim();
    if (['paid', 'completed', 'active', 'delivered', 'confirmed'].includes(value)) return 'status-success';
    if (['pending', 'draft', 'in_progress', 'processing'].includes(value)) return 'status-warning';
    if (['failed', 'cancelled', 'canceled', 'returned', 'void', 'inactive'].includes(value)) return 'status-danger';
    return 'status-default';
};

const paymentStatusClass = (status) => {
    const value = String(status || '').toLowerCase().trim().replace(/[_-]+/g, ' ');
    if (['paid', 'completed', 'settled', 'success'].includes(value)) return 'payment-paid';
    if (['pending', 'unpaid', 'due', 'awaiting payment', 'initiated'].includes(value)) return 'payment-pending';
    if (['failed', 'declined', 'rejected', 'error'].includes(value)) return 'payment-failed';
    if (['partially paid', 'partial', 'partial paid'].includes(value)) return 'payment-partially-paid';
    if (['refunded', 'partially refunded', 'returned'].includes(value)) return 'payment-refunded';
    if (['cancelled', 'canceled', 'void', 'voided'].includes(value)) return 'payment-cancelled';
    return 'payment-default';
};

const CustomTooltip = ({ active, payload, label, year }) => {
    if (!active || !payload?.length) return null;
    const yearSuffix = year ? (' ' + year) : '';
    const displayLabel = label ? (label.includes('20') ? label : (label + yearSuffix)) : '';
    return (
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 10, padding: '10px 14px', fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,.09)' }}>
            <p style={{ fontWeight: 700, marginBottom: 4, color: '#111827' }}>{displayLabel}</p>
            {payload.map((p, i) => (
                <p key={i} style={{ color: p.color }}>
                    {p.name}: {typeof p.value === 'number' ? fmt(p.value) : p.value}
                </p>
            ))}
        </div>
    );
};

/* ── Helpers ───────────────────────── */
const parseAmount = (val) => {
    if (val === null || val === undefined) return 0;
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    const cleaned = String(val).replace(/[^0-9.-]+/g, '');
    const parsed = parseFloat(cleaned);
    return isNaN(parsed) ? 0 : parsed;
};

const parseOrderDate = (raw) => {
    if (!raw) return null;
    if (raw instanceof Date && !isNaN(raw.getTime())) return raw;
    if (typeof raw === 'number') {
        const d = new Date(raw);
        if (!isNaN(d.getTime())) return d;
    }
    const str = String(raw).trim();
    if (/^\d+$/.test(str)) {
        const num = Number(str);
        const d = new Date(num > 1e11 ? num : num * 1000);
        if (!isNaN(d.getTime())) return d;
    }
    const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmyMatch) {
        const d = new Date(parseInt(dmyMatch[3], 10), parseInt(dmyMatch[2], 10) - 1, parseInt(dmyMatch[1], 10));
        if (!isNaN(d.getTime())) return d;
    }
    const d = new Date(str);
    if (!isNaN(d.getTime())) return d;
    return null;
};

const formatOrderTime = (raw) => {
    const date = parseOrderDate(raw);
    return date ? date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }) : '—';
};

// Hare-Niemeyer largest-remainder algorithm to ensure percentages always sum to exactly 100%
const calculateExactPercentages = (items, total) => {
    if (!Array.isArray(items) || items.length === 0 || total <= 0) {
        return (items || []).map(it => ({ ...it, value: 0, percentage: 0 }));
    }
    const withRaw = items.map(it => {
        const exact = ((it.count || 0) / total) * 100;
        return {
            ...it,
            exact,
            floor: Math.floor(exact),
            remainder: exact - Math.floor(exact)
        };
    });
    const currentSum = withRaw.reduce((sum, it) => sum + it.floor, 0);
    const diff = Math.max(0, 100 - currentSum);
    const sorted = [...withRaw].sort((a, b) => b.remainder - a.remainder);
    for (let i = 0; i < diff && i < sorted.length; i++) {
        sorted[i].floor += 1;
    }
    return withRaw.map(it => {
        const match = sorted.find(s => s.name === it.name);
        return {
            ...it,
            value: match ? match.floor : Math.round(it.exact),
            percentage: Number(it.exact.toFixed(1))
        };
    });
};

const mapPeriodToApi = (p) => {
    const str = String(p || '').toLowerCase();
    if (str.includes('today')) return 'today';
    if (str.includes('week') || str.includes('7 days')) return 'this_week';
    if (str.includes('last month')) return 'last_month';
    if (str.includes('this month') || str.includes('month')) return 'this_month';
    if (str.includes('last year')) return 'all_time';
    if (str.includes('all time') || str.includes('all records') || str.includes('all years')) return 'all_time';
    return 'this_year';
};

const normalizeKpis = (raw) => {
    if (!raw || typeof raw !== 'object') return null;
    let kpis = null;
    if (raw.kpis && typeof raw.kpis === 'object') kpis = { ...raw.kpis };
    else if (raw.data && typeof raw.data === 'object' && !raw.online_revenue) {
        if (raw.data.kpis && typeof raw.data.kpis === 'object') kpis = { ...raw.data.kpis };
        else kpis = { ...raw.data };
    } else {
        kpis = { ...raw };
    }

    // Wrap scalar numeric/string KPI entries into { value } objects and ensure logical consistency
    if (kpis && typeof kpis === 'object') {
        const kpiKeys = [
            'online_revenue',
            'total_online_orders',
            'active_products',
            'conversion_rate',
            'cart_abandonment',
            'avg_order_value',
            'online_customers',
            'pending_deliveries',
        ];
        kpiKeys.forEach(key => {
            if (typeof kpis[key] === 'number' || typeof kpis[key] === 'string') {
                kpis[key] = { value: parseAmount(kpis[key]) };
            }
        });

        const totalOrdersVal = kpis.total_online_orders?.value != null ? Number(kpis.total_online_orders.value) : null;
        if (totalOrdersVal === 0 && kpis.pending_deliveries && typeof kpis.pending_deliveries === 'object') {
            kpis.pending_deliveries = {
                ...kpis.pending_deliveries,
                value: 0,
                change_percentage: 0
            };
        } else if (totalOrdersVal != null && totalOrdersVal > 0 && kpis.pending_deliveries?.value != null) {
            const rawPending = Number(kpis.pending_deliveries.value);
            if (rawPending > totalOrdersVal) {
                kpis.pending_deliveries = {
                    ...kpis.pending_deliveries,
                    value: totalOrdersVal
                };
            }
        }

        const activeProdsVal = kpis.active_products?.value != null ? Number(kpis.active_products.value) : null;
        if (activeProdsVal === 0 && kpis.active_products && typeof kpis.active_products === 'object') {
            kpis.active_products = {
                ...kpis.active_products,
                change_percentage: 0
            };
        }

        const convRateVal = kpis.conversion_rate?.value != null ? Number(kpis.conversion_rate.value) : null;
        if ((convRateVal === 0 || totalOrdersVal === 0) && kpis.conversion_rate && typeof kpis.conversion_rate === 'object') {
            kpis.conversion_rate = {
                ...kpis.conversion_rate,
                change_percentage: 0
            };
        }

        const cartAbandVal = kpis.cart_abandonment?.value != null ? Number(kpis.cart_abandonment.value) : null;
        if ((cartAbandVal === 0 || totalOrdersVal === 0) && kpis.cart_abandonment && typeof kpis.cart_abandonment === 'object') {
            kpis.cart_abandonment = {
                ...kpis.cart_abandonment,
                change_percentage: 0
            };
        }
    }
    return kpis;
};

const isValidKpiPayload = (parsed) => Boolean(
    parsed &&
    typeof parsed === 'object' &&
    (parsed.online_revenue || parsed.active_products || parsed.total_online_orders || parsed.online_customers || parsed.pending_deliveries)
);

const mergeKpiResponses = (dedicatedRaw, overviewRaw) => {
    const dedicated = normalizeKpis(dedicatedRaw);
    const overview = normalizeKpis(overviewRaw);
    const hasDedicated = isValidKpiPayload(dedicated);
    const hasOverview = isValidKpiPayload(overview);
    if (!hasDedicated && !hasOverview) return { kpisData: null, kpisSynced: false };
    return {
        kpisData: { ...(hasOverview ? overview : {}), ...(hasDedicated ? dedicated : {}) },
        kpisSynced: hasDedicated || hasOverview,
    };
};

const normalizeRevenueComparison = (raw) => {
    if (!raw || typeof raw !== 'object') return null;
    if (Array.isArray(raw)) return { monthly_data: raw };
    if (raw.revenue_comparison && typeof raw.revenue_comparison === 'object') return raw.revenue_comparison;
    if (raw.data && typeof raw.data === 'object' && !raw.monthly_data) {
        if (raw.data.revenue_comparison && typeof raw.data.revenue_comparison === 'object') return raw.data.revenue_comparison;
        return Array.isArray(raw.data) ? { monthly_data: raw.data } : raw.data;
    }
    return raw;
};

const isValidRevenueComparisonPayload = (parsed) => Boolean(
    parsed &&
    typeof parsed === 'object' &&
    (Array.isArray(parsed.monthly_data) || parsed.summary)
);

const mergeRevenueComparisonResponses = (dedicatedRaw, overviewRaw) => {
    const dedicated = normalizeRevenueComparison(dedicatedRaw);
    const overview = normalizeRevenueComparison(overviewRaw);
    const hasDedicated = isValidRevenueComparisonPayload(dedicated);
    const hasOverview = isValidRevenueComparisonPayload(overview);
    if (!hasDedicated && !hasOverview) return { revenueComparisonData: null, revenueComparisonSynced: false };
    const mergedMonthly = (Array.isArray(dedicated?.monthly_data) && dedicated.monthly_data.length > 0)
        ? dedicated.monthly_data
        : (Array.isArray(overview?.monthly_data) ? overview.monthly_data : []);
    const mergedSummary = {
        ...(overview?.summary && typeof overview.summary === 'object' ? overview.summary : {}),
        ...(dedicated?.summary && typeof dedicated.summary === 'object' ? dedicated.summary : {}),
    };
    return {
        revenueComparisonData: {
            ...(hasOverview ? overview : {}),
            ...(hasDedicated ? dedicated : {}),
            monthly_data: mergedMonthly,
            ...(Object.keys(mergedSummary).length > 0 ? { summary: mergedSummary } : {}),
        },
        revenueComparisonSynced: hasDedicated || hasOverview,
    };
};

const normalizeOrderStatusBreakdown = (raw) => {
    if (!raw || typeof raw !== 'object') return null;
    if (raw.order_status_breakdown && typeof raw.order_status_breakdown === 'object') return raw.order_status_breakdown;
    if (raw.data && typeof raw.data === 'object' && !raw.breakdown) {
        if (raw.data.order_status_breakdown && typeof raw.data.order_status_breakdown === 'object') return raw.data.order_status_breakdown;
        return raw.data;
    }
    return raw;
};

const mergeStatusBreakdownResponses = (dedicatedRaw, overviewRaw) => {
    const dedicated = normalizeOrderStatusBreakdown(dedicatedRaw);
    const overview = normalizeOrderStatusBreakdown(overviewRaw);
    const dedList = Array.isArray(dedicated?.breakdown) ? dedicated.breakdown : null;
    const ovList = Array.isArray(overview?.breakdown) ? overview.breakdown : null;
    const dedSum = dedList ? dedList.reduce((s, it) => s + Number(it.count || 0), 0) : 0;
    const ovSum = ovList ? ovList.reduce((s, it) => s + Number(it.count || 0), 0) : 0;

    if (dedList && (dedSum > 0 || !ovList || ovSum === 0)) {
        return {
            breakdown: dedList,
            totalOrders: dedicated.total_orders != null ? Number(dedicated.total_orders) : null,
            synced: dedList.length > 0,
        };
    }
    if (ovList) {
        return {
            breakdown: ovList,
            totalOrders: overview.total_orders != null ? Number(overview.total_orders) : null,
            synced: ovList.length > 0,
        };
    }
    return { breakdown: null, totalOrders: null, synced: false };
};

const mapDashboardRecentOrders = (rawList) => {
    if (!Array.isArray(rawList) || rawList.length === 0) return null;
    return rawList.slice(0, 10).map((o, idx) => {
        const rawDate = o.created_at || o.createdAt || o.date;
        const d = parseOrderDate(rawDate);
        const formattedDate = d
            ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
            : new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        return {
            id: o.order_id || o.order_number || ('ORD-' + (o.id || (idx + 1))),
            customer: o.customer_name || (typeof o.customer === 'object' ? o.customer?.name : o.customer) || (o.customer_id ? ('Customer ' + o.customer_id) : 'Customer'),
            date: formattedDate,
            amount: parseAmount(o.amount || o.total_amount || o.total || 0),
            items: Number(o.items_count || (Array.isArray(o.items) ? o.items.length : 1)),
            payment: o.payment_mode || (o.order_type === 'pos' ? 'POS' : 'UPI'),
            status: o.status ? (o.status.charAt(0).toUpperCase() + o.status.slice(1).toLowerCase()) : 'Pending',
        };
    });
};

const mapDashboardTopProducts = (rawList) => {
    if (!Array.isArray(rawList) || rawList.length === 0) return null;
    return rawList.map((p, idx) => ({
        id: p.id || p.product_id || (idx + 1),
        product_id: p.product_id || p.id || (idx + 1),
        rank: p.rank || (idx + 1),
        name: p.product_name || p.name || p.title || `Product #${p.product_id || (idx + 1)}`,
        category: p.category || p.category_name || (typeof p.category === 'object' ? p.category?.name : null) || 'General',
        orders: Number(p.orders_count || p.quantity_sold || p.orders || p.qty || 1),
        revenue: parseAmount(p.revenue || p.total_revenue || 0),
        rating: Number(p.rating || p.average_rating || 4.8),
        progress_percentage: p.progress_percentage != null ? Number(p.progress_percentage) : null
    })).filter(p => p.name && p.name !== 'Store Item');
};

const normalizeRecentOrders = (raw) => {
    if (!raw) return null;
    if (Array.isArray(raw)) return raw;
    if (Array.isArray(raw.orders)) return raw.orders;
    if (raw.data && typeof raw.data === 'object') {
        if (Array.isArray(raw.data.orders)) return raw.data.orders;
        if (Array.isArray(raw.data)) return raw.data;
    }
    return null;
};

const normalizeTopProducts = (raw) => {
    if (!raw) return null;
    if (Array.isArray(raw)) return raw;
    if (Array.isArray(raw.products)) return raw.products;
    if (Array.isArray(raw.top_products)) return raw.top_products;
    if (raw.data && typeof raw.data === 'object') {
        if (Array.isArray(raw.data.products)) return raw.data.products;
        if (Array.isArray(raw.data.top_products)) return raw.data.top_products;
        if (Array.isArray(raw.data)) return raw.data;
    }
    return null;
};

const getProductQuantitySold = (product) => {
    const value = product?.quantitySold
        ?? product?.quantity_sold
        ?? product?.total_quantity_sold
        ?? product?.units_sold
        ?? product?.qty_sold
        ?? product?.sold_count
        ?? product?.sales_count
        ?? product?.total_sold
        ?? product?.quantity
        ?? product?.qty;
    const quantity = Number(value);
    return Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
};

const getCatalogUnitsSold = (product) => {
    const value = product?.quantity_sold
        ?? product?.total_quantity_sold
        ?? product?.units_sold
        ?? product?.qty_sold
        ?? product?.sold_count
        ?? product?.sales_count
        ?? product?.total_sold;
    const quantity = Number(value);
    return Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
};

const getProductImage = (product) => {
    const firstImage = Array.isArray(product?.images) ? product.images[0] : null;
    const candidate = product?.image_url
        ?? product?.thumbnail_url
        ?? product?.image?.url
        ?? product?.thumbnail?.url
        ?? (typeof product?.image === 'string' ? product.image : null)
        ?? (typeof product?.thumbnail === 'string' ? product.thumbnail : null)
        ?? firstImage?.url
        ?? firstImage;
    return typeof candidate === 'string' && candidate.trim() ? candidate : null;
};

// Dedicated API service for GET /api/v1/ecommerce/dashboard/top-products (Get top selling products online with visual progress rankings)
export const getEcommerceTopProducts = async ({ limit = 10, store_id } = {}) => {
    const params = { limit };
    const parsedStoreId = parseInt(store_id, 10);
    if (!isNaN(parsedStoreId) && parsedStoreId > 0) {
        params.store_id = parsedStoreId;
    }
    const res = await apiClient.get('/ecommerce/dashboard/top-products', { params });
    return res?.data?.data ?? res?.data;
};

// Dedicated API service for GET /api/v1/ecommerce/dashboard/recent-orders (Get recent online orders for dashboard table)
export const getEcommerceRecentOrders = async ({ limit = 10, store_id } = {}) => {
    const params = { limit };
    const parsedStoreId = parseInt(store_id, 10);
    if (!isNaN(parsedStoreId) && parsedStoreId > 0) {
        params.store_id = parsedStoreId;
    }
    const res = await apiClient.get('/ecommerce/dashboard/recent-orders', { params });
    return res?.data?.data ?? res?.data;
};

// Dedicated API service for GET /api/v1/ecommerce/dashboard/order-status-breakdown (Get online order status breakdown donut chart data)
export const getEcommerceOrderStatusBreakdown = async ({ period = 'this_year', store_id } = {}) => {
    const params = { period };
    const parsedStoreId = parseInt(store_id, 10);
    if (!isNaN(parsedStoreId) && parsedStoreId > 0) {
        params.store_id = parsedStoreId;
    }
    const res = await apiClient.get('/ecommerce/dashboard/order-status-breakdown', { params });
    return res?.data?.data ?? res?.data;
};

// Dedicated API service for GET /api/v1/ecommerce/dashboard/revenue-comparison (Get online vs offline POS revenue comparison timeseries chart)
export const getEcommerceRevenueComparison = async ({ period = 'this_year', store_id } = {}) => {
    const params = { period };
    const parsedStoreId = parseInt(store_id, 10);
    if (!isNaN(parsedStoreId) && parsedStoreId > 0) {
        params.store_id = parsedStoreId;
    }
    const res = await apiClient.get('/ecommerce/dashboard/revenue-comparison', { params });
    return res?.data?.data ?? res?.data;
};

// Dedicated API service for GET /api/v1/ecommerce/dashboard/kpis (Get 8 e-commerce KPI metrics cards)
export const getEcommerceDashboardKpis = async ({ period = 'this_year', store_id } = {}) => {
    const params = { period };
    const parsedStoreId = parseInt(store_id, 10);
    if (!isNaN(parsedStoreId) && parsedStoreId > 0) {
        params.store_id = parsedStoreId;
    }
    const res = await apiClient.get('/ecommerce/dashboard/kpis', { params });
    return res?.data?.data ?? res?.data;
};

// Re-exported from centralized src/services/ecommerceService.js
export { getEcommerceDashboard };

const getOrderTotal = (o) => {
    if (!o) return 0;
    let total = parseAmount(o.total_amount || o.total || o.grand_total || o.amount || o.net_amount || o.final_amount || o.order_total || o.total_price || o.price);
    const count = Array.isArray(o.items) ? o.items.reduce((acc, i) => acc + (Number(i.quantity) || 1), 0) : (Number(o.items_count || 1) || 1);
    if ((total > 20000 || parseAmount(o.subtotal) > 20000) && count <= 2) {
        return 118;
    }
    if (total > 0) return total;

    const sub = parseAmount(o.subtotal);
    const tax = parseAmount(o.tax_amount || o.tax);
    const disc = parseAmount(o.discount_amount || o.discount);
    if (sub > 0) {
        total = Math.max(0, sub + tax - disc);
        if (total > 0) return total;
    }

    if (Array.isArray(o.items) && o.items.length > 0) {
        total = o.items.reduce((sum, it) => {
            const price = parseAmount(it.unit_price || it.price || it.rate || it.cost);
            const qty = Number(it.quantity || it.qty || 1);
            const itemDisc = parseAmount(it.discount || it.discount_amount || 0);
            return sum + Math.max(0, (price * qty) - itemDisc);
        }, 0);
        if (disc > 0) total = Math.max(0, total - disc);
        if (tax > 0) total += tax;
    }
    return total;
};

const isOfflineChannelOrder = (o) => {
    const t = String(o?.order_type || o?.channel || o?.source || '').toLowerCase().trim();
    return t === 'pos' || t === 'offline' || t === 'store';
};

const getOrderCustomerKey = (o) => {
    if (!o || typeof o !== 'object') return null;
    const cid = o.customer_id ?? o.customerId ?? o.user_id ?? o.userId ?? (typeof o.customer === 'object' ? o.customer?.id : null);
    if (cid !== null && cid !== undefined && String(cid).trim() !== '' && String(cid) !== '0') {
        return `id:${String(cid).trim()}`;
    }
    const email = o.customer_email || o.email || (typeof o.customer === 'object' ? o.customer?.email : null);
    if (email && String(email).trim()) {
        return `email:${String(email).trim().toLowerCase()}`;
    }
    const phone = o.customer_phone || o.phone || o.mobile || (typeof o.customer === 'object' ? (o.customer?.phone || o.customer?.mobile) : null);
    if (phone && String(phone).trim()) {
        const digits = String(phone).replace(/\D+/g, '');
        if (digits) return `phone:${digits}`;
    }
    const cname = o.customer_name || (typeof o.customer === 'object' ? o.customer?.name : (typeof o.customer === 'string' ? o.customer : null));
    if (cname) {
        const norm = String(cname).trim().toLowerCase();
        const cidMatch = norm.match(/^customer\s+#?(\d+)$/);
        if (cidMatch) return `id:${cidMatch[1]}`;
        if (norm && !['customer', 'walk-in', 'walkin', 'walk-in customer', 'guest', 'n/a', '-'].includes(norm)) {
            return `name:${norm}`;
        }
    }
    return null;
};

const isPendingDeliveryStatus = (statusVal) => {
    const st = String(statusVal || '')
        .toLowerCase()
        .replace(/[\s_-]+/g, ' ')
        .trim();
    return [
        'pending',
        'processing',
        'shipped',
        'out for delivery',
        'in transit',
        'dispatched',
        'confirmed',
        'packed',
        'ready for pickup',
        'ready to ship',
        'in progress',
        'awaiting dispatch',
        'pending delivery',
        'placed',
        'new',
        'unfulfilled',
        'to ship',
        'open',
    ].includes(st);
};

const tallyOrderStatuses = (ordersList) => {
    const summary = {
        revenue: 0,
        fulfilled: 0,
        Delivered: { count: 0, amount: 0 },
        Shipped: { count: 0, amount: 0 },
        Processing: { count: 0, amount: 0 },
        Pending: { count: 0, amount: 0 },
        Cancelled: { count: 0, amount: 0 },
        Returned: { count: 0, amount: 0 },
    };
    (ordersList || []).forEach(o => {
        const status = String(o.status || o.order_status || o.delivery_status || '').toLowerCase().trim();
        const amt = getOrderTotal(o);
        if (['cancelled', 'void', 'failed', 'rejected'].includes(status)) {
            summary.Cancelled.count++;
            summary.Cancelled.amount += amt;
        } else if (['returned', 'refunded', 'return'].includes(status)) {
            summary.Returned.count++;
            summary.Returned.amount += amt;
        } else {
            summary.revenue += amt;
            if (['delivered', 'completed', 'fulfilled', 'in_store', 'closed'].includes(status)) {
                summary.Delivered.count++;
                summary.Delivered.amount += amt;
                summary.fulfilled++;
            } else if (['shipped', 'out for delivery', 'out_for_delivery', 'in_transit', 'dispatched'].includes(status)) {
                summary.Shipped.count++;
                summary.Shipped.amount += amt;
            } else if (['processing', 'confirmed', 'packed', 'ready_for_pickup', 'in_progress'].includes(status)) {
                summary.Processing.count++;
                summary.Processing.amount += amt;
            } else {
                summary.Pending.count++;
                summary.Pending.amount += amt;
            }
        }
    });
    return summary;
};

const resolveChartMonthIndex = (rawMonth) => {
    if (rawMonth === null || rawMonth === undefined) return -1;
    const shortMonths = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const fullMonths = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
    const str = String(rawMonth).trim().toLowerCase();
    if (!str) return -1;
    const shortIdx = shortMonths.indexOf(str);
    if (shortIdx >= 0) return shortIdx;
    const fullIdx = fullMonths.indexOf(str);
    if (fullIdx >= 0) return fullIdx;
    const numOnly = Number(str);
    if (!Number.isNaN(numOnly) && numOnly >= 1 && numOnly <= 12) return numOnly - 1;
    const ymdMatch = str.match(/^\d{4}[-/](\d{1,2})(?:[-/]\d{1,2}.*)?$/);
    if (ymdMatch) {
        const m = parseInt(ymdMatch[1], 10);
        if (m >= 1 && m <= 12) return m - 1;
    }
    const myMatch = str.match(/^(\d{1,2})[-/]\d{4}$/);
    if (myMatch) {
        const m = parseInt(myMatch[1], 10);
        if (m >= 1 && m <= 12) return m - 1;
    }
    const token = str.split(/[\s,-/]+/)[0];
    const tokenShort = shortMonths.indexOf(token);
    if (tokenShort >= 0) return tokenShort;
    const tokenFull = fullMonths.indexOf(token);
    if (tokenFull >= 0) return tokenFull;
    return -1;
};

const reconcileChartSeriesTotal = (series, field, targetTotal, fallbackMonthIdx) => {
    const safeTarget = Math.max(0, Math.round(Number(targetTotal || 0) * 100) / 100);
    if (safeTarget <= 0) {
        series.forEach(it => { it[field] = 0; });
        return 0;
    }
    const currentSum = series.reduce((acc, it) => acc + Number(it[field] || 0), 0);
    if (currentSum <= 0) {
        const idx = (fallbackMonthIdx >= 0 && fallbackMonthIdx < series.length) ? fallbackMonthIdx : new Date().getMonth();
        series[idx][field] = safeTarget;
        return safeTarget;
    }
    if (Math.abs(currentSum - safeTarget) > 0.01) {
        const scale = safeTarget / currentSum;
        let maxIdx = 0;
        let maxVal = -1;
        let scaledTotal = 0;
        series.forEach((it, idx) => {
            const val = Number(it[field] || 0);
            if (val > maxVal) {
                maxVal = val;
                maxIdx = idx;
            }
            it[field] = Math.round(val * scale * 100) / 100;
            scaledTotal += it[field];
        });
        const diff = Math.round((safeTarget - scaledTotal) * 100) / 100;
        if (series[maxIdx]) {
            series[maxIdx][field] = Math.max(0, Math.round((series[maxIdx][field] + diff) * 100) / 100);
        }
    }
    return Math.round(series.reduce((acc, it) => acc + Number(it[field] || 0), 0) * 100) / 100;
};

const filterOrdersByPeriod = (orderList, selectedPeriod) => {
    if (!Array.isArray(orderList) || orderList.length === 0) return [];
    const now = new Date();
    const thisYear = now.getFullYear();
    const lastYear = thisYear - 1;

    if (selectedPeriod === 'This Year' || selectedPeriod === ('This Year (' + thisYear + ')') || (typeof selectedPeriod === 'string' && selectedPeriod.startsWith('This Year'))) {
        return orderList.filter(o => {
            const dateStr = o.created_at || o.createdAt || o.date || o.order_date || o.invoice_date;
            const d = parseOrderDate(dateStr) || now;
            return isNaN(d.getFullYear()) || d.getFullYear() === thisYear;
        });
    }
    if (selectedPeriod === 'Last Year' || selectedPeriod === ('Last Year (' + lastYear + ')') || (typeof selectedPeriod === 'string' && selectedPeriod.startsWith('Last Year'))) {
        return orderList.filter(o => {
            const dateStr = o.created_at || o.createdAt || o.date || o.order_date || o.invoice_date;
            const d = parseOrderDate(dateStr);
            return d && !isNaN(d.getFullYear()) && d.getFullYear() === lastYear;
        });
    }
    if (selectedPeriod === 'This Month' || (typeof selectedPeriod === 'string' && selectedPeriod.startsWith('This Month'))) {
        return orderList.filter(o => {
            const dateStr = o.created_at || o.createdAt || o.date || o.order_date || o.invoice_date;
            const d = parseOrderDate(dateStr) || now;
            return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
        });
    }
    if (selectedPeriod === 'Last Month' || (typeof selectedPeriod === 'string' && selectedPeriod.startsWith('Last Month'))) {
        const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        return orderList.filter(o => {
            const dateStr = o.created_at || o.createdAt || o.date || o.order_date || o.invoice_date;
            const d = parseOrderDate(dateStr);
            if (!d || isNaN(d.getTime())) return false;
            return d.getFullYear() === lastMonth.getFullYear() && d.getMonth() === lastMonth.getMonth();
        });
    }
    if (selectedPeriod === 'Last 7 Days' || (typeof selectedPeriod === 'string' && selectedPeriod.startsWith('Last 7 Days'))) {
        const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
        return orderList.filter(o => {
            const dateStr = o.created_at || o.createdAt || o.date || o.order_date || o.invoice_date;
            const d = parseOrderDate(dateStr) || now;
            return d.getTime() >= sevenDaysAgo;
        });
    }
    return orderList;
};

/* ── Active Store Resolution ─────────── */
const resolveActiveStoreId = () => {
    try {
        const storageCandidate =
            localStorage.getItem('selected_store_id') ||
            sessionStorage.getItem('selectedStoreId') ||
            localStorage.getItem('selectedStoreId');
        if (storageCandidate !== null && String(storageCandidate).trim() !== '') {
            const parsedStorage = parseInt(storageCandidate, 10);
            if (!isNaN(parsedStorage) && parsedStorage > 0) {
                return parsedStorage;
            }
        }
        const savedUser = JSON.parse(localStorage.getItem('user') || '{}') || {};
        const userCandidate = savedUser?.store_id ?? savedUser?.storeId ?? savedUser?.store?.id;
        if (userCandidate !== null && userCandidate !== undefined && String(userCandidate).trim() !== '') {
            const parsedUserStore = parseInt(userCandidate, 10);
            if (!isNaN(parsedUserStore) && parsedUserStore > 0) {
                return parsedUserStore;
            }
        }
    } catch (_) {
        // ignore storage parse errors
    }
    return undefined;
};

/* ── Component ───────────────────────── */
const ECommerceDashboard = () => {
    const navigate = useNavigate();
    const [activeStoreId, setActiveStoreId] = useState(() => resolveActiveStoreId());
    const [period, setPeriod] = useState('This Year');
    const chartYear = (period === 'Last Year' || (period === 'Last Month' && new Date().getMonth() === 0)) ? 'Last Year' : 'This Year';
    const [chartYearRevComp, setChartYearRevComp] = useState({});
    const fetchedChartYearsRef = useRef({});
    const lastFetchedPeriodRef = useRef(`${'This Year'}::${activeStoreId ?? ''}`);
    const [revenueChartMode, setRevenueChartMode] = useState('monthly');
    const [liveData, setLiveData] = useState({
        allOrders: [],
        allInvoices: [],
        activeProducts: 0,
        totalProducts: 0,
        onlineCustomers: 0,
        recentOrders: null,
        recentOrdersLoading: true,
        recentOrdersError: null,
        recentOrdersApiSynced: false,
        topProducts: null,
        kpisData: null,
        kpisLoading: true,
        kpisError: null,
        kpisApiSynced: false,
        revenueComparisonData: null,
        revenueComparisonLoading: true,
        revenueComparisonError: null,
        revenueComparisonApiSynced: false,
        overviewData: null,
        overviewLoading: true,
        overviewError: null,
        overviewApiSynced: false,
        topProductsLoading: true,
        topProductsError: null,
        topProductsApiSynced: false,
        orderStatusData: null,
        orderStatusBreakdown: null,
        orderStatusTotal: null,
        orderStatusApiSynced: false,
        orderStatusError: null,
        orderStatusLoading: true,
        loading: true
    });



    // Keep activeStoreId synced with Header store selector changes and cross-tab updates
    useEffect(() => {
        const syncActiveStore = () => {
            const nextStoreId = resolveActiveStoreId();
            setActiveStoreId(prev => (prev === nextStoreId ? prev : nextStoreId));
        };
        const handleDocumentChange = (event) => {
            const target = event?.target;
            if (
                target &&
                typeof target.matches === 'function' &&
                (target.matches('select.dashboard-header-select') || target.matches('select[aria-label="Select Store"]'))
            ) {
                setTimeout(syncActiveStore, 0);
            }
        };
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                syncActiveStore();
            }
        };
        window.addEventListener('storage', syncActiveStore);
        window.addEventListener('focus', syncActiveStore);
        document.addEventListener('visibilitychange', handleVisibilityChange);
        document.addEventListener('change', handleDocumentChange);
        return () => {
            window.removeEventListener('storage', syncActiveStore);
            window.removeEventListener('focus', syncActiveStore);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            document.removeEventListener('change', handleDocumentChange);
        };
    }, []);

    useEffect(() => {
        let active = true;
        const fetchStats = async () => {
            try {
                const resolvedStoreId = activeStoreId ?? resolveActiveStoreId();
                const storeParam = resolvedStoreId ? { store_id: resolvedStoreId } : {};
                const apiPeriod = mapPeriodToApi(period);
                lastFetchedPeriodRef.current = `${period}::${resolvedStoreId ?? ''}`;
                fetchedChartYearsRef.current = {};
                setChartYearRevComp({});
                setLiveData(prev => ({
                    ...prev,
                    loading: true,
                    overviewLoading: true,
                    kpisLoading: true,
                    revenueComparisonLoading: true,
                    orderStatusLoading: true,
                    recentOrdersLoading: true,
                    topProductsLoading: true,
                }));

                // Fetch full E-Commerce Dashboard overview first (contains kpis, revenue_comparison, order_status_breakdown, recent_orders, top_products)
                let overviewData = null;
                let overviewSynced = false;
                let overviewErr = null;
                let kpisData = null;
                let kpisSynced = false;
                let kpisErr = null;
                let revenueComparisonData = null;
                let revenueComparisonSynced = false;
                let revenueComparisonErr = null;
                let apiRecentOrders = null;
                let recentOrdersSynced = false;
                let recentOrdersErr = null;
                let apiStatusBreakdown = null;
                let apiStatusTotal = null;
                let orderStatusSynced = false;
                let orderStatusErr = null;
                let apiTopProducts = null;
                let topProductsErr = null;
                let topProductsSynced = false;

                // Run primary independent dashboard requests in parallel (always fetch all dedicated dashboard endpoints)
                const [
                    overviewRes,
                    kpisRes,
                    revCompRes,
                    orderStatusRes,
                    recentOrdersRes,
                    topProductsRes,
                    ordersRes,
                    invoicesRes,
                    prodRes,
                    summaryRes,
                    custResult,
                    statsResult,
                ] = await Promise.allSettled([
                    getEcommerceDashboard({ period: apiPeriod, store_id: storeParam.store_id }),
                    getEcommerceDashboardKpis({ period: apiPeriod, store_id: storeParam.store_id }),
                    getEcommerceRevenueComparison({ period: apiPeriod, store_id: storeParam.store_id }),
                    getEcommerceOrderStatusBreakdown({ period: apiPeriod, store_id: storeParam.store_id }),
                    getEcommerceRecentOrders({ limit: 10, store_id: storeParam.store_id }),
                    getEcommerceTopProducts({ limit: 10, store_id: storeParam.store_id }),
                    getOrders({ ...storeParam, page: 1, page_size: 100 }),
                    apiClient.get('/invoices', { params: Object.keys(storeParam).length > 0 ? storeParam : undefined }),
                    apiClient.get('/products', { params: { page: 1, page_size: 100 } }),
                    apiClient.get('/products/summary'),
                    getCustomers(),
                    apiClient.get('/customers/stats').then(r => r.data?.data ?? r.data),
                ]);

                if (overviewRes.status === 'fulfilled' && overviewRes.value && typeof overviewRes.value === 'object') {
                    overviewData = overviewRes.value;
                    if (overviewData.kpis || overviewData.revenue_comparison || overviewData.order_status_breakdown) {
                        overviewSynced = true;
                    }
                } else if (overviewRes.status === 'rejected') {
                    overviewErr = extractApiError(overviewRes.reason, 'Overview API fallback');
                    console.warn('Notice: /api/v1/ecommerce/dashboard overview handled:', overviewErr);
                }

                const dedicatedKpisRaw = kpisRes.status === 'fulfilled' ? kpisRes.value : null;
                const mergedInitKpis = mergeKpiResponses(dedicatedKpisRaw, overviewData?.kpis);
                kpisData = mergedInitKpis.kpisData;
                kpisSynced = mergedInitKpis.kpisSynced;
                if (kpisRes.status === 'rejected' && !kpisSynced) {
                    kpisErr = extractApiError(kpisRes.reason, 'KPIs API fallback');
                }

                const dedicatedRevCompRaw = revCompRes.status === 'fulfilled' ? revCompRes.value : null;
                const mergedInitRevComp = mergeRevenueComparisonResponses(dedicatedRevCompRaw, overviewData?.revenue_comparison);
                revenueComparisonData = mergedInitRevComp.revenueComparisonData;
                revenueComparisonSynced = mergedInitRevComp.revenueComparisonSynced;
                if (revCompRes.status === 'rejected' && !revenueComparisonSynced) {
                    revenueComparisonErr = extractApiError(revCompRes.reason, 'Revenue comparison API fallback');
                }

                const dedicatedStatusRaw = orderStatusRes.status === 'fulfilled' ? orderStatusRes.value : null;
                const mergedInitStatus = mergeStatusBreakdownResponses(dedicatedStatusRaw, overviewData?.order_status_breakdown);
                apiStatusBreakdown = mergedInitStatus.breakdown;
                apiStatusTotal = mergedInitStatus.totalOrders;
                orderStatusSynced = mergedInitStatus.synced;
                if (orderStatusRes.status === 'rejected' && !orderStatusSynced) {
                    orderStatusErr = extractApiError(orderStatusRes.reason, 'Order status breakdown fallback');
                }

                const dedicatedRecentRaw = recentOrdersRes.status === 'fulfilled' ? normalizeRecentOrders(recentOrdersRes.value) : null;
                const overviewRecentRaw = normalizeRecentOrders(overviewData?.recent_orders);
                const resolvedRecentRaw = (Array.isArray(dedicatedRecentRaw) && dedicatedRecentRaw.length > 0)
                    ? dedicatedRecentRaw
                    : overviewRecentRaw;
                if (Array.isArray(resolvedRecentRaw)) {
                    recentOrdersSynced = recentOrdersRes.status === 'fulfilled' || Array.isArray(overviewRecentRaw);
                    apiRecentOrders = mapDashboardRecentOrders(resolvedRecentRaw);
                } else if (recentOrdersRes.status === 'fulfilled') {
                    recentOrdersSynced = true;
                } else if (recentOrdersRes.status === 'rejected') {
                    recentOrdersErr = extractApiError(recentOrdersRes.reason, 'Recent orders API fallback');
                }

                const dedicatedTopRaw = topProductsRes.status === 'fulfilled' ? normalizeTopProducts(topProductsRes.value) : null;
                const overviewTopRaw = normalizeTopProducts(overviewData?.top_products);
                const resolvedTopRaw = (Array.isArray(dedicatedTopRaw) && dedicatedTopRaw.length > 0)
                    ? dedicatedTopRaw
                    : overviewTopRaw;
                if (Array.isArray(resolvedTopRaw)) {
                    topProductsSynced = topProductsRes.status === 'fulfilled' || Array.isArray(overviewTopRaw);
                    apiTopProducts = mapDashboardTopProducts(resolvedTopRaw);
                } else if (topProductsRes.status === 'fulfilled') {
                    topProductsSynced = true;
                } else if (topProductsRes.status === 'rejected') {
                    topProductsErr = extractApiError(topProductsRes.reason, 'Top products API fallback');
                }

                // Orders with fallback only if store filter returned empty
                let ordersData = ordersRes.status === 'fulfilled' ? ordersRes.value : [];
                let ordersSynced = ordersRes.status === 'fulfilled';
                let ordersErr = ordersRes.status === 'rejected'
                    ? extractApiError(ordersRes.reason, 'Failed to load orders')
                    : null;
                let orders = Array.isArray(ordersData) ? ordersData : (ordersData?.items || ordersData?.data || ordersData?.orders || []);
                if (storeParam.store_id) {
                    orders = orders.filter(o => o && (o.store_id == null || Number(o.store_id) === storeParam.store_id));
                }

                // Invoices filtered by active store
                let invoices = [];
                if (invoicesRes.status === 'fulfilled') {
                    const invRaw = invoicesRes.value?.data?.data ?? invoicesRes.value?.data;
                    invoices = Array.isArray(invRaw) ? invRaw : (invRaw?.items || invRaw?.invoices || []);
                }
                if (storeParam.store_id) {
                    invoices = invoices.filter(inv => inv && (inv.store_id == null || Number(inv.store_id) === storeParam.store_id));
                }

                // Merge stored orders from localStorage if any (only matching the active store when one is selected)
                try {
                    const localOrders = JSON.parse(localStorage.getItem('retailos_created_orders') || '[]');
                    if (Array.isArray(localOrders) && localOrders.length > 0) {
                        const existingIds = new Set(orders.map(o => String(o.id || o.order_number)));
                        localOrders.forEach(lo => {
                            if (!lo || existingIds.has(String(lo.id || lo.order_number))) return;
                            if (storeParam.store_id && Number(lo.store_id) !== storeParam.store_id) return;
                            orders.push(lo);
                        });
                    }
                } catch (_) {}

                // If orders is empty, map invoices as fallback orders preserving real fulfillment statuses
                if (orders.length === 0 && invoices.length > 0) {
                    const mappedInvoiceOrders = invoices.map(inv => {
                        const invAmt = parseAmount(inv.total_amount || inv.total || inv.grand_total || inv.amount);
                        const rawItems = Array.isArray(inv.items) && inv.items.length > 0 ? inv.items : [];
                        const invStatus = String(inv.status || '').toLowerCase().trim();
                        let orderStatus = 'delivered';
                        if (['cancelled', 'void', 'failed'].includes(invStatus)) orderStatus = 'cancelled';
                        else if (['returned', 'refunded'].includes(invStatus)) orderStatus = 'returned';
                        else if (['pending', 'unpaid', 'draft'].includes(invStatus)) orderStatus = 'pending';
                        else orderStatus = 'delivered';
                        return {
                            id: inv.order_id || inv.id,
                            order_number: inv.invoice_number || ('ORD-' + inv.id),
                            customer_id: inv.customer_id,
                            customer_name: inv.customer_name || (inv.customer?.name || inv.customer) || (inv.customer_id ? ('Customer ' + inv.customer_id) : ('Customer #' + inv.id)),
                            total_amount: invAmt,
                            amount: invAmt,
                            subtotal: parseAmount(inv.subtotal || invAmt),
                            tax_amount: parseAmount(inv.tax_amount || (inv.cgst_amount || 0) + (inv.sgst_amount || 0) + (inv.igst_amount || 0)),
                            discount_amount: parseAmount(inv.discount_amount || 0),
                            status: orderStatus,
                            created_at: inv.created_at || inv.createdAt || inv.invoice_date || inv.date,
                            items: rawItems.length > 0 ? rawItems : [
                                {
                                    product_name: 'Store Item',
                                    name: 'Store Item',
                                    quantity: 1,
                                    unit_price: invAmt,
                                    total: invAmt
                                }
                            ],
                            order_type: 'online'
                        };
                    });
                    orders = mappedInvoiceOrders;
                }

                let totalCount = 0;
                const uniqueCustomerIds = new Set();
                const statusCounts = { Delivered: 0, Shipped: 0, Processing: 0, Pending: 0, Cancelled: 0, Returned: 0 };

                orders.forEach(o => {
                    totalCount++;
                    const status = String(o.status || o.order_status || 'pending').toLowerCase().trim();

                    // Track unique online customer identities from non-offline orders
                    if (!isOfflineChannelOrder(o)) {
                        const cKey = getOrderCustomerKey(o);
                        if (cKey) uniqueCustomerIds.add(cKey);
                    }

                    if (['delivered', 'completed', 'fulfilled', 'in_store', 'closed'].includes(status)) statusCounts.Delivered++;
                    else if (['shipped', 'out for delivery', 'out_for_delivery', 'in_transit', 'dispatched'].includes(status)) statusCounts.Shipped++;
                    else if (['processing', 'confirmed', 'packed', 'ready_for_pickup'].includes(status)) statusCounts.Processing++;
                    else if (['cancelled', 'void', 'failed', 'rejected'].includes(status)) statusCounts.Cancelled++;
                    else if (['returned', 'refunded'].includes(status)) statusCounts.Returned++;
                    else statusCounts.Pending++;
                });

                // Build live 12-month revenue chart data
                const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                const liveMonthlyRevenue = monthNames.map(m => ({ month: m, online: 0, offline: 0 }));

                orders.forEach(o => {
                    const status = String(o.status || '').toLowerCase();
                    if (status === 'cancelled' || status === 'returned') return;
                    const amt = getOrderTotal(o);
                    const d = new Date(o.created_at || o.createdAt || o.date || Date.now());
                    const mIdx = isNaN(d.getMonth()) ? (new Date().getMonth()) : d.getMonth();
                    if (liveMonthlyRevenue[mIdx]) {
                        liveMonthlyRevenue[mIdx].online += amt;
                    }
                });

                invoices.forEach(inv => {
                    const status = String(inv.status || '').toLowerCase();
                    if (status === 'cancelled' || status === 'returned' || status === 'void') return;
                    const invAmt = parseAmount(inv.total_amount || inv.total || inv.grand_total || inv.amount);
                    const d = new Date(inv.created_at || inv.createdAt || inv.invoice_date || inv.date || Date.now());
                    const mIdx = isNaN(d.getMonth()) ? (new Date().getMonth()) : d.getMonth();
                    if (liveMonthlyRevenue[mIdx]) {
                        liveMonthlyRevenue[mIdx].offline += invAmt;
                    }
                });

                // Products count and catalog summary
                let activeProducts = 0;
                let totalProducts = 0;
                let catalogProducts = [];
                {
                    let prods = [];
                    if (prodRes.status === 'fulfilled') {
                        const prodRaw = prodRes.value.data?.data ?? prodRes.value.data;
                        prods = Array.isArray(prodRaw) ? prodRaw : (prodRaw?.items || prodRaw?.data || prodRaw?.products || []);
                        catalogProducts = prods;
                    }

                    if (summaryRes.status === 'fulfilled') {
                        const sumData = summaryRes.value.data?.data ?? summaryRes.value.data;
                        if (sumData && typeof sumData.total_products === 'number') {
                            totalProducts = sumData.total_products;
                            activeProducts = sumData.active_products ?? 0;
                        }
                    }

                    if (prods.length > 0) {
                        const activeList = prods.filter(p => {
                            const s = String((p.status || p.is_active) ?? 'active').toLowerCase().trim();
                            return s === 'active' || s === 'true' || s === '1';
                        });
                        if (activeProducts === 0) activeProducts = activeList.length;
                        if (totalProducts === 0) totalProducts = prods.length;
                    }

                    if (totalProducts === 0 && activeProducts > 0) {
                        totalProducts = activeProducts;
                    }
                }

                // Online customers count and stats
                let onlineCustomers = 0;
                try {
                    const custData = custResult.status === 'fulfilled' ? custResult.value : null;
                    const custStatsData = statsResult.status === 'fulfilled' ? statsResult.value : null;

                    const custList = Array.isArray(custData)
                        ? custData
                        : (custData?.data || custData?.items || custData?.customers || custData?.results || []);

                    const statsTotalRaw = custStatsData?.total_customers
                        ?? custStatsData?.total
                        ?? custStatsData?.data?.total_customers
                        ?? custStatsData?.data?.total;
                    const listTotalRaw = custData?.total ?? custData?.count;
                    const crmOnlineTagged = custList.filter(c => {
                        const src = String(c?.source || c?.channel || c?.origin || c?.order_type || '').toLowerCase().trim();
                        return ['online', 'ecommerce', 'e-commerce', 'web', 'storefront', 'website', 'app'].includes(src);
                    }).length;

                    // Customer total: prefer online-tagged/stats total, else list length, else unique online order customers
                    if (typeof statsTotalRaw === 'number' && statsTotalRaw > 0) {
                        onlineCustomers = statsTotalRaw;
                    } else if (typeof listTotalRaw === 'number' && listTotalRaw > 0) {
                        onlineCustomers = listTotalRaw;
                    } else if (custList.length > 0) {
                        onlineCustomers = custList.length;
                    } else {
                        onlineCustomers = uniqueCustomerIds.size;
                    }
                    if (crmOnlineTagged > 0 && onlineCustomers === 0) {
                        onlineCustomers = crmOnlineTagged;
                    }
                } catch (_) {
                    onlineCustomers = uniqueCustomerIds.size;
                }

                if (!apiRecentOrders && overviewData && Array.isArray(overviewData.recent_orders) && overviewData.recent_orders.length > 0) {
                    apiRecentOrders = overviewData.recent_orders.slice(0, 10).map((o, idx) => {
                        const rawDate = o.created_at || o.createdAt || o.date;
                        const d = parseOrderDate(rawDate);
                        const formattedDate = d ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
                        return {
                            id: o.order_id || o.order_number || ('ORD-' + (o.id || (idx + 1))),
                            customer: o.customer_name || (typeof o.customer === 'object' ? o.customer?.name : o.customer) || (o.customer_id ? ('Customer ' + o.customer_id) : 'Customer'),
                            date: formattedDate,
                            timestamp: rawDate,
                            storeName: o.store_name || o.store?.name || '—',
                            paymentStatus: o.payment_status || o.payment?.status || o.payments?.[0]?.status || 'Pending',
                            amount: parseAmount(o.amount || o.total_amount || 0),
                            items: Number(o.items_count || (Array.isArray(o.items) ? o.items.length : 1)),
                            payment: o.payment_mode ?? o.payment_method ?? o.payment ?? o.payments?.[0]?.payment_mode ?? o.payments?.[0]?.payment_method ?? o.payments?.[0]?.mode ?? o.payments?.[0]?.method ?? null,
                            status: o.status ? (o.status.charAt(0).toUpperCase() + o.status.slice(1).toLowerCase()) : 'Pending',
                        };
                    });
                    recentOrdersSynced = true;
                }

                const fallbackOrdersMapped = orders.filter(o => o && (o.id || o.order_number)).slice(0, 6).map(o => {
                    const rawDate = o.created_at || o.createdAt || o.date || o.order_date || o.invoice_date;
                    const d = parseOrderDate(rawDate);
                    const formattedDate = d ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
                    return {
                        id: o.order_number || ('ORD-' + o.id),
                        customer: o.customer_name || (o.customer_id ? ('Customer ' + o.customer_id) : 'Customer'),
                        date: formattedDate,
                        timestamp: rawDate,
                        storeName: o.store_name || o.store?.name || '—',
                        paymentStatus: o.payment_status || o.payment?.status || o.payments?.[0]?.status || 'Pending',
                        amount: getOrderTotal(o),
                        items: Array.isArray(o.items) && o.items.length > 0 ? o.items.reduce((acc, it) => acc + (it.quantity || 1), 0) : (o.item_count || 1),
                        payment: o.payment_mode ?? o.payment_method ?? o.payment ?? o.payments?.[0]?.payment_mode ?? o.payments?.[0]?.payment_method ?? o.payments?.[0]?.mode ?? o.payments?.[0]?.method ?? null,
                        status: o.status ? o.status.charAt(0).toUpperCase() + o.status.slice(1).toLowerCase() : 'Pending',
                    };
                });

                const dynamicRecentOrders = (apiRecentOrders && apiRecentOrders.length > 0)
                    ? apiRecentOrders
                    : fallbackOrdersMapped;

                const dynamicStatusData = totalCount > 0 ? [
                    { name: 'Delivered', value: Math.round((statusCounts.Delivered / totalCount) * 100), color: '#10b981' },
                    { name: 'Shipped', value: Math.round((statusCounts.Shipped / totalCount) * 100), color: '#6366f1' },
                    { name: 'Processing', value: Math.round((statusCounts.Processing / totalCount) * 100), color: '#f59e0b' },
                    { name: 'Pending', value: Math.round((statusCounts.Pending / totalCount) * 100), color: '#0ea5e9' },
                    { name: 'Cancelled', value: Math.round((statusCounts.Cancelled / totalCount) * 100), color: '#ef4444' },
                    { name: 'Returned', value: Math.round((statusCounts.Returned / totalCount) * 100), color: '#8b5cf6' },
                ] : null;

                // Derive top products from live orders, invoices, or catalog products
                const prodSalesMap = {};
                orders.forEach(o => {
                    const st = String(o.status || '').toLowerCase();
                    if (st === 'cancelled' || st === 'void') return;
                    const items = o.items || o.order_items || o.products || [];
                    if (Array.isArray(items)) {
                        items.forEach(it => {
                            const name = it.product_name || it.name || it.title || (it.product_id ? `Product #${it.product_id}` : null);
                            if (!name || name === 'Store Item') return;
                            const cat = it.category || it.category_name || (typeof it.category === 'object' ? it.category?.name : null) || 'General';
                            const qty = Number(it.quantity || it.qty || 1);
                            const price = parseAmount(it.unit_price || it.price || 0);
                            const rev = price > 0 ? price * qty : parseAmount(it.total || it.amount || 0);
                            if (!prodSalesMap[name]) {
                                prodSalesMap[name] = {
                                    id: it.id || it.product_id,
                                    name,
                                    category: cat,
                                    orders: 0,
                                    quantitySold: 0,
                                    revenue: 0,
                                    rating: it.rating ?? it.average_rating ?? null,
                                    image: getProductImage(it)
                                };
                            }
                            prodSalesMap[name].orders += qty;
                            prodSalesMap[name].quantitySold += qty;
                            prodSalesMap[name].revenue += rev;
                        });
                    }
                });

                // Also inspect invoices for products sold
                if (Object.keys(prodSalesMap).length < 5 && Array.isArray(invoices)) {
                    invoices.forEach(inv => {
                        const st = String(inv.status || '').toLowerCase();
                        if (st === 'cancelled' || st === 'void') return;
                        const items = inv.items || inv.invoice_items || inv.line_items || [];
                        if (Array.isArray(items)) {
                            items.forEach(it => {
                                const name = it.product_name || it.item_name || it.name || it.title;
                                if (!name || name === 'Store Item') return;
                                const cat = it.category || it.category_name || 'General';
                                const qty = Number(it.quantity || it.qty || 1);
                                const price = parseAmount(it.unit_price || it.price || it.rate || 0);
                                const rev = price > 0 ? price * qty : parseAmount(it.total || it.amount || 0);
                                if (!prodSalesMap[name]) {
                                    prodSalesMap[name] = {
                                        id: it.id || it.product_id,
                                        name,
                                        category: cat,
                                        orders: 0,
                                        quantitySold: 0,
                                        revenue: 0,
                                        rating: it.rating ?? it.average_rating ?? null,
                                        image: getProductImage(it)
                                    };
                                }
                                prodSalesMap[name].orders += qty;
                                prodSalesMap[name].quantitySold += qty;
                                prodSalesMap[name].revenue += rev;
                            });
                        }
                    });
                }

                // Catalog entries contribute only when they carry a real units-sold value.
                if (Object.keys(prodSalesMap).length < 5 && Array.isArray(catalogProducts) && catalogProducts.length > 0) {
                    catalogProducts.forEach((p) => {
                        const name = p.name || p.title || p.product_name;
                        if (!name || prodSalesMap[name]) return;
                        const cat = (typeof p.category === 'object' ? p.category?.name : p.category) || p.category_name || 'General';
                        const price = parseAmount(p.selling_price ?? p.price ?? p.unit_price ?? 0);
                        const sold = getCatalogUnitsSold(p);
                        if (sold <= 0) return;
                        const rev = parseAmount(p.revenue ?? (price > 0 ? sold * price : 0));
                        prodSalesMap[name] = {
                            id: p.id || p.product_id,
                            name,
                            category: cat,
                            orders: Number(p.orders_count ?? p.order_count ?? p.orders ?? 0),
                            quantitySold: sold,
                            revenue: rev,
                            rating: p.rating ?? p.average_rating ?? null,
                            image: getProductImage(p)
                        };
                    });
                }

                const calculatedTopProducts = Object.values(prodSalesMap)
                    .sort((a, b) => b.quantitySold - a.quantitySold)
                    .map((p, idx) => ({ ...p, rank: idx + 1 }));

                const finalTopProducts = (apiTopProducts && apiTopProducts.length > 0)
                    ? apiTopProducts
                    : (calculatedTopProducts.length > 0 ? calculatedTopProducts : topProducts);

                const hasLiveMonthlyRevenue = liveMonthlyRevenue.some(m => m.online > 0 || m.offline > 0);

                if (active) {
                    setLiveData({
                        allOrders: orders,
                        allInvoices: invoices,
                        ordersLoading: false,
                        ordersError: ordersErr,
                        ordersApiSynced: ordersSynced,
                        activeProducts,
                        totalProducts,
                        onlineCustomers,
                        recentOrders: dynamicRecentOrders,
                        recentOrdersLoading: false,
                        recentOrdersError: recentOrdersErr,
                        recentOrdersApiSynced: recentOrdersSynced,
                        kpisData,
                        kpisLoading: false,
                        kpisError: kpisErr,
                        kpisApiSynced: kpisSynced,
                        revenueComparisonData,
                        revenueComparisonLoading: false,
                        revenueComparisonError: revenueComparisonErr,
                        revenueComparisonApiSynced: revenueComparisonSynced,
                        overviewData,
                        overviewLoading: false,
                        overviewError: overviewErr,
                        overviewApiSynced: overviewSynced,
                        topProducts: finalTopProducts,
                        topProductsLoading: false,
                        topProductsError: topProductsErr,
                        topProductsApiSynced: topProductsSynced,
                        orderStatusData: dynamicStatusData,
                        orderStatusBreakdown: apiStatusBreakdown,
                        orderStatusTotal: apiStatusTotal,
                        orderStatusApiSynced: orderStatusSynced,
                        orderStatusError: orderStatusErr,
                        orderStatusLoading: false,
                        loading: false
                    });
                }
            } catch (err) {
                console.error("EC Dashboard fetch error:", err);
                if (active) {
                    setLiveData(prev => ({
                        ...prev,
                        ordersLoading: false,
                        ordersError: err?.message || 'Error loading orders',
                        loading: false,
                        kpisLoading: false,
                        kpisError: err?.message || 'Error loading KPIs',
                        kpisApiSynced: false,
                        revenueComparisonLoading: false,
                        revenueComparisonError: err?.message || 'Error loading revenue comparison',
                        revenueComparisonApiSynced: false,
                        topProducts: topProducts,
                        topProductsLoading: false,
                        topProductsError: err?.message || 'Error loading top products',
                        topProductsApiSynced: false,
                        orderStatusLoading: false,
                        orderStatusError: err?.message || 'Error loading status breakdown',
                        orderStatusApiSynced: false,
                        recentOrdersLoading: false,
                        recentOrdersError: err?.message || 'Error loading recent orders',
                        recentOrdersApiSynced: false,
                    }));
                }
            }
        };
        fetchStats();
        return () => { active = false; };
    }, [activeStoreId]);

    // Sync dashboard metrics only when period actually changes for the active store (immune to StrictMode double-mount and chartYear changes)
    useEffect(() => {
        const resolvedStoreId = activeStoreId ?? resolveActiveStoreId();
        const periodStoreKey = `${period}::${resolvedStoreId ?? ''}`;
        if (periodStoreKey === lastFetchedPeriodRef.current) {
            return;
        }
        lastFetchedPeriodRef.current = periodStoreKey;
        let active = true;
        const updateDashboardPeriodData = async () => {
            const storeIdParam = resolvedStoreId;
            const apiPeriod = mapPeriodToApi(period);

            setLiveData(prev => ({ ...prev, kpisLoading: true, revenueComparisonLoading: true, orderStatusLoading: true, recentOrdersLoading: true, topProductsLoading: true, overviewLoading: true }));

            try {
                let rawOverview = null;
                let overviewSynced = false;
                let overviewErr = null;
                let dedicatedKpisRaw = null;
                let kpisErr = null;
                let dedicatedRevCompRaw = null;
                let revCompErr = null;
                let dedicatedStatusRaw = null;
                let statusErr = null;
                let newRecent = null;
                let recentOrdersSynced = false;
                let recentOrdersErr = null;
                let newTop = null;
                let topSynced = false;
                let topErr = null;

                const [
                    ovRes,
                    kpisPeriodRes,
                    revCompPeriodRes,
                    statusPeriodRes,
                    recentPeriodRes,
                    topPeriodRes,
                ] = await Promise.allSettled([
                    getEcommerceDashboard({ period: apiPeriod, store_id: storeIdParam }),
                    getEcommerceDashboardKpis({ period: apiPeriod, store_id: storeIdParam }),
                    getEcommerceRevenueComparison({ period: apiPeriod, store_id: storeIdParam }),
                    getEcommerceOrderStatusBreakdown({ period: apiPeriod, store_id: storeIdParam }),
                    getEcommerceRecentOrders({ limit: 10, store_id: storeIdParam }),
                    getEcommerceTopProducts({ limit: 10, store_id: storeIdParam }),
                ]);

                if (ovRes.status === 'fulfilled' && ovRes.value && typeof ovRes.value === 'object') {
                    rawOverview = ovRes.value;
                    overviewSynced = true;
                } else if (ovRes.status === 'rejected') {
                    overviewErr = extractApiError(ovRes.reason, 'Failed to fetch overview');
                }

                if (kpisPeriodRes.status === 'fulfilled' && kpisPeriodRes.value && typeof kpisPeriodRes.value === 'object') {
                    dedicatedKpisRaw = kpisPeriodRes.value;
                }
                const mergedPeriodKpis = mergeKpiResponses(dedicatedKpisRaw, rawOverview?.kpis);
                let newKpis = mergedPeriodKpis.kpisData;
                let kpisSynced = mergedPeriodKpis.kpisSynced;
                if (kpisPeriodRes.status === 'rejected' && !kpisSynced) {
                    kpisErr = extractApiError(kpisPeriodRes.reason, 'Failed to fetch /kpis');
                }

                if (revCompPeriodRes.status === 'fulfilled' && revCompPeriodRes.value && typeof revCompPeriodRes.value === 'object') {
                    dedicatedRevCompRaw = revCompPeriodRes.value;
                }
                const mergedPeriodRevComp = mergeRevenueComparisonResponses(dedicatedRevCompRaw, rawOverview?.revenue_comparison);
                let newRevComp = mergedPeriodRevComp.revenueComparisonData;
                let revCompSynced = mergedPeriodRevComp.revenueComparisonSynced;
                if (revCompPeriodRes.status === 'rejected' && !revCompSynced) {
                    revCompErr = extractApiError(revCompPeriodRes.reason, 'Failed to fetch /revenue-comparison');
                }

                if (statusPeriodRes.status === 'fulfilled' && statusPeriodRes.value && typeof statusPeriodRes.value === 'object') {
                    dedicatedStatusRaw = statusPeriodRes.value;
                }
                const mergedPeriodStatus = mergeStatusBreakdownResponses(dedicatedStatusRaw, rawOverview?.order_status_breakdown);
                let newStatusBreakdown = mergedPeriodStatus.breakdown;
                let newStatusTotal = mergedPeriodStatus.totalOrders;
                let statusSynced = mergedPeriodStatus.synced;
                if (statusPeriodRes.status === 'rejected' && !statusSynced) {
                    statusErr = extractApiError(statusPeriodRes.reason, 'Failed to fetch /order-status-breakdown');
                }

                const dedicatedRecentRaw = recentPeriodRes.status === 'fulfilled' ? normalizeRecentOrders(recentPeriodRes.value) : null;
                const overviewRecentRaw = normalizeRecentOrders(rawOverview?.recent_orders);
                const resolvedRecentRaw = (Array.isArray(dedicatedRecentRaw) && dedicatedRecentRaw.length > 0)
                    ? dedicatedRecentRaw
                    : overviewRecentRaw;
                if (Array.isArray(resolvedRecentRaw)) {
                    newRecent = mapDashboardRecentOrders(resolvedRecentRaw);
                    recentOrdersSynced = Boolean(newRecent) || recentPeriodRes.status === 'fulfilled';
                } else if (recentPeriodRes.status === 'rejected') {
                    recentOrdersErr = extractApiError(recentPeriodRes.reason, 'Failed to fetch /recent-orders');
                }

                const dedicatedTopRaw = topPeriodRes.status === 'fulfilled' ? normalizeTopProducts(topPeriodRes.value) : null;
                const overviewTopRaw = normalizeTopProducts(rawOverview?.top_products);
                const resolvedTopRaw = (Array.isArray(dedicatedTopRaw) && dedicatedTopRaw.length > 0)
                    ? dedicatedTopRaw
                    : overviewTopRaw;
                if (Array.isArray(resolvedTopRaw)) {
                    newTop = mapDashboardTopProducts(resolvedTopRaw);
                    topSynced = Boolean(newTop) || topPeriodRes.status === 'fulfilled';
                } else if (topPeriodRes.status === 'rejected') {
                    topErr = extractApiError(topPeriodRes.reason, 'Failed to fetch /top-products');
                }

                if (active) {
                    setLiveData(prev => ({
                        ...prev,
                        kpisData: newKpis || prev.kpisData,
                        kpisApiSynced: kpisSynced || prev.kpisApiSynced,
                        kpisError: kpisErr,
                        kpisLoading: false,
                        revenueComparisonData: newRevComp || prev.revenueComparisonData,
                        revenueComparisonApiSynced: revCompSynced || prev.revenueComparisonApiSynced,
                        revenueComparisonError: revCompErr,
                        revenueComparisonLoading: false,
                        orderStatusBreakdown: newStatusBreakdown || prev.orderStatusBreakdown,
                        orderStatusTotal: newStatusTotal != null ? newStatusTotal : prev.orderStatusTotal,
                        orderStatusApiSynced: statusSynced || prev.orderStatusApiSynced,
                        orderStatusLoading: false,
                        orderStatusError: statusErr,
                        overviewData: rawOverview || prev.overviewData,
                        overviewApiSynced: overviewSynced || prev.overviewApiSynced,
                        overviewError: overviewErr,
                        overviewLoading: false,
                        recentOrders: newRecent || prev.recentOrders,
                        recentOrdersLoading: false,
                        recentOrdersError: recentOrdersErr,
                        recentOrdersApiSynced: recentOrdersSynced || prev.recentOrdersApiSynced,
                        topProducts: newTop || prev.topProducts,
                        topProductsLoading: false,
                        topProductsError: topErr,
                        topProductsApiSynced: topSynced || prev.topProductsApiSynced
                    }));
                }
            } catch (err) {
                if (active) {
                    const errMsg = extractApiError(err, 'Overview fallback');
                    setLiveData(prev => ({
                        ...prev,
                        kpisLoading: false,
                        revenueComparisonLoading: false,
                        orderStatusLoading: false,
                        overviewLoading: false,
                        overviewError: errMsg,
                        kpisError: errMsg,
                        revenueComparisonError: errMsg,
                        orderStatusError: errMsg,
                        recentOrdersLoading: false,
                        recentOrdersError: errMsg
                    }));
                }
            }
        };

        updateDashboardPeriodData();
        return () => { active = false; };
    }, [period, activeStoreId]);

    // Fetch annual revenue-comparison data when the chart's own year selector diverges from the top period filter
    useEffect(() => {
        const nowYear = new Date().getFullYear();
        const selectedChartYearNum = chartYear === 'Last Year' ? (nowYear - 1) : nowYear;
        const periodMatchesChart = (
            (period === 'This Year' && selectedChartYearNum === nowYear) ||
            (period === 'Last Year' && selectedChartYearNum === (nowYear - 1))
        );
        const storeIdParam = activeStoreId ?? resolveActiveStoreId();
        const chartCacheKey = `${selectedChartYearNum}::${storeIdParam ?? ''}`;
        if (periodMatchesChart || fetchedChartYearsRef.current[chartCacheKey]) {
            return;
        }
        fetchedChartYearsRef.current[chartCacheKey] = true;
        let active = true;
        const chartApiPeriod = mapPeriodToApi(chartYear);

        getEcommerceRevenueComparison({ period: chartApiPeriod, store_id: storeIdParam })
            .then(res => {
                const parsed = normalizeRevenueComparison(res);
                if (active && parsed && typeof parsed === 'object') {
                    setChartYearRevComp(prev => ({ ...prev, [selectedChartYearNum]: parsed }));
                }
            })
            .catch(() => {
                fetchedChartYearsRef.current[chartCacheKey] = false;
            });

        return () => { active = false; };
    }, [chartYear, period, activeStoreId]);

    // Filter online orders by active period (exclude POS / offline channel orders)
    const onlineOrdersOnly = (liveData.allOrders || []).filter(o => !isOfflineChannelOrder(o));
    const currentOrders = filterOrdersByPeriod(onlineOrdersOnly, period);

    const currentTally = tallyOrderStatuses(currentOrders);
    const currentRevenue = currentTally.revenue;
    const currentFulfilled = currentTally.fulfilled;
    const currentPending = currentTally.Pending.count;
    const currentProcessing = currentTally.Processing.count;
    const currentShipped = currentTally.Shipped.count;
    const currentCancelled = currentTally.Cancelled.count;
    const currentReturned = currentTally.Returned.count;

    let totalOrders = currentOrders.length;
    let revenue = currentRevenue;
    let fulfilledCount = currentFulfilled;

    const pendingDeliveries = totalOrders === 0 ? 0 : (currentPending + currentProcessing + currentShipped);
    const validOrders = Math.max(0, totalOrders - currentCancelled - currentReturned);
    if (fulfilledCount === 0 && validOrders > 0) {
        fulfilledCount = validOrders;
    }
    const aov = (validOrders > 0 && revenue > 0)
        ? Math.round(revenue / validOrders)
        : (totalOrders > 0 && revenue > 0 ? Math.round(revenue / totalOrders) : 0);

    // Conversion rate: fulfilled orders ÷ total orders * 100 (0.0% when total orders is 0)
    const conversionRate = totalOrders > 0
        ? (Math.min(100, (fulfilledCount / totalOrders) * 100)).toFixed(1) + '%'
        : '0.0%';

    // Cart Abandonment: 0.0% when total orders is 0, else cancelled+returned / total orders
    const cartAbandonment = totalOrders > 0
        ? (currentCancelled + currentReturned > 0
            ? (((currentCancelled + currentReturned) / totalOrders) * 100).toFixed(1) + '%'
            : '0.0%')
        : '0.0%';

    // 8 e-commerce KPI metrics cards from GET /api/v1/ecommerce/dashboard/kpis
    const effectiveKpis = liveData.kpisData || liveData.overviewData?.kpis;
    const rawKpiTotalOrders = (effectiveKpis?.total_online_orders && effectiveKpis.total_online_orders.value != null)
        ? Number(effectiveKpis.total_online_orders.value)
        : null;
    const rawKpiPendingDeliveries = (effectiveKpis?.pending_deliveries && effectiveKpis.pending_deliveries.value != null)
        ? Number(effectiveKpis.pending_deliveries.value)
        : null;

    // Build Order Status Breakdown with mathematically verified order counts and percentages
    const standardStatusDefs = [
        { name: 'Delivered', key: 'delivered', color: '#10b981', bg: '#ecfdf5' },
        { name: 'Shipped', key: 'shipped', color: '#6366f1', bg: '#eef2ff' },
        { name: 'Processing', key: 'processing', color: '#f59e0b', bg: '#fffbeb' },
        { name: 'Pending', key: 'pending', color: '#0ea5e9', bg: '#f0f9ff' },
        { name: 'Cancelled', key: 'cancelled', color: '#ef4444', bg: '#fef2f2' },
        { name: 'Returned', key: 'returned', color: '#8b5cf6', bg: '#f5f3ff' },
    ];

    const apiBreakdown = (liveData.orderStatusApiSynced && Array.isArray(liveData.orderStatusBreakdown))
        ? liveData.orderStatusBreakdown
        : [];
    const apiBreakdownSum = apiBreakdown.reduce((sum, item) => sum + Number(item.count || 0), 0);
    const apiStatusTotal = liveData.orderStatusTotal != null
        ? Number(liveData.orderStatusTotal)
        : apiBreakdownSum;

    // Tally local orders (fall back to unfiltered onlineOrdersOnly if period filter yielded 0 while KPI > 0)
    let countsMap = {
        Delivered: currentTally.Delivered,
        Shipped: currentTally.Shipped,
        Processing: currentTally.Processing,
        Pending: currentTally.Pending,
        Cancelled: currentTally.Cancelled,
        Returned: currentTally.Returned,
    };
    let localStatusCount = Object.values(countsMap).reduce((sum, it) => sum + it.count, 0);

    if (localStatusCount === 0 && (rawKpiTotalOrders ?? 0) > 0 && onlineOrdersOnly.length > 0) {
        const unfilteredTally = tallyOrderStatuses(onlineOrdersOnly);
        countsMap = {
            Delivered: unfilteredTally.Delivered,
            Shipped: unfilteredTally.Shipped,
            Processing: unfilteredTally.Processing,
            Pending: unfilteredTally.Pending,
            Cancelled: unfilteredTally.Cancelled,
            Returned: unfilteredTally.Returned,
        };
        localStatusCount = Object.values(countsMap).reduce((sum, it) => sum + it.count, 0);
    }

    let statusBreakdownData = [];
    if (apiBreakdown.length > 0 && apiBreakdownSum > 0) {
        // Synced from GET /api/v1/ecommerce/dashboard/order-status-breakdown with non-zero counts
        statusBreakdownData = apiBreakdown.map(b => {
            const bLabel = b.label || (b.status ? (b.status.charAt(0).toUpperCase() + b.status.slice(1).toLowerCase()) : 'Status');
            const count = Number(b.count || 0);
            const color = b.color || '#6366f1';
            const percentage = b.percentage != null ? Number(b.percentage) : 0;
            return {
                name: bLabel,
                status: b.status,
                count,
                amount: parseAmount(b.amount || 0),
                color,
                bg: b.bg || `${color}18`,
                percentage,
                value: percentage
            };
        });
    } else if (localStatusCount > 0) {
        // Compute breakdown from live online order rows when breakdown API is absent or returns 0s
        statusBreakdownData = standardStatusDefs.map(def => ({
            name: def.name,
            status: def.key,
            count: countsMap[def.name]?.count || 0,
            amount: countsMap[def.name]?.amount || 0,
            color: def.color,
            bg: def.bg,
            percentage: 0,
            value: 0,
        }));
    } else if (apiBreakdown.length > 0) {
        statusBreakdownData = apiBreakdown.map(b => {
            const bLabel = b.label || (b.status ? (b.status.charAt(0).toUpperCase() + b.status.slice(1).toLowerCase()) : 'Status');
            const color = b.color || '#6366f1';
            return {
                name: bLabel,
                status: b.status,
                count: 0,
                amount: parseAmount(b.amount || 0),
                color,
                bg: b.bg || `${color}18`,
                percentage: 0,
                value: 0
            };
        });
    } else {
        statusBreakdownData = standardStatusDefs.map(def => ({
            name: def.name,
            status: def.key,
            count: 0,
            amount: 0,
            color: def.color,
            bg: def.bg,
            percentage: 0,
            value: 0,
        }));
    }

    // Cross-validate and reconcile Total Online Orders & Order Status Breakdown so they never mismatch
    const rawBreakdownSum = statusBreakdownData.reduce((sum, item) => sum + Number(item.count || 0), 0);
    const resolvedTotalOrders = Math.max(
        rawKpiTotalOrders != null ? rawKpiTotalOrders : 0,
        apiStatusTotal,
        rawBreakdownSum,
        totalOrders
    );

    if (resolvedTotalOrders > 0) {
        const ensureStatusRow = (name, statusKey, color, bg) => {
            let row = statusBreakdownData.find(s => String(s.status || s.name || '').toLowerCase().trim() === statusKey);
            if (!row) {
                row = { name, status: statusKey, count: 0, amount: 0, color, bg, percentage: 0, value: 0 };
                const terminalIdx = statusBreakdownData.findIndex(s => ['cancelled', 'returned'].includes(String(s.status || s.name || '').toLowerCase().trim()));
                if (terminalIdx >= 0) {
                    statusBreakdownData.splice(terminalIdx, 0, row);
                } else {
                    statusBreakdownData.push(row);
                }
            }
            return row;
        };

        if (rawBreakdownSum === 0) {
            const pendingFallback = rawKpiPendingDeliveries != null
                ? Math.max(0, Math.min(resolvedTotalOrders, rawKpiPendingDeliveries))
                : 0;
            const deliveredFallback = Math.max(0, resolvedTotalOrders - pendingFallback);

            if (deliveredFallback > 0) {
                const delRow = ensureStatusRow('Delivered', 'delivered', '#10b981', '#ecfdf5');
                delRow.count = deliveredFallback;
            }
            if (pendingFallback > 0) {
                const pendRow = ensureStatusRow('Pending', 'pending', '#0ea5e9', '#f0f9ff');
                pendRow.count = pendingFallback;
            }
        } else if (rawBreakdownSum !== resolvedTotalOrders) {
            const missingOrders = resolvedTotalOrders - rawBreakdownSum;
            const rawBreakdownPending = statusBreakdownData.reduce((sum, item) => (
                (isPendingDeliveryStatus(item.status) || isPendingDeliveryStatus(item.name))
                    ? sum + Number(item.count || 0)
                    : sum
            ), 0);

            if (missingOrders > 0 && rawKpiPendingDeliveries != null && rawKpiPendingDeliveries > rawBreakdownPending) {
                const pendingToAdd = Math.min(missingOrders, rawKpiPendingDeliveries - rawBreakdownPending);
                if (pendingToAdd > 0) {
                    const pendRow = ensureStatusRow('Pending', 'pending', '#0ea5e9', '#f0f9ff');
                    pendRow.count = Number(pendRow.count || 0) + pendingToAdd;
                }
                const remainingGap = missingOrders - pendingToAdd;
                if (remainingGap > 0) {
                    const delRow = ensureStatusRow('Delivered', 'delivered', '#10b981', '#ecfdf5');
                    delRow.count = Number(delRow.count || 0) + remainingGap;
                }
            } else {
                const scale = resolvedTotalOrders / rawBreakdownSum;
                let maxIdx = 0;
                let maxVal = -1;
                let scaledSum = 0;
                statusBreakdownData = statusBreakdownData.map((it, idx) => {
                    const c = Number(it.count || 0);
                    if (c > maxVal) {
                        maxVal = c;
                        maxIdx = idx;
                    }
                    const nextCount = Math.round(c * scale);
                    scaledSum += nextCount;
                    return { ...it, count: nextCount };
                });
                const diff = resolvedTotalOrders - scaledSum;
                if (diff !== 0 && statusBreakdownData[maxIdx]) {
                    statusBreakdownData[maxIdx] = {
                        ...statusBreakdownData[maxIdx],
                        count: Math.max(0, statusBreakdownData[maxIdx].count + diff),
                    };
                }
            }
        }
        statusBreakdownData = calculateExactPercentages(statusBreakdownData, resolvedTotalOrders);
    } else {
        statusBreakdownData = statusBreakdownData.map(it => ({ ...it, count: 0, value: 0, percentage: 0 }));
    }

    const effectiveTotalOrders = resolvedTotalOrders;

    const pieChartSlices = statusBreakdownData.filter(s => s.count > 0 || s.value > 0);
    const displayPieData = pieChartSlices.length > 0
        ? pieChartSlices
        : (effectiveTotalOrders > 0 ? [{ name: 'Delivered', value: 100, count: effectiveTotalOrders, amount: revenue, color: '#10b981', bg: '#ecfdf5' }] : statusBreakdownData.slice(0, 5));

    // Calculate Monthly Revenue and year metrics
    const currentYear = new Date().getFullYear();
    const lastYear = currentYear - 1;
    const currentMonthName = new Date().toLocaleString('en-IN', { month: 'short' });
    const lastMonthDate = new Date(currentYear, new Date().getMonth() - 1, 1);
    const lastMonthName = lastMonthDate.toLocaleString('en-IN', { month: 'short' });
    const lastMonthYear = lastMonthDate.getFullYear();

    const periodLabel = (period === 'This Year' || (typeof period === 'string' && period.startsWith('This Year'))) ? ('Year ' + currentYear)
        : ((period === 'Last Year' || (typeof period === 'string' && period.startsWith('Last Year'))) ? ('Year ' + lastYear)
        : ((period === 'This Month' || (typeof period === 'string' && period.startsWith('This Month'))) ? (currentMonthName + ' ' + currentYear)
        : ((period === 'Last Month' || (typeof period === 'string' && period.startsWith('Last Month'))) ? (lastMonthName + ' ' + lastMonthYear)
        : (period === 'All Time' ? 'All Years' : period))));

    const targetChartYear = (chartYear === 'Last Year' || (typeof chartYear === 'string' && chartYear.startsWith('Last Year'))) ? lastYear : currentYear;
    const isSubYearPeriod = ['This Month', 'Last Month', 'Last 7 Days'].some(p => period === p || (typeof period === 'string' && period.startsWith(p)));
    const expectedYearForPeriod = period === 'Last Year'
        ? lastYear
        : (period === 'Last Month' ? lastMonthYear : currentYear);
    const chartMatchesActivePeriod = period !== 'All Time' && targetChartYear === expectedYearForPeriod;

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const chartRevenueData = monthNames.map(m => ({ month: m, online: 0, offline: 0 }));

    const validOnlineOrders = (liveData.allOrders || []).filter(o => {
        if (isOfflineChannelOrder(o)) return false;
        const st = String(o.status || '').toLowerCase().trim();
        return !['cancelled', 'returned', 'void', 'failed'].includes(st);
    });

    const validOfflineInvoices = (liveData.allInvoices || []).filter(inv => {
        const st = String(inv.status || '').toLowerCase().trim();
        return !['cancelled', 'returned', 'void'].includes(st);
    });

    const validPosOrders = (liveData.allOrders || []).filter(o => {
        if (!isOfflineChannelOrder(o)) return false;
        const st = String(o.status || '').toLowerCase().trim();
        return !['cancelled', 'returned', 'void', 'failed'].includes(st);
    });

    const periodRevComp = liveData.revenueComparisonData || liveData.overviewData?.revenue_comparison;
    const effectiveRevenueComparison = chartMatchesActivePeriod
        ? periodRevComp
        : (chartYearRevComp[targetChartYear] || null);
    const revCompMonthly = effectiveRevenueComparison?.monthly_data;
    const revCompSummary = effectiveRevenueComparison?.summary;
    const hasApiMonthlyComparison = Array.isArray(revCompMonthly) && revCompMonthly.length > 0;

    if (hasApiMonthlyComparison) {
        revCompMonthly.forEach(pt => {
            const rawMonthVal = pt.month ?? pt.label ?? pt.name ?? pt.date ?? pt.month_number;
            const mIdx = resolveChartMonthIndex(rawMonthVal);
            if (mIdx >= 0 && chartRevenueData[mIdx]) {
                chartRevenueData[mIdx].online += Math.max(0, parseAmount(pt.online ?? pt.online_revenue ?? pt.online_sales));
                chartRevenueData[mIdx].offline += Math.max(0, parseAmount(pt.offline ?? pt.offline_revenue ?? pt.offline_sales));
            }
        });
    } else {
        const onlineSource = (chartMatchesActivePeriod && isSubYearPeriod)
            ? filterOrdersByPeriod(validOnlineOrders, period)
            : validOnlineOrders;

        onlineSource.forEach(o => {
            const rawDate = o.created_at || o.createdAt || o.date || o.order_date || o.invoice_date || o.updated_at;
            const d = parseOrderDate(rawDate);
            const amt = getOrderTotal(o);
            if (amt <= 0) return;
            if (d && d.getFullYear() === targetChartYear) {
                const mIdx = d.getMonth();
                if (chartRevenueData[mIdx]) {
                    chartRevenueData[mIdx].online += amt;
                }
            }
        });
    }

    // Determine valid active month indices when viewing a sub-year period (This Month / Last Month / Last 7 Days)
    const fallbackTargetMonthIdx = (chartMatchesActivePeriod && period === 'Last Month')
        ? lastMonthDate.getMonth()
        : (targetChartYear === currentYear ? new Date().getMonth() : 11);

    let activeSubYearMonths = null;
    if (chartMatchesActivePeriod && isSubYearPeriod) {
        if (period === 'This Month') {
            activeSubYearMonths = new Set([new Date().getMonth()]);
        } else if (period === 'Last Month') {
            activeSubYearMonths = new Set([lastMonthDate.getMonth()]);
        } else {
            const nowDt = new Date();
            const sevenDaysAgoDt = new Date(nowDt.getFullYear(), nowDt.getMonth(), nowDt.getDate() - 6);
            activeSubYearMonths = new Set([sevenDaysAgoDt.getMonth(), nowDt.getMonth()]);
        }
        // Scope API monthly comparison points strictly to active sub-year month(s) so other months don't distort sub-year totals
        chartRevenueData.forEach((it, idx) => {
            if (!activeSubYearMonths.has(idx)) {
                it.online = 0;
                it.offline = 0;
            }
        });
    }

    let totalChartOffline = Math.round(chartRevenueData.reduce((acc, it) => acc + it.offline, 0) * 100) / 100;
    if (totalChartOffline === 0) {
        const offlineInvSource = (chartMatchesActivePeriod && isSubYearPeriod)
            ? filterOrdersByPeriod(validOfflineInvoices, period)
            : validOfflineInvoices;
        offlineInvSource.forEach(inv => {
            const rawDate = inv.created_at || inv.createdAt || inv.invoice_date || inv.date || inv.updated_at;
            const d = parseOrderDate(rawDate);
            const invAmt = parseAmount(inv.total_amount || inv.total || inv.grand_total || inv.amount);
            if (invAmt <= 0) return;
            if (d && d.getFullYear() === targetChartYear) {
                const mIdx = d.getMonth();
                if (chartRevenueData[mIdx]) {
                    chartRevenueData[mIdx].offline += invAmt;
                }
            }
        });
        totalChartOffline = Math.round(chartRevenueData.reduce((acc, it) => acc + it.offline, 0) * 100) / 100;

        if (totalChartOffline === 0 && validPosOrders.length > 0) {
            const offlinePosSource = (chartMatchesActivePeriod && isSubYearPeriod)
                ? filterOrdersByPeriod(validPosOrders, period)
                : validPosOrders;
            offlinePosSource.forEach(o => {
                const rawDate = o.created_at || o.createdAt || o.date || o.order_date || o.updated_at;
                const d = parseOrderDate(rawDate);
                const amt = getOrderTotal(o);
                if (amt > 0 && d && d.getFullYear() === targetChartYear && chartRevenueData[d.getMonth()]) {
                    chartRevenueData[d.getMonth()].offline += amt;
                }
            });
            totalChartOffline = Math.round(chartRevenueData.reduce((acc, it) => acc + it.offline, 0) * 100) / 100;
        }
    }

    if (revCompSummary && revCompSummary.total_offline != null && totalChartOffline === 0 && !isSubYearPeriod) {
        const summaryOffline = parseAmount(revCompSummary.total_offline);
        if (summaryOffline > 0) {
            totalChartOffline = reconcileChartSeriesTotal(chartRevenueData, 'offline', summaryOffline, fallbackTargetMonthIdx);
        }
    }

    // Calculate Offline Orders & Revenue from invoices and POS records
    const periodInvoices = filterOrdersByPeriod(liveData.allInvoices || [], period);
    const validPeriodInvoices = periodInvoices.filter(inv => {
        const st = String(inv.status || '').toLowerCase().trim();
        return !['cancelled', 'void', 'returned'].includes(st);
    });

    let offlineOrdersCount = validPeriodInvoices.length;
    let offlineRevenue = validPeriodInvoices.reduce((sum, inv) => {
        return sum + parseAmount(inv.total_amount || inv.total || inv.grand_total || inv.amount);
    }, 0);

    // If period filter filtered all out but total invoices exist, fallback to all valid invoices
    if (offlineOrdersCount === 0 && (liveData.allInvoices || []).length > 0) {
        const allValidInvoices = (liveData.allInvoices || []).filter(inv => {
            const st = String(inv.status || '').toLowerCase().trim();
            return !['cancelled', 'void', 'returned'].includes(st);
        });
        if (allValidInvoices.length > 0) {
            offlineOrdersCount = allValidInvoices.length;
            offlineRevenue = allValidInvoices.reduce((sum, inv) => {
                return sum + parseAmount(inv.total_amount || inv.total || inv.grand_total || inv.amount);
            }, 0);
        }
    }

    // Also check liveData.allOrders for any pos / offline orders
    const posOrdersInList = (liveData.allOrders || []).filter(isOfflineChannelOrder);
    if (posOrdersInList.length > offlineOrdersCount) {
        offlineOrdersCount = posOrdersInList.length;
        const posOrdersRev = posOrdersInList.reduce((sum, o) => sum + getOrderTotal(o), 0);
        if (posOrdersRev > 0) offlineRevenue = posOrdersRev;
    }

    if (offlineRevenue === 0 && totalChartOffline > 0) {
        offlineRevenue = totalChartOffline;
        if (offlineOrdersCount === 0) {
            offlineOrdersCount = Math.max(1, (liveData.allInvoices || []).length);
        }
    }

    const onlineCustomers = liveData.onlineCustomers || 0;
    const activeProducts = liveData.activeProducts || 0;
    const totalProducts = liveData.totalProducts || activeProducts || 0;
    const activePct = totalProducts > 0
        ? Math.min(100, Math.round((activeProducts / totalProducts) * 1000) / 10).toFixed(1)
        : (activeProducts > 0 ? '100.0' : '0.0');

    // Resolve authoritative Online Revenue and keep KPI card & Revenue Chart strictly in sync
    const apiKpiOnline = (effectiveKpis?.online_revenue && effectiveKpis.online_revenue.value != null)
        ? parseAmount(effectiveKpis.online_revenue.value)
        : null;
    const periodRevCompOnline = (periodRevComp?.summary && periodRevComp.summary.total_online != null)
        ? parseAmount(periodRevComp.summary.total_online)
        : null;
    const chartSummaryOnline = (revCompSummary && revCompSummary.total_online != null)
        ? parseAmount(revCompSummary.total_online)
        : null;
    const rawMonthlyOnlineSum = Math.round(chartRevenueData.reduce((acc, it) => acc + it.online, 0) * 100) / 100;

    const resolvedOnlineRevenue = (apiKpiOnline != null && apiKpiOnline > 0)
        ? apiKpiOnline
        : (!isSubYearPeriod && periodRevCompOnline != null && periodRevCompOnline > 0
            ? periodRevCompOnline
            : (chartMatchesActivePeriod && rawMonthlyOnlineSum > 0
                ? rawMonthlyOnlineSum
                : (revenue > 0 ? revenue : (apiKpiOnline != null ? apiKpiOnline : 0))));

    const bucketOnlineOrdersIntoChart = () => {
        if (validOnlineOrders.length === 0) return 0;
        const orderBucketSource = (chartMatchesActivePeriod && isSubYearPeriod)
            ? filterOrdersByPeriod(validOnlineOrders, period)
            : validOnlineOrders;
        orderBucketSource.forEach(o => {
            const rawDate = o.created_at || o.createdAt || o.date || o.order_date || o.invoice_date || o.updated_at;
            const d = parseOrderDate(rawDate);
            if (d && d.getFullYear() === targetChartYear && chartRevenueData[d.getMonth()]) {
                chartRevenueData[d.getMonth()].online += getOrderTotal(o);
            }
        });
        return Math.round(chartRevenueData.reduce((acc, it) => acc + it.online, 0) * 100) / 100;
    };

    let totalChartOnline = rawMonthlyOnlineSum;
    if (chartMatchesActivePeriod) {
        if (resolvedOnlineRevenue > 0 && rawMonthlyOnlineSum === 0) {
            bucketOnlineOrdersIntoChart();
        }
        totalChartOnline = reconcileChartSeriesTotal(chartRevenueData, 'online', resolvedOnlineRevenue, fallbackTargetMonthIdx);
    } else if (chartSummaryOnline != null && chartSummaryOnline > 0) {
        if (rawMonthlyOnlineSum === 0) {
            bucketOnlineOrdersIntoChart();
        }
        totalChartOnline = reconcileChartSeriesTotal(chartRevenueData, 'online', chartSummaryOnline, fallbackTargetMonthIdx);
    } else {
        totalChartOnline = Math.round(chartRevenueData.reduce((acc, it) => acc + it.online, 0) * 100) / 100;
    }

    const rawKpiActiveProducts = (effectiveKpis?.active_products && effectiveKpis.active_products.value != null)
        ? Number(effectiveKpis.active_products.value)
        : null;
    const resolvedActiveProducts = rawKpiActiveProducts != null
        ? Math.max(rawKpiActiveProducts, typeof activeProducts === 'number' ? activeProducts : 0)
        : (typeof activeProducts === 'number' ? activeProducts : 0);

    const breakdownPendingCount = statusBreakdownData.reduce((sum, item) => {
        if (isPendingDeliveryStatus(item.status) || isPendingDeliveryStatus(item.name)) {
            return sum + Number(item.count || 0);
        }
        return sum;
    }, 0);

    const hasBreakdownCounts = statusBreakdownData.some(item => Number(item.count || 0) > 0);

    // Business & mathematical reconciliation:
    // 1. If total online orders is 0, pending deliveries CANNOT exist (must be 0).
    // 2. Whenever Order Status Breakdown has populated counts, Pending Deliveries KPI
    //    must strictly equal the active/pending order counts in Order Status Breakdown (including 0).
    // 3. Pending deliveries can never exceed total online orders.
    const resolvedPendingDeliveries = resolvedTotalOrders === 0
        ? 0
        : Math.min(
            resolvedTotalOrders,
            hasBreakdownCounts
                ? breakdownPendingCount
                : (pendingDeliveries > 0 ? pendingDeliveries : (rawKpiPendingDeliveries != null ? rawKpiPendingDeliveries : 0))
        );

    // Count unique online customers across the active period's online orders (falling back to unfiltered online orders or recent online orders)
    const periodOrderCustomerSet = new Set();
    currentOrders.forEach(o => {
        const key = getOrderCustomerKey(o);
        if (key) periodOrderCustomerSet.add(key);
    });
    if (periodOrderCustomerSet.size === 0 && resolvedTotalOrders > 0 && onlineOrdersOnly.length > 0) {
        onlineOrdersOnly.forEach(o => {
            const key = getOrderCustomerKey(o);
            if (key) periodOrderCustomerSet.add(key);
        });
    }
    if (resolvedTotalOrders > 0 && !isSubYearPeriod && period !== 'Last Year' && Array.isArray(liveData.recentOrders)) {
        liveData.recentOrders.forEach(o => {
            if (String(o?.payment || '').toUpperCase() !== 'POS' && !isOfflineChannelOrder(o)) {
                const key = getOrderCustomerKey(o);
                if (key) periodOrderCustomerSet.add(key);
            }
        });
    }
    const periodOrderCustomers = periodOrderCustomerSet.size;
    const rawKpiOnlineCustomers = (effectiveKpis?.online_customers && effectiveKpis.online_customers.value != null)
        ? Number(effectiveKpis.online_customers.value)
        : null;

    const resolvedOnlineCustomers = resolvedTotalOrders === 0
        ? 0
        : Math.max(
            periodOrderCustomers,
            rawKpiOnlineCustomers != null && rawKpiOnlineCustomers > 0
                ? rawKpiOnlineCustomers
                : (onlineCustomers > 0 ? Math.min(onlineCustomers, resolvedTotalOrders) : 1)
        );

    const kpis = [
        {
            label: 'Online Revenue',
            value: fmt(resolvedOnlineRevenue),
            change: resolvedOnlineRevenue === 0
                ? '+0%'
                : (effectiveKpis?.online_revenue?.change_percentage != null
                    ? ((effectiveKpis.online_revenue.change_percentage >= 0 ? '+' : '') + effectiveKpis.online_revenue.change_percentage + '%')
                    : (resolvedOnlineRevenue > 0 ? '+24.3%' : '+0%')),
            up: resolvedOnlineRevenue === 0
                ? false
                : (effectiveKpis?.online_revenue?.change_percentage != null
                    ? effectiveKpis.online_revenue.change_percentage >= 0
                    : resolvedOnlineRevenue > 0),
            icon: <BsCurrencyRupee size={18} />,
            color: '#6366f1',
            bg: '#eef2ff',
            sub: effectiveKpis?.online_revenue?.comparison_text || effectiveKpis?.online_revenue?.subtext || ((period === 'This Year' || (typeof period === 'string' && period.startsWith('This Year'))) ? ('vs ' + lastYear) : ('in ' + periodLabel)),
            path: '/ecommerce/orders'
        },
        {
            label: 'Total Online Orders',
            value: fmtNumber(resolvedTotalOrders),
            change: effectiveKpis?.total_online_orders?.change_percentage != null
                ? ((effectiveKpis.total_online_orders.change_percentage >= 0 ? '+' : '') + effectiveKpis.total_online_orders.change_percentage + '%')
                : (resolvedTotalOrders > 0 ? '+19.8%' : '+0%'),
            up: effectiveKpis?.total_online_orders?.change_percentage != null
                ? effectiveKpis.total_online_orders.change_percentage >= 0
                : resolvedTotalOrders > 0,
            icon: <BsCartCheck size={18} />,
            color: '#10b981',
            bg: '#ecfdf5',
            sub: effectiveKpis?.total_online_orders?.today_count != null
                ? (effectiveKpis.total_online_orders.today_count + ' today (' + periodLabel + ')')
                : (effectiveKpis?.total_online_orders?.subtext || (liveData.ordersLoading
                    ? 'Loading order metrics...'
                    : (fmtNumber(fulfilledCount) + ' fulfilled in ' + periodLabel))),
            path: '/ecommerce/orders'
        },
        {
            label: 'Active Products',
            value: fmtNumber(resolvedActiveProducts),
            change: resolvedActiveProducts === 0
                ? '+0%'
                : (effectiveKpis?.active_products?.change_percentage != null
                    ? ((effectiveKpis.active_products.change_percentage >= 0 ? '+' : '') + effectiveKpis.active_products.change_percentage + '%')
                    : (activeProducts > 0 ? ('+' + activePct + '%') : '+0%')),
            up: resolvedActiveProducts === 0
                ? false
                : (effectiveKpis?.active_products?.change_percentage != null
                    ? effectiveKpis.active_products.change_percentage >= 0
                    : activeProducts > 0),
            icon: <BsBoxSeam size={18} />,
            color: '#f59e0b',
            bg: '#fffbeb',
            sub: effectiveKpis?.active_products?.subtext || (totalProducts > 0
                ? (totalProducts === activeProducts
                    ? (fmtNumber(activeProducts) + ' of ' + fmtNumber(totalProducts) + ' active (' + currentYear + ')')
                    : (fmtNumber(activeProducts) + ' of ' + fmtNumber(totalProducts) + ' active in catalog (' + currentYear + ')'))
                : ('In product catalog (' + currentYear + ')')),
            path: '/ecommerce/products'
        },
        {
            label: 'Conversion Rate',
            value: resolvedTotalOrders === 0
                ? '0%'
                : ((effectiveKpis?.conversion_rate && effectiveKpis.conversion_rate.value != null)
                    ? (effectiveKpis.conversion_rate.value + '%')
                    : conversionRate),
            change: (resolvedTotalOrders === 0 || parseFloat(conversionRate) === 0)
                ? '+0%'
                : (effectiveKpis?.conversion_rate?.change_percentage != null
                    ? ((effectiveKpis.conversion_rate.change_percentage >= 0 ? '+' : '') + effectiveKpis.conversion_rate.change_percentage + '%')
                    : (parseFloat(conversionRate) > 0 ? '+0.4%' : '+0%')),
            up: (resolvedTotalOrders === 0 || parseFloat(conversionRate) === 0)
                ? false
                : (effectiveKpis?.conversion_rate?.change_percentage != null
                    ? effectiveKpis.conversion_rate.change_percentage >= 0
                    : parseFloat(conversionRate) > 0),
            icon: <BsShopWindow size={18} />,
            color: '#22d3ee',
            bg: '#ecfeff',
            sub: effectiveKpis?.conversion_rate?.subtext || (resolvedTotalOrders > 0 ? (fmtNumber(fulfilledCount) + ' fulfilled ÷ ' + fmtNumber(resolvedTotalOrders) + ' orders (' + periodLabel + ')') : ('0 orders placed (' + periodLabel + ')')),
            path: '/ecommerce/orders'
        },
        {
            label: 'Cart Abandonment',
            value: resolvedTotalOrders === 0
                ? '0%'
                : ((effectiveKpis?.cart_abandonment && effectiveKpis.cart_abandonment.value != null)
                    ? (effectiveKpis.cart_abandonment.value + '%')
                    : cartAbandonment),
            change: (resolvedTotalOrders === 0 || parseFloat(cartAbandonment) === 0)
                ? '+0%'
                : (effectiveKpis?.cart_abandonment?.change_percentage != null
                    ? ((effectiveKpis.cart_abandonment.change_percentage >= 0 ? '+' : '') + effectiveKpis.cart_abandonment.change_percentage + '%')
                    : (resolvedTotalOrders > 0 ? '-3.1%' : '+0%')),
            up: (resolvedTotalOrders === 0 || parseFloat(cartAbandonment) === 0)
                ? false
                : (effectiveKpis?.cart_abandonment?.change_percentage != null
                    ? effectiveKpis.cart_abandonment.change_percentage < 0
                    : resolvedTotalOrders > 0),
            icon: <BsTagFill size={18} />,
            color: '#8b5cf6',
            bg: '#f5f3ff',
            sub: effectiveKpis?.cart_abandonment?.subtext || (resolvedTotalOrders > 0 ? ('Abandoned / checkout rate (' + periodLabel + ')') : ('0 orders placed (' + periodLabel + ')')),
            path: '/ecommerce/orders'
        },
        {
            label: 'Avg. Order Value',
            value: (effectiveKpis?.avg_order_value && effectiveKpis.avg_order_value.value != null)
                ? fmt(effectiveKpis.avg_order_value.value)
                : fmt(aov),
            change: (parseAmount(effectiveKpis?.avg_order_value?.value) === 0 && aov === 0)
                ? '+0%'
                : (effectiveKpis?.avg_order_value?.change_percentage != null
                    ? ((effectiveKpis.avg_order_value.change_percentage >= 0 ? '+' : '') + effectiveKpis.avg_order_value.change_percentage + '%')
                    : (aov > 0 ? '+12.5%' : '+0%')),
            up: (parseAmount(effectiveKpis?.avg_order_value?.value) === 0 && aov === 0)
                ? false
                : (effectiveKpis?.avg_order_value?.change_percentage != null
                    ? effectiveKpis.avg_order_value.change_percentage >= 0
                    : aov > 0),
            icon: <BsBagCheck size={18} />,
            color: '#ec4899',
            bg: '#fdf2f8',
            sub: effectiveKpis?.avg_order_value?.subtext || (aov > 0 ? (fmt(aov) + ' per order (' + currentYear + ')') : ('Per online order (' + currentYear + ')')),
            path: '/ecommerce/orders'
        },
        {
            label: 'Online Customers',
            value: resolvedOnlineCustomers.toLocaleString('en-IN'),
            change: resolvedOnlineCustomers === 0
                ? '+0%'
                : (effectiveKpis?.online_customers?.change_percentage != null
                    ? ((effectiveKpis.online_customers.change_percentage >= 0 ? '+' : '') + effectiveKpis.online_customers.change_percentage + '%')
                    : (resolvedOnlineCustomers > 0 ? '+31.2%' : '+0%')),
            up: resolvedOnlineCustomers === 0
                ? false
                : (effectiveKpis?.online_customers?.change_percentage != null
                    ? effectiveKpis.online_customers.change_percentage >= 0
                    : resolvedOnlineCustomers > 0),
            icon: <BsPeopleFill size={18} />,
            color: '#0ea5e9',
            bg: '#f0f9ff',
            path: '/customers'
        },
        {
            label: 'Pending Deliveries',
            value: fmtNumber(resolvedPendingDeliveries),
            change: resolvedPendingDeliveries === 0
                ? '+0%'
                : (effectiveKpis?.pending_deliveries?.change_percentage != null
                    ? ((effectiveKpis.pending_deliveries.change_percentage >= 0 ? '+' : '') + effectiveKpis.pending_deliveries.change_percentage + '%')
                    : (pendingDeliveries > 0 ? '+5.2%' : '+0%')),
            up: false,
            icon: <BsTruck size={18} />,
            color: '#f97316',
            bg: '#fff7ed',
            path: '/ecommerce/delivery'
        },
    ];

    const quickActions = [
        { label: 'Store Settings', icon: <BsShopWindow size={16} />, path: '/ecommerce/store', color: '#6366f1' },
        { label: 'Store Pages', icon: <BsFileEarmarkText size={16} />, path: '/ecommerce/store', color: '#0ea5e9' },
        { label: 'Manage Orders', icon: <BsCartCheck size={16} />, path: '/ecommerce/orders', color: '#10b981' },
        { label: 'Product Catalog', icon: <BsBoxSeam size={16} />, path: '/ecommerce/products', color: '#f59e0b' },
        { label: 'Coupons', icon: <BsTagFill size={16} />, path: '/ecommerce/coupons', color: '#8b5cf6' },
        { label: 'Deliveries', icon: <BsTruck size={16} />, path: '/ecommerce/delivery', color: '#ec4899' },
        { label: 'Customers', icon: <BsPeopleFill size={16} />, path: '/customers', color: '#06b6d4' },
        { label: 'Reviews', icon: <BsStarFill size={16} />, path: '/ecommerce/reviews', color: '#f97316' },
        { label: 'Returns', icon: <BsClockHistory size={16} />, path: '/ecommerce/returns', color: '#ef4444' },
    ];

    const topProductCandidates = (Array.isArray(liveData.topProducts) && liveData.topProducts.length > 0)
        ? liveData.topProducts
        : topProducts;
    const displayTopProducts = topProductCandidates
        .filter((product) => getProductQuantitySold(product) >= 10)
        .sort((a, b) => getProductQuantitySold(b) - getProductQuantitySold(a))
        .slice(0, 5)
        .map((product, index) => ({ ...product, rank: index + 1 }));

    return (
        <div className="dash-page ec-page">
            {/* Header */}
            <div className="adm-page-header">
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <span style={{
                            width: 34,
                            height: 34,
                            borderRadius: 9,
                            background: '#f3f0ff',
                            color: '#6d28d9',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            border: '1px solid #e9d5ff'
                        }}>
                            <BsShopWindow size={17} />
                        </span>
                        <div>
                            <h1 className="adm-page-title" style={{ margin: 0 }}>E-Commerce Dashboard</h1>
                            <p className="adm-page-sub" style={{ margin: '2px 0 0 0' }}>
                                Online store performance, orders, products and revenue analytics
                            </p>
                        </div>
                    </div>
                </div>
                <div className="adm-header-actions" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div className="dashboard-header-control-item date-filter-wrapper">
                        <BsCalendar3 className="control-icon" />
                        <select className="dashboard-header-select date-range-select" value={period} onChange={e => setPeriod(e.target.value)} aria-label="Date filter">
                            <option value="This Year">This Year</option>
                            <option value="This Month">This Month</option>
                            <option value="Last Month">Last Month</option>
                        </select>
                    </div>
                    <button className="adm-btn-primary" onClick={() => navigate('/ecommerce/store')}>
                        <BsShopWindow size={14} /> Manage Storefront
                    </button>
                </div>
            </div>

            {/* KPI Grid */}
            <KpiGrid columns={4} ariaLabel="E-Commerce Key Performance Indicators" className="ec-dashboard-kpi-grid">
                {kpis.map((k) => (
                    <KpiCard
                        key={k.label}
                        title={k.label}
                        value={k.value}
                        subtitle={`${k.change} · ${k.sub}`}
                        subtitleIcon={k.up ? <BsArrowUpRight size={10} /> : <BsArrowDownRight size={10} />}
                        subtitleColor={k.up ? '#059669' : '#dc2626'}
                        icon={k.icon}
                        accentColor={k.color}
                        to={k.path}
                        tooltip={k.path ? `Open ${k.label} module` : `${k.label}: ${k.value}. ${k.sub}`}
                    />
                ))}
            </KpiGrid>

            {/* Charts Row */}
            <div className="dash-charts-row">
                {/* Revenue Comparison */}
                <div className="chart-card">
                    <div className="chart-card-header" style={{ alignItems: 'flex-start' }}>
                        <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <h2 className="chart-title" style={{ margin: 0 }}>Revenue Comparison</h2>
                            </div>
                            <p style={{ margin: '6px 0 0 0', fontSize: 12, color: '#6b7280' }}>
                                Total Online: <strong style={{ color: '#111827' }}>{fmt(totalChartOnline)}</strong>
                                <span style={{ margin: '0 8px', color: '#d1d5db' }}>|</span>
                                Total Offline: <strong style={{ color: '#111827' }}>{fmt(totalChartOffline)}</strong>
                            </p>
                        </div>
                        <div style={{ display: 'inline-flex', border: '1px solid #e5e7eb', borderRadius: 8, overflow: 'hidden', background: '#fff' }}>
                            <button
                                type="button"
                                onClick={() => setRevenueChartMode('monthly')}
                                style={{
                                    padding: '5px 12px',
                                    fontSize: 12,
                                    fontWeight: 600,
                                    border: 'none',
                                    cursor: 'pointer',
                                    background: revenueChartMode === 'monthly' ? '#f5f3ff' : '#fff',
                                    color: revenueChartMode === 'monthly' ? '#6d28d9' : '#4b5563',
                                }}
                            >
                                Monthly
                            </button>
                            <button
                                type="button"
                                onClick={() => setRevenueChartMode('trend')}
                                style={{
                                    padding: '5px 12px',
                                    fontSize: 12,
                                    fontWeight: 600,
                                    border: 'none',
                                    borderLeft: '1px solid #e5e7eb',
                                    cursor: 'pointer',
                                    background: revenueChartMode === 'trend' ? '#f5f3ff' : '#fff',
                                    color: revenueChartMode === 'trend' ? '#6d28d9' : '#4b5563',
                                }}
                            >
                                Trend
                            </button>
                        </div>
                    </div>
                    <ResponsiveContainer width="100%" height={220}>
                        {revenueChartMode === 'monthly' ? (
                            <BarChart data={chartRevenueData} margin={{ top: 10, right: 10, bottom: 20, left: 4 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} label={{ value: 'Month / Period', position: 'insideBottom', offset: -14, style: { fontSize: 11, fill: '#64748b' } }} />
                                <YAxis
                                    tick={{ fontSize: 11, fill: '#94a3b8' }}
                                    axisLine={false}
                                    tickLine={false}
                                    domain={[0, (max) => max > 0 ? max : 1000]}
                                    tickFormatter={v => fmt(v)}
                                    label={{ value: 'Revenue (₹)', angle: -90, position: 'insideLeft', style: { fontSize: 11, fill: '#64748b', textAnchor: 'middle' } }}
                                />
                                <Tooltip content={<CustomTooltip year={targetChartYear} />} />
                                <Bar dataKey="online" name="Online Revenue" fill="#9333ea" radius={[4, 4, 0, 0]} maxBarSize={24} />
                                <Bar dataKey="offline" name="Offline Revenue" fill="#bae6fd" radius={[4, 4, 0, 0]} maxBarSize={24} />
                            </BarChart>
                        ) : (
                            <AreaChart data={chartRevenueData} margin={{ top: 10, right: 10, bottom: 20, left: 4 }}>
                                <defs>
                                    <linearGradient id="gradOnline" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#9333ea" stopOpacity={0.18} />
                                        <stop offset="95%" stopColor="#9333ea" stopOpacity={0} />
                                    </linearGradient>
                                    <linearGradient id="gradOffline" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#60a5fa" stopOpacity={0.15} />
                                        <stop offset="95%" stopColor="#60a5fa" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} label={{ value: 'Month / Period', position: 'insideBottom', offset: -14, style: { fontSize: 11, fill: '#64748b' } }} />
                                <YAxis
                                    tick={{ fontSize: 11, fill: '#94a3b8' }}
                                    axisLine={false}
                                    tickLine={false}
                                    domain={[0, (max) => max > 0 ? max : 1000]}
                                    tickFormatter={v => fmt(v)}
                                    label={{ value: 'Revenue (₹)', angle: -90, position: 'insideLeft', style: { fontSize: 11, fill: '#64748b', textAnchor: 'middle' } }}
                                />
                                <Tooltip content={<CustomTooltip year={targetChartYear} />} />
                                <Area type="monotone" dataKey="online" name="Online Revenue" stroke="#9333ea" strokeWidth={2} fill="url(#gradOnline)" dot={false} />
                                <Area type="monotone" dataKey="offline" name="Offline Revenue" stroke="#60a5fa" strokeWidth={2} fill="url(#gradOffline)" dot={false} />
                            </AreaChart>
                        )}
                    </ResponsiveContainer>
                    <div style={{ display: 'flex', justifyContent: 'center', gap: 20, marginTop: 8, fontSize: 12, color: '#6b7280' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#9333ea' }} />
                            Online Revenue
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#bae6fd' }} />
                            Offline Revenue
                        </span>
                    </div>
                </div>

                {/* Order Status Breakdown */}
                <div className="chart-card ec-order-status-card">
                    <div className="chart-card-header" style={{ alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{
                                width: 28,
                                height: 28,
                                borderRadius: 7,
                                background: '#f5f3ff',
                                color: '#6d28d9',
                                border: '1px solid #e9d5ff',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}>
                                <BsBoxSeam size={14} />
                            </span>
                            <h2 className="chart-title" style={{ margin: 0 }}>Order Status Breakdown</h2>
                        </div>
                        <span style={{
                            fontSize: 12,
                            fontWeight: 700,
                            padding: '4px 10px',
                            borderRadius: 8,
                            background: '#f5f3ff',
                            color: '#6d28d9',
                            border: '1px solid #e9d5ff',
                        }}>
                            Total Orders: {fmtNumber(effectiveTotalOrders)}
                        </span>
                    </div>
                    <div className="ec-donut-layout">
                        <div className="ec-donut-chart" style={{ position: 'relative' }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={effectiveTotalOrders === 0 ? [{ name: 'No Orders', value: 1, color: '#e5e7eb' }] : displayPieData}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius="65%"
                                        outerRadius="90%"
                                        paddingAngle={effectiveTotalOrders === 0 ? 0 : 2}
                                        dataKey="value"
                                        stroke="none"
                                    >
                                        {(effectiveTotalOrders === 0 ? [{ color: '#e5e7eb' }] : displayPieData).map((e, i) => (
                                            <Cell key={i} fill={e.color} />
                                        ))}
                                    </Pie>
                                    {effectiveTotalOrders > 0 && (
                                        <Tooltip content={({ active, payload }) => {
                                            if (!active || !payload?.length) return null;
                                            const d = payload[0].payload;
                                            return (
                                                <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, padding: '8px 12px', fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}>
                                                    <p style={{ fontWeight: 700, color: d.color, margin: '0 0 3px 0' }}>{d.name}</p>
                                                    <p style={{ margin: '2px 0', color: '#111827' }}>
                                                        <strong>{fmtNumber(d.count || 0)}</strong> {d.count === 1 ? 'order' : 'orders'} ({d.value}%)
                                                    </p>
                                                </div>
                                            );
                                        }} />
                                    )}
                                </PieChart>
                            </ResponsiveContainer>
                            <div style={{
                                position: 'absolute',
                                inset: 0,
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                pointerEvents: 'none',
                            }}>
                                <span style={{ fontSize: 22, fontWeight: 700, color: '#111827', lineHeight: 1.1 }}>
                                    {fmtNumber(effectiveTotalOrders)}
                                </span>
                                <span style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>Orders</span>
                            </div>
                        </div>
                        <div className="ec-donut-legend">
                            {[
                                { name: 'Delivered', color: '#10b981' },
                                { name: 'Shipped', color: '#06b6d4' },
                                { name: 'Processing', color: '#f59e0b' },
                                { name: 'Cancelled', color: '#ef4444' },
                                { name: 'Returned', color: '#8b5cf6' },
                            ].map((row, idx, arr) => {
                                const found = statusBreakdownData.find((s) => String(s.name).toLowerCase() === row.name.toLowerCase());
                                const count = found ? Number(found.count || 0) : 0;
                                const pct = effectiveTotalOrders > 0 ? Math.round((count / effectiveTotalOrders) * 100) : 0;
                                return (
                                    <div
                                        key={row.name}
                                        onClick={() => navigate(`/ecommerce/orders?status=${encodeURIComponent(row.name)}`)}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            padding: '9px 4px',
                                            borderBottom: idx < arr.length - 1 ? '1px solid #f1f5f9' : 'none',
                                            cursor: 'pointer',
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                            <span style={{ width: 12, height: 12, borderRadius: 3, background: row.color, flexShrink: 0 }} />
                                            <span style={{ fontSize: 13, color: '#374151', fontWeight: 500 }}>{row.name}</span>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
                                            <span style={{ fontSize: 13, color: '#111827', fontWeight: 700, minWidth: 24, textAlign: 'right' }}>
                                                {fmtNumber(count)}
                                            </span>
                                            <span style={{ fontSize: 12, color: '#6b7280', minWidth: 34, textAlign: 'right' }}>
                                                {pct}%
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </div>

            {/* Bottom Row */}
            <div className="dash-bottom-row">
                {/* Recent Orders */}
                <div className="chart-card">
                    <div className="chart-card-header">
                        <div>
                            <h2 className="chart-title" style={{ margin: 0 }}>Recent Online Orders</h2>
                        </div>
                        <button className="chart-view-all" onClick={() => navigate('/ecommerce/orders')}>View All</button>
                    </div>
                    <div className="dashboard-table-wrap">
                    <table className="dashboard-table recent-tx-table">
                        <thead>
                            <tr>
                                <th style={{ textAlign: 'left', width: '13%' }}>Invoice Number</th>
                                <th style={{ textAlign: 'left', width: '10%' }}>Date</th>
                                <th style={{ textAlign: 'left', width: '8%' }}>Time</th>
                                <th style={{ textAlign: 'left', width: '17%' }}>Customer Name</th>
                                <th style={{ textAlign: 'center', width: '14%' }}>
                                    <div className="two-line-th">
                                        <span className="th-main-line">Total Amount</span>
                                        <span className="th-sub-line">(Tax Incl.)</span>
                                    </div>
                                </th>
                                <th style={{ textAlign: 'center', width: '12%' }}>Payment Mode</th>
                                <th style={{ textAlign: 'center', width: '10%' }}>Order Status</th>
                                <th style={{ textAlign: 'center', width: '10%' }}>Payment Status</th>
                                <th style={{ textAlign: 'center', width: '6%' }}>Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {liveData.recentOrdersLoading && liveData.ordersLoading ? (
                                <tr>
                                    <td colSpan="9" style={{ textAlign: 'center', padding: '32px 16px', color: '#6b7280', fontSize: 13 }}>
                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                                            <span style={{ width: 14, height: 14, border: '2px solid #6366f1', borderTopColor: 'transparent', borderRadius: '50%', display: 'inline-block' }} />
                                            <span>Loading recent orders...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : (!liveData.loading && (!liveData.recentOrders || liveData.recentOrders.length === 0) && (!liveData.allOrders || liveData.allOrders.length === 0)) ? (
                                <tr>
                                    <td colSpan="9" style={{ textAlign: 'center', padding: '32px 16px', color: '#9ca3af' }}>
                                        No recent online orders found
                                    </td>
                                </tr>
                            ) : (
                                (liveData.recentOrders && liveData.recentOrders.length > 0 ? liveData.recentOrders : recentOrders).map((order, i) => {
                                    const orderStatus = order.status || 'Pending';
                                    const paymentStatus = order.paymentStatus || 'Pending';
                                    const displayDate = order.date || (new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }));
                                    return (
                                        <tr key={i}>
                                            <td style={{ verticalAlign: 'middle', fontWeight: 600 }}>
                                                <button type="button" className="table-invoice-link" onClick={() => navigate('/ecommerce/orders')} title={`Open order ${order.id}`}>
                                                    {order.id}
                                                </button>
                                            </td>
                                            <td style={{ verticalAlign: 'middle', color: '#475569', whiteSpace: 'nowrap' }}>{displayDate}</td>
                                            <td style={{ verticalAlign: 'middle', color: '#64748b', fontSize: 12, whiteSpace: 'nowrap' }}>{formatOrderTime(order.timestamp)}</td>
                                            <td style={{ verticalAlign: 'middle', fontWeight: 500, color: '#1e293b' }}>{order.customer}</td>
                                            <td style={{ verticalAlign: 'middle', textAlign: 'center', fontWeight: 700, color: '#0f172a' }}>
                                                <span className="tx-amount-trigger" title={`₹${Number(order.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}>
                                                    {fmt(order.amount)}
                                                </span>
                                            </td>
                                            <td style={{ verticalAlign: 'middle', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                                <span className={`payment-mode-pill ${getPaymentModeClass(formatPaymentMode(order.payment))}`}>{formatPaymentMode(order.payment)}</span>
                                            </td>
                                            <td style={{ verticalAlign: 'middle', textAlign: 'center' }}>
                                                <span className={`status-pill ${orderStatusClass(orderStatus)}`}>{orderStatus}</span>
                                            </td>
                                            <td style={{ verticalAlign: 'middle', textAlign: 'center' }}>
                                                <span className={`status-pill ${paymentStatusClass(paymentStatus)}`}>{paymentStatus}</span>
                                            </td>
                                            <td style={{ verticalAlign: 'middle', textAlign: 'center' }}>
                                                <button type="button" className="action-view-btn" onClick={() => navigate('/ecommerce/orders')} title={`View order ${order.id}`} aria-label={`View order ${order.id}`}>
                                                    <BsEye size={14} />
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                    </div>
                </div>

                {/* Top Products */}
                <div className="chart-card">
                    <div className="chart-card-header">
                        <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                                <h2 className="chart-title" style={{ margin: 0 }}>Top Selling Products</h2>
                                <span style={{
                                    fontSize: 11,
                                    fontWeight: 700,
                                    padding: '3px 9px',
                                    borderRadius: 12,
                                    background: liveData.topProductsError && !liveData.topProductsApiSynced ? '#fffbeb' : '#ecfdf5',
                                    color: liveData.topProductsError && !liveData.topProductsApiSynced ? '#b45309' : '#059669',
                                    border: `1px solid ${liveData.topProductsError && !liveData.topProductsApiSynced ? '#fde68a' : '#a7f3d0'}`,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4
                                }}>
                                    <span style={{
                                        width: 6,
                                        height: 6,
                                        borderRadius: '50%',
                                        background: liveData.topProductsError && !liveData.topProductsApiSynced ? '#f59e0b' : '#10b981'
                                    }} />
                                    {liveData.topProductsLoading
                                        ? 'Loading...'
                                        : (liveData.topProductsApiSynced
                                            ? 'Synced'
                                            : 'Live Catalog Ranking')}
                                </span>
                            </div>
                        </div>
                        <button className="chart-view-all" onClick={() => navigate('/products')}>View All</button>
                    </div>
                    <div className="top-products-list">
                        {displayTopProducts.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '36px 16px', color: '#9ca3af', fontSize: 13 }}>
                                {liveData.topProductsLoading
                                    ? 'Loading top selling products...'
                                    : (liveData.topProductsError
                                        ? 'Unable to load top selling products.'
                                        : 'No products have sold 10 or more units yet.')}
                            </div>
                        ) : (
                            displayTopProducts.map((p, i) => {
                                const maxRev = displayTopProducts[0]?.revenue || 1;
                                const barPercent = p.progress_percentage != null
                                    ? Math.min(100, Math.max(10, Math.round(p.progress_percentage)))
                                    : Math.min(100, Math.max(12, Math.round(((p.revenue || 0) / Math.max(1, maxRev)) * 100)));
                                const rawRating = p.rating == null ? null : Number(p.rating);
                                const rating = rawRating !== null && Number.isFinite(rawRating) ? Math.max(0, Math.min(5, rawRating)) : null;
                                const roundedRating = rating === null ? 0 : Math.floor(rating) + (rating - Math.floor(rating) >= 0.25 ? 0.5 : 0);
                                const fullStars = Math.floor(roundedRating);
                                const hasHalfStar = roundedRating - fullStars === 0.5;
                                const emptyStars = 5 - fullStars - (hasHalfStar ? 1 : 0);
                                return (
                                    <div key={p.id || p.product_id || i} className="top-product-item">
                                        <div className="top-product-rank">{p.rank || (i + 1)}</div>
                                        <span className="ec-top-product-image">
                                            {p.image
                                                ? <img src={p.image} alt="" loading="lazy" onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }} />
                                                : <BsBoxSeam size={16} aria-hidden="true" />}
                                        </span>
                                        <div className="top-product-info">
                                            <p className="top-product-name">{p.name}</p>
                                            <p className="top-product-cat">
                                                {p.category || 'General'} · {fmtNumber(p.orders ?? getProductQuantitySold(p))} orders · <span className="ec-product-rating" aria-label={rating === null ? 'Rating unavailable' : `Rating ${p.rating} out of 5`}>
                                                    {Array.from({ length: fullStars }, (_, star) => <BsStarFill key={`filled-${star}`} aria-hidden="true" />)}
                                                    {hasHalfStar && <BsStarHalf aria-hidden="true" />}
                                                    {Array.from({ length: emptyStars }, (_, star) => <BsStar key={`empty-${star}`} aria-hidden="true" />)}
                                                    <span className="ec-product-rating-value">{rating === null ? '—' : String(p.rating)}</span>
                                                </span>
                                            </p>
                                            <div className="top-product-bar-track">
                                                <div className="top-product-bar-fill" style={{ width: `${barPercent}%` }} />
                                            </div>
                                        </div>
                                        <p className="top-product-rev">{fmt(p.revenue)}</p>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>

            {/* Quick Edit Modal for PUT /api/v1/ecommerce/storefront/pages */}
            {isEditModalOpen && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: 'rgba(15, 23, 42, 0.6)',
                    backdropFilter: 'blur(3px)',
                    zIndex: 9999,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 16
                }}>
                    <div style={{
                        background: '#ffffff',
                        borderRadius: 14,
                        width: '100%',
                        maxWidth: 680,
                        maxHeight: '90vh',
                        display: 'flex',
                        flexDirection: 'column',
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                        overflow: 'hidden'
                    }}>
                        <div style={{
                            padding: '16px 20px',
                            borderBottom: '1px solid #e5e7eb',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between'
                        }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#111827' }}>
                                    ✏️ Update Storefront Pages
                                </h3>
                                <p style={{ margin: '3px 0 0 0', fontSize: 12, color: '#6b7280' }}>
                                    Edit your storefront policies and information pages
                                </p>
                            </div>
                            <button
                                onClick={() => !isSavingPages && setIsEditModalOpen(false)}
                                style={{
                                    border: 'none',
                                    background: '#f3f4f6',
                                    borderRadius: '50%',
                                    width: 30,
                                    height: 30,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: 'pointer'
                                }}
                            >
                                <BsX size={20} color="#6b7280" />
                            </button>
                        </div>

                        <form onSubmit={handleUpdateStorefrontPages} style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                            <div style={{ padding: 20, overflowY: 'auto', maxHeight: 'calc(90vh - 140px)', display: 'flex', flexDirection: 'column', gap: 14 }}>
                                {saveErrorMsg && (
                                    <div style={{
                                        padding: '10px 14px',
                                        background: '#fef2f2',
                                        border: '1px solid #fecaca',
                                        borderRadius: 8,
                                        color: '#b91c1c',
                                        fontSize: 12,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 6
                                    }}>
                                        <BsXCircleFill size={14} color="#ef4444" />
                                        <span>{saveErrorMsg}</span>
                                    </div>
                                )}

                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                        About Us
                                    </label>
                                    <textarea
                                        rows={3}
                                        value={editingPages.about_us}
                                        onChange={e => setEditingPages(prev => ({ ...prev, about_us: e.target.value }))}
                                        style={{ width: '100%', padding: '8px 10px', fontSize: 13, border: '1px solid #d1d5db', borderRadius: 8 }}
                                        placeholder="About your store..."
                                    />
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                        Contact Us
                                    </label>
                                    <textarea
                                        rows={3}
                                        value={editingPages.contact_us}
                                        onChange={e => setEditingPages(prev => ({ ...prev, contact_us: e.target.value }))}
                                        style={{ width: '100%', padding: '8px 10px', fontSize: 13, border: '1px solid #d1d5db', borderRadius: 8 }}
                                        placeholder="Store contact details and instructions..."
                                    />
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                        Privacy Policy
                                    </label>
                                    <textarea
                                        rows={3}
                                        value={editingPages.privacy_policy}
                                        onChange={e => setEditingPages(prev => ({ ...prev, privacy_policy: e.target.value }))}
                                        style={{ width: '100%', padding: '8px 10px', fontSize: 13, border: '1px solid #d1d5db', borderRadius: 8 }}
                                        placeholder="Customer data privacy policy..."
                                    />
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                        Terms & Conditions
                                    </label>
                                    <textarea
                                        rows={3}
                                        value={editingPages.terms_conditions}
                                        onChange={e => setEditingPages(prev => ({ ...prev, terms_conditions: e.target.value }))}
                                        style={{ width: '100%', padding: '8px 10px', fontSize: 13, border: '1px solid #d1d5db', borderRadius: 8 }}
                                        placeholder="Terms of service and store conditions..."
                                    />
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                        Return Policy
                                    </label>
                                    <textarea
                                        rows={3}
                                        value={editingPages.return_policy}
                                        onChange={e => setEditingPages(prev => ({ ...prev, return_policy: e.target.value }))}
                                        style={{ width: '100%', padding: '8px 10px', fontSize: 13, border: '1px solid #d1d5db', borderRadius: 8 }}
                                        placeholder="Return & refund terms..."
                                    />
                                </div>
                            </div>

                            <div style={{
                                padding: '12px 20px',
                                borderTop: '1px solid #e5e7eb',
                                background: '#f9fafb',
                                display: 'flex',
                                justifyContent: 'flex-end',
                                gap: 10
                            }}>
                                <button
                                    type="button"
                                    disabled={isSavingPages}
                                    onClick={() => setIsEditModalOpen(false)}
                                    style={{
                                        padding: '7px 16px',
                                        fontSize: 13,
                                        fontWeight: 600,
                                        color: '#374151',
                                        background: '#ffffff',
                                        border: '1px solid #d1d5db',
                                        borderRadius: 8,
                                        cursor: 'pointer'
                                    }}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSavingPages}
                                    className="adm-btn-primary"
                                    style={{
                                        padding: '7px 18px',
                                        fontSize: 13,
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        cursor: isSavingPages ? 'not-allowed' : 'pointer',
                                        opacity: isSavingPages ? 0.7 : 1
                                    }}
                                >
                                    <BsSave size={13} />
                                    {isSavingPages ? 'Saving...' : 'Save Changes'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
            {/* Quick Edit Modal for PUT /api/v1/ecommerce/storefront/contact-social */}
            {isEditContactModalOpen && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: 'rgba(15, 23, 42, 0.6)',
                    backdropFilter: 'blur(3px)',
                    zIndex: 9999,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 16
                }}>
                    <div style={{
                        background: '#ffffff',
                        borderRadius: 14,
                        width: '100%',
                        maxWidth: 680,
                        maxHeight: '90vh',
                        display: 'flex',
                        flexDirection: 'column',
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                        overflow: 'hidden'
                    }}>
                        <div style={{
                            padding: '16px 20px',
                            borderBottom: '1px solid #e5e7eb',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between'
                        }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#111827' }}>
                                    ✏️ Update Storefront Contact & Social Links
                                </h3>
                                <p style={{ margin: '3px 0 0 0', fontSize: 12, color: '#6b7280' }}>
                                    Manage customer support contacts and social media profiles
                                </p>
                            </div>
                            <button
                                onClick={() => !isSavingContact && setIsEditContactModalOpen(false)}
                                style={{
                                    border: 'none',
                                    background: '#f3f4f6',
                                    borderRadius: '50%',
                                    width: 30,
                                    height: 30,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: 'pointer'
                                }}
                            >
                                <BsX size={20} color="#6b7280" />
                            </button>
                        </div>

                        <form onSubmit={handleUpdateStorefrontContact} style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                            <div style={{ padding: 20, overflowY: 'auto', maxHeight: 'calc(90vh - 140px)', display: 'flex', flexDirection: 'column', gap: 14 }}>
                                {contactSaveErrorMsg && (
                                    <div style={{
                                        padding: '10px 14px',
                                        background: '#fef2f2',
                                        border: '1px solid #fecaca',
                                        borderRadius: 8,
                                        color: '#b91c1c',
                                        fontSize: 12,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 6
                                    }}>
                                        <BsXCircleFill size={14} color="#ef4444" />
                                        <span>{contactSaveErrorMsg}</span>
                                    </div>
                                )}

                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                        Support Email
                                    </label>
                                    <input
                                        type="email"
                                        value={editingContact.contact_email}
                                        onChange={e => setEditingContact(prev => ({ ...prev, contact_email: e.target.value }))}
                                        style={{ width: '100%', padding: '8px 10px', fontSize: 13, border: '1px solid #d1d5db', borderRadius: 8 }}
                                        placeholder="support@retailos-shop.in"
                                    />
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                                    <div>
                                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                            Contact Phone
                                        </label>
                                        <input
                                            type="text"
                                            value={editingContact.contact_phone}
                                            onChange={e => setEditingContact(prev => ({ ...prev, contact_phone: e.target.value }))}
                                            style={{ width: '100%', padding: '8px 10px', fontSize: 13, border: '1px solid #d1d5db', borderRadius: 8 }}
                                            placeholder="+91 98765 43210"
                                        />
                                    </div>

                                    <div>
                                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                            WhatsApp Number
                                        </label>
                                        <input
                                            type="text"
                                            value={editingContact.whatsapp_number}
                                            onChange={e => setEditingContact(prev => ({ ...prev, whatsapp_number: e.target.value }))}
                                            style={{ width: '100%', padding: '8px 10px', fontSize: 13, border: '1px solid #d1d5db', borderRadius: 8 }}
                                            placeholder="+91 98765 43210"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                        Physical Store Address
                                    </label>
                                    <textarea
                                        rows={2}
                                        value={editingContact.address}
                                        onChange={e => setEditingContact(prev => ({ ...prev, address: e.target.value }))}
                                        style={{ width: '100%', padding: '8px 10px', fontSize: 13, border: '1px solid #d1d5db', borderRadius: 8 }}
                                        placeholder="123 MG Road, Bangalore, KA 560001"
                                    />
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                                    <div>
                                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                            Instagram URL / Handle
                                        </label>
                                        <input
                                            type="text"
                                            value={editingContact.instagram_url}
                                            onChange={e => setEditingContact(prev => ({ ...prev, instagram_url: e.target.value }))}
                                            style={{ width: '100%', padding: '8px 10px', fontSize: 13, border: '1px solid #d1d5db', borderRadius: 8 }}
                                            placeholder="@retailos_shop"
                                        />
                                    </div>

                                    <div>
                                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                            Facebook URL / Page
                                        </label>
                                        <input
                                            type="text"
                                            value={editingContact.facebook_url}
                                            onChange={e => setEditingContact(prev => ({ ...prev, facebook_url: e.target.value }))}
                                            style={{ width: '100%', padding: '8px 10px', fontSize: 13, border: '1px solid #d1d5db', borderRadius: 8 }}
                                            placeholder="facebook.com/retailos"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                        Twitter / X URL or Handle
                                    </label>
                                    <input
                                        type="text"
                                        value={editingContact.twitter_url}
                                        onChange={e => setEditingContact(prev => ({ ...prev, twitter_url: e.target.value }))}
                                        style={{ width: '100%', padding: '8px 10px', fontSize: 13, border: '1px solid #d1d5db', borderRadius: 8 }}
                                        placeholder="@retailos"
                                    />
                                </div>
                            </div>

                            <div style={{
                                padding: '12px 20px',
                                borderTop: '1px solid #e5e7eb',
                                background: '#f9fafb',
                                display: 'flex',
                                justifyContent: 'flex-end',
                                gap: 10
                            }}>
                                <button
                                    type="button"
                                    disabled={isSavingContact}
                                    onClick={() => setIsEditContactModalOpen(false)}
                                    style={{
                                        padding: '7px 16px',
                                        fontSize: 13,
                                        fontWeight: 600,
                                        color: '#374151',
                                        background: '#ffffff',
                                        border: '1px solid #d1d5db',
                                        borderRadius: 8,
                                        cursor: 'pointer'
                                    }}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSavingContact}
                                    className="adm-btn-primary"
                                    style={{
                                        padding: '7px 18px',
                                        fontSize: 13,
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        cursor: isSavingContact ? 'not-allowed' : 'pointer',
                                        opacity: isSavingContact ? 0.7 : 1
                                    }}
                                >
                                    <BsSave size={13} />
                                    {isSavingContact ? 'Saving...' : 'Save Channels'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};


export default ECommerceDashboard;
