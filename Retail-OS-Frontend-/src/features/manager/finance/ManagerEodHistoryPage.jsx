import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import {
    BsArrowCounterclockwise,
    BsCalendarCheck,
    BsCashCoin,
    BsCashStack,
    BsCheckCircleFill,
    BsDownload,
    BsExclamationTriangleFill,
    BsEyeFill,
    BsHourglassSplit,
    BsShieldLockFill,
    BsX,
} from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import {
    closeStoreOperationsEod,
    exportStoreOperationsEodReport,
    getStoreOperationsCashClosing,
    getStoreOperationsEodHistory,
    getStoreOperationsEodReport,
    getStoreOperationsEodStatus,
    reopenStoreOperationsEod,
} from '../../../services/managerService';
import { formatCompactCurrency, formatExactCurrency } from '../../../utils/currencyFormat';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError, normalizeListResponse, parseManagerApiError } from '../../../components/manager/managerErrorUtils';
import {
    BillingKpiCard,
    BillingKpiGrid,
    BillingPageHeader,
    BillingPageShell,
    BillingPagination,
} from '../../../components/BillingGst/BillingGstCommon';
import {
    ActionButton,
    ActionButtonGroup,
    Button,
    DateInput,
    FormField,
    FormGrid,
    InlineAlert,
    Modal,
    SectionCard,
    TextareaInput,
    TextInput,
} from '../../../components/ui';

const DENOMINATIONS = [2000, 500, 200, 100, 50, 20, 10, 5, 2, 1];

const createEmptyDenominations = () =>
    DENOMINATIONS.reduce((acc, d) => {
        acc[String(d)] = 0;
        return acc;
    }, {});

const EOD_STATUS_OPTIONS = [
    { value: 'open', label: 'Open' },
    { value: 'closed', label: 'Closed' },
    { value: 'reopened', label: 'Reopened' },
];

const getStatusBadgeStyle = (status) => {
    const s = String(status || '').toLowerCase();
    if (s === 'closed') return { bg: '#ecfdf5', color: '#059669' };
    if (s === 'reopened') return { bg: '#fffbeb', color: '#d97706' };
    if (s === 'open') return { bg: '#eef2ff', color: '#4f46e5' };
    return { bg: '#f1f5f9', color: '#64748b' };
};

const ManagerEodHistoryPage = () => {
    const { storeId, user } = useAuth();
    const todayIso = new Date().toISOString().slice(0, 10);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [eodStatus, setEodStatus] = useState(null);
    const [cashClosing, setCashClosing] = useState(null);
    const [eodRows, setEodRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [statusFilter, setStatusFilter] = useState('');

    // Close EOD modal + INR Denomination Counter
    const [closeModalOpen, setCloseModalOpen] = useState(false);
    const [useDenominations, setUseDenominations] = useState(false);
    const [denominations, setDenominations] = useState(createEmptyDenominations);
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

    // Detailed EOD Report modal & CSV export
    const [reportModalOpen, setReportModalOpen] = useState(false);
    const [reportLoading, setReportLoading] = useState(false);
    const [reportErr, setReportErr] = useState('');
    const [reportDetail, setReportDetail] = useState(null);
    const [exportingDate, setExportingDate] = useState('');

    const denominationTotal = useMemo(() => {
        return DENOMINATIONS.reduce((sum, d) => {
            const count = Number(denominations[String(d)] || 0);
            return sum + (Number.isFinite(count) && count > 0 ? count * d : 0);
        }, 0);
    }, [denominations]);

    const loadEodData = useCallback(async () => {
        if (!storeId) {
            setEodRows([]);
            setEodStatus(null);
            setCashClosing(null);
            setTotal(0);
            setLoading(false);
            return;
        }
        setLoading(true);
        setError('');
        try {
            const [historyRes, statusRes, cashClosingRes] = await Promise.all([
                getStoreOperationsEodHistory({
                    store_id: storeId,
                    date_from: dateFrom || undefined,
                    date_to: dateTo || undefined,
                    status: statusFilter || undefined,
                    page,
                    page_size: pageSize,
                }),
                getStoreOperationsEodStatus({ store_id: storeId, eod_date: todayIso }).catch(() => null),
                getStoreOperationsCashClosing({ store_id: storeId, eod_date: todayIso }).catch(() => null),
            ]);
            const norm = normalizeListResponse(historyRes, pageSize);
            setEodRows(norm.items);
            setTotal(norm.total);
            setEodStatus(statusRes);
            setCashClosing(cashClosingRes);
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
        setUseDenominations(false);
        setDenominations(createEmptyDenominations());
        setCloseForm({
            eod_date: todayIso,
            closing_cash_counted:
                cashClosing?.expected_cash != null
                    ? String(cashClosing.expected_cash)
                    : eodStatus?.expected_cash != null
                      ? String(eodStatus.expected_cash)
                      : '',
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

        const cashNum = useDenominations
            ? denominationTotal
            : Number(closeForm.closing_cash_counted);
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
            setCloseErr('Authenticated supervisor account is missing.');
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
                    closing_cash_counted: Number(cashNum.toFixed(2)),
                    ...(useDenominations ? { denominations } : {}),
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
            setReopenErr('Authenticated supervisor account is missing.');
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

    const pendingTotal =
        Number(eodStatus?.pending_refunds_count ?? 0) +
        Number(eodStatus?.pending_returns_count ?? 0) +
        Number(eodStatus?.pending_transfers_count ?? 0);

    return (
        <BillingPageShell>
            <BillingPageHeader
                icon={<BsCalendarCheck />}
                title="EOD Close History"
                subtitle="Monitor daily End-of-Day status, reconcile cash drawers, and audit historical closes"
                actions={
                    <button
                        type="button"
                        className="bgst-btn-primary"
                        onClick={openCloseModal}
                        disabled={!storeId || eodStatus?.can_close === false}
                    >
                        <BsCalendarCheck size={14} />
                        <span>Close Today EOD</span>
                    </button>
                }
            />

            {!storeId && (
                <InlineAlert
                    variant="warning"
                    message="No assigned store found for your account. EOD History requires an active store assignment."
                    style={{ marginBottom: 16 }}
                />
            )}

            <BillingKpiGrid columns={4}>
                <BillingKpiCard
                    title={`TODAY EOD (${eodStatus?.eod_date || todayIso})`}
                    value={loading ? '—' : String(eodStatus?.status || 'OPEN').toUpperCase()}
                    valueColor={eodStatus?.closed ? '#059669' : '#d97706'}
                    icon={eodStatus?.closed ? <BsCheckCircleFill /> : <BsHourglassSplit />}
                    iconBg={eodStatus?.closed ? '#ecfdf5' : '#fffbeb'}
                    iconColor={eodStatus?.closed ? '#059669' : '#d97706'}
                />
                <BillingKpiCard
                    title="TODAY SALES"
                    value={loading ? '—' : formatCompactCurrency(cashClosing?.total_sales_amount ?? eodStatus?.total_sales_amount ?? 0)}
                    tooltip={formatExactCurrency(cashClosing?.total_sales_amount ?? eodStatus?.total_sales_amount ?? 0)}
                    icon={<BsCashStack />}
                    iconBg="#eef2ff"
                    iconColor="#4f46e5"
                />
                <BillingKpiCard
                    title="EXPECTED DRAWER CASH"
                    value={loading ? '—' : formatCompactCurrency(cashClosing?.expected_cash ?? eodStatus?.expected_cash ?? 0)}
                    tooltip={formatExactCurrency(cashClosing?.expected_cash ?? eodStatus?.expected_cash ?? 0)}
                    icon={<BsCashCoin />}
                    iconBg="#f0f9ff"
                    iconColor="#0284c7"
                />
                <BillingKpiCard
                    title="PENDING APPROVALS"
                    value={loading ? '—' : pendingTotal}
                    icon={<BsShieldLockFill />}
                    iconBg="#fffbeb"
                    iconColor="#d97706"
                />
            </BillingKpiGrid>

            {Array.isArray(eodStatus?.warnings) && eodStatus.warnings.length > 0 && (
                <InlineAlert
                    variant="warning"
                    title="EOD Readiness:"
                    message={eodStatus.warnings.join(' · ')}
                    style={{ marginBottom: 16 }}
                />
            )}

            {/* Daily Cash Closing Reconciliation Card (GET /api/v1/store-operations/cash-closing) */}
            {cashClosing && (
                <SectionCard title={`Daily Cash Closing Reconciliation — ${cashClosing.eod_date || todayIso}`} style={{ marginBottom: 18 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 10 }}>
                        {[
                            ['Cash Sales', formatExactCurrency(cashClosing.total_cash_sales ?? 0)],
                            ['Card Sales', formatExactCurrency(cashClosing.total_card_sales ?? 0)],
                            ['UPI Sales', formatExactCurrency(cashClosing.total_upi_sales ?? 0)],
                            ['Other Sales', formatExactCurrency(cashClosing.total_other_sales ?? 0)],
                            ['Cash Expenses', formatExactCurrency(cashClosing.expenses_total ?? 0)],
                            ['Shifts (Closed / Open)', `${Array.isArray(cashClosing.closed_shifts) ? cashClosing.closed_shifts.length : 0} / ${Array.isArray(cashClosing.open_shifts) ? cashClosing.open_shifts.length : 0}`],
                        ].map(([label, val]) => (
                            <div key={label} style={{ padding: '10px 12px', borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                <div style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b' }}>{label}</div>
                                <div style={{ fontSize: 14.5, fontWeight: 800, color: '#0f172a', marginTop: 3 }}>{val}</div>
                            </div>
                        ))}
                    </div>
                </SectionCard>
            )}

            {/* Invoice-Style Filter Bar & History Table */}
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
                    <div className="bgst-filter-group" style={{ justifyContent: 'space-between', width: '100%' }}>
                        <div className="bgst-filter-group">
                            <select
                                aria-label="Filter by EOD status"
                                className="bgst-filter-select"
                                value={statusFilter}
                                onChange={(e) => {
                                    setStatusFilter(e.target.value);
                                    setPage(1);
                                }}
                                style={{ minWidth: 155 }}
                            >
                                <option value="">All Statuses</option>
                                {EOD_STATUS_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                            </select>

                            <DateInput
                                aria-label="From EOD date"
                                value={dateFrom}
                                onChange={(e) => {
                                    setDateFrom(e.target.value);
                                    setPage(1);
                                }}
                                style={{ height: 40, width: 'auto' }}
                            />
                            <DateInput
                                aria-label="To EOD date"
                                value={dateTo}
                                onChange={(e) => {
                                    setDateTo(e.target.value);
                                    setPage(1);
                                }}
                                style={{ height: 40, width: 'auto' }}
                            />
                        </div>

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
                        <button type="button" onClick={loadEodData} className="bgst-btn-secondary" style={{ height: 30, padding: '0 10px', fontSize: 11.5 }}>
                            Retry
                        </button>
                    </div>
                )}

                <div style={{ overflowX: 'auto', width: '100%' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                        <thead>
                            <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                <th style={{ padding: '11px 8px', width: 55, textAlign: 'center', whiteSpace: 'nowrap' }}>Sr. No.</th>
                                <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>EOD Date</th>
                                <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Status</th>
                                <th style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Shifts (Closed / Open)</th>
                                <th style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Total Sales</th>
                                <th style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Expected Cash</th>
                                <th style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Counted Cash</th>
                                <th style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Variance</th>
                                <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Closed By</th>
                                <th style={{ padding: '11px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr>
                                    <td colSpan={10} style={{ textAlign: 'center', padding: '44px 0', color: '#64748b', fontWeight: 600 }}>
                                        Loading EOD history…
                                    </td>
                                </tr>
                            ) : eodRows.length === 0 ? (
                                <tr>
                                    <td colSpan={10} style={{ textAlign: 'center', padding: '44px 16px', color: '#94a3b8' }}>
                                        No End-of-Day closing history found for the selected filters.
                                    </td>
                                </tr>
                            ) : (
                                eodRows.map((r, idx) => {
                                    const srNo = (page - 1) * pageSize + idx + 1;
                                    const badge = getStatusBadgeStyle(r.status);
                                    return (
                                        <tr
                                            key={r.id || r.eod_date || idx}
                                            style={{ borderBottom: '1px solid #f3f4f6', transition: 'background-color 0.15s ease' }}
                                            onMouseEnter={(e) => { e.currentTarget.style.background = '#f9fafb'; }}
                                            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                                        >
                                            <td style={{ padding: '11px 8px', textAlign: 'center', color: '#6b7280', fontWeight: 600, fontSize: 12 }}>
                                                {srNo}
                                            </td>
                                            <td style={{ padding: '11px 14px', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                                                {r.eod_date}
                                            </td>
                                            <td style={{ padding: '11px 14px' }}>
                                                <span
                                                    className="dash-badge"
                                                    style={{
                                                        background: badge.bg,
                                                        color: badge.color,
                                                        fontWeight: 600,
                                                        fontSize: 11,
                                                        padding: '3px 8px',
                                                        borderRadius: 6,
                                                    }}
                                                >
                                                    {String(r.status || 'unknown').toUpperCase()}
                                                </span>
                                            </td>
                                            <td style={{ padding: '11px 14px', textAlign: 'right' }}>
                                                {r.closed_shifts_count ?? 0} / {r.open_shifts_count ?? 0}
                                            </td>
                                            <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 600 }}>
                                                {formatExactCurrency(r.total_sales_amount ?? 0)}
                                            </td>
                                            <td style={{ padding: '11px 14px', textAlign: 'right' }}>
                                                {formatExactCurrency(r.expected_cash ?? 0)}
                                            </td>
                                            <td style={{ padding: '11px 14px', textAlign: 'right' }}>
                                                {r.counted_cash != null ? formatExactCurrency(r.counted_cash) : '—'}
                                            </td>
                                            <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 700, color: Number(r.cash_variance || 0) === 0 ? '#059669' : '#dc2626' }}>
                                                {r.cash_variance != null ? formatExactCurrency(r.cash_variance) : '—'}
                                            </td>
                                            <td style={{ padding: '11px 14px', color: '#475569' }}>
                                                {r.closed_by_name || '—'}
                                            </td>
                                            <td style={{ padding: '11px 14px', textAlign: 'center' }}>
                                                <ActionButtonGroup align="center">
                                                    <ActionButton
                                                        intent="view"
                                                        iconOnly
                                                        tooltip="View EOD Report"
                                                        onClick={() => handleViewEodReport(r.eod_date)}
                                                        icon={<BsEyeFill size={12} />}
                                                    />
                                                    <ActionButton
                                                        intent="download"
                                                        iconOnly
                                                        tooltip="Export EOD CSV"
                                                        disabled={exportingDate === r.eod_date}
                                                        onClick={() => handleExportEodCsv(r.eod_date)}
                                                        icon={<BsDownload size={12} />}
                                                    />
                                                    {String(r.status || '').toLowerCase() === 'closed' && (
                                                        <PermissionGate anyOf={['store_expenses:update', 'stores:update', 'eod:reopen', 'store_operations:reopen']}>
                                                            <ActionButton
                                                                intent="warning"
                                                                iconOnly
                                                                tooltip="Reopen EOD"
                                                                onClick={() => openReopenModal(r)}
                                                                icon={<BsArrowCounterclockwise size={12} />}
                                                            />
                                                        </PermissionGate>
                                                    )}
                                                </ActionButtonGroup>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                <BillingPagination
                    page={page}
                    pageSize={pageSize}
                    totalCount={total}
                    onPageChange={setPage}
                    onPageSizeChange={(sz) => {
                        setPageSize(sz);
                        setPage(1);
                    }}
                    pageSizeOptions={[10, 20, 50, 100]}
                    recordLabel="reports"
                />
            </div>

            {/* Close Store EOD Modal with INR Denominations */}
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
                <form id="mgr-eod-close-form" onSubmit={handleCloseEod} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                        <label style={{ fontSize: 12.5, fontWeight: 700, color: '#334155', display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}>
                            <input
                                type="checkbox"
                                checked={useDenominations}
                                onChange={(e) => setUseDenominations(e.target.checked)}
                            />
                            Count via INR Denominations (Auto-calculates closing cash)
                        </label>
                        {useDenominations && (
                            <div style={{ fontSize: 13.5, fontWeight: 800, color: '#4f46e5' }}>
                                Counted Total: {formatExactCurrency(denominationTotal)}
                            </div>
                        )}
                    </div>

                    {useDenominations && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(105px, 1fr))', gap: 8, background: '#f8fafc', padding: 12, borderRadius: 10, border: '1px solid #e2e8f0' }}>
                            {DENOMINATIONS.map((denom) => (
                                <FormField key={denom} label={`₹${denom} ×`}>
                                    <TextInput
                                        type="number"
                                        min="0"
                                        value={denominations[String(denom)]}
                                        onChange={(e) => {
                                            const val = Math.max(0, parseInt(e.target.value || '0', 10) || 0);
                                            setDenominations((prev) => ({ ...prev, [String(denom)]: val }));
                                        }}
                                        style={{ height: 34 }}
                                    />
                                </FormField>
                            ))}
                        </div>
                    )}

                    <FormGrid columns={2}>
                        <FormField label="EOD Date" required error={closeFieldErrors.eod_date}>
                            <DateInput required value={closeForm.eod_date} onChange={(e) => setCloseForm((p) => ({ ...p, eod_date: e.target.value }))} />
                        </FormField>
                        {!useDenominations && (
                            <FormField label="Closing Cash Counted (₹)" required error={closeFieldErrors.closing_cash_counted}>
                                <TextInput type="number" step="0.01" min="0" required value={closeForm.closing_cash_counted} onChange={(e) => setCloseForm((p) => ({ ...p, closing_cash_counted: e.target.value }))} placeholder="0.00" />
                            </FormField>
                        )}
                        <FormField label="Safe / Bank Deposit (₹)" error={closeFieldErrors.safe_deposit_amount}>
                            <TextInput type="number" step="0.01" min="0" value={closeForm.safe_deposit_amount} onChange={(e) => setCloseForm((p) => ({ ...p, safe_deposit_amount: e.target.value }))} placeholder="0.00" />
                        </FormField>
                        <FormField label="Bank Deposit Ref / Slip" error={closeFieldErrors.bank_deposit_ref}>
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
        </BillingPageShell>
    );
};

export default ManagerEodHistoryPage;
