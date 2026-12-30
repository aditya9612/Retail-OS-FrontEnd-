import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    BsCashStack,
    BsClockHistory,
    BsExclamationTriangleFill,
    BsPersonBadge,
    BsReceiptCutoff,
    BsSearch,
    BsShieldCheck,
    BsX,
} from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { getCashierPerformanceReport } from '../../../services/managerService';
import { formatCompactCurrency, formatExactCurrency } from '../../../utils/currencyFormat';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import {
    BillingKpiCard,
    BillingKpiGrid,
    BillingPageHeader,
    BillingPageShell,
    BillingPagination,
} from '../../../components/BillingGst/BillingGstCommon';
import { DateInput, InlineAlert } from '../../../components/ui';

const extractCashierRows = (payload) => {
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.cashiers)) return payload.cashiers;
    if (Array.isArray(payload?.performance)) return payload.performance;
    if (Array.isArray(payload?.rows)) return payload.rows;
    if (Array.isArray(payload?.report)) return payload.report;
    const norm = normalizeListResponse(payload);
    return Array.isArray(norm?.items) ? norm.items : [];
};

const ManagerCashierPerformancePage = () => {
    const { storeId } = useAuth();

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [rows, setRows] = useState([]);

    const [searchQuery, setSearchQuery] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    const loadPerformance = useCallback(async () => {
        if (!storeId) {
            setRows([]);
            setLoading(false);
            return;
        }
        setLoading(true);
        setError('');
        try {
            const res = await getCashierPerformanceReport({
                store_id: storeId,
                start_date: startDate || undefined,
                end_date: endDate || undefined,
            });
            setRows(extractCashierRows(res));
        } catch (err) {
            setRows([]);
            setError(extractManagerError(err, 'Unable to load cashier performance report.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, startDate, endDate]);

    useEffect(() => {
        loadPerformance();
    }, [loadPerformance]);

    const filteredRows = useMemo(() => {
        const list = Array.isArray(rows) ? rows : [];
        const q = searchQuery.trim().toLowerCase();
        if (!q) return list;
        return list.filter((r) => {
            const label = `${r.cashier_name || r.full_name || r.name || r.staff_name || r.user_name || ''} ${r.email || ''}`.toLowerCase();
            return label.includes(q);
        });
    }, [rows, searchQuery]);

    const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const pagedRows = useMemo(() => {
        const start = (safePage - 1) * pageSize;
        return filteredRows.slice(start, start + pageSize);
    }, [filteredRows, safePage, pageSize]);

    const totals = useMemo(() => {
        return filteredRows.reduce(
            (acc, r) => {
                acc.shifts += Number(r.shifts_count ?? r.total_shifts ?? 0) || 0;
                acc.bills += Number(r.invoices_count ?? r.total_transactions ?? r.orders_count ?? 0) || 0;
                acc.sales += Number(r.total_sales ?? r.net_sales ?? 0) || 0;
                return acc;
            },
            { shifts: 0, bills: 0, sales: 0 }
        );
    }, [filteredRows]);

    const hasActiveFilters = Boolean(searchQuery.trim() || startDate || endDate);

    const handleResetFilters = () => {
        setSearchQuery('');
        setStartDate('');
        setEndDate('');
        setPage(1);
    };

    return (
        <BillingPageShell>
            <BillingPageHeader
                icon={<BsPersonBadge />}
                title="Cashier Performance"
                subtitle="Monitor cashier shift counts, billed invoice volume, refunds, and register cash accuracy"
            />

            {!storeId && (
                <InlineAlert
                    variant="warning"
                    message="No assigned store found for your account. Cashier performance requires an active store assignment."
                    style={{ marginBottom: 16 }}
                />
            )}

            <BillingKpiGrid columns={4}>
                <BillingKpiCard
                    title="CASHIERS TRACKED"
                    value={loading ? '—' : filteredRows.length}
                    icon={<BsPersonBadge />}
                    iconBg="#eef2ff"
                    iconColor="#4f46e5"
                />
                <BillingKpiCard
                    title="TOTAL SHIFTS"
                    value={loading ? '—' : totals.shifts}
                    icon={<BsClockHistory />}
                    iconBg="#fffbeb"
                    iconColor="#d97706"
                />
                <BillingKpiCard
                    title="BILLS / INVOICES"
                    value={loading ? '—' : totals.bills}
                    icon={<BsReceiptCutoff />}
                    iconBg="#f0f9ff"
                    iconColor="#0284c7"
                />
                <BillingKpiCard
                    title="TOTAL SALES"
                    value={loading ? '—' : formatCompactCurrency(totals.sales)}
                    tooltip={formatExactCurrency(totals.sales)}
                    icon={<BsCashStack />}
                    iconBg="#ecfdf5"
                    iconColor="#15803d"
                    valueColor="#15803d"
                />
            </BillingKpiGrid>

            <div
                style={{
                    background: '#ffffff',
                    border: '1px solid #e5e7eb',
                    borderRadius: 12,
                    overflow: 'hidden',
                    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
                }}
            >
                <div style={{ padding: '12px 16px', borderBottom: '1px solid #f3f4f6' }}>
                    <div className="bgst-toolbar-row">
                        <div className="bgst-search-box">
                            <div style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'center' }}>
                                <BsSearch size={14} style={{ position: 'absolute', left: 14, color: '#94a3b8', pointerEvents: 'none' }} />
                                <input
                                    type="text"
                                    placeholder="Search cashier name or email…"
                                    value={searchQuery}
                                    onChange={(e) => {
                                        setSearchQuery(e.target.value);
                                        setPage(1);
                                    }}
                                    style={{
                                        width: '100%',
                                        height: 40,
                                        padding: searchQuery ? '0 36px 0 38px' : '0 14px 0 38px',
                                        borderRadius: 10,
                                        border: '1px solid #cbd5e1',
                                        fontSize: 13.5,
                                        outline: 'none',
                                        background: '#ffffff',
                                        color: '#0f172a',
                                        boxSizing: 'border-box',
                                    }}
                                />
                                {Boolean(searchQuery) && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSearchQuery('');
                                            setPage(1);
                                        }}
                                        style={{
                                            position: 'absolute',
                                            right: 10,
                                            background: 'none',
                                            border: 'none',
                                            cursor: 'pointer',
                                            color: '#94a3b8',
                                            display: 'flex',
                                            alignItems: 'center',
                                        }}
                                        aria-label="Clear search"
                                    >
                                        <BsX size={16} />
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="bgst-filter-group">
                            <DateInput
                                aria-label="From date"
                                value={startDate}
                                onChange={(e) => {
                                    setStartDate(e.target.value);
                                    setPage(1);
                                }}
                                style={{ height: 40, width: 'auto' }}
                            />
                            <DateInput
                                aria-label="To date"
                                value={endDate}
                                onChange={(e) => {
                                    setEndDate(e.target.value);
                                    setPage(1);
                                }}
                                style={{ height: 40, width: 'auto' }}
                            />
                            {hasActiveFilters && (
                                <button
                                    type="button"
                                    onClick={handleResetFilters}
                                    className="bgst-btn-secondary"
                                    style={{ color: '#ef4444', borderColor: '#fca5a5', height: 40 }}
                                >
                                    <BsX size={14} /> Clear Filters
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {error && (
                    <div
                        style={{
                            margin: '12px 16px 0',
                            background: '#fef2f2',
                            border: '1px solid #fecaca',
                            borderRadius: 8,
                            padding: '10px 14px',
                            color: '#b91c1c',
                            fontSize: 12.5,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <BsExclamationTriangleFill size={14} />
                            <span>{error}</span>
                        </div>
                        <button type="button" onClick={loadPerformance} className="bgst-btn-secondary" style={{ height: 30, padding: '0 10px', fontSize: 11.5 }}>
                            Retry
                        </button>
                    </div>
                )}

                <div style={{ overflowX: 'auto', width: '100%' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                        <thead>
                            <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                <th style={{ padding: '11px 8px', width: 55, textAlign: 'center', whiteSpace: 'nowrap' }}>Sr. No.</th>
                                <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Cashier</th>
                                <th style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Shifts</th>
                                <th style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Bills / Invoices</th>
                                <th style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Refunds</th>
                                <th style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Cash Variance</th>
                                <th style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Net / Total Sales</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr>
                                    <td colSpan={7} style={{ textAlign: 'center', padding: '44px 0', color: '#64748b', fontWeight: 600 }}>
                                        Loading cashier performance…
                                    </td>
                                </tr>
                            ) : pagedRows.length === 0 ? (
                                <tr>
                                    <td colSpan={7} style={{ textAlign: 'center', padding: '44px 16px', color: '#94a3b8' }}>
                                        No cashier activity recorded for the selected filters.
                                    </td>
                                </tr>
                            ) : (
                                pagedRows.map((r, idx) => {
                                    const srNo = (safePage - 1) * pageSize + idx + 1;
                                    const cashierLabel = r.cashier_name || r.full_name || r.name || r.email || 'Cashier';
                                    const shiftsCount = r.shifts_count ?? r.total_shifts ?? 0;
                                    const billsCount = r.invoices_count ?? r.total_transactions ?? r.orders_count ?? 0;
                                    const refundsVal = Number(r.total_refunds ?? r.refund_amount ?? 0);
                                    const varianceVal = Number(r.total_cash_variance ?? r.cash_variance ?? 0);
                                    const salesVal = Number(r.total_sales ?? r.net_sales ?? 0);
                                    const cleanVariance = varianceVal === 0;
                                    return (
                                        <tr
                                            key={r.cashier_id || r.user_id || idx}
                                            style={{ borderBottom: '1px solid #f3f4f6', transition: 'background-color 0.15s ease' }}
                                            onMouseEnter={(e) => { e.currentTarget.style.background = '#f9fafb'; }}
                                            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                                        >
                                            <td style={{ padding: '11px 8px', textAlign: 'center', color: '#6b7280', fontWeight: 600, fontSize: 12 }}>
                                                {srNo}
                                            </td>
                                            <td style={{ padding: '11px 14px', fontWeight: 700, color: '#0f172a' }}>
                                                <div>{cashierLabel}</div>
                                                {r.email && (
                                                    <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 500 }}>
                                                        {r.email}
                                                    </div>
                                                )}
                                            </td>
                                            <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 600, color: '#334155' }}>
                                                {shiftsCount}
                                            </td>
                                            <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 600, color: '#334155' }}>
                                                {billsCount}
                                            </td>
                                            <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 600, color: refundsVal > 0 ? '#b91c1c' : '#64748b', whiteSpace: 'nowrap' }}>
                                                {formatExactCurrency(refundsVal)}
                                            </td>
                                            <td style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                <span
                                                    className="dash-badge"
                                                    style={{
                                                        background: cleanVariance ? '#ecfdf5' : '#fef2f2',
                                                        color: cleanVariance ? '#15803d' : '#b91c1c',
                                                        fontWeight: 700,
                                                        fontSize: 11.5,
                                                        padding: '3px 9px',
                                                        borderRadius: 6,
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 4,
                                                    }}
                                                >
                                                    {cleanVariance && <BsShieldCheck size={11} />}
                                                    {formatExactCurrency(varianceVal)}
                                                </span>
                                            </td>
                                            <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                                                {formatExactCurrency(salesVal)}
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                <BillingPagination
                    page={safePage}
                    pageSize={pageSize}
                    totalCount={filteredRows.length}
                    onPageChange={setPage}
                    onPageSizeChange={(sz) => {
                        setPageSize(sz);
                        setPage(1);
                    }}
                    pageSizeOptions={[10, 20, 50]}
                    recordLabel="cashiers"
                />
            </div>
        </BillingPageShell>
    );
};

export default ManagerCashierPerformancePage;
