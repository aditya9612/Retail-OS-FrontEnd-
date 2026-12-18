import React, { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
    BsArrowLeftRight,
    BsArrowRepeat,
    BsCheckCircleFill,
    BsExclamationTriangle,
    BsReceiptCutoff,
    BsTruck,
    BsX,
    BsXCircleFill,
} from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import {
    approveOrderReturn,
    approveRefund,
    completeOrderReturn,
    getOrderReturns,
    getPendingRefunds,
    rejectOrderReturn,
    rejectRefund,
} from '../../../services/returnRefundService';
import {
    approveStoreTransfer,
    dispatchStoreTransfer,
    extractTransfers,
    getStoreTransferById,
    getStoreTransfers,
    receiveStoreTransfer,
    receiveStoreTransferWithDiscrepancy,
    rejectStoreTransfer,
} from '../../../services/storeTransferService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import {
    Button,
    FormField,
    InlineAlert,
    Modal,
    PageHeader,
    TabGroup,
    TextareaInput,
    TextInput,
} from '../../../components/ui';

const ManagerApprovalsPage = () => {
    const outletCtx = useOutletContext() || {};
    const { storeId } = useAuth();

    const [activeTab, setActiveTab] = useState('refunds'); // 'refunds' | 'returns' | 'transfers'
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [refunds, setRefunds] = useState([]);
    const [returns, setReturns] = useState([]);
    const [transfers, setTransfers] = useState([]);
    const [busyKey, setBusyKey] = useState('');

    // Reject modal state
    const [rejectDialog, setRejectDialog] = useState(null); // { type: 'refund'|'return'|'transfer', item }
    const [rejectReason, setRejectReason] = useState('');
    const [rejectError, setRejectError] = useState('');

    // Transfer Discrepancy modal
    const [discrepancyTransfer, setDiscrepancyTransfer] = useState(null);
    const [discrepancyItems, setDiscrepancyItems] = useState([]);
    const [discrepancyNotes, setDiscrepancyNotes] = useState('');
    const [discrepancyError, setDiscrepancyError] = useState('');

    const loadAllQueues = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const [refRes, retRes, trfRes] = await Promise.all([
                getPendingRefunds({ store_id: storeId }).catch((e) => {
                    if (e?.response?.status === 403) return [];
                    throw e;
                }),
                getOrderReturns({ store_id: storeId, status: 'requested' }).catch((e) => {
                    if (e?.response?.status === 403) return [];
                    throw e;
                }),
                getStoreTransfers({ store_id: storeId }).catch((e) => {
                    if (e?.response?.status === 403) return [];
                    throw e;
                }),
            ]);

            setRefunds(normalizeListResponse(refRes).items);
            setReturns(normalizeListResponse(retRes).items);
            const allTransfers = extractTransfers(trfRes);
            const actionableTransfers = allTransfers.filter((t) =>
                ['pending', 'requested', 'approved', 'in_transit', 'dispatched'].includes(
                    String(t.status || '').toLowerCase()
                )
            );
            setTransfers(actionableTransfers);
            if (outletCtx.refreshApprovalBadge) outletCtx.refreshApprovalBadge();
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load branch approval queues.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, outletCtx.refreshApprovalBadge]);

    useEffect(() => {
        loadAllQueues();
    }, [loadAllQueues]);

    const runAction = async (key, fn, successMessage) => {
        if (busyKey) return;
        setBusyKey(key);
        try {
            await fn();
            toast.success(successMessage);
            await loadAllQueues();
        } catch (err) {
            const parsed = extractManagerError(err, 'Action failed.');
            toast.error(parsed.isConflict ? `Already processed: ${parsed.message}` : parsed.message);
        } finally {
            setBusyKey('');
        }
    };

    const handleRejectSubmit = async (e) => {
        e.preventDefault();
        if (!rejectDialog || busyKey) return;
        const clean = rejectReason.trim();
        if (clean.length < 3) {
            setRejectError('Please provide a clear rejection reason (at least 3 characters).');
            return;
        }
        setRejectError('');
        setBusyKey(`reject:${rejectDialog.type}:${rejectDialog.item.id}`);
        try {
            if (rejectDialog.type === 'refund') {
                await rejectRefund(rejectDialog.item.id, clean);
            } else if (rejectDialog.type === 'return') {
                await rejectOrderReturn(rejectDialog.item.id, clean);
            } else {
                await rejectStoreTransfer(rejectDialog.item.id, clean);
            }
            toast.success('Request rejected.');
            setRejectDialog(null);
            setRejectReason('');
            await loadAllQueues();
        } catch (err) {
            setRejectError(extractManagerError(err, 'Failed to submit rejection.').message);
        } finally {
            setBusyKey('');
        }
    };

    const openDiscrepancyModal = async (transfer) => {
        setDiscrepancyError('');
        setDiscrepancyNotes('');
        try {
            const detail = await getStoreTransferById(transfer.id);
            const rawItems = detail?.items || transfer?.items || [];
            setDiscrepancyItems(
                rawItems.map((it) => ({
                    product_id: it.product_id,
                    product_name: it.product_name || it.name || `Product #${it.product_id}`,
                    dispatched_quantity: Number(it.dispatched_quantity ?? it.quantity ?? 0),
                    received_quantity: Number(it.dispatched_quantity ?? it.quantity ?? 0),
                    damaged_quantity: 0,
                    missing_quantity: 0,
                    remarks: '',
                }))
            );
            setDiscrepancyTransfer(detail || transfer);
        } catch (err) {
            toast.error(extractManagerError(err, 'Could not fetch transfer line items.').message);
        }
    };

    const handleDiscrepancySubmit = async (e) => {
        e.preventDefault();
        if (!discrepancyTransfer || busyKey) return;
        setBusyKey(`disc:${discrepancyTransfer.id}`);
        setDiscrepancyError('');
        try {
            await receiveStoreTransferWithDiscrepancy(discrepancyTransfer.id, {
                items: discrepancyItems.map((it) => ({
                    product_id: Number(it.product_id),
                    received_quantity: Number(it.received_quantity || 0),
                    damaged_quantity: Number(it.damaged_quantity || 0),
                    missing_quantity: Number(it.missing_quantity || 0),
                    ...(it.remarks ? { remarks: it.remarks } : {}),
                })),
                ...(discrepancyNotes.trim() ? { notes: discrepancyNotes.trim() } : {}),
            });
            toast.success(`Transfer #${discrepancyTransfer.id} received with discrepancy log.`);
            setDiscrepancyTransfer(null);
            await loadAllQueues();
        } catch (err) {
            setDiscrepancyError(extractManagerError(err, 'Failed to submit discrepancy receipt.').message);
        } finally {
            setBusyKey('');
        }
    };

    const refundColumns = [
        { key: 'id', label: 'Refund #', render: (r) => <strong>#{r.id}</strong> },
        {
            key: 'invoice_number',
            label: 'Invoice / Order',
            render: (r) => r.invoice_number || (r.invoice_id ? `Invoice #${r.invoice_id}` : `Order #${r.order_id || '—'}`),
        },
        { key: 'customer_name', label: 'Customer', render: (r) => r.customer_name || 'Walk-in Customer' },
        { key: 'refund_amount', label: 'Amount', align: 'right', render: (r) => <strong>{formatExactCurrency(r.refund_amount ?? r.amount ?? 0)}</strong> },
        { key: 'reason', label: 'Reason', render: (r) => r.reason || '—' },
        {
            key: 'actions',
            label: 'Decision',
            align: 'right',
            render: (r) => (
                <PermissionGate permission="billing:refund">
                    <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                            type="button"
                            disabled={!!busyKey}
                            onClick={() => runAction(`app-ref:${r.id}`, () => approveRefund(r.id), `Refund #${r.id} approved.`)}
                            style={{ padding: '5px 10px', borderRadius: 7, border: 'none', background: '#059669', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                            <BsCheckCircleFill size={12} /> Approve
                        </button>
                        <button
                            type="button"
                            disabled={!!busyKey}
                            onClick={() => {
                                setRejectDialog({ type: 'refund', item: r });
                                setRejectReason('');
                                setRejectError('');
                            }}
                            style={{ padding: '5px 10px', borderRadius: 7, border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                            <BsXCircleFill size={12} /> Reject
                        </button>
                    </div>
                </PermissionGate>
            ),
        },
    ];

    const returnColumns = [
        { key: 'return_number', label: 'RMA #', render: (r) => <strong>{r.return_number || `#${r.id}`}</strong> },
        { key: 'customer_name', label: 'Customer', render: (r) => r.customer_name || 'Walk-in Customer' },
        { key: 'refund_amount', label: 'Return Value', align: 'right', render: (r) => <strong>{formatExactCurrency(r.refund_amount ?? r.total_amount ?? 0)}</strong> },
        { key: 'reason', label: 'Reason', render: (r) => r.reason || '—' },
        {
            key: 'actions',
            label: 'Decision',
            align: 'right',
            render: (r) => (
                <PermissionGate permission="billing:refund">
                    <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                            type="button"
                            disabled={!!busyKey}
                            onClick={() => runAction(`app-ret:${r.id}`, () => approveOrderReturn(r.id), `Return #${r.id} approved.`)}
                            style={{ padding: '5px 10px', borderRadius: 7, border: 'none', background: '#059669', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                        >
                            Approve
                        </button>
                        <button
                            type="button"
                            disabled={!!busyKey}
                            onClick={() => runAction(`comp-ret:${r.id}`, () => completeOrderReturn(r.id), `Return #${r.id} completed.`)}
                            style={{ padding: '5px 10px', borderRadius: 7, border: '1px solid #cbd5e1', background: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                        >
                            Complete
                        </button>
                        <button
                            type="button"
                            disabled={!!busyKey}
                            onClick={() => {
                                setRejectDialog({ type: 'return', item: r });
                                setRejectReason('');
                                setRejectError('');
                            }}
                            style={{ padding: '5px 10px', borderRadius: 7, border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                        >
                            Reject
                        </button>
                    </div>
                </PermissionGate>
            ),
        },
    ];

    const transferColumns = [
        { key: 'id', label: 'Transfer #', render: (r) => <strong>#{r.id}</strong> },
        {
            key: 'route',
            label: 'Source → Destination',
            render: (r) => (
                <span>
                    Store #{r.source_store_id} → <strong>Store #{r.destination_store_id}</strong>
                </span>
            ),
        },
        {
            key: 'status',
            label: 'Status',
            render: (r) => (
                <span style={{ padding: '3px 8px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, background: '#eef2ff', color: '#4338ca' }}>
                    {String(r.status || 'Pending').toUpperCase()}
                </span>
            ),
        },
        {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (r) => {
                const st = String(r.status || '').toLowerCase();
                return (
                    <PermissionGate permission="inventory:update">
                        <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                            {['pending', 'requested'].includes(st) && (
                                <>
                                    <button
                                        type="button"
                                        disabled={!!busyKey}
                                        onClick={() => runAction(`app-trf:${r.id}`, () => approveStoreTransfer(r.id), `Transfer #${r.id} approved.`)}
                                        style={{ padding: '5px 10px', borderRadius: 7, border: 'none', background: '#059669', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                                    >
                                        Approve
                                    </button>
                                    <button
                                        type="button"
                                        disabled={!!busyKey}
                                        onClick={() => {
                                            setRejectDialog({ type: 'transfer', item: r });
                                            setRejectReason('');
                                            setRejectError('');
                                        }}
                                        style={{ padding: '5px 10px', borderRadius: 7, border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                                    >
                                        Reject
                                    </button>
                                </>
                            )}
                            {st === 'approved' && Number(r.source_store_id) === Number(storeId) && (
                                <button
                                    type="button"
                                    disabled={!!busyKey}
                                    onClick={() => runAction(`disp-trf:${r.id}`, () => dispatchStoreTransfer(r.id), `Transfer #${r.id} dispatched.`)}
                                    style={{ padding: '5px 10px', borderRadius: 7, border: 'none', background: '#2563eb', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                >
                                    <BsTruck size={12} /> Dispatch
                                </button>
                            )}
                            {['dispatched', 'in_transit'].includes(st) && Number(r.destination_store_id) === Number(storeId) && (
                                <>
                                    <button
                                        type="button"
                                        disabled={!!busyKey}
                                        onClick={() => runAction(`rec-trf:${r.id}`, () => receiveStoreTransfer(r.id), `Transfer #${r.id} received.`)}
                                        style={{ padding: '5px 10px', borderRadius: 7, border: 'none', background: '#059669', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                                    >
                                        Confirm Receive
                                    </button>
                                    <button
                                        type="button"
                                        disabled={!!busyKey}
                                        onClick={() => openDiscrepancyModal(r)}
                                        style={{ padding: '5px 10px', borderRadius: 7, border: '1px solid #f59e0b', background: '#fffbeb', color: '#b45309', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                                    >
                                        Receive w/ Discrepancy
                                    </button>
                                </>
                            )}
                        </div>
                    </PermissionGate>
                );
            },
        },
    ];

    return (
        <div>
            <PageHeader
                title="Approvals Queue"
                subtitle="Authorize branch refunds, customer returns, and inter-store inventory transfers"
                actions={
                    <Button variant="secondary" onClick={loadAllQueues} loading={loading} icon={<BsArrowRepeat size={14} />}>
                        Refresh Queues
                    </Button>
                }
            />

            <TabGroup
                activeTab={activeTab}
                onChange={setActiveTab}
                tabs={[
                    { id: 'refunds', label: 'Pending Refunds', icon: <BsReceiptCutoff size={14} />, badge: refunds.length },
                    { id: 'returns', label: 'Order Returns', icon: <BsExclamationTriangle size={14} />, badge: returns.length },
                    { id: 'transfers', label: 'Store Transfers', icon: <BsArrowLeftRight size={14} />, badge: transfers.length },
                ]}
            />

            {activeTab === 'refunds' && (
                <ManagerDataTable
                    columns={refundColumns}
                    rows={refunds}
                    loading={loading}
                    error={error}
                    onRetry={loadAllQueues}
                    total={refunds.length}
                    emptyText="No pending refund approvals for this branch."
                />
            )}
            {activeTab === 'returns' && (
                <ManagerDataTable
                    columns={returnColumns}
                    rows={returns}
                    loading={loading}
                    error={error}
                    onRetry={loadAllQueues}
                    total={returns.length}
                    emptyText="No requested customer order returns pending."
                />
            )}
            {activeTab === 'transfers' && (
                <ManagerDataTable
                    columns={transferColumns}
                    rows={transfers}
                    loading={loading}
                    error={error}
                    onRetry={loadAllQueues}
                    total={transfers.length}
                    emptyText="No pending or in-transit store transfers for this branch."
                />
            )}

            {/* Reject Reason Modal */}
            <Modal
                open={Boolean(rejectDialog)}
                onClose={() => !busyKey && setRejectDialog(null)}
                title={rejectDialog ? `Reject Request #${rejectDialog.item.id}` : ''}
                size="sm"
                disableBackdropClose={Boolean(busyKey)}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setRejectDialog(null)} disabled={Boolean(busyKey)}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-reject-form" variant="danger" loading={Boolean(busyKey)}>
                            {busyKey ? 'Submitting…' : 'Confirm Reject'}
                        </Button>
                    </>
                }
            >
                <form id="mgr-reject-form" onSubmit={handleRejectSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <FormField label="Mandatory Rejection Reason" required>
                        <TextareaInput
                            rows={3}
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Explain why this request is rejected…"
                        />
                    </FormField>
                    <InlineAlert variant="error" message={rejectError} />
                </form>
            </Modal>

            {/* Transfer Discrepancy Modal */}
            <Modal
                open={Boolean(discrepancyTransfer)}
                onClose={() => !busyKey && setDiscrepancyTransfer(null)}
                title={discrepancyTransfer ? `Receive Transfer #${discrepancyTransfer.id} With Discrepancy` : ''}
                size="lg"
                disableBackdropClose={Boolean(busyKey)}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setDiscrepancyTransfer(null)} disabled={Boolean(busyKey)}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-discrepancy-form" variant="primary" loading={Boolean(busyKey)}>
                            {busyKey ? 'Saving…' : 'Submit Receipt'}
                        </Button>
                    </>
                }
            >
                <form id="mgr-discrepancy-form" onSubmit={handleDiscrepancySubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {discrepancyItems.map((it, idx) => (
                            <div key={it.product_id} style={{ padding: 12, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>
                                    {it.product_name} (Dispatched: {it.dispatched_quantity})
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
                                    <FormField label="Received">
                                        <TextInput
                                            type="number"
                                            min="0"
                                            value={it.received_quantity}
                                            onChange={(e) => {
                                                const val = Number(e.target.value || 0);
                                                setDiscrepancyItems((prev) => prev.map((row, i) => (i === idx ? { ...row, received_quantity: val } : row)));
                                            }}
                                        />
                                    </FormField>
                                    <FormField label="Damaged">
                                        <TextInput
                                            type="number"
                                            min="0"
                                            value={it.damaged_quantity}
                                            onChange={(e) => {
                                                const val = Number(e.target.value || 0);
                                                setDiscrepancyItems((prev) => prev.map((row, i) => (i === idx ? { ...row, damaged_quantity: val } : row)));
                                            }}
                                        />
                                    </FormField>
                                    <FormField label="Missing">
                                        <TextInput
                                            type="number"
                                            min="0"
                                            value={it.missing_quantity}
                                            onChange={(e) => {
                                                const val = Number(e.target.value || 0);
                                                setDiscrepancyItems((prev) => prev.map((row, i) => (i === idx ? { ...row, missing_quantity: val } : row)));
                                            }}
                                        />
                                    </FormField>
                                </div>
                            </div>
                        ))}
                    </div>
                    <FormField label="Receiving Discrepancy Notes">
                        <TextareaInput
                            rows={2}
                            value={discrepancyNotes}
                            onChange={(e) => setDiscrepancyNotes(e.target.value)}
                            placeholder="Receiving discrepancy notes…"
                        />
                    </FormField>
                    <InlineAlert variant="error" message={discrepancyError} />
                </form>
            </Modal>
        </div>
    );
};

export default ManagerApprovalsPage;
