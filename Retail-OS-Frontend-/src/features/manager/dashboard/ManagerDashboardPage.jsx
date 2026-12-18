import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    ComposedChart,
    Line,
    XAxis,
    YAxis,
    Tooltip,
    CartesianGrid,
    PieChart,
    Pie,
    Cell,
    Legend,
} from 'recharts';
import {
    BsArrowRepeat,
    BsBell,
    BsBoxSeam,
    BsCashStack,
    BsCheck2Square,
    BsClockHistory,
    BsExclamationTriangle,
    BsGraphUpArrow,
    BsReceiptCutoff,
    BsShieldCheck,
} from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { getManagerOverview } from '../../../services/managerService';
import { formatCompactCurrency, formatExactCurrency } from '../../../utils/currencyFormat';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError } from '../../../components/manager/managerErrorUtils';
import {
    Button,
    InlineAlert,
    KpiCard,
    KpiGrid,
    PageHeader,
    SelectInput,
    StatusBadge,
} from '../../../components/ui';

const PIE_COLORS = ['#6366f1', '#10b981', '#0ea5e9', '#f59e0b'];

const toNum = (val, fallback = 0) => {
    if (val === null || val === undefined || val === '') return fallback;
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
};

const ManagerDashboardPage = () => {
    const navigate = useNavigate();
    const { storeId, isManager, hasAnyPermission } = useAuth();

    // Independent Swagger-aligned period controls
    const [period, setPeriod] = useState('this_month'); // 'this_month' | 'last_month' | 'this_year'
    const [overviewPeriod, setOverviewPeriod] = useState('this_year'); // 'this_month' | 'last_month' | 'this_year'
    const [topProductsLimit, setTopProductsLimit] = useState(5);
    const [chartTab, setChartTab] = useState('rev_cost'); // 'rev_cost' | 'sales_target'

    const [loading, setLoading] = useState(true);
    const [errorState, setErrorState] = useState(null); // { status, message }
    const [overview, setOverview] = useState(null);

    const canViewDashboard = hasAnyPermission(['dashboard:read', 'dashboard:view']);

    const loadDashboard = useCallback(async () => {
        if (!storeId || !canViewDashboard) {
            setLoading(false);
            return;
        }
        setLoading(true);
        setErrorState(null);
        try {
            // Do NOT send store_id; backend resolves it strictly from authenticated Manager
            const data = await getManagerOverview({
                period,
                overview_period: overviewPeriod,
                top_products_limit: topProductsLimit,
            });
            setOverview(data || null);
        } catch (err) {
            const parsed = extractManagerError(err, 'Failed to load Store Manager overview.');
            let safeMsg = parsed.message;
            if (parsed.status === 401) {
                safeMsg = 'Your session expired. Please sign in again to continue.';
            } else if (parsed.status === 403) {
                safeMsg = parsed.message || 'Access denied: missing dashboard:read / dashboard:view permission or branch assignment.';
            } else if (parsed.status >= 500) {
                safeMsg = 'Server encountered an unexpected error loading branch overview. Please try again.';
            }
            setErrorState({ status: parsed.status, message: safeMsg });
            setOverview(null);
        } finally {
            setLoading(false);
        }
    }, [storeId, canViewDashboard, period, overviewPeriod, topProductsLimit]);

    useEffect(() => {
        loadDashboard();
    }, [loadDashboard]);

    // Defensive branch isolation verification against backend payload
    const hasCrossStoreMismatch =
        isManager &&
        overview?.store_id != null &&
        storeId != null &&
        Number(overview.store_id) !== Number(storeId);

    const ms = overview?.manager_summary || {};
    const pa = overview?.pending_alerts || {};
    const ps = overview?.payment_summary || {};

    // ManagerOverviewMetrics + DashboardResponse mappings
    const todaySales = toNum(ms.today_sales ?? overview?.today_sales);
    const dailyTarget = toNum(ms.daily_target ?? overview?.sales_target);
    const targetPct = toNum(ms.target_achievement_pct ?? overview?.sales_achievement_percentage);
    const openShiftsCount = toNum(ms.open_shifts_count);
    const openDrawerCash = toNum(ms.open_drawer_cash);
    const pendingRefunds = toNum(ms.pending_refunds_count);
    const pendingReturns = toNum(ms.pending_returns_count ?? pa.pending_returns);
    const pendingTransfers = toNum(ms.pending_transfers_count);
    const totalApprovals = pendingRefunds + pendingReturns + pendingTransfers;
    const lowStockCount = toNum(ms.low_stock_count ?? overview?.low_stock_products);
    const expiringCount = toNum(ms.expiring_soon_count ?? overview?.near_expiry_products);

    // PendingAlerts exact fields
    const unpaidOrdersAlert = toNum(pa.unpaid_orders);
    const pendingReturnsAlert = toNum(pa.pending_returns);
    const pendingPOsAlert = toNum(pa.pending_purchase_orders);

    // Monthly series (MonthlyRevCost[] & MonthlySales[])
    const revCostChartData = useMemo(() => {
        if (!Array.isArray(overview?.revenue_vs_cost_monthly)) return [];
        return overview.revenue_vs_cost_monthly.map((row) => ({
            month: row?.month || '—',
            revenue: toNum(row?.revenue),
            cost: toNum(row?.cost),
            gross_profit: toNum(row?.gross_profit),
        }));
    }, [overview?.revenue_vs_cost_monthly]);

    const salesOverviewData = useMemo(() => {
        if (!Array.isArray(overview?.sales_overview)) return [];
        return overview.sales_overview.map((row) => ({
            month: row?.month || '—',
            sales: toNum(row?.sales),
            target: toNum(row?.target),
        }));
    }, [overview?.sales_overview]);

    // PaymentSummary exact fields: { collected_amount, pending_amount, cash, upi, card, other }
    const collectedAmount = toNum(ps.collected_amount);
    const pendingAmount = toNum(ps.pending_amount);
    const paymentChartData = useMemo(() => {
        return [
            { name: 'Cash', value: toNum(ps.cash) },
            { name: 'UPI', value: toNum(ps.upi) },
            { name: 'Card', value: toNum(ps.card) },
            { name: 'Other', value: toNum(ps.other) },
        ].filter((d) => d.value > 0);
    }, [ps.cash, ps.upi, ps.card, ps.other]);

    // TopProduct[]: { product_id, product_name, quantity_sold, revenue }
    const topProducts = useMemo(() => {
        if (!Array.isArray(overview?.top_products)) return [];
        return overview.top_products.map((item) => ({
            product_id: item?.product_id ?? null,
            product_name: item?.product_name || 'Unknown Product',
            quantity_sold: toNum(item?.quantity_sold),
            revenue: toNum(item?.revenue),
        }));
    }, [overview?.top_products]);

    // RecentTransaction[]: { order_id, order_number, store_id, store_name, amount, order_status, payment_status, created_at }
    // Strictly exclude any record belonging to another store
    const recentTransactions = useMemo(() => {
        if (!Array.isArray(overview?.recent_transactions)) return [];
        return overview.recent_transactions.filter((tx) => {
            if (!tx || typeof tx !== 'object') return false;
            if (isManager && tx.store_id != null && storeId != null) {
                return Number(tx.store_id) === Number(storeId);
            }
            return true;
        });
    }, [overview?.recent_transactions, isManager, storeId]);

    const resolvedStoreLabel = overview?.store_name
        ? `${overview.store_name} (#${overview.store_id ?? storeId})`
        : `Store #${overview?.store_id ?? storeId}`;

    return (
        <div>
            {/* Header & Period Controls */}
            <PageHeader
                title="Command Center"
                subtitle="Live branch KPIs, register status, operational alerts, payment split, and recent orders"
                badge={
                    <StatusBadge
                        variant="indigo"
                        label={
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                <BsShieldCheck size={12} /> {resolvedStoreLabel}
                            </span>
                        }
                    />
                }
                actions={
                    <>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <label htmlFor="mgr-kpi-period" className="bgst-filter-label">
                                KPI Period:
                            </label>
                            <SelectInput
                                id="mgr-kpi-period"
                                value={period}
                                onChange={(e) => setPeriod(e.target.value)}
                                style={{ width: 'auto', minWidth: 136, fontWeight: 600 }}
                            >
                                <option value="this_month">This Month</option>
                                <option value="last_month">Last Month</option>
                                <option value="this_year">This Year</option>
                            </SelectInput>
                        </div>

                        <Button
                            variant="secondary"
                            onClick={loadDashboard}
                            loading={loading}
                            icon={<BsArrowRepeat size={14} />}
                        >
                            Refresh
                        </Button>
                    </>
                }
            />

            {/* Error Banner (401 / 403 / 500) */}
            {errorState && (
                <InlineAlert
                    variant={errorState.status === 403 ? 'warning' : 'error'}
                    message={errorState.message}
                    style={{ marginBottom: 16 }}
                    action={
                        errorState.status !== 403 && (
                            <Button variant="secondary" size="sm" onClick={loadDashboard}>
                                Retry
                            </Button>
                        )
                    }
                />
            )}

            {hasCrossStoreMismatch && (
                <InlineAlert
                    variant="error"
                    message={`Store isolation mismatch detected: response store #${overview?.store_id} does not match your assigned store #${storeId}.`}
                    style={{ marginBottom: 16, fontWeight: 700 }}
                />
            )}

            {!hasCrossStoreMismatch && (
                <>
                    {/* 4 Primary Manager KPI Cards */}
                    <KpiGrid columns={4} style={{ marginBottom: 16 }}>
                        <KpiCard
                            title="TODAY SALES"
                            value={loading && !overview ? '—' : formatCompactCurrency(todaySales)}
                            subtitle={
                                dailyTarget > 0
                                    ? `${targetPct.toFixed(1)}% of ${formatCompactCurrency(dailyTarget)} target`
                                    : `Monthly: ${formatCompactCurrency(toNum(overview?.monthly_sales))}`
                            }
                            subtitleColor="#047857"
                            accentColor="#6366f1"
                            icon={<BsGraphUpArrow size={20} />}
                        />

                        <KpiCard
                            title="OPEN REGISTERS"
                            value={loading && !overview ? '—' : `${openShiftsCount} Active`}
                            subtitle={`Drawer Cash: ${formatExactCurrency(openDrawerCash)}`}
                            accentColor="#059669"
                            icon={<BsClockHistory size={20} />}
                            onClick={() => navigate('/manager/shifts')}
                        />

                        <KpiCard
                            title="PENDING APPROVALS"
                            value={loading && !overview ? '—' : `${totalApprovals} Waiting`}
                            valueColor={totalApprovals > 0 ? '#d97706' : '#0f172a'}
                            subtitle={`${pendingRefunds} Refunds · ${pendingReturns} Returns · ${pendingTransfers} Transfers`}
                            accentColor="#d97706"
                            icon={<BsBell size={20} />}
                            onClick={() => navigate('/manager/approvals')}
                        />

                        <KpiCard
                            title="STOCK & EXPIRY ALERTS"
                            value={loading && !overview ? '—' : `${lowStockCount} Low SKUs`}
                            valueColor={lowStockCount + expiringCount > 0 ? '#dc2626' : '#0f172a'}
                            subtitle={`${expiringCount} Expiring · ${toNum(overview?.out_of_stock_products)} Out of Stock`}
                            subtitleColor="#dc2626"
                            accentColor="#dc2626"
                            icon={<BsExclamationTriangle size={20} />}
                            onClick={() => navigate('/manager/inventory')}
                        />
                    </KpiGrid>

                    {/* Period Financial Snapshot + Pending Alerts Strip */}
                    <div
                        className="mgr-card"
                        style={{
                            marginBottom: 18,
                            padding: '14px 18px',
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                            gap: 14,
                        }}
                    >
                        <div>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>NET REVENUE ({period.replace('_', ' ').toUpperCase()})</div>
                            <div style={{ fontSize: 16, fontWeight: 800, marginTop: 2 }}>{formatCompactCurrency(toNum(overview?.net_revenue ?? overview?.total_revenue))}</div>
                            <div style={{ fontSize: 11.5, color: '#64748b' }}>{toNum(overview?.orders_count)} orders · AOV {formatExactCurrency(toNum(overview?.average_order_value))}</div>
                        </div>
                        <div>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>POS VS ONLINE</div>
                            <div style={{ fontSize: 16, fontWeight: 800, marginTop: 2 }}>{formatCompactCurrency(toNum(overview?.pos_sales))}</div>
                            <div style={{ fontSize: 11.5, color: '#64748b' }}>Online: {formatCompactCurrency(toNum(overview?.online_sales))}</div>
                        </div>
                        <div>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>NET PROFIT &amp; EXPENSES</div>
                            <div style={{ fontSize: 16, fontWeight: 800, marginTop: 2, color: '#047857' }}>{formatCompactCurrency(toNum(overview?.net_profit))}</div>
                            <div style={{ fontSize: 11.5, color: '#64748b' }}>Expenses: {formatCompactCurrency(toNum(overview?.operating_expenses))}</div>
                        </div>
                        <div>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>PENDING ALERTS</div>
                            <div style={{ fontSize: 13, fontWeight: 700, marginTop: 4, color: '#0f172a' }}>
                                {unpaidOrdersAlert} Unpaid · {pendingReturnsAlert} Returns · {pendingPOsAlert} POs
                            </div>
                            <div style={{ fontSize: 11.5, color: '#64748b' }}>Stock Value: {formatCompactCurrency(toNum(overview?.total_inventory_value))}</div>
                        </div>
                    </div>

                    {/* Charts + Payment Split */}
                    <div className="mgr-two-col">
                        <div className="mgr-card">
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <button
                                        type="button"
                                        onClick={() => setChartTab('rev_cost')}
                                        style={{
                                            padding: '5px 11px',
                                            borderRadius: 8,
                                            border: '1px solid #e2e8f0',
                                            background: chartTab === 'rev_cost' ? '#eef2ff' : '#ffffff',
                                            color: chartTab === 'rev_cost' ? '#6366f1' : '#475569',
                                            fontSize: 12.5,
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        Revenue vs Cost
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setChartTab('sales_target')}
                                        style={{
                                            padding: '5px 11px',
                                            borderRadius: 8,
                                            border: '1px solid #e2e8f0',
                                            background: chartTab === 'sales_target' ? '#eef2ff' : '#ffffff',
                                            color: chartTab === 'sales_target' ? '#6366f1' : '#475569',
                                            fontSize: 12.5,
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        Sales vs Target
                                    </button>
                                </div>

                                {/* Independent overview_period selector */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <label htmlFor="mgr-overview-period" style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b' }}>
                                        Chart Range:
                                    </label>
                                    <select
                                        id="mgr-overview-period"
                                        value={overviewPeriod}
                                        onChange={(e) => setOverviewPeriod(e.target.value)}
                                        style={{
                                            padding: '5px 9px',
                                            borderRadius: 7,
                                            border: '1px solid #cbd5e1',
                                            background: '#ffffff',
                                            fontSize: 12,
                                            fontWeight: 600,
                                            color: '#0f172a',
                                        }}
                                    >
                                        <option value="this_year">This Year</option>
                                        <option value="this_month">This Month</option>
                                        <option value="last_month">Last Month</option>
                                    </select>
                                </div>
                            </div>

                            {chartTab === 'rev_cost' ? (
                                revCostChartData.length === 0 ? (
                                    <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: 13 }}>
                                        No revenue vs cost trend data for this range.
                                    </div>
                                ) : (
                                    <div style={{ width: '100%', height: 250 }}>
                                        <ResponsiveContainer>
                                            <BarChart data={revCostChartData}>
                                                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                                                <YAxis tick={{ fontSize: 12 }} />
                                                <Tooltip formatter={(v) => formatExactCurrency(v)} />
                                                <Legend />
                                                <Bar dataKey="revenue" name="Revenue" fill="#6366f1" radius={[5, 5, 0, 0]} />
                                                <Bar dataKey="cost" name="Cost" fill="#94a3b8" radius={[5, 5, 0, 0]} />
                                                <Bar dataKey="gross_profit" name="Gross Profit" fill="#10b981" radius={[5, 5, 0, 0]} />
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </div>
                                )
                            ) : salesOverviewData.length === 0 ? (
                                <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: 13 }}>
                                    No sales vs target data for this range.
                                </div>
                            ) : (
                                <div style={{ width: '100%', height: 250 }}>
                                    <ResponsiveContainer>
                                        <ComposedChart data={salesOverviewData}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                            <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                                            <YAxis tick={{ fontSize: 12 }} />
                                            <Tooltip formatter={(v) => formatExactCurrency(v)} />
                                            <Legend />
                                            <Bar dataKey="sales" name="Sales" fill="#6366f1" radius={[5, 5, 0, 0]} />
                                            <Line type="monotone" dataKey="target" name="Target" stroke="#f59e0b" strokeWidth={2.5} dot={{ r: 3 }} />
                                        </ComposedChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </div>

                        <div className="mgr-card">
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                                <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 700 }}>Payment Summary</h3>
                                <span style={{ fontSize: 11.5, color: '#64748b' }}>
                                    Collected: <strong>{formatCompactCurrency(collectedAmount)}</strong>
                                </span>
                            </div>
                            <div style={{ fontSize: 12, color: pendingAmount > 0 ? '#d97706' : '#64748b', marginBottom: 8 }}>
                                Pending Collection: <strong>{formatExactCurrency(pendingAmount)}</strong>
                            </div>

                            {paymentChartData.length > 0 ? (
                                <div style={{ width: '100%', height: 175 }}>
                                    <ResponsiveContainer>
                                        <PieChart>
                                            <Pie data={paymentChartData} dataKey="value" nameKey="name" innerRadius={40} outerRadius={66} paddingAngle={3}>
                                                {paymentChartData.map((entry, idx) => (
                                                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                                                ))}
                                            </Pie>
                                            <Tooltip formatter={(v) => formatExactCurrency(v)} />
                                            <Legend wrapperStyle={{ fontSize: 12 }} />
                                        </PieChart>
                                    </ResponsiveContainer>
                                </div>
                            ) : (
                                <div style={{ height: 120, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: 12.5 }}>
                                    No payment breakdown for selected period.
                                </div>
                            )}

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginTop: 10 }}>
                                <PermissionGate anyOf={['billing:refund', 'inventory:update']}>
                                    <button
                                        type="button"
                                        onClick={() => navigate('/manager/approvals')}
                                        style={{ padding: '9px 10px', borderRadius: 9, border: '1px solid #cbd5e1', background: '#f8fafc', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
                                    >
                                        <BsCheck2Square size={14} color="#6366f1" /> Approvals ({totalApprovals})
                                    </button>
                                </PermissionGate>
                                <PermissionGate permission="pos:shift_manage">
                                    <button
                                        type="button"
                                        onClick={() => navigate('/manager/shifts')}
                                        style={{ padding: '9px 10px', borderRadius: 9, border: '1px solid #cbd5e1', background: '#f8fafc', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
                                    >
                                        <BsClockHistory size={14} color="#059669" /> POS Shifts ({openShiftsCount})
                                    </button>
                                </PermissionGate>
                                <PermissionGate anyOf={['inventory:read', 'grn:read']}>
                                    <button
                                        type="button"
                                        onClick={() => navigate('/manager/inventory')}
                                        style={{ padding: '9px 10px', borderRadius: 9, border: '1px solid #cbd5e1', background: '#f8fafc', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
                                    >
                                        <BsBoxSeam size={14} color="#d97706" /> Stock &amp; GRN
                                    </button>
                                </PermissionGate>
                                <PermissionGate anyOf={['store_expenses:read', 'stores:read', 'store_targets:read']}>
                                    <button
                                        type="button"
                                        onClick={() => navigate('/manager/finance')}
                                        style={{ padding: '9px 10px', borderRadius: 9, border: '1px solid #cbd5e1', background: '#f8fafc', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
                                    >
                                        <BsCashStack size={14} color="#0ea5e9" /> Expenses &amp; EOD
                                    </button>
                                </PermissionGate>
                            </div>
                        </div>
                    </div>

                    {/* Recent Transactions + Top Products */}
                    <div className="mgr-two-col">
                        <div className="mgr-card">
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                                <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7 }}>
                                    <BsReceiptCutoff size={15} color="#6366f1" /> Recent Branch Transactions
                                </h3>
                                <PermissionGate anyOf={['sales:read', 'orders:read', 'invoices:read']}>
                                    <button
                                        type="button"
                                        onClick={() => navigate('/manager/sales')}
                                        style={{ background: 'none', border: 'none', color: '#6366f1', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}
                                    >
                                        View Sales &amp; Invoices →
                                    </button>
                                </PermissionGate>
                            </div>

                            {recentTransactions.length === 0 ? (
                                <div style={{ padding: 22, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                                    No recent transactions returned for this branch.
                                </div>
                            ) : (
                                <div style={{ overflowX: 'auto' }}>
                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                                        <thead>
                                            <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                                                <th style={{ padding: '8px 10px' }}>Order #</th>
                                                <th style={{ padding: '8px 10px' }}>Order Status</th>
                                                <th style={{ padding: '8px 10px' }}>Payment</th>
                                                <th style={{ padding: '8px 10px', textAlign: 'right' }}>Amount</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {recentTransactions.map((tx, idx) => (
                                                <tr key={tx.order_id || tx.order_number || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                    <td style={{ padding: '9px 10px' }}>
                                                        <strong>{tx.order_number || `#${tx.order_id}`}</strong>
                                                        <div style={{ fontSize: 11, color: '#64748b' }}>
                                                            {tx.created_at ? new Date(tx.created_at).toLocaleString('en-IN') : '—'}
                                                        </div>
                                                    </td>
                                                    <td style={{ padding: '9px 10px', textTransform: 'uppercase', fontSize: 11.5, fontWeight: 700 }}>
                                                        {tx.order_status || 'unknown'}
                                                    </td>
                                                    <td style={{ padding: '9px 10px' }}>
                                                        <span
                                                            style={{
                                                                padding: '2px 8px',
                                                                borderRadius: 999,
                                                                fontSize: 11,
                                                                fontWeight: 700,
                                                                background: String(tx.payment_status).toLowerCase() === 'paid' ? '#ecfdf5' : '#fffbeb',
                                                                color: String(tx.payment_status).toLowerCase() === 'paid' ? '#047857' : '#b45309',
                                                            }}
                                                        >
                                                            {String(tx.payment_status || 'pending').toUpperCase()}
                                                        </span>
                                                    </td>
                                                    <td style={{ padding: '9px 10px', textAlign: 'right', fontWeight: 700 }}>
                                                        {formatExactCurrency(toNum(tx.amount))}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>

                        <div className="mgr-card">
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                                <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 700 }}>Top Selling Branch Products</h3>
                                <select
                                    value={topProductsLimit}
                                    onChange={(e) => setTopProductsLimit(Number(e.target.value))}
                                    aria-label="Top products limit"
                                    style={{ padding: '4px 8px', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 12, background: '#fff' }}
                                >
                                    <option value={5}>Top 5</option>
                                    <option value={10}>Top 10</option>
                                    <option value={20}>Top 20</option>
                                </select>
                            </div>

                            {topProducts.length === 0 ? (
                                <div style={{ padding: 22, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                                    No top product sales recorded for this period.
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                    {topProducts.map((item, idx) => (
                                        <div
                                            key={item.product_id || item.product_name || idx}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                padding: '9px 12px',
                                                borderRadius: 10,
                                                background: '#f8fafc',
                                                border: '1px solid #f1f5f9',
                                            }}
                                        >
                                            <div>
                                                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                                                    {idx + 1}. {item.product_name}
                                                </div>
                                                <div style={{ fontSize: 11.5, color: '#64748b' }}>
                                                    Qty Sold: {item.quantity_sold}
                                                </div>
                                            </div>
                                            <div style={{ fontSize: 13.5, fontWeight: 700, color: '#6366f1' }}>
                                                {formatExactCurrency(item.revenue)}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default ManagerDashboardPage;
