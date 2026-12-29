import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import {
    BsBarChartLineFill,
    BsCalendarRange,
    BsCashCoin,
    BsCheckCircleFill,
    BsClockHistory,
    BsDownload,
    BsExclamationTriangleFill,
    BsReceiptCutoff,
    BsSearch,
    BsShieldCheck,
    BsX,
} from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import {
    exportManagerCashVarianceCsv,
    exportManagerDailySalesCsv,
    getManagerCashVarianceReport,
    getManagerDailySalesReport,
} from '../../../services/managerService';
import { formatCompactCurrency, formatExactCurrency } from '../../../utils/currencyFormat';
import { extractManagerError } from '../../../components/manager/managerErrorUtils';
import {
    BillingKpiCard,
    BillingKpiGrid,
    BillingPageHeader,
    BillingPageShell,
    BillingPagination,
} from '../../../components/BillingGst/BillingGstCommon';
import { DateInput, InlineAlert } from '../../../components/ui';

function getIsoOffsetDays(daysOffset = 0) {
    const d = new Date();
    d.setDate(d.getDate() + daysOffset);
    return d.toISOString().slice(0, 10);
}

function formatDateTime(value) {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function triggerCsvDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

function getVarianceBadgeStyle(status) {
    const norm = String(status || '').toLowerCase();
    if (norm === 'matched' || norm === 'balanced' || norm === 'ok') {
        return { bg: '#ecfdf5', color: '#15803d', label: status };
    }
    if (norm === 'open') {
        return { bg: '#eff6ff', color: '#1d4ed8', label: status };
    }
    if (norm === 'over') {
        return { bg: '#fffbeb', color: '#b45309', label: status };
    }
    if (norm === 'short' || norm === 'variance' || norm === 'mismatch') {
        return { bg: '#fef2f2', color: '#b91c1c', label: status };
    }
    return { bg: '#f1f5f9', color: '#475569', label: status || 'Recorded' };
}

const ManagerBranchReportsPage = () => {
    const { storeId } = useAuth();
    const todayIso = useMemo(() => getIsoOffsetDays(0), []);
    const defaultStartIso = useMemo(() => getIsoOffsetDays(-6), []);

    const [activeReport, setActiveReport] = useState('daily_sales');

    // Daily Sales state
    const [startDate, setStartDate] = useState(defaultStartIso);
    const [endDate, setEndDate] = useState(todayIso);
    const [salesSearch, setSalesSearch] = useState('');
    const [salesReport, setSalesReport] = useState(null);
    const [salesLoading, setSalesLoading] = useState(true);
    const [salesError, setSalesError] = useState('');
    const [salesPage, setSalesPage] = useState(1);
    const [salesPageSize, setSalesPageSize] = useState(10);

    // Cash Variance state
    const [reportDate, setReportDate] = useState(todayIso);
    const [varianceSearch, setVarianceSearch] = useState('');
    const [varianceStatusFilter, setVarianceStatusFilter] = useState('');
    const [varianceReport, setVarianceReport] = useState(null);
    const [varianceLoading, setVarianceLoading] = useState(true);
    const [varianceError, setVarianceError] = useState('');
    const [variancePage, setVariancePage] = useState(1);
    const [variancePageSize, setVariancePageSize] = useState(10);

    const [exporting, setExporting] = useState(false);

    const loadDailySales = useCallback(async () => {
        if (!storeId) {
            setSalesReport(null);
            setSalesLoading(false);
            return;
        }
        setSalesLoading(true);
        setSalesError('');
        try {
            const res = await getManagerDailySalesReport({
                start_date: startDate || undefined,
                end_date: endDate || undefined,
            });
            setSalesReport(res || null);
        } catch (err) {
            setSalesReport(null);
            setSalesError(extractManagerError(err, 'Unable to load daily sales report.').message);
        } finally {
            setSalesLoading(false);
        }
    }, [storeId, startDate, endDate]);

    const loadCashVariance = useCallback(async () => {
        if (!storeId) {
            setVarianceReport(null);
            setVarianceLoading(false);
            return;
        }
        setVarianceLoading(true);
        setVarianceError('');
        try {
            const res = await getManagerCashVarianceReport({
                report_date: reportDate || undefined,
            });
            setVarianceReport(res || null);
        } catch (err) {
            setVarianceReport(null);
            setVarianceError(extractManagerError(err, 'Unable to load cash variance report.').message);
        } finally {
            setVarianceLoading(false);
        }
    }, [storeId, reportDate]);

    useEffect(() => {
        if (activeReport === 'daily_sales') {
            loadDailySales();
        } else {
            loadCashVariance();
        }
    }, [activeReport, loadDailySales, loadCashVariance]);

    const dailyItems = useMemo(() => {
        const items = Array.isArray(salesReport?.items) ? salesReport.items : [];
        const q = salesSearch.trim().toLowerCase();
        if (!q) return items;
        return items.filter((item) =>
            String(item.date || item.report_date || '').toLowerCase().includes(q)
        );
    }, [salesReport, salesSearch]);

    const salesTotalPages = Math.max(1, Math.ceil(dailyItems.length / salesPageSize));
    const safeSalesPage = Math.min(salesPage, salesTotalPages);
    const pagedDailyItems = useMemo(() => {
        const start = (safeSalesPage - 1) * salesPageSize;
        return dailyItems.slice(start, start + salesPageSize);
    }, [dailyItems, safeSalesPage, salesPageSize]);

    const varianceItems = useMemo(() => {
        const items = Array.isArray(varianceReport?.items) ? varianceReport.items : [];
        const q = varianceSearch.trim().toLowerCase();
        const st = varianceStatusFilter.trim().toLowerCase();
        return items.filter((item) => {
            if (st && String(item.variance_status || '').toLowerCase() !== st) return false;
            if (!q) return true;
            const hay = `${item.cashier_name || ''} ${item.register_id || ''} ${item.variance_status || ''}`.toLowerCase();
            return hay.includes(q);
        });
    }, [varianceReport, varianceSearch, varianceStatusFilter]);

    const varianceTotalPages = Math.max(1, Math.ceil(varianceItems.length / variancePageSize));
    const safeVariancePage = Math.min(variancePage, varianceTotalPages);
    const pagedVarianceItems = useMemo(() => {
        const start = (safeVariancePage - 1) * variancePageSize;
        return varianceItems.slice(start, start + variancePageSize);
    }, [varianceItems, safeVariancePage, variancePageSize]);

    const handleExportCsv = async () => {
        if (!storeId || exporting) return;
        setExporting(true);
        try {
            if (activeReport === 'daily_sales') {
                const { blob, filename } = await exportManagerDailySalesCsv({
                    start_date: startDate || undefined,
                    end_date: endDate || undefined,
                });
                triggerCsvDownload(blob, filename || `daily_sales_${startDate}_${endDate}.csv`);
                toast.success('Daily sales CSV exported.');
            } else {
                const { blob, filename } = await exportManagerCashVarianceCsv({
                    report_date: reportDate || undefined,
                });
                triggerCsvDownload(blob, filename || `cash_variance_${reportDate}.csv`);
                toast.success('Cash variance CSV exported.');
            }
        } catch (err) {
            toast.error(extractManagerError(err, 'Failed to export report CSV.').message);
        } finally {
            setExporting(false);
        }
    };

    const hasSalesFilters = Boolean(
        salesSearch.trim() || startDate !== defaultStartIso || endDate !== todayIso
    );

    const hasVarianceFilters = Boolean(
        varianceSearch.trim() || varianceStatusFilter || reportDate !== todayIso
    );

    const handleResetSalesFilters = () => {
        setSalesSearch('');
        setStartDate(defaultStartIso);
        setEndDate(todayIso);
        setSalesPage(1);
    };

    const handleResetVarianceFilters = () => {
        setVarianceSearch('');
        setVarianceStatusFilter('');
        setReportDate(todayIso);
        setVariancePage(1);
    };

    const totalVarianceNum = Number(varianceReport?.total_variance ?? 0);

    return (
        <BillingPageShell>
            <BillingPageHeader
                icon={<BsBarChartLineFill />}
                title="Branch Reports"
                subtitle="Daily sales performance and POS shift cash variance reports for your assigned branch"
                actions={
                    <button
                        type="button"
                        className="bgst-btn-primary"
                        onClick={handleExportCsv}
                        disabled={!storeId || exporting}
                    >
                        <BsDownload size={15} />
                        <span>{exporting ? 'Exporting…' : 'Export CSV'}</span>
                    </button>
                }
            />

            {!storeId && (
                <InlineAlert
                    variant="warning"
                    message="No assigned store found for your account. Branch reports require an active store assignment."
                    style={{ marginBottom: 16 }}
                />
            )}

            {/* Report View Switcher */}
            <div
                style={{
                    display: 'inline-flex',
                    gap: 6,
                    padding: 4,
                    background: '#f1f5f9',
                    borderRadius: 10,
                    marginBottom: 18,
                    border: '1px solid #e2e8f0',
                }}
            >
                <button
                    type="button"
                    onClick={() => setActiveReport('daily_sales')}
                    style={{
                        border: 'none',
                        borderRadius: 8,
                        padding: '8px 16px',
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 7,
                        background: activeReport === 'daily_sales' ? '#ffffff' : 'transparent',
                        color: activeReport === 'daily_sales' ? '#0f172a' : '#64748b',
                        boxShadow: activeReport === 'daily_sales' ? '0 1px 2px rgba(15,23,42,0.08)' : 'none',
                    }}
                >
                    <BsBarChartLineFill size={13} />
                    <span>Daily Sales Report</span>
                </button>
                <button
                    type="button"
                    onClick={() => setActiveReport('cash_variance')}
                    style={{
                        border: 'none',
                        borderRadius: 8,
                        padding: '8px 16px',
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 7,
                        background: activeReport === 'cash_variance' ? '#ffffff' : 'transparent',
                        color: activeReport === 'cash_variance' ? '#0f172a' : '#64748b',
                        boxShadow: activeReport === 'cash_variance' ? '0 1px 2px rgba(15,23,42,0.08)' : 'none',
                    }}
                >
                    <BsCashCoin size={13} />
                    <span>Cash Variance Report</span>
                </button>
            </div>

            {activeReport === 'daily_sales' ? (
                <>
                    <BillingKpiGrid columns={4}>
                        <BillingKpiCard
                            title="GROSS SALES"
                            value={salesLoading ? '—' : formatCompactCurrency(salesReport?.total_sales ?? 0)}
                            tooltip={formatExactCurrency(salesReport?.total_sales ?? 0)}
                            icon={<BsBarChartLineFill />}
                            iconBg="#eef2ff"
                            iconColor="#4f46e5"
                        />
                        <BillingKpiCard
                            title="TOTAL REFUNDS"
                            value={salesLoading ? '—' : formatCompactCurrency(salesReport?.total_refund_amount ?? 0)}
                            tooltip={formatExactCurrency(salesReport?.total_refund_amount ?? 0)}
                            icon={<BsExclamationTriangleFill />}
                            iconBg="#fef2f2"
                            iconColor="#dc2626"
                        />
                        <BillingKpiCard
                            title="NET SALES"
                            value={salesLoading ? '—' : formatCompactCurrency(salesReport?.net_sales ?? 0)}
                            tooltip={formatExactCurrency(salesReport?.net_sales ?? 0)}
                            icon={<BsShieldCheck />}
                            iconBg="#ecfdf5"
                            iconColor="#15803d"
                            valueColor="#15803d"
                        />
                        <BillingKpiCard
                            title="TRANSACTIONS"
                            value={salesLoading ? '—' : (salesReport?.total_transactions ?? 0)}
                            icon={<BsReceiptCutoff />}
                            iconBg="#f0f9ff"
                            iconColor="#0284c7"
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
                                            placeholder="Filter days by date (YYYY-MM-DD)…"
                                            value={salesSearch}
                                            onChange={(e) => {
                                                setSalesSearch(e.target.value);
                                                setSalesPage(1);
                                            }}
                                            style={{
                                                width: '100%',
                                                height: 40,
                                                padding: salesSearch ? '0 36px 0 38px' : '0 14px 0 38px',
                                                borderRadius: 10,
                                                border: '1px solid #cbd5e1',
                                                fontSize: 13.5,
                                                outline: 'none',
                                                background: '#ffffff',
                                                color: '#0f172a',
                                                boxSizing: 'border-box',
                                            }}
                                        />
                                        {Boolean(salesSearch) && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSalesSearch('');
                                                    setSalesPage(1);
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
                                    <button
                                        type="button"
                                        className="bgst-btn-secondary"
                                        style={{ height: 40, padding: '0 12px' }}
                                        onClick={() => {
                                            setStartDate(todayIso);
                                            setEndDate(todayIso);
                                            setSalesPage(1);
                                        }}
                                    >
                                        <BsCalendarRange size={13} /> Today
                                    </button>
                                    <button
                                        type="button"
                                        className="bgst-btn-secondary"
                                        style={{ height: 40, padding: '0 12px' }}
                                        onClick={() => {
                                            setStartDate(defaultStartIso);
                                            setEndDate(todayIso);
                                            setSalesPage(1);
                                        }}
                                    >
                                        Last 7 Days
                                    </button>
                                    <DateInput
                                        aria-label="From date"
                                        value={startDate}
                                        onChange={(e) => {
                                            setStartDate(e.target.value);
                                            setSalesPage(1);
                                        }}
                                        style={{ height: 40, width: 'auto' }}
                                    />
                                    <DateInput
                                        aria-label="To date"
                                        value={endDate}
                                        onChange={(e) => {
                                            setEndDate(e.target.value);
                                            setSalesPage(1);
                                        }}
                                        style={{ height: 40, width: 'auto' }}
                                    />
                                    {hasSalesFilters && (
                                        <button
                                            type="button"
                                            onClick={handleResetSalesFilters}
                                            className="bgst-btn-secondary"
                                            style={{ color: '#ef4444', borderColor: '#fca5a5', height: 40 }}
                                        >
                                            <BsX size={14} /> Clear Filters
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>

                        {salesError && (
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
                                    <span>{salesError}</span>
                                </div>
                                <button type="button" onClick={loadDailySales} className="bgst-btn-secondary" style={{ height: 30, padding: '0 10px', fontSize: 11.5 }}>
                                    Retry
                                </button>
                            </div>
                        )}

                        <div style={{ overflowX: 'auto', width: '100%' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                                <thead>
                                    <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                        <th style={{ padding: '11px 8px', width: 55, textAlign: 'center', whiteSpace: 'nowrap' }}>Sr. No.</th>
                                        <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Report Date</th>
                                        <th style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Transactions</th>
                                        <th style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Gross Sales</th>
                                        <th style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Refunds</th>
                                        <th style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Net Sales</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {salesLoading ? (
                                        <tr>
                                            <td colSpan={6} style={{ textAlign: 'center', padding: '44px 0', color: '#64748b', fontWeight: 600 }}>
                                                Loading daily sales breakdown…
                                            </td>
                                        </tr>
                                    ) : pagedDailyItems.length === 0 ? (
                                        <tr>
                                            <td colSpan={6} style={{ textAlign: 'center', padding: '44px 16px', color: '#94a3b8' }}>
                                                No daily sales entries found for the selected date range.
                                            </td>
                                        </tr>
                                    ) : (
                                        pagedDailyItems.map((row, idx) => {
                                            const srNo = (safeSalesPage - 1) * salesPageSize + idx + 1;
                                            const txCount = row.total_transactions ?? row.transactions_count ?? 0;
                                            const gross = row.total_sales ?? row.gross_sales ?? 0;
                                            const refunds = row.total_refund_amount ?? row.refund_amount ?? 0;
                                            const net = row.net_sales ?? 0;
                                            return (
                                                <tr
                                                    key={row.date || row.report_date || idx}
                                                    style={{ borderBottom: '1px solid #f3f4f6', transition: 'background-color 0.15s ease' }}
                                                    onMouseEnter={(e) => { e.currentTarget.style.background = '#f9fafb'; }}
                                                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                                                >
                                                    <td style={{ padding: '11px 8px', textAlign: 'center', color: '#6b7280', fontWeight: 600, fontSize: 12 }}>
                                                        {srNo}
                                                    </td>
                                                    <td style={{ padding: '11px 14px', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                                                        {row.date || row.report_date || '—'}
                                                    </td>
                                                    <td style={{ padding: '11px 14px', textAlign: 'right', color: '#334155', fontWeight: 600 }}>
                                                        {txCount}
                                                    </td>
                                                    <td style={{ padding: '11px 14px', textAlign: 'right', color: '#0f172a', fontWeight: 600, whiteSpace: 'nowrap' }}>
                                                        {formatExactCurrency(gross)}
                                                    </td>
                                                    <td style={{ padding: '11px 14px', textAlign: 'right', color: Number(refunds) > 0 ? '#b91c1c' : '#64748b', fontWeight: 600, whiteSpace: 'nowrap' }}>
                                                        {formatExactCurrency(refunds)}
                                                    </td>
                                                    <td style={{ padding: '11px 14px', textAlign: 'right', color: '#15803d', fontWeight: 700, whiteSpace: 'nowrap' }}>
                                                        {formatExactCurrency(net)}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>

                        <BillingPagination
                            page={safeSalesPage}
                            pageSize={salesPageSize}
                            totalCount={dailyItems.length}
                            onPageChange={setSalesPage}
                            onPageSizeChange={(sz) => {
                                setSalesPageSize(sz);
                                setSalesPage(1);
                            }}
                            pageSizeOptions={[10, 20, 50]}
                            recordLabel="days"
                        />
                    </div>
                </>
            ) : (
                <>
                    <BillingKpiGrid columns={4}>
                        <BillingKpiCard
                            title="EXPECTED CASH"
                            value={varianceLoading ? '—' : formatCompactCurrency(varianceReport?.total_expected ?? 0)}
                            tooltip={formatExactCurrency(varianceReport?.total_expected ?? 0)}
                            icon={<BsCashCoin />}
                            iconBg="#eef2ff"
                            iconColor="#4f46e5"
                        />
                        <BillingKpiCard
                            title="COUNTED CASH"
                            value={varianceLoading ? '—' : formatCompactCurrency(varianceReport?.total_counted ?? 0)}
                            tooltip={formatExactCurrency(varianceReport?.total_counted ?? 0)}
                            icon={<BsCheckCircleFill />}
                            iconBg="#f0f9ff"
                            iconColor="#0284c7"
                        />
                        <BillingKpiCard
                            title="TOTAL VARIANCE"
                            value={varianceLoading ? '—' : formatCompactCurrency(totalVarianceNum)}
                            tooltip={formatExactCurrency(totalVarianceNum)}
                            icon={<BsExclamationTriangleFill />}
                            iconBg={totalVarianceNum === 0 ? '#ecfdf5' : '#fef2f2'}
                            iconColor={totalVarianceNum === 0 ? '#15803d' : '#dc2626'}
                            valueColor={totalVarianceNum === 0 ? '#15803d' : '#dc2626'}
                        />
                        <BillingKpiCard
                            title="SHIFTS (CLOSED / OPEN)"
                            value={varianceLoading ? '—' : `${varianceReport?.closed_shifts_count ?? 0} / ${varianceReport?.open_shifts_count ?? 0}`}
                            icon={<BsClockHistory />}
                            iconBg="#fffbeb"
                            iconColor="#d97706"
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
                                            placeholder="Search cashier or register…"
                                            value={varianceSearch}
                                            onChange={(e) => {
                                                setVarianceSearch(e.target.value);
                                                setVariancePage(1);
                                            }}
                                            style={{
                                                width: '100%',
                                                height: 40,
                                                padding: varianceSearch ? '0 36px 0 38px' : '0 14px 0 38px',
                                                borderRadius: 10,
                                                border: '1px solid #cbd5e1',
                                                fontSize: 13.5,
                                                outline: 'none',
                                                background: '#ffffff',
                                                color: '#0f172a',
                                                boxSizing: 'border-box',
                                            }}
                                        />
                                        {Boolean(varianceSearch) && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setVarianceSearch('');
                                                    setVariancePage(1);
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
                                    <select
                                        aria-label="Filter by variance status"
                                        className="bgst-filter-select"
                                        value={varianceStatusFilter}
                                        onChange={(e) => {
                                            setVarianceStatusFilter(e.target.value);
                                            setVariancePage(1);
                                        }}
                                        style={{ minWidth: 150 }}
                                    >
                                        <option value="">All Statuses</option>
                                        <option value="matched">Matched</option>
                                        <option value="short">Short</option>
                                        <option value="over">Over</option>
                                        <option value="open">Open</option>
                                    </select>
                                    <DateInput
                                        aria-label="Report date"
                                        value={reportDate}
                                        onChange={(e) => {
                                            setReportDate(e.target.value);
                                            setVariancePage(1);
                                        }}
                                        style={{ height: 40, width: 'auto' }}
                                    />
                                    {hasVarianceFilters && (
                                        <button
                                            type="button"
                                            onClick={handleResetVarianceFilters}
                                            className="bgst-btn-secondary"
                                            style={{ color: '#ef4444', borderColor: '#fca5a5', height: 40 }}
                                        >
                                            <BsX size={14} /> Clear Filters
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>

                        {varianceError && (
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
                                    <span>{varianceError}</span>
                                </div>
                                <button type="button" onClick={loadCashVariance} className="bgst-btn-secondary" style={{ height: 30, padding: '0 10px', fontSize: 11.5 }}>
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
                                        <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Register</th>
                                        <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Opened At</th>
                                        <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Closed At</th>
                                        <th style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Expected</th>
                                        <th style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Counted</th>
                                        <th style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Variance</th>
                                        <th style={{ padding: '11px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {varianceLoading ? (
                                        <tr>
                                            <td colSpan={9} style={{ textAlign: 'center', padding: '44px 0', color: '#64748b', fontWeight: 600 }}>
                                                Loading POS shift variance…
                                            </td>
                                        </tr>
                                    ) : pagedVarianceItems.length === 0 ? (
                                        <tr>
                                            <td colSpan={9} style={{ textAlign: 'center', padding: '44px 16px', color: '#94a3b8' }}>
                                                No POS shifts found for the selected date and filters.
                                            </td>
                                        </tr>
                                    ) : (
                                        pagedVarianceItems.map((row, idx) => {
                                            const srNo = (safeVariancePage - 1) * variancePageSize + idx + 1;
                                            const badge = getVarianceBadgeStyle(row.variance_status);
                                            const rowVar = Number(row.variance ?? 0);
                                            return (
                                                <tr
                                                    key={row.shift_id || idx}
                                                    style={{ borderBottom: '1px solid #f3f4f6', transition: 'background-color 0.15s ease' }}
                                                    onMouseEnter={(e) => { e.currentTarget.style.background = '#f9fafb'; }}
                                                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                                                >
                                                    <td style={{ padding: '11px 8px', textAlign: 'center', color: '#6b7280', fontWeight: 600, fontSize: 12 }}>
                                                        {srNo}
                                                    </td>
                                                    <td style={{ padding: '11px 14px', fontWeight: 700, color: '#0f172a' }}>
                                                        {row.cashier_name || 'Cashier'}
                                                    </td>
                                                    <td style={{ padding: '11px 14px', color: '#475569' }}>
                                                        {row.register_id || 'POS Register'}
                                                    </td>
                                                    <td style={{ padding: '11px 14px', color: '#475569', whiteSpace: 'nowrap' }}>
                                                        {formatDateTime(row.opened_at)}
                                                    </td>
                                                    <td style={{ padding: '11px 14px', color: '#475569', whiteSpace: 'nowrap' }}>
                                                        {row.closed_at ? formatDateTime(row.closed_at) : 'Active Shift'}
                                                    </td>
                                                    <td style={{ padding: '11px 14px', textAlign: 'right', color: '#0f172a', fontWeight: 600, whiteSpace: 'nowrap' }}>
                                                        {formatExactCurrency(row.expected_cash ?? 0)}
                                                    </td>
                                                    <td style={{ padding: '11px 14px', textAlign: 'right', color: '#0f172a', fontWeight: 600, whiteSpace: 'nowrap' }}>
                                                        {row.counted_cash != null ? formatExactCurrency(row.counted_cash) : '—'}
                                                    </td>
                                                    <td
                                                        style={{
                                                            padding: '11px 14px',
                                                            textAlign: 'right',
                                                            fontWeight: 700,
                                                            whiteSpace: 'nowrap',
                                                            color: rowVar === 0 ? '#15803d' : '#b91c1c',
                                                        }}
                                                    >
                                                        {formatExactCurrency(rowVar)}
                                                    </td>
                                                    <td style={{ padding: '11px 14px', textAlign: 'center' }}>
                                                        <span
                                                            className="dash-badge"
                                                            style={{
                                                                background: badge.bg,
                                                                color: badge.color,
                                                                fontWeight: 700,
                                                                fontSize: 11,
                                                                padding: '3px 9px',
                                                                borderRadius: 6,
                                                                textTransform: 'capitalize',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: 4,
                                                            }}
                                                        >
                                                            {badge.label}
                                                        </span>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>

                        <BillingPagination
                            page={safeVariancePage}
                            pageSize={variancePageSize}
                            totalCount={varianceItems.length}
                            onPageChange={setVariancePage}
                            onPageSizeChange={(sz) => {
                                setVariancePageSize(sz);
                                setVariancePage(1);
                            }}
                            pageSizeOptions={[10, 20, 50]}
                            recordLabel="shifts"
                        />
                    </div>
                </>
            )}
        </BillingPageShell>
    );
};

export default ManagerBranchReportsPage;
