import React, { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { toast } from 'react-toastify';
import { BsArrowLeftRight, BsArrowRepeat, BsTruck } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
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
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError } from '../../../components/manager/managerErrorUtils';
import {
    ActionButton,
    ActionButtonGroup,
    Button,
    FormField,
    InlineAlert,
    Modal,
    PageContainer,
    PageHeader,
    TextareaInput,
    TextInput,
} from '../../../components/ui';
import ManagerRejectModal from './ManagerRejectModal';

const ManagerPendingTransfersPage = () => {
    const outletCtx = useOutletContext() || {};
    const { storeId } = useAuth();

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [transfers, setTransfers] = useState([]);
    const [busyKey, setBusyKey] = useState('');

    const [rejectTarget, setRejectTarget] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    const [rejectError, setRejectError] = useState('');

    const [discrepancyTransfer, setDiscrepancyTransfer] = useState(null);
    const [discrepancyItems, setDiscrepancyItems] = useState([]);
    const [discrepancyNotes, setDiscrepancyNotes] = useState('');
    const [discrepancyError, setDiscrepancyError] = useState('');

    const loadTransfers = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const trfRes = await getStoreTransfers({ store_id: storeId });
            const allTransfers = extractTransfers(trfRes);
            const actionable = allTransfers.filter((t) =>
                ['pending', 'requested', 'approved', 'in_transit', 'dispatched'].includes(
                    String(t.status || '').toLowerCase()
                )
            );
            setTransfers(actionable);
            if (outletCtx.refreshApprovalBadge) outletCtx.refreshApprovalBadge();
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load pending store transfers.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, outletCtx.refreshApprovalBadge]);

    useEffect(() => {
        loadTransfers();
    }, [loadTransfers]);

    const runAction = async (key, fn, successMessage) => {
        if (busyKey) return;
        setBusyKey(key);
        try {
            await fn();
            toast.success(successMessage);
            await loadTransfers();
        } catch (err) {
            const parsed = extractManagerError(err, 'Action failed.');
            toast.error(parsed.isConflict ? `Already processed: ${parsed.message}` : parsed.message);
        } finally {
            setBusyKey('');
        }
    };

    const handleRejectSubmit = async (e) => {
        e.preventDefault();
        if (!rejectTarget || busyKey) return;
        const clean = rejectReason.trim();
        if (clean.length < 3) {
            setRejectError('Please provide a clear rejection reason (at least 3 characters).');
            return;
        }
        setRejectError('');
        setBusyKey(`reject:transfer:${rejectTarget.id}`);
        try {
            await rejectStoreTransfer(rejectTarget.id, clean);
            toast.success('Transfer request rejected.');
            setRejectTarget(null);
            setRejectReason('');
            await loadTransfers();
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
                    product_name: it.product_name || it.name || 'Product',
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
            toast.success('Transfer received with discrepancy log.');
            setDiscrepancyTransfer(null);
            await loadTransfers();
        } catch (err) {
            setDiscrepancyError(extractManagerError(err, 'Failed to submit discrepancy receipt.').message);
        } finally {
            setBusyKey('');
        }
    };

    const columns = [
        { key: 'transfer_number', label: 'Transfer Reference', render: (r) => <strong>{r.transfer_number || r.reference_number || r.id || '—'}</strong> },
        {
            key: 'route',
            label: 'Source → Destination',
            render: (r) => (
                <span>
                    {r.source_store_name || 'Source Branch'} → <strong>{r.destination_store_name || 'Destination Branch'}</strong>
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
                        <ActionButtonGroup align="end" wrap>
                            {['pending', 'requested'].includes(st) && (
                                <>
                                    <ActionButton
                                        intent="approve"
                                        disabled={!!busyKey}
                                        onClick={() => runAction(`app-trf:${r.id}`, () => approveStoreTransfer(r.id), 'Transfer approved.')}
                                    >
                                        Approve
                                    </ActionButton>
                                    <ActionButton
                                        intent="delete"
                                        disabled={!!busyKey}
                                        onClick={() => {
                                            setRejectTarget(r);
                                            setRejectReason('');
                                            setRejectError('');
                                        }}
                                    >
                                        Reject
                                    </ActionButton>
                                </>
                            )}
                            {st === 'approved' && Number(r.source_store_id) === Number(storeId) && (
                                <ActionButton
                                    intent="info"
                                    disabled={!!busyKey}
                                    onClick={() => runAction(`disp-trf:${r.id}`, () => dispatchStoreTransfer(r.id), 'Transfer dispatched.')}
                                    icon={<BsTruck size={12} />}
                                >
                                    Dispatch
                                </ActionButton>
                            )}
                            {['dispatched', 'in_transit'].includes(st) && Number(r.destination_store_id) === Number(storeId) && (
                                <>
                                    <ActionButton
                                        intent="approve"
                                        disabled={!!busyKey}
                                        onClick={() => runAction(`rec-trf:${r.id}`, () => receiveStoreTransfer(r.id), 'Transfer received.')}
                                    >
                                        Confirm Receive
                                    </ActionButton>
                                    <ActionButton
                                        intent="reject"
                                        disabled={!!busyKey}
                                        onClick={() => openDiscrepancyModal(r)}
                                    >
                                        Receive w/ Discrepancy
                                    </ActionButton>
                                </>
                            )}
                        </ActionButtonGroup>
                    </PermissionGate>
                );
            },
        },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsArrowLeftRight />}
                title="Pending Transfers"
                subtitle="Approve, reject, dispatch, or receive inter-store inventory transfers for this branch"
                actions={
                    <Button variant="secondary" onClick={loadTransfers} loading={loading} icon={<BsArrowRepeat size={14} />}>
                        Refresh
                    </Button>
                }
            />

            <ManagerDataTable
                columns={columns}
                rows={transfers}
                loading={loading}
                error={error}
                onRetry={loadTransfers}
                total={transfers.length}
                emptyText="No pending or in-transit store transfers for this branch."
            />

            <ManagerRejectModal
                open={Boolean(rejectTarget)}
                title="Reject Store Transfer Request"
                reason={rejectReason}
                onReasonChange={setRejectReason}
                error={rejectError}
                busy={Boolean(busyKey)}
                onClose={() => setRejectTarget(null)}
                onSubmit={handleRejectSubmit}
            />

            <Modal
                open={Boolean(discrepancyTransfer)}
                onClose={() => !busyKey && setDiscrepancyTransfer(null)}
                title={discrepancyTransfer ? 'Receive Transfer With Discrepancy' : ''}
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
        </PageContainer>
    );
};

export default ManagerPendingTransfersPage;
