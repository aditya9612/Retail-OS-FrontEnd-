import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import {
    BsArrowRepeat,
    BsCashStack,
    BsClockHistory,
    BsEye,
    BsFileEarmarkPdf,
    BsPrinter,
    BsShieldExclamation,
    BsX,
} from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import {
    forceClosePosShift,
    getPosShiftCashMovements,
    getPosShifts,
    getPosShiftXReport,
    getPosShiftZReportPdf,
    getPosShiftZReportThermal,
} from '../../../services/posShiftService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import DocumentPreviewModal from '../../../components/manager/DocumentPreviewModal';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import {
    Button,
    DateInput,
    FormField,
    InlineAlert,
    Modal,
    PageHeader,
    SelectInput,
    SlideDrawer,
    TextareaInput,
    TextInput,
} from '../../../components/ui';

const DENOMINATIONS = [2000, 500, 200, 100, 50, 20, 10, 5, 2, 1];

const createEmptyDenominations = () =>
    DENOMINATIONS.reduce((acc, d) => {
        acc[String(d)] = 0;
        return acc;
    }, {});

const ManagerShiftsPage = () => {
    const { storeId } = useAuth();

    const [shifts, setShifts] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [statusFilter, setStatusFilter] = useState('all');
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // X-Report & Cash Movements Drawer
    const [drawerShift, setDrawerShift] = useState(null);
    const [xReport, setXReport] = useState(null);
    const [movements, setMovements] = useState([]);
    const [drawerLoading, setDrawerLoading] = useState(false);

    // Force-Close Modal
    const [forceShift, setForceShift] = useState(null);
    const [useDenominations, setUseDenominations] = useState(true);
    const [denominations, setDenominations] = useState(createEmptyDenominations);
    const [manualCountedCash, setManualCountedCash] = useState('');
    const [forceReason, setForceReason] = useState('');
    const [forceNotes, setForceNotes] = useState('');
    const [forceSubmitting, setForceSubmitting] = useState(false);
    const [forceError, setForceError] = useState('');
    const [forceFieldErrors, setForceFieldErrors] = useState({});

    // Document Preview (Z-Report PDF / Thermal)
    const [docModal, setDocModal] = useState({
        open: false,
        title: '',
        subtitle: '',
        loading: false,
        error: '',
        previewType: 'pdf',
        url: null,
        htmlContent: '',
        filename: 'z-report.pdf',
    });

    const denominationTotal = useMemo(() => {
        return DENOMINATIONS.reduce((sum, d) => {
            const count = Number(denominations[String(d)] || 0);
            return sum + (Number.isFinite(count) && count > 0 ? count * d : 0);
        }, 0);
    }, [denominations]);

    const loadShifts = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const data = await getPosShifts({
                store_id: storeId,
                status: statusFilter,
                from_date: fromDate,
                to_date: toDate,
                page,
                page_size: pageSize,
            });
            const normalized = normalizeListResponse(data, pageSize);
            setShifts(normalized.items);
            setTotal(normalized.total);
            setTotalPages(normalized.totalPages);
        } catch (err) {
            const parsed = extractManagerError(err, 'Failed to fetch store POS shifts.');
            setError(parsed.message);
        } finally {
            setLoading(false);
        }
    }, [storeId, statusFilter, fromDate, toDate, page, pageSize]);

    useEffect(() => {
        loadShifts();
    }, [loadShifts]);

    const openXReportDrawer = async (shift) => {
        setDrawerShift(shift);
        setDrawerLoading(true);
        setXReport(null);
        setMovements([]);
        try {
            const [xr, mv] = await Promise.all([
                getPosShiftXReport(shift.id),
                getPosShiftCashMovements(shift.id).catch(() => []),
            ]);
            setXReport(xr);
            setMovements(Array.isArray(mv) ? mv : (mv?.items || mv?.movements || []));
        } catch (err) {
            toast.error(extractManagerError(err, 'Could not load X-Report.').message);
        } finally {
            setDrawerLoading(false);
        }
    };

    const openForceCloseModal = (shift) => {
        setForceShift(shift);
        setUseDenominations(true);
        setDenominations(createEmptyDenominations());
        setManualCountedCash(String(shift.expected_cash ?? shift.opening_cash_float ?? 0));
        setForceReason('');
        setForceNotes('');
        setForceError('');
        setForceFieldErrors({});
    };

    const handleForceCloseSubmit = async (e) => {
        e.preventDefault();
        if (!forceShift || forceSubmitting) return;

        const cleanReason = forceReason.trim();
        if (cleanReason.length < 3) {
            setForceFieldErrors({ reason: 'Reason must be at least 3 characters.' });
            return;
        }

        const closingCash = useDenominations ? denominationTotal : Number(manualCountedCash);
        if (!Number.isFinite(closingCash) || closingCash < 0) {
            setForceFieldErrors({ closing_cash_counted: 'Enter a valid non-negative cash amount.' });
            return;
        }

        setForceSubmitting(true);
        setForceError('');
        setForceFieldErrors({});
        try {
            const payload = {
                closing_cash_counted: Number(closingCash.toFixed(2)),
                reason: cleanReason,
                ...(useDenominations ? { denominations } : {}),
                ...(forceNotes.trim() ? { notes: forceNotes.trim() } : {}),
            };
            await forceClosePosShift(forceShift.id, payload);
            toast.success(`Shift #${forceShift.id} force-closed cleanly.`);
            setForceShift(null);
            loadShifts();
        } catch (err) {
            const parsed = extractManagerError(err, 'Failed to force-close shift.');
            setForceError(parsed.message);
            setForceFieldErrors(parsed.fieldErrors);
        } finally {
            setForceSubmitting(false);
        }
    };

    const closeDocPreview = () => {
        if (docModal.url) {
            try { window.URL.revokeObjectURL(docModal.url); } catch {}
        }
        setDocModal((prev) => ({ ...prev, open: false, url: null, htmlContent: '' }));
    };

    const openZReportPdf = async (shift) => {
        setDocModal({
            open: true,
            title: `Shift #${shift.id} Z-Report (PDF)`,
            subtitle: `Cashier #${shift.cashier_id} · Register ${shift.register_id || 'POS-01'}`,
            loading: true,
            error: '',
            previewType: 'pdf',
            url: null,
            htmlContent: '',
            filename: `Z_Report_Shift_${shift.id}.pdf`,
        });
        try {
            const res = await getPosShiftZReportPdf(shift.id, { format: 'pdf', mode: 'preview' });
            setDocModal((prev) => ({ ...prev, loading: false, url: res.url }));
        } catch (err) {
            setDocModal((prev) => ({
                ...prev,
                loading: false,
                error: extractManagerError(err, 'Failed to load Z-Report PDF.').message,
            }));
        }
    };

    const openZReportThermal = async (shift) => {
        setDocModal({
            open: true,
            title: `Shift #${shift.id} 80mm Z-Report`,
            subtitle: `Thermal print slip`,
            loading: true,
            error: '',
            previewType: 'html',
            url: null,
            htmlContent: '',
            filename: `Z_Report_Shift_${shift.id}.html`,
        });
        try {
            const res = await getPosShiftZReportThermal(shift.id, { mode: 'view' });
            const html = typeof res === 'string' ? res : (res?.html || `<pre style="padding:16px;font-family:monospace">${res?.text_payload || 'No slip content'}</pre>`);
            setDocModal((prev) => ({ ...prev, loading: false, htmlContent: html }));
        } catch (err) {
            setDocModal((prev) => ({
                ...prev,
                loading: false,
                error: extractManagerError(err, 'Failed to load Z-Report thermal view.').message,
            }));
        }
    };

    const columns = [
        { key: 'id', label: 'Shift ID', render: (r) => <strong>#{r.id}</strong> },
        {
            key: 'cashier',
            label: 'Cashier & Register',
            render: (r) => (
                <div>
                    <div style={{ fontWeight: 600 }}>{r.cashier_name || `Cashier #${r.cashier_id}`}</div>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>Register: {r.register_id || 'POS-01'}</div>
                </div>
            ),
        },
        {
            key: 'status',
            label: 'Status',
            render: (r) => {
                const isOpen = String(r.status).toLowerCase() === 'open';
                return (
                    <span
                        style={{
                            padding: '3px 9px',
                            borderRadius: 999,
                            fontSize: 11.5,
                            fontWeight: 700,
                            background: isOpen ? '#ecfdf5' : '#f1f5f9',
                            color: isOpen ? '#047857' : '#475569',
                        }}
                    >
                        {String(r.status || 'unknown').toUpperCase()}
                    </span>
                );
            },
        },
        {
            key: 'opening_cash_float',
            label: 'Opening Float',
            align: 'right',
            render: (r) => formatExactCurrency(r.opening_cash_float ?? 0),
        },
        {
            key: 'expected_cash',
            label: 'Expected Cash',
            align: 'right',
            render: (r) => <strong>{formatExactCurrency(r.expected_cash ?? 0)}</strong>,
        },
        {
            key: 'cash_variance',
            label: 'Variance',
            align: 'right',
            render: (r) => {
                if (r.cash_variance === null || r.cash_variance === undefined) return '—';
                const v = Number(r.cash_variance);
                return (
                    <span style={{ fontWeight: 700, color: v === 0 ? '#047857' : '#dc2626' }}>
                        {formatExactCurrency(v)}
                    </span>
                );
            },
        },
        {
            key: 'opened_at',
            label: 'Opened At',
            render: (r) => (r.opened_at ? new Date(r.opened_at).toLocaleString('en-IN') : '—'),
        },
        {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (r) => {
                const isOpen = String(r.status).toLowerCase() === 'open';
                return (
                    <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        <button
                            type="button"
                            onClick={() => openXReportDrawer(r)}
                            style={{ padding: '5px 9px', borderRadius: 7, border: '1px solid #cbd5e1', background: '#fff', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            title="Inspect Interim X-Report & Cash Movements"
                        >
                            <BsEye size={12} /> X-Report
                        </button>
                        {isOpen ? (
                            <PermissionGate permission="pos:shift_manage">
                                <button
                                    type="button"
                                    onClick={() => openForceCloseModal(r)}
                                    style={{ padding: '5px 9px', borderRadius: 7, border: 'none', background: '#dc2626', color: '#fff', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                >
                                    <BsShieldExclamation size={12} /> Force Close
                                </button>
                            </PermissionGate>
                        ) : (
                            <>
                                <button
                                    type="button"
                                    onClick={() => openZReportPdf(r)}
                                    style={{ padding: '5px 9px', borderRadius: 7, border: '1px solid #cbd5e1', background: '#fff', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                >
                                    <BsFileEarmarkPdf size={12} color="#dc2626" /> Z-PDF
                                </button>
                                <button
                                    type="button"
                                    onClick={() => openZReportThermal(r)}
                                    style={{ padding: '5px 9px', borderRadius: 7, border: '1px solid #cbd5e1', background: '#fff', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                >
                                    <BsPrinter size={12} color="#4f46e5" /> 80mm
                                </button>
                            </>
                        )}
                    </div>
                );
            },
        },
    ];

    return (
        <div>
            <PageHeader
                title="Live POS Shifts"
                subtitle="Monitor cashier registers, inspect X-Reports, force-close abandoned shifts, and print Z-Reports"
                actions={
                    <Button variant="secondary" onClick={loadShifts} loading={loading} icon={<BsArrowRepeat size={14} />}>
                        Refresh
                    </Button>
                }
            />

            <ManagerDataTable
                columns={columns}
                rows={shifts}
                loading={loading}
                error={error}
                onRetry={loadShifts}
                emptyText="No POS shifts match the selected branch filters."
                page={page}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
                onPageChange={setPage}
                onPageSizeChange={(size) => {
                    setPageSize(size);
                    setPage(1);
                }}
                toolbar={
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', width: '100%' }}>
                        <SelectInput
                            value={statusFilter}
                            onChange={(e) => {
                                setStatusFilter(e.target.value);
                                setPage(1);
                            }}
                            style={{ width: 'auto', minWidth: 180 }}
                        >
                            <option value="all">All Shift Statuses</option>
                            <option value="open">Open Registers</option>
                            <option value="closed">Closed Registers</option>
                        </SelectInput>
                        <DateInput
                            value={fromDate}
                            onChange={(e) => {
                                setFromDate(e.target.value);
                                setPage(1);
                            }}
                            aria-label="From date"
                            style={{ width: 'auto' }}
                        />
                        <DateInput
                            value={toDate}
                            onChange={(e) => {
                                setToDate(e.target.value);
                                setPage(1);
                            }}
                            aria-label="To date"
                            style={{ width: 'auto' }}
                        />
                    </div>
                }
            />

            {/* X-Report Slide-Over Drawer */}
            <SlideDrawer
                open={Boolean(drawerShift)}
                onClose={() => setDrawerShift(null)}
                title={drawerShift ? `Interim X-Report · Shift #${drawerShift.id}` : ''}
                subtitle={drawerShift ? `Register ${drawerShift.register_id || 'POS-01'}` : ''}
            >
                {drawerLoading ? (
                    <div style={{ padding: 36, textAlign: 'center', color: '#64748b' }}>Loading live X-Report…</div>
                ) : xReport ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                            {[
                                ['Opening Float', xReport.opening_cash_float],
                                ['Cash Sales', xReport.cash_sales],
                                ['Cash Additions', xReport.cash_additions],
                                ['Cash Drops', xReport.cash_drops],
                                ['Cash Payouts', xReport.cash_payouts],
                                ['Cash Refunds', xReport.cash_refunds],
                            ].map(([lbl, val]) => (
                                <div key={lbl} style={{ padding: 10, borderRadius: 9, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>{lbl}</div>
                                    <div style={{ fontSize: 14.5, fontWeight: 700, marginTop: 2 }}>{formatExactCurrency(val ?? 0)}</div>
                                </div>
                            ))}
                        </div>

                        <div style={{ padding: 14, borderRadius: 10, background: '#eef2ff', border: '1px solid #c7d2fe', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: 13, fontWeight: 700, color: '#3730a3' }}>Current Expected Drawer Cash</span>
                            <span style={{ fontSize: 17, fontWeight: 800, color: '#312e81' }}>
                                {formatExactCurrency(xReport.current_drawer_cash ?? 0)}
                            </span>
                        </div>

                        <div>
                            <h4 style={{ margin: '6px 0 8px', fontSize: 13.5, fontWeight: 700 }}>Cash Movements ({movements.length})</h4>
                            {movements.length === 0 ? (
                                <div style={{ fontSize: 12.5, color: '#64748b' }}>No drops, additions, or payouts logged in this shift.</div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    {movements.map((mv, i) => (
                                        <div key={mv.id || i} style={{ padding: 10, borderRadius: 9, border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                                            <div>
                                                <strong style={{ textTransform: 'uppercase' }}>{mv.movement_type}</strong>
                                                <div style={{ color: '#64748b', fontSize: 11.5 }}>{mv.reason || '—'}</div>
                                            </div>
                                            <div style={{ fontWeight: 700 }}>{formatExactCurrency(mv.amount)}</div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                ) : (
                    <InlineAlert variant="error" message="X-Report data unavailable." />
                )}
            </SlideDrawer>

            {/* Force-Close Modal with Denomination Calculator */}
            <Modal
                open={Boolean(forceShift)}
                onClose={() => !forceSubmitting && setForceShift(null)}
                title={forceShift ? `Force-Close Shift #${forceShift.id}` : ''}
                subtitle={forceShift ? `Expected cash: ${formatExactCurrency(forceShift.expected_cash ?? 0)}` : ''}
                icon={<BsCashStack size={18} color="#dc2626" />}
                size="md"
                disableBackdropClose={forceSubmitting}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setForceShift(null)} disabled={forceSubmitting}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-force-close-form" variant="danger" loading={forceSubmitting}>
                            {forceSubmitting ? 'Closing Shift…' : 'Confirm Force Close'}
                        </Button>
                    </>
                }
            >
                <form id="mgr-force-close-form" onSubmit={handleForceCloseSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                        <label style={{ fontSize: 12.5, fontWeight: 700, color: '#334155', display: 'flex', alignItems: 'center', gap: 7 }}>
                            <input
                                type="checkbox"
                                checked={useDenominations}
                                onChange={(e) => setUseDenominations(e.target.checked)}
                            />
                            Count via INR Denominations (Auto-sums closing cash)
                        </label>
                        <div style={{ fontSize: 14, fontWeight: 800, color: '#4f46e5' }}>
                            Counted: {formatExactCurrency(useDenominations ? denominationTotal : Number(manualCountedCash || 0))}
                        </div>
                    </div>

                    {useDenominations ? (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 8, background: '#f8fafc', padding: 12, borderRadius: 10, border: '1px solid #e2e8f0' }}>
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
                    ) : (
                        <FormField label="Closing Cash Counted (₹)" required error={forceFieldErrors.closing_cash_counted}>
                            <TextInput
                                type="number"
                                min="0"
                                step="0.01"
                                value={manualCountedCash}
                                onChange={(e) => setManualCountedCash(e.target.value)}
                            />
                        </FormField>
                    )}
                    {useDenominations && forceFieldErrors.closing_cash_counted && (
                        <div className="ros-field-error">{forceFieldErrors.closing_cash_counted}</div>
                    )}

                    <FormField label="Mandatory Force-Close Reason (min 3 chars)" required error={forceFieldErrors.reason}>
                        <TextInput
                            type="text"
                            value={forceReason}
                            onChange={(e) => setForceReason(e.target.value)}
                            placeholder="e.g., Cashier left register unattended at EOD"
                        />
                    </FormField>

                    <FormField label="Manager Notes (Optional)">
                        <TextareaInput
                            rows={2}
                            value={forceNotes}
                            onChange={(e) => setForceNotes(e.target.value)}
                        />
                    </FormField>

                    <InlineAlert variant="error" message={forceError} />
                </form>
            </Modal>

            <DocumentPreviewModal {...docModal} onClose={closeDocPreview} />
        </div>
    );
};

export default ManagerShiftsPage;
