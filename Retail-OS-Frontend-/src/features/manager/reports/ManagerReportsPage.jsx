import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { BsBarChartFill, BsDownload, BsPersonBadge, BsShieldCheck } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import {
    exportReportFile,
    getProfitLossReport,
    getSalesReport,
} from '../../../services/reportService';
import { getAuditLogs, getCashierPerformanceReport } from '../../../services/managerService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import useManagerTabParam from '../../../components/manager/useManagerTabParam';
import {
    Button,
    DateInput,
    InlineAlert,
    KpiCard,
    KpiGrid,
    PageContainer,
    PageHeader,
    SearchInput,
    SectionCard,
    SelectInput,
    StatusBadge,
    TabGroup,
} from '../../../components/ui';

const ManagerReportsPage = () => {
    const { storeId } = useAuth();

    const [activeTab, setActiveTab] = useManagerTabParam(['reports', 'cashier', 'audit'], 'reports'); // 'reports' | 'cashier' | 'audit'
    const [reportType, setReportType] = useState('sales_monthly'); // 'sales_daily' | 'sales_monthly' | 'profit_loss' | 'gst_sales'
    const [startDate, setStartDate] = useState(new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
    const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));
    const [exportingFmt, setExportingFmt] = useState('');

    // Report summary state
    const [reportData, setReportData] = useState(null);
    const [cashierRows, setCashierRows] = useState([]);
    const [auditRows, setAuditRows] = useState([]);
    const [auditTotal, setAuditTotal] = useState(0);
    const [auditTotalPages, setAuditTotalPages] = useState(1);
    const [auditPage, setAuditPage] = useState(1);
    const [auditPageSize, setAuditPageSize] = useState(20);
    const [auditActionFilter, setAuditActionFilter] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const loadData = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            if (activeTab === 'reports') {
                const [salesRes, plRes] = await Promise.all([
                    getSalesReport({ period: reportType === 'sales_daily' ? 'daily' : 'monthly', target_date: endDate, store_id: storeId }).catch(() => null),
                    getProfitLossReport({ start_date: startDate, end_date: endDate, store_id: storeId }).catch(() => null),
                ]);
                setReportData({ sales: salesRes, profitLoss: plRes });
            } else if (activeTab === 'cashier') {
                const res = await getCashierPerformanceReport({ store_id: storeId, start_date: startDate, end_date: endDate });
                const list = Array.isArray(res) ? res : (res?.items || res?.cashiers || res?.data || []);
                setCashierRows(list);
            } else if (activeTab === 'audit') {
                const res = await getAuditLogs({
                    store_id: storeId,
                    action: auditActionFilter.trim() || undefined,
                    date_from: startDate || undefined,
                    date_to: endDate || undefined,
                    page: auditPage,
                    page_size: auditPageSize,
                });
                const norm = normalizeListResponse(res, auditPageSize);
                setAuditRows(norm.items);
                setAuditTotal(norm.total);
                setAuditTotalPages(norm.totalPages);
            }
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load branch report / audit data.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, activeTab, reportType, startDate, endDate, auditPage, auditPageSize, auditActionFilter]);

    useEffect(() => {
        setAuditPage(1);
    }, [activeTab]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleExport = async (format) => {
        if (exportingFmt) return;
        setExportingFmt(format);
        try {
            const res = await exportReportFile({
                report_type: reportType,
                format,
                start_date: startDate,
                end_date: endDate,
                target_date: endDate,
                store_id: storeId,
            });
            const blobUrl = window.URL.createObjectURL(res.blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = res.filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => window.URL.revokeObjectURL(blobUrl), 2000);
            toast.success(`Exported ${format.toUpperCase()} report.`);
        } catch (err) {
            toast.error(extractManagerError(err, `Failed to export ${format.toUpperCase()}.`).message);
        } finally {
            setExportingFmt('');
        }
    };

    const cashierCols = [
        { key: 'cashier_name', label: 'Cashier', render: (r) => <strong>{r.cashier_name || r.full_name || 'Cashier'}</strong> },
        { key: 'shifts_count', label: 'Shifts', align: 'right', render: (r) => r.shifts_count ?? r.total_shifts ?? 0 },
        { key: 'invoices_count', label: 'Bills / Invoices', align: 'right', render: (r) => r.invoices_count ?? r.total_transactions ?? 0 },
        { key: 'total_sales', label: 'Total Sales', align: 'right', render: (r) => <strong>{formatExactCurrency(r.total_sales ?? 0)}</strong> },
        { key: 'cash_variance', label: 'Net Cash Variance', align: 'right', render: (r) => <span style={{ color: Number(r.total_cash_variance ?? r.cash_variance ?? 0) === 0 ? '#047857' : '#dc2626', fontWeight: 700 }}>{formatExactCurrency(r.total_cash_variance ?? r.cash_variance ?? 0)}</span> },
    ];

    const auditCols = [
        { key: 'created_at', label: 'Timestamp', render: (r) => (r.created_at ? new Date(r.created_at).toLocaleString('en-IN') : '—') },
        { key: 'action', label: 'Action', render: (r) => <StatusBadge variant="indigo" label={r.action} /> },
        { key: 'entity_type', label: 'Entity', render: (r) => r.entity_type || '—' },
        { key: 'user_id', label: 'Actor', render: (r) => r.user_name || r.actor_name || 'System' },
        { key: 'ip_address', label: 'IP', render: (r) => r.ip_address || '—' },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsBarChartFill />}
                title="Reports & Audit Trail"
                subtitle="Branch sales, P&L exports, cashier performance, and immutable audit logs"
                actions={
                    <>
                        <DateInput value={startDate} onChange={(e) => setStartDate(e.target.value)} style={{ width: 'auto' }} />
                        <DateInput value={endDate} onChange={(e) => setEndDate(e.target.value)} style={{ width: 'auto' }} />
                    </>
                }
            />

            <TabGroup
                activeTab={activeTab}
                onChange={setActiveTab}
                tabs={[
                    { id: 'reports', label: 'Branch Reports & Export', icon: <BsBarChartFill size={14} /> },
                    { id: 'cashier', label: 'Cashier Performance', icon: <BsPersonBadge size={14} /> },
                    { id: 'audit', label: 'Store Audit Logs', icon: <BsShieldCheck size={14} /> },
                ]}
            />

            {activeTab === 'reports' && (
                <SectionCard>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <label className="ros-label" style={{ whiteSpace: 'nowrap' }}>Export Dataset:</label>
                            <SelectInput value={reportType} onChange={(e) => setReportType(e.target.value)} style={{ width: 'auto', minWidth: 200 }}>
                                <option value="sales_daily">Daily Sales Register</option>
                                <option value="sales_monthly">Monthly Sales Summary</option>
                                <option value="profit_loss">Branch Profit &amp; Loss</option>
                                <option value="gst_sales">GST Sales Register</option>
                            </SelectInput>
                        </div>

                        <div style={{ display: 'flex', gap: 8 }}>
                            {['csv', 'xlsx', 'pdf'].map((fmt) => (
                                <Button
                                    key={fmt}
                                    variant="secondary"
                                    size="sm"
                                    disabled={Boolean(exportingFmt)}
                                    loading={exportingFmt === fmt}
                                    onClick={() => handleExport(fmt)}
                                    icon={<BsDownload size={12} />}
                                >
                                    {exportingFmt === fmt ? 'Exporting…' : fmt.toUpperCase()}
                                </Button>
                            ))}
                        </div>
                    </div>

                    {error ? (
                        <InlineAlert variant="error" message={error} />
                    ) : loading ? (
                        <div style={{ color: '#64748b', fontSize: 13 }}>Loading branch financial summaries…</div>
                    ) : (
                        <KpiGrid columns={4}>
                            <KpiCard variant="total-sales" icon={<BsBarChartFill />} title="SALES TOTAL" value={formatExactCurrency(reportData?.sales?.total_sales ?? reportData?.profitLoss?.total_revenue ?? 0)} />
                            <KpiCard variant="profit" icon={<BsBarChartFill />} title="GROSS PROFIT" value={formatExactCurrency(reportData?.profitLoss?.gross_profit ?? 0)} />
                            <KpiCard variant="cost" icon={<BsBarChartFill />} title="OPERATING EXPENSES" value={formatExactCurrency(reportData?.profitLoss?.operating_expenses ?? 0)} />
                            <KpiCard variant="success" icon={<BsBarChartFill />} title="NET PROFIT" value={formatExactCurrency(reportData?.profitLoss?.net_profit ?? 0)} valueColor="#047857" />
                        </KpiGrid>
                    )}
                </SectionCard>
            )}

            {activeTab === 'cashier' && (
                <ManagerDataTable
                    columns={cashierCols}
                    rows={cashierRows}
                    loading={loading}
                    error={error}
                    onRetry={loadData}
                    total={cashierRows.length}
                    emptyText="No cashier performance metrics found for this date range."
                />
            )}

            {activeTab === 'audit' && (
                <ManagerDataTable
                    columns={auditCols}
                    rows={auditRows}
                    loading={loading}
                    error={error}
                    onRetry={loadData}
                    page={auditPage}
                    pageSize={auditPageSize}
                    total={auditTotal}
                    totalPages={auditTotalPages}
                    onPageChange={setAuditPage}
                    onPageSizeChange={(s) => { setAuditPageSize(s); setAuditPage(1); }}
                    toolbar={
                        <SearchInput
                            value={auditActionFilter}
                            onChange={(e) => { setAuditActionFilter(e.target.value); setAuditPage(1); }}
                            onClear={() => { setAuditActionFilter(''); setAuditPage(1); }}
                            placeholder="Filter by action (e.g. void, force_close, approve)…"
                        />
                    }
                />
            )}
        </PageContainer>
    );
};

export default ManagerReportsPage;
