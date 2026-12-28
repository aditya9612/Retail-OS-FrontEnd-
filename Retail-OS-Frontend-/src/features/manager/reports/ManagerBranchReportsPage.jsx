import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { BsArrowRepeat, BsBarChartFill, BsCashCoin, BsDownload, BsReceiptCutoff } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import {
    exportManagerCashVarianceCsv,
    exportManagerDailySalesCsv,
    getManagerCashVarianceReport,
    getManagerDailySalesReport,
} from '../../../services/managerService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import { extractManagerError, parseManagerApiError } from '../../../components/manager/managerErrorUtils';
import {
    Button,
    DateInput,
    FilterBar,
    InlineAlert,
    KpiCard,
    KpiGrid,
    PageContainer,
    PageHeader,
    SectionCard,
    StatusBadge,
} from '../../../components/ui';

const ManagerBranchReportsPage = () => {
    const { storeId } = useAuth();
    const todayIso = new Date().toISOString().slice(0, 10);
    const defaultStartIso = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);

    // Daily Sales Report state
    const [startDate, setStartDate] = useState(defaultStartIso);
    const [endDate, setEndDate] = useState(todayIso);
    const [salesReport, setSalesReport] = useState(null);
    const [salesLoading, setSalesLoading] = useState(true);
    const [salesError, setSalesError] = useState('');
    const [salesExporting, setSalesExporting] = useState(false);
    const [salesPage, setSalesPage] = useState(1);
    const [salesPageSize, setSalesPageSize] = useState(15);

    // Cash Variance Report state
    const [varianceDate, setVarianceDate] = useState(todayIso);
    const [varianceReport, setVarianceReport] = useState(null);
    const [varianceLoading, setVarianceLoading] = useState(true);
    const [varianceError, setVarianceError] = useState('');
    const [varianceExporting, setVarianceExporting] = useState(false);
    const [variancePage, setVariancePage] = useState(1);
    const [variancePageSize, setVariancePageSize] = useState(15);

    const loadDailySales = useCallback(async () => {
        if (!storeId) {
            setSalesReport(null);
            setSalesLoading(false);
            return;
        }
        if (!startDate || !endDate || endDate < startDate) {
            setSalesError('End date must be on or after start date.');
            setSalesLoading(false);
            return;
        }
        setSalesLoading(true);
        setSalesError('');
        try {
            const res = await getManagerDailySalesReport({ start_date: startDate, end_date: endDate });
            setSalesReport(res);
            setSalesPage(1);
        } catch (err) {
            setSalesError(extractManagerError(err, 'Failed to load branch daily sales report.').message);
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
            const res = await getManagerCashVarianceReport({ report_date: varianceDate || undefined });
            setVarianceReport(res);
            setVariancePage(1);
        } catch (err) {
            setVarianceError(extractManagerError(err, 'Failed to load branch cash variance report.').message);
        } finally {
            setVarianceLoading(false);
        }
    }, [storeId, varianceDate]);

    useEffect(() => {
        loadDailySales();
    }, [loadDailySales]);

    useEffect(() => {
        loadCashVariance();
    }, [loadCashVariance]);

    const triggerBlobDownload = ({ blob, filename }) => {
        const blobUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 2000);
    };

    const handleExportDailySales = async () => {
        if (salesExporting || !storeId) return;
        setSalesExporting(true);
        try {
            const file = await exportManagerDailySalesCsv({ start_date: startDate, end_date: endDate });
            triggerBlobDownload(file);
            toast.success('Daily sales CSV downloaded.');
        } catch (err) {
            const parsed = await parseManagerApiError(err, 'Failed to export daily sales CSV.');
            toast.error(parsed.message);
        } finally {
            setSalesExporting(false);
        }
    };

    const handleExportCashVariance = async () => {
        if (varianceExporting || !storeId) return;
        setVarianceExporting(true);
        try {
            const file = await exportManagerCashVarianceCsv({ report_date: varianceDate || undefined });
            triggerBlobDownload(file);
            toast.success('Cash variance CSV downloaded.');
        } catch (err) {
            const parsed = await parseManagerApiError(err, 'Failed to export cash variance CSV.');
            toast.error(parsed.message);
        } finally {
            setVarianceExporting(false);
        }
    };

    const salesItems = Array.isArray(salesReport?.items) ? salesReport.items : [];
    const pagedSalesItems = useMemo(() => {
        const start = (salesPage - 1) * salesPageSize;
        return salesItems.slice(start, start + salesPageSize);
    }, [salesItems, salesPage, salesPageSize]);

    const varianceItems = Array.isArray(varianceReport?.items) ? varianceReport.items : [];
    const pagedVarianceItems = useMemo(() => {
        const start = (variancePage - 1) * variancePageSize;
        return varianceItems.slice(start, start + variancePageSize);
    }, [varianceItems, variancePage, variancePageSize]);

    const salesCols = [
        { key: 'sales_date', label: 'Date', render: (r) => <strong>{r.sales_date}</strong> },
        { key: 'total_transactions', label: 'Txns', align: 'right', render: (r) => r.total_transactions ?? 0 },
        { key: 'cash_sales', label: 'Cash', align: 'right', render: (r) => formatExactCurrency(r.cash_sales ?? 0) },
        { key: 'card_sales', label: 'Card', align: 'right', render: (r) => formatExactCurrency(r.card_sales ?? 0) },
        { key: 'upi_sales', label: 'UPI', align: 'right', render: (r) => formatExactCurrency(r.upi_sales ?? 0) },
        { key: 'other_sales', label: 'Other', align: 'right', render: (r) => formatExactCurrency(r.other_sales ?? 0) },
        { key: 'refund_amount', label: 'Refunds', align: 'right', render: (r) => formatExactCurrency(r.refund_amount ?? 0) },
        { key: 'net_sales', label: 'Net Sales', align: 'right', render: (r) => <strong>{formatExactCurrency(r.net_sales ?? 0)}</strong> },
    ];

    const varianceCols = [
        { key: 'shift_id', label: 'Shift #', render: (r) => <strong>#{r.shift_id}</strong> },
        { key: 'cashier_name', label: 'Cashier', render: (r) => <strong>{r.cashier_name}</strong> },
        { key: 'register_id', label: 'Register', render: (r) => r.register_id || '—' },
        {
            key: 'opened_at',
            label: 'Opened',
            render: (r) => (r.opened_at ? new Date(r.opened_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—'),
        },
        {
            key: 'closed_at',
            label: 'Closed',
            render: (r) => (r.closed_at ? new Date(r.closed_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : 'Open'),
        },
        { key: 'expected_cash', label: 'Expected', align: 'right', render: (r) => formatExactCurrency(r.expected_cash ?? 0) },
        {
            key: 'counted_cash',
            label: 'Counted',
            align: 'right',
            render: (r) => (r.counted_cash != null ? formatExactCurrency(r.counted_cash) : '—'),
        },
        {
            key: 'variance',
            label: 'Variance',
            align: 'right',
            render: (r) => (
                <strong style={{ color: Number(r.variance || 0) === 0 ? '#047857' : '#dc2626' }}>
                    {r.variance != null ? formatExactCurrency(r.variance) : '—'}
                </strong>
            ),
        },
        {
            key: 'variance_status',
            label: 'Status',
            render: (r) => {
                const status = String(r.variance_status || 'pending').toLowerCase();
                const variant = status === 'matched' || status === 'balanced' ? 'success' : status === 'pending' ? 'neutral' : 'danger';
                return <StatusBadge variant={variant} label={status.toUpperCase()} />;
            },
        },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsBarChartFill />}
                title="Branch Reports"
                subtitle="Daily sales register by payment tender and shift cash variance reconciliation"
                actions={
                    <Button
                        variant="secondary"
                        onClick={() => {
                            loadDailySales();
                            loadCashVariance();
                        }}
                        loading={salesLoading || varianceLoading}
                        icon={<BsArrowRepeat size={14} />}
                    >
                        Refresh All
                    </Button>
                }
            />

            {!storeId && (
                <InlineAlert
                    variant="warning"
                    message="No assigned store found for your account. Branch Reports require an active store assignment."
                    style={{ marginBottom: 16 }}
                />
            )}

            {/* 1. Daily Sales Report */}
            <SectionCard
                title={salesReport?.store_name ? `Daily Sales Report — ${salesReport.store_name}` : 'Daily Sales Report'}
                icon={<BsReceiptCutoff />}
                iconVariant="blue"
                style={{ marginBottom: 20 }}
                headerActions={
                    <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleExportDailySales}
                        loading={salesExporting}
                        disabled={!storeId}
                        icon={<BsDownload size={12} />}
                    >
                        Export CSV
                    </Button>
                }
            >
                <FilterBar style={{ marginBottom: 14 }}>
                    <div className="ros-filter-select-wrap ros-filter-select-wrap--inline">
                        <label className="ros-filter-select-label">From</label>
                        <DateInput value={startDate} onChange={(e) => setStartDate(e.target.value)} style={{ width: 'auto' }} />
                    </div>
                    <div className="ros-filter-select-wrap ros-filter-select-wrap--inline">
                        <label className="ros-filter-select-label">To</label>
                        <DateInput value={endDate} onChange={(e) => setEndDate(e.target.value)} style={{ width: 'auto' }} />
                    </div>
                </FilterBar>

                {salesReport && (
                    <KpiGrid columns={4}>
                        <KpiCard variant="total-sales" icon={<BsBarChartFill />} title="GROSS SALES" value={formatExactCurrency(salesReport.total_sales ?? 0)} />
                        <KpiCard variant="indigo" icon={<BsReceiptCutoff />} title="TRANSACTIONS" value={salesReport.total_transactions ?? 0} />
                        <KpiCard variant="cost" icon={<BsCashCoin />} title="REFUNDS" value={formatExactCurrency(salesReport.total_refund_amount ?? 0)} />
                        <KpiCard variant="profit" icon={<BsBarChartFill />} title="NET SALES" value={formatExactCurrency(salesReport.net_sales ?? 0)} />
                    </KpiGrid>
                )}

                <ManagerDataTable
                    columns={salesCols}
                    rows={pagedSalesItems}
                    loading={salesLoading}
                    error={salesError}
                    onRetry={loadDailySales}
                    page={salesPage}
                    pageSize={salesPageSize}
                    total={salesItems.length}
                    totalPages={Math.max(1, Math.ceil(salesItems.length / salesPageSize))}
                    onPageChange={setSalesPage}
                    onPageSizeChange={(s) => { setSalesPageSize(s); setSalesPage(1); }}
                    emptyText="No daily sales records returned for this date range."
                />
            </SectionCard>

            {/* 2. Cash Variance Report */}
            <SectionCard
                title={varianceReport?.store_name ? `Cash Variance Report — ${varianceReport.store_name}` : 'Cash Variance Report'}
                icon={<BsCashCoin />}
                iconVariant="amber"
                headerActions={
                    <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleExportCashVariance}
                        loading={varianceExporting}
                        disabled={!storeId}
                        icon={<BsDownload size={12} />}
                    >
                        Export CSV
                    </Button>
                }
            >
                <FilterBar style={{ marginBottom: 14 }}>
                    <div className="ros-filter-select-wrap ros-filter-select-wrap--inline">
                        <label className="ros-filter-select-label">Report Date</label>
                        <DateInput value={varianceDate} onChange={(e) => setVarianceDate(e.target.value)} style={{ width: 'auto' }} />
                    </div>
                </FilterBar>

                {varianceReport && (
                    <KpiGrid columns={4}>
                        <KpiCard variant="info" icon={<BsCashCoin />} title="EXPECTED CASH" value={formatExactCurrency(varianceReport.total_expected ?? 0)} />
                        <KpiCard variant="profit" icon={<BsCashCoin />} title="COUNTED CASH" value={formatExactCurrency(varianceReport.total_counted ?? 0)} />
                        <KpiCard
                            variant={Number(varianceReport.total_variance || 0) === 0 ? 'success' : 'danger'}
                            icon={<BsCashCoin />}
                            title="TOTAL VARIANCE"
                            value={formatExactCurrency(varianceReport.total_variance ?? 0)}
                        />
                        <KpiCard
                            variant="warning"
                            icon={<BsReceiptCutoff />}
                            title="SHIFTS RECONCILED"
                            value={`${varianceReport.closed_shifts_count ?? 0} Closed`}
                            subtitle={`${varianceReport.open_shifts_count ?? 0} Open · ${varianceReport.variance_shifts_count ?? 0} With Variance`}
                        />
                    </KpiGrid>
                )}

                <ManagerDataTable
                    columns={varianceCols}
                    rows={pagedVarianceItems}
                    loading={varianceLoading}
                    error={varianceError}
                    onRetry={loadCashVariance}
                    page={variancePage}
                    pageSize={variancePageSize}
                    total={varianceItems.length}
                    totalPages={Math.max(1, Math.ceil(varianceItems.length / variancePageSize))}
                    onPageChange={setVariancePage}
                    onPageSizeChange={(s) => { setVariancePageSize(s); setVariancePage(1); }}
                    emptyText="No shift cash variance entries recorded for this date."
                />
            </SectionCard>
        </PageContainer>
    );
};

export default ManagerBranchReportsPage;
