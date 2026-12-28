import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import {
    BsArrowCounterclockwise,
    BsArrowRepeat,
    BsCalendarCheck,
    BsCashStack,
    BsDownload,
    BsEyeFill,
    BsShieldLockFill,
} from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import {
    closeStoreOperationsEod,
    exportStoreOperationsEodReport,
    getStoreOperationsEodHistory,
    getStoreOperationsEodReport,
    getStoreOperationsEodStatus,
    reopenStoreOperationsEod,
} from '../../../services/managerService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import { extractManagerError, normalizeListResponse, parseManagerApiError } from '../../../components/manager/managerErrorUtils';
import {
    ActionButton,
    ActionButtonGroup,
    Button,
    DateInput,
    FilterBar,
    FilterSelect,
    FormField,
    FormGrid,
    InlineAlert,
    KpiCard,
    KpiGrid,
    Modal,
    PageContainer,
    PageHeader,
    StatusBadge,
    TextareaInput,
    TextInput,
} from '../../../components/ui';

const EOD_STATUS_OPTIONS = [
    { value: 'open', label: 'Open' },
    { value: 'closed', label: 'Closed' },
    { value: 'reopened', label: 'Reopened' },
];

const getEodStatusVariant = (status) => {
    const s = String(status || '').toLowerCase();
    if (s === 'closed') return 'success';
    if (s === 'reopened') return 'warning';
    if (s === 'open') return 'indigo';
    return 'neutral';
};

const ManagerEodHistoryPage = () => {
    const { storeId, user } = useAuth();
    const todayIso = new Date().toISOString().slice(0, 10);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [eodStatus, setEodStatus] = useState(null);
    const [eodRows, setEodRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);

    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [statusFilter, setStatusFilter] = useState('');

    // Close EOD modal
    const [closeModalOpen, setCloseModalOpen] = useState(false);
    const [closeForm, setCloseForm] = useState({
        eod_date: todayIso,
        closing_cash_counted: '',
        safe_deposit_amount: '0',
        bank_deposit_ref: '',
        supervisor_pin: '',
        require_zero_pending: false,
        notes: '',
    });
    const [closeBusy, setCloseBusy] = useState(false);
    const [closeErr, setCloseErr] = useState('');
    const [closeFieldErrors, setCloseFieldErrors] = useState({});

    // Reopen EOD modal
    const [reopenTarget, setReopenTarget] = useState(null);
    const [reopenForm, setReopenForm] = useState({ reason: '', supervisor_pin: '' });
    const [reopenBusy, setReopenBusy] = useState(false);
    const [reopenErr, setReopenErr] = useState('');

    // Full EOD Report preview modal & CSV export
    const [reportModalOpen, setReportModalOpen] = useState(false);
    const [reportLoading, setReportLoading] = useState(false);
    const [reportErr, setReportErr] = useState('');
    const [reportDetail, setReportDetail] = useState(null);
    const [exportingDate, setExportingDate] = useState('');

    const loadEodData = useCallback(async () => {
        if (!storeId) {
            setEodRows([]);
            setEodStatus(null);
            setTotal(0);
            setTotalPages(1);
            setLoading(false);
            return;
        }
        setLoading(true);
        setError('');
        try {
            const [historyRes, statusRes] = await Promise.all([
                getStoreOperationsEodHistory({
                    store_id: storeId,
                    date_from: dateFrom || undefined,
                    date_to: dateTo || undefined,
                    status: statusFilter || undefined,
                    page,
                    page_size: pageSize,
                }),
                getStoreOperationsEodStatus({ store_id: storeId, eod_date: todayIso }).catch(() => null),
            ]);
            const norm = normalizeListResponse(historyRes, pageSize);
            setEodRows(norm.items);
            setTotal(norm.total);
            setTotalPages(norm.totalPages);
            setEodStatus(statusRes);
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load End-of-Day close history.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, dateFrom, dateTo, statusFilter, page, pageSize, todayIso]);

    useEffect(() => {
        loadEodData();
    }, [loadEodData]);

    const openCloseModal = () => {
        setCloseForm({
            eod_date: todayIso,
            closing_cash_counted:
                eodStatus?.expected_cash != null ? String(eodStatus.expected_cash) : '',
            safe_deposit_amount: '0',
            bank_deposit_ref: '',
            supervisor_pin: '',
            require_zero_pending: false,
            notes: '',
        });
        setCloseErr('');
        setCloseFieldErrors({});
        setCloseModalOpen(true);
    };

    const handleCloseEod = async (e) => {
        e.preventDefault();
        if (closeBusy || !storeId) return;

        const cashNum = Number(closeForm.closing_cash_counted);
        if (!Number.isFinite(cashNum) || cashNum < 0) {
            setCloseFieldErrors({ closing_cash_counted: 'Counted closing cash must be 0 or greater.' });
            return;
        }
        const cleanPin = closeForm.supervisor_pin.trim();
        if (cleanPin.length < 4 || cleanPin.length > 6) {
            setCloseFieldErrors({ supervisor_pin: 'Supervisor PIN must be 4 to 6 digits.' });
            return;
        }
        const supervisorId = Number(user?.id);
        if (!supervisorId) {
            setCloseErr('Authenticated supervisor user ID is missing.');
            return;
        }

        setCloseBusy(true);
        setCloseErr('');
        setCloseFieldErrors({});
        try {
            await closeStoreOperationsEod(
                {
                    eod_date: closeForm.eod_date,
                    store_id: Number(storeId),
                    closing_cash_counted: cashNum,
                    supervisor_user_id: supervisorId,
                    supervisor_pin: cleanPin,
                    safe_deposit_amount:
                        closeForm.safe_deposit_amount !== '' ? Number(closeForm.safe_deposit_amount) : 0,
                    bank_deposit_ref: closeForm.bank_deposit_ref.trim() || undefined,
                    require_zero_pending: Boolean(closeForm.require_zero_pending),
                    notes: closeForm.notes.trim() || undefined,
                },
                { store_id: storeId }
            );
            toast.success('Store End-of-Day close completed.');
            setCloseModalOpen(false);
            loadEodData();
        } catch (err) {
            const parsed = extractManagerError(err, 'Store EOD close failed.');
            setCloseErr(parsed.message);
            setCloseFieldErrors(parsed.fieldErrors);
        } finally {
            setCloseBusy(false);
        }
    };

    const openReopenModal = (row) => {
        setReopenTarget(row);
        setReopenForm({ reason: '', supervisor_pin: '' });
        setReopenErr('');
    };

    const handleReopenEod = async (e) => {
        e.preventDefault();
        if (reopenBusy || !reopenTarget || !storeId) return;
        const cleanReason = reopenForm.reason.trim();
        const cleanPin = reopenForm.supervisor_pin.trim();
        if (cleanReason.length < 3) {
            setReopenErr('Reason must be at least 3 characters.');
            return;
        }
        if (cleanPin.length < 4 || cleanPin.length > 6) {
            setReopenErr('Supervisor PIN must be 4 to 6 digits.');
            return;
        }
        const supervisorId = Number(user?.id);
        if (!supervisorId) {
            setReopenErr('Authenticated supervisor user ID is missing.');
            return;
        }

        setReopenBusy(true);
        setReopenErr('');
        try {
            await reopenStoreOperationsEod(
                {
                    eod_date: reopenTarget.eod_date,
                    store_id: Number(storeId),
                    supervisor_user_id: supervisorId,
                    supervisor_pin: cleanPin,
                    reason: cleanReason,
                },
                { store_id: storeId }
            );
            toast.success(`EOD for ${reopenTarget.eod_date} reopened.`);
            setReopenTarget(null);
            loadEodData();
        } catch (err) {
            setReopenErr(extractManagerError(err, 'Failed to reopen EOD.').message);
        } finally {
            setReopenBusy(false);
        }
    };

    const handleViewEodReport = async (eodDate) => {
        if (!storeId || !eodDate) return;
        setReportModalOpen(true);
        setReportLoading(true);
        setReportErr('');
        setReportDetail(null);
        try {
            const res = await getStoreOperationsEodReport({ store_id: storeId, eod_date: eodDate });
            setReportDetail(res);
        } catch (err) {
            setReportErr(extractManagerError(err, 'Failed to load detailed EOD report.').message);
        } finally {
            setReportLoading(false);
        }
    };

    const handleExportEodCsv = async (eodDate) => {
        if (!storeId || !eodDate || exportingDate) return;
        setExportingDate(eodDate);
        try {
            const res = await exportStoreOperationsEodReport({ store_id: storeId, eod_date: eodDate });
            const blobUrl = window.URL.createObjectURL(res.blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = res.filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => window.URL.revokeObjectURL(blobUrl), 2000);
            toast.success(`Exported EOD report for ${eodDate}.`);
        } catch (err) {
            const parsed = await parseManagerApiError(err, 'Failed to export EOD CSV report.');
            toast.error(parsed.message);
        } finally {
            setExportingDate('');
        }
    };

    const hasActiveFilters = Boolean(dateFrom || dateTo || statusFilter);
    const handleResetFilters = () => {
        setDateFrom('');
        setDateTo('');
        setStatusFilter('');
        setPage(1);
    };

    const eodCols = [
        { key: 'eod_date', label: 'EOD Date', render: (r) => <strong>{r.eod_date}</strong> },
        {
            key: 'status',
            label: 'Status',
            render: (r) => (
                <StatusBadge
                    variant={getEodStatusVariant(r.status)}
                    label={String(r.status || 'unknown').toUpperCase()}
                />
            ),
        },
        {
            key: 'closed_shifts_count',
            label: 'Shifts (Closed / Open)',
            align: 'right',
            render: (r) => `${r.closed_shifts_count ?? 0} / ${r.open_shifts_count ?? 0}`,
        },
        {
            key: 'total_sales_amount',
            label: 'Total Sales',
            align: 'right',
            render: (r) => formatExactCurrency(r.total_sales_amount ?? 0),
        },
        {
            key: 'expected_cash',
            label: 'Expected Cash',
            align: 'right',
            render: (r) => formatExactCurrency(r.expected_cash ?? 0),
        },
        {
            key: 'counted_cash',
            label: 'Counted Cash',
            align: 'right',
            render: (r) => (r.counted_cash != null ? formatExactCurrency(r.counted_cash) : '—'),
        },
        {
            key: 'cash_variance',
            label: 'Variance',
            align: 'right',
            render: (r) => (
                <strong style={{ color: Number(r.cash_variance || 0) === 0 ? '#047857' : '#dc2626' }}>
                    {r.cash_variance != null ? formatExactCurrency(r.cash_variance) : '—'}
                </strong>
            ),
        },
        {
            key: 'closed_by_name',
            label: 'Closed By',
            render: (r) => r.closed_by_name || '—',
        },
        {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (r) => (
                <ActionButtonGroup align="end">
                    <ActionButton
                        intent="view"
                        iconOnly
                        tooltip="View EOD Report"
                        onClick={() => handleViewEodReport(r.eod_date)}
                        icon={<BsEyeFill size={12} />}
                    />
                    <ActionButton
                        intent="print"
                        iconOnly
                        tooltip="Export EOD CSV"
                        disabled={exportingDate === r.eod_date}
                        onClick={() => handleExportEodCsv(r.eod_date)}
                        icon={<BsDownload size={12} />}
                    />
                    {String(r.status || '').toLowerCase() === 'closed' && (
                        <ActionButton
                            intent="warning"
                            iconOnly
                            tooltip="Reopen EOD"
                            onClick={() => openReopenModal(r)}
                            icon={<BsArrowCounterclockwise size={12} />}
                        />
                    )}
                </ActionButtonGroup>
            ),
        },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsCalendarCheck />}
                title="EOD Close History"
                subtitle="Monitor daily End-of-Day status, reconcile cash drawers, and audit historical closes"
                actions={
                    <>
                        <Button variant="secondary" onClick={loadEodData} loading={loading} icon={<BsArrowRepeat size={14} />}>
                            Refresh
                        </Button>
                        <Button
                            variant="subtle-success"
                            onClick={openCloseModal}
                            disabled={!storeId || eodStatus?.can_close === false}
                            icon={<BsCalendarCheck size={13} />}
                        >
                            Close Today EOD
                        </Button>
                    </>
                }
            />

            {!storeId && (
                <InlineAlert
                    variant="warning"
                    message="No assigned store found for your account. EOD History requires an active store assignment."
                    style={{ marginBottom: 16 }}
                />
            )}

            {eodStatus && (
                <>
                    <KpiGrid columns={4}>
                        <KpiCard
                            variant={eodStatus.closed ? 'profit' : 'warning'}
                            icon={<BsCalendarCheck />}
                            title={`TODAY EOD (${eodStatus.eod_date})`}
                            value={String(eodStatus.status || 'OPEN').toUpperCase()}
                            subtitle={eodStatus.closed_by_name ? `Closed by ${eodStatus.closed_by_name}` : `${eodStatus.open_shifts_count ?? 0} open · ${eodStatus.closed_shifts_count ?? 0} closed shifts`}
                        />
                        <KpiCard
                            variant="total-sales"
                            icon={<BsCashStack />}
                            title="TODAY SALES"
                            value={formatExactCurrency(eodStatus.total_sales_amount ?? 0)}
                            subtitle={`${eodStatus.total_transactions ?? 0} transactions`}
                        />
                        <KpiCard
                            variant="info"
                            icon={<BsCashStack />}
                            title="EXPECTED DRAWER CASH"
                            value={formatExactCurrency(eodStatus.expected_cash ?? 0)}
                            subtitle={eodStatus.counted_cash != null ? `Counted: ${formatExactCurrency(eodStatus.counted_cash)}` : 'Awaiting physical cash count'}
                        />
                        <KpiCard
                            variant="indigo"
                            icon={<BsShieldLockFill />}
                            title="PENDING ITEMS"
                            value={
                                Number(eodStatus.pending_refunds_count ?? 0) +
                                Number(eodStatus.pending_returns_count ?? 0) +
                                Number(eodStatus.pending_transfers_count ?? 0)
                            }
                            subtitle={`${eodStatus.pending_refunds_count ?? 0} refunds · ${eodStatus.pending_returns_count ?? 0} returns · ${eodStatus.pending_transfers_count ?? 0} transfers`}
                        />
                    </KpiGrid>

                    {Array.isArray(eodStatus.warnings) && eodStatus.warnings.length > 0 && (
                        <InlineAlert
                            variant="warning"
                            title="EOD Readiness:"
                            message={eodStatus.warnings.join(' · ')}
                            style={{ marginBottom: 16 }}
                        />
                    )}
                </>
            )}

            <ManagerDataTable
                columns={eodCols}
                rows={eodRows}
                loading={loading}
                error={error}
                onRetry={loadEodData}
                page={page}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
                onPageChange={setPage}
                onPageSizeChange={(s) => { setPageSize(s); setPage(1); }}
                emptyText="No End-of-Day closing history found for the selected filters."
                toolbar={
                    <FilterBar hasActiveFilters={hasActiveFilters} onReset={handleResetFilters}>
                        <FilterSelect
                            label="Status"
                            value={statusFilter}
                            allLabel="All Statuses"
                            options={EOD_STATUS_OPTIONS}
                            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
                        />
                        <div className="ros-filter-select-wrap ros-filter-select-wrap--inline">
                            <label className="ros-filter-select-label">From</label>
                            <DateInput value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} style={{ width: 'auto' }} />
                        </div>
                        <div className="ros-filter-select-wrap ros-filter-select-wrap--inline">
                            <label className="ros-filter-select-label">To</label>
                            <DateInput value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} style={{ width: 'auto' }} />
                        </div>
                    </FilterBar>
                }
            />

            {/* Close Store EOD Modal */}
            <Modal
                open={closeModalOpen}
                onClose={() => !closeBusy && setCloseModalOpen(false)}
                title="Close Store End-of-Day (EOD)"
                size="md"
                disableBackdropClose={closeBusy}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setCloseModalOpen(false)} disabled={closeBusy}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-eod-close-form" variant="success" loading={closeBusy}>
                            {closeBusy ? 'Closing EOD…' : 'Confirm EOD Close'}
                        </Button>
                    </>
                }
            >
                <form id="mgr-eod-close-form" onSubmit={handleCloseEod} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <FormGrid columns={2}>
                        <FormField label="EOD Date" required error={closeFieldErrors.eod_date}>
                            <DateInput required value={closeForm.eod_date} onChange={(e) => setCloseForm((p) => ({ ...p, eod_date: e.target.value }))} />
                        </FormField>
                        <FormField label="Closing Cash Counted (₹)" required error={closeFieldErrors.closing_cash_counted}>
                            <TextInput type="number" step="0.01" min="0" required value={closeForm.closing_cash_counted} onChange={(e) => setCloseForm((p) => ({ ...p, closing_cash_counted: e.target.value }))} placeholder="0.00" />
                        </FormField>
                        <FormField label="Safe / Bank Deposit (₹)" error={closeFieldErrors.safe_deposit_amount}>
                            <TextInput type="number" step="0.01" min="0" value={closeForm.safe_deposit_amount} onChange={(e) => setCloseForm((p) => ({ ...p, safe_deposit_amount: e.target.value }))} placeholder="0.00" />
                        </FormField>
                        <FormField label="Bank Deposit Ref / Slip #" error={closeFieldErrors.bank_deposit_ref}>
                            <TextInput type="text" value={closeForm.bank_deposit_ref} onChange={(e) => setCloseForm((p) => ({ ...p, bank_deposit_ref: e.target.value }))} placeholder="Optional slip reference" />
                        </FormField>
                    </FormGrid>
                    <FormField label="Supervisor PIN (4–6 digits)" required error={closeFieldErrors.supervisor_pin}>
                        <TextInput
                            type="password"
                            inputMode="numeric"
                            maxLength={6}
                            required
                            value={closeForm.supervisor_pin}
                            onChange={(e) => setCloseForm((p) => ({ ...p, supervisor_pin: e.target.value.replace(/\D/g, '') }))}
                            placeholder="Enter Supervisor PIN"
                        />
                    </FormField>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: '#334155', cursor: 'pointer' }}>
                        <input
                            type="checkbox"
                            checked={closeForm.require_zero_pending}
                            onChange={(e) => setCloseForm((p) => ({ ...p, require_zero_pending: e.target.checked }))}
                        />
                        Block closing if pending refunds, returns, or store transfers remain open
                    </label>
                    <FormField label="Reconciliation Notes" error={closeFieldErrors.notes}>
                        <TextareaInput rows={2} value={closeForm.notes} onChange={(e) => setCloseForm((p) => ({ ...p, notes: e.target.value }))} placeholder="EOD reconciliation notes…" />
                    </FormField>
                    <InlineAlert variant="error" message={closeErr} />
                </form>
            </Modal>

            {/* Reopen EOD Modal */}
            <Modal
                open={Boolean(reopenTarget)}
                onClose={() => !reopenBusy && setReopenTarget(null)}
                title={reopenTarget ? `Reopen EOD — ${reopenTarget.eod_date}` : 'Reopen EOD'}
                size="sm"
                disableBackdropClose={reopenBusy}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setReopenTarget(null)} disabled={reopenBusy}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-eod-reopen-form" variant="primary" loading={reopenBusy}>
                            {reopenBusy ? 'Reopening…' : 'Reopen EOD'}
                        </Button>
                    </>
                }
            >
                <form id="mgr-eod-reopen-form" onSubmit={handleReopenEod} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <FormField label="Reason for Reopening" required>
                        <TextareaInput
                            rows={2}
                            required
                            value={reopenForm.reason}
                            onChange={(e) => setReopenForm((p) => ({ ...p, reason: e.target.value }))}
                            placeholder="Explain why EOD is being reopened (min 3 chars)"
                        />
                    </FormField>
                    <FormField label="Supervisor PIN (4–6 digits)" required>
                        <TextInput
                            type="password"
                            inputMode="numeric"
                            maxLength={6}
                            required
                            value={reopenForm.supervisor_pin}
                            onChange={(e) => setReopenForm((p) => ({ ...p, supervisor_pin: e.target.value.replace(/\D/g, '') }))}
                            placeholder="Enter Supervisor PIN"
                        />
                    </FormField>
                    <InlineAlert variant="error" message={reopenErr} />
                </form>
            </Modal>

            {/* Detailed EOD Report Modal */}
            <Modal
                open={reportModalOpen}
                onClose={() => setReportModalOpen(false)}
                title={reportDetail ? `EOD Report — ${reportDetail.eod_date}` : 'End-of-Day Report'}
                size="md"
                footer={
                    <>
                        {reportDetail?.eod_date && (
                            <Button
                                variant="secondary"
                                onClick={() => handleExportEodCsv(reportDetail.eod_date)}
                                loading={exportingDate === reportDetail.eod_date}
                                icon={<BsDownload size={12} />}
                            >
                                Export CSV
                            </Button>
                        )}
                        <Button variant="primary" onClick={() => setReportModalOpen(false)}>
                            Close
                        </Button>
                    </>
                }
            >
                {reportLoading ? (
                    <div style={{ padding: 16, textAlign: 'center', color: '#64748b' }}>Loading EOD report…</div>
                ) : reportErr ? (
                    <InlineAlert variant="error" message={reportErr} />
                ) : reportDetail ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, padding: 10, background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                            <div><strong>Store:</strong> {reportDetail.store_name}</div>
                            <div><strong>Status:</strong> {String(reportDetail.status || '').toUpperCase()}</div>
                            <div><strong>Generated By:</strong> {reportDetail.generated_by_name || '—'}</div>
                            <div><strong>Variance Status:</strong> {reportDetail.variance_status || '—'}</div>
                        </div>
                        {reportDetail.cash_closing && (
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, padding: 10, background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                <div><strong>Total Sales:</strong> {formatExactCurrency(reportDetail.cash_closing.total_sales_amount ?? 0)}</div>
                                <div><strong>Transactions:</strong> {reportDetail.cash_closing.total_transactions ?? 0}</div>
                                <div><strong>Cash Sales:</strong> {formatExactCurrency(reportDetail.cash_closing.total_cash_sales ?? 0)}</div>
                                <div><strong>Card Sales:</strong> {formatExactCurrency(reportDetail.cash_closing.total_card_sales ?? 0)}</div>
                                <div><strong>UPI Sales:</strong> {formatExactCurrency(reportDetail.cash_closing.total_upi_sales ?? 0)}</div>
                                <div><strong>Expenses:</strong> {formatExactCurrency(reportDetail.cash_closing.expenses_total ?? 0)}</div>
                                <div><strong>Expected Cash:</strong> {formatExactCurrency(reportDetail.cash_closing.expected_cash ?? 0)}</div>
                                <div><strong>Counted Cash:</strong> {reportDetail.cash_closing.counted_cash != null ? formatExactCurrency(reportDetail.cash_closing.counted_cash) : '—'}</div>
                            </div>
                        )}
                        {reportDetail.notes && (
                            <div style={{ fontSize: 12.5, color: '#475569' }}>
                                <strong>Notes:</strong> {reportDetail.notes}
                            </div>
                        )}
                    </div>
                ) : null}
            </Modal>
        </PageContainer>
    );
};

export default ManagerEodHistoryPage;
