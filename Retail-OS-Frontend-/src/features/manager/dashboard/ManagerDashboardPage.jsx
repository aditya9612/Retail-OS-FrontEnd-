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
    BsBarChartFill,
    BsBell,
    BsBoxSeam,
    BsCashStack,
    BsCheck2Square,
    BsClockHistory,
    BsCreditCard2Front,
    BsExclamationTriangle,
    BsGraphUpArrow,
    BsGrid1X2Fill,
    BsReceiptCutoff,
    BsShieldCheck,
    BsTrophyFill,
} from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { useStore } from '../../../context/StoreContext';
import { getManagerOverview } from '../../../services/managerService';
import { formatCompactCurrency, formatExactCurrency } from '../../../utils/currencyFormat';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError } from '../../../components/manager/managerErrorUtils';
import {
    Button,
    InlineAlert,
    KpiCard,
    KpiGrid,
    PageContainer,
    PageHeader,
    SectionCard,
    SelectInput,
    StatusBadge,
    SummaryStrip,
    SummaryStripItem,
    TabGroup,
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
    const { selectedStore } = useStore();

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

    const resolvedStoreLabel = overview?.store_name || selectedStore?.name || 'Branch Overview';

    return (
        <PageContainer className="dashboard-page">
            {/* Header & Period Controls */}
            <PageHeader
                icon={<BsGrid1X2Fill />}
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
                            <label htmlFor="mgr-kpi-period" className="ros-label" style={{ whiteSpace: 'nowrap' }}>
                                KPI Period:
                            </label>
                            <SelectInput
                                id="mgr-kpi-period"
                                value={period}
                                onChange={(e) => setPeriod(e.target.value)}
                                style={{ width: 'auto', minWidth: 136, height: 36, fontWeight: 600 }}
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
                    message="Store isolation mismatch detected: returned metrics do not match your assigned branch."
                    style={{ fontWeight: 700 }}
                />
            )}

            {!hasCrossStoreMismatch && (
                <>
                    {/* 4 Primary Manager KPI Cards */}
                    <KpiGrid columns={4}>
                        <KpiCard
                            variant="total-sales"
                            title="TODAY SALES"
                            value={loading && !overview ? '—' : formatCompactCurrency(todaySales)}
                            subtitle={
                                dailyTarget > 0
                                    ? `${targetPct.toFixed(1)}% of ${formatCompactCurrency(dailyTarget)} target`
                                    : `Monthly: ${formatCompactCurrency(toNum(overview?.monthly_sales))}`
                            }
                            subtitleColor="#047857"
                            icon={<BsGraphUpArrow />}
                        />

                        <KpiCard
                            variant="profit"
                            title="OPEN REGISTERS"
                            value={loading && !overview ? '—' : `${openShiftsCount} Active`}
                            subtitle={`Drawer Cash: ${formatExactCurrency(openDrawerCash)}`}
                            icon={<BsClockHistory />}
                            onClick={() => navigate('/manager/shifts')}
                        />

                        <KpiCard
                            variant="warning"
                            title="PENDING APPROVALS"
                            value={loading && !overview ? '—' : `${totalApprovals} Waiting`}
                            valueColor={totalApprovals > 0 ? '#d97706' : '#0f172a'}
                            subtitle={`${pendingRefunds} Refunds · ${pendingReturns} Returns · ${pendingTransfers} Transfers`}
                            icon={<BsBell />}
                            onClick={() => navigate('/manager/approvals/refunds')}
                        />

                        <KpiCard
                            variant="danger"
                            title="STOCK & EXPIRY ALERTS"
                            value={loading && !overview ? '—' : `${lowStockCount} Low SKUs`}
                            valueColor={lowStockCount + expiringCount > 0 ? '#dc2626' : '#0f172a'}
                            subtitle={`${expiringCount} Expiring · ${toNum(overview?.out_of_stock_products)} Out of Stock`}
                            subtitleColor="#dc2626"
                            icon={<BsExclamationTriangle />}
                            onClick={() => navigate('/manager/inventory/stock')}
                        />
                    </KpiGrid>

                    {/* Period Financial Snapshot + Pending Alerts Strip */}
                    <SummaryStrip ariaLabel="Branch Financial Snapshot">
                        <SummaryStripItem
                            label={`NET REVENUE (${period.replace('_', ' ').toUpperCase()})`}
                            value={formatCompactCurrency(toNum(overview?.net_revenue ?? overview?.total_revenue))}
                            subtitle={`${toNum(overview?.orders_count)} orders · AOV ${formatExactCurrency(toNum(overview?.average_order_value))}`}
                        />
                        <SummaryStripItem
                            label="POS VS ONLINE"
                            value={formatCompactCurrency(toNum(overview?.pos_sales))}
                            subtitle={`Online: ${formatCompactCurrency(toNum(overview?.online_sales))}`}
                        />
                        <SummaryStripItem
                            label="NET PROFIT & EXPENSES"
                            value={formatCompactCurrency(toNum(overview?.net_profit))}
                            valueColor="#047857"
                            subtitle={`Expenses: ${formatCompactCurrency(toNum(overview?.operating_expenses))}`}
                        />
                        <SummaryStripItem
                            label="PENDING ALERTS"
                            value={`${unpaidOrdersAlert} Unpaid · ${pendingReturnsAlert} Returns · ${pendingPOsAlert} POs`}
                            subtitle={`Stock Value: ${formatCompactCurrency(toNum(overview?.total_inventory_value))}`}
                        />
                    </SummaryStrip>

                    {/* Charts + Payment Split */}
                    <div className="mgr-two-col">
                        <SectionCard
                            title={chartTab === 'rev_cost' ? 'Revenue vs Cost' : 'Sales vs Target'}
                            icon={<BsBarChartFill />}
                            iconVariant="blue"
                            headerActions={
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                    <TabGroup
                                        activeTab={chartTab}
                                        onChange={setChartTab}
                                        style={{ marginBottom: 0 }}
                                        tabs={[
                                            { id: 'rev_cost', label: 'Revenue vs Cost' },
                                            { id: 'sales_target', label: 'Sales vs Target' },
                                        ]}
                                    />
                                    <SelectInput
                                        id="mgr-overview-period"
                                        aria-label="Chart Range"
                                        value={overviewPeriod}
                                        onChange={(e) => setOverviewPeriod(e.target.value)}
                                        style={{ width: 'auto', minWidth: 120, height: 34, fontSize: 12, fontWeight: 600 }}
                                    >
                                        <option value="this_year">This Year</option>
                                        <option value="this_month">This Month</option>
                                        <option value="last_month">Last Month</option>
                                    </SelectInput>
                                </div>
                            }
                        >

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
                        </SectionCard>

                        <SectionCard
                            title="Payment Summary"
                            icon={<BsCreditCard2Front />}
                            iconVariant="indigo"
                            headerActions={
                                <span style={{ fontSize: 12, color: '#64748b' }}>
                                    Collected: <strong>{formatCompactCurrency(collectedAmount)}</strong>
                                </span>
                            }
                        >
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
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => navigate('/manager/approvals/refunds')}
                                        icon={<BsCheck2Square size={14} color="#6366f1" />}
                                        style={{ justifyContent: 'flex-start' }}
                                    >
                                        Approvals ({totalApprovals})
                                    </Button>
                                </PermissionGate>
                                <PermissionGate permission="pos:shift_manage">
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => navigate('/manager/shifts')}
                                        icon={<BsClockHistory size={14} color="#059669" />}
                                        style={{ justifyContent: 'flex-start' }}
                                    >
                                        POS Shifts ({openShiftsCount})
                                    </Button>
                                </PermissionGate>
                                <PermissionGate anyOf={['inventory:read', 'grn:read']}>
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => navigate('/manager/inventory/stock')}
                                        icon={<BsBoxSeam size={14} color="#d97706" />}
                                        style={{ justifyContent: 'flex-start' }}
                                    >
                                        Stock &amp; GRN
                                    </Button>
                                </PermissionGate>
                                <PermissionGate anyOf={['store_expenses:read', 'stores:read', 'store_targets:read']}>
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => navigate('/manager/finance/expenses')}
                                        icon={<BsCashStack size={14} color="#0ea5e9" />}
                                        style={{ justifyContent: 'flex-start' }}
                                    >
                                        Expenses &amp; EOD
                                    </Button>
                                </PermissionGate>
                            </div>
                        </SectionCard>
                    </div>

                    {/* Recent Transactions + Top Products */}
                    <div className="mgr-two-col">
                        <SectionCard
                            title="Recent Branch Transactions"
                            icon={<BsReceiptCutoff />}
                            iconVariant="blue"
                            headerActions={
                                <PermissionGate anyOf={['sales:read', 'orders:read', 'invoices:read']}>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => navigate('/manager/sales/invoices')}
                                        style={{ color: '#6366f1' }}
                                    >
                                        View Sales &amp; Invoices →
                                    </Button>
                                </PermissionGate>
                            }
                        >
                            {recentTransactions.length === 0 ? (
                                <div style={{ padding: 22, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                                    No recent transactions returned for this branch.
                                </div>
                            ) : (
                                <div className="dashboard-table-wrap">
                                    <table className="dashboard-table">
                                        <thead>
                                            <tr>
                                                <th>Order Number</th>
                                                <th>Order Status</th>
                                                <th>Payment</th>
                                                <th style={{ textAlign: 'right' }}>Amount</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {recentTransactions.map((tx, idx) => (
                                                <tr key={tx.order_id || tx.order_number || idx}>
                                                    <td>
                                                        <strong>{tx.order_number || tx.order_id || '—'}</strong>
                                                        <div style={{ fontSize: 11, color: '#64748b' }}>
                                                            {tx.created_at ? new Date(tx.created_at).toLocaleString('en-IN') : '—'}
                                                        </div>
                                                    </td>
                                                    <td style={{ textTransform: 'uppercase', fontSize: 11.5, fontWeight: 700 }}>
                                                        {tx.order_status || 'unknown'}
                                                    </td>
                                                    <td>
                                                        <StatusBadge
                                                            variant={String(tx.payment_status).toLowerCase() === 'paid' ? 'success' : 'warning'}
                                                            label={String(tx.payment_status || 'pending').toUpperCase()}
                                                        />
                                                    </td>
                                                    <td style={{ textAlign: 'right', fontWeight: 700 }}>
                                                        {formatExactCurrency(toNum(tx.amount))}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </SectionCard>

                        <SectionCard
                            title="Top Selling Branch Products"
                            icon={<BsTrophyFill />}
                            iconVariant="yellow"
                            headerActions={
                                <SelectInput
                                    value={topProductsLimit}
                                    onChange={(e) => setTopProductsLimit(Number(e.target.value))}
                                    aria-label="Top products limit"
                                    style={{ width: 'auto', minWidth: 96, height: 32, fontSize: 12, fontWeight: 600 }}
                                >
                                    <option value={5}>Top 5</option>
                                    <option value={10}>Top 10</option>
                                    <option value={20}>Top 20</option>
                                </SelectInput>
                            }
                        >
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
                        </SectionCard>
                    </div>
                </>
            )}
        </PageContainer>
    );
};

export default ManagerDashboardPage;
