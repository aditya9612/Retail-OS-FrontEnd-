import React, { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { toast } from 'react-toastify';
import { BsArrowRepeat, BsCheckCircleFill, BsReceiptCutoff, BsXCircleFill } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { approveRefund, getPendingRefunds, rejectRefund } from '../../../services/returnRefundService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import { ActionButton, ActionButtonGroup, Button, PageContainer, PageHeader } from '../../../components/ui';
import ManagerRejectModal from './ManagerRejectModal';

const ManagerPendingRefundsPage = () => {
    const outletCtx = useOutletContext() || {};
    const { storeId } = useAuth();

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [refunds, setRefunds] = useState([]);
    const [busyKey, setBusyKey] = useState('');

    const [rejectTarget, setRejectTarget] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    const [rejectError, setRejectError] = useState('');

    const loadRefunds = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const res = await getPendingRefunds({ store_id: storeId });
            setRefunds(normalizeListResponse(res).items);
            if (outletCtx.refreshApprovalBadge) outletCtx.refreshApprovalBadge();
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load pending refund approvals.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, outletCtx.refreshApprovalBadge]);

    useEffect(() => {
        loadRefunds();
    }, [loadRefunds]);

    const runAction = async (key, fn, successMessage) => {
        if (busyKey) return;
        setBusyKey(key);
        try {
            await fn();
            toast.success(successMessage);
            await loadRefunds();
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
        setBusyKey(`reject:refund:${rejectTarget.id}`);
        try {
            await rejectRefund(rejectTarget.id, clean);
            toast.success('Refund request rejected.');
            setRejectTarget(null);
            setRejectReason('');
            await loadRefunds();
        } catch (err) {
            setRejectError(extractManagerError(err, 'Failed to submit rejection.').message);
        } finally {
            setBusyKey('');
        }
    };

    const columns = [
        { key: 'refund_number', label: 'Refund Reference', render: (r) => <strong>{r.refund_number || r.reference_number || r.id || '—'}</strong> },
        { key: 'invoice_number', label: 'Invoice / Order', render: (r) => r.invoice_number || r.order_number || '—' },
        { key: 'customer_name', label: 'Customer', render: (r) => r.customer_name || 'Walk-in Customer' },
        { key: 'refund_amount', label: 'Amount', align: 'right', render: (r) => <strong>{formatExactCurrency(r.refund_amount ?? r.amount ?? 0)}</strong> },
        { key: 'reason', label: 'Reason', render: (r) => r.reason || '—' },
        {
            key: 'actions',
            label: 'Decision',
            align: 'right',
            render: (r) => (
                <PermissionGate permission="billing:refund">
                    <ActionButtonGroup align="end">
                        <ActionButton
                            intent="approve"
                            disabled={!!busyKey}
                            onClick={() => runAction(`app-ref:${r.id}`, () => approveRefund(r.id), 'Refund approved.')}
                            icon={<BsCheckCircleFill size={12} />}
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
                            icon={<BsXCircleFill size={12} />}
                        >
                            Reject
                        </ActionButton>
                    </ActionButtonGroup>
                </PermissionGate>
            ),
        },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsReceiptCutoff />}
                title="Pending Refunds"
                subtitle="Review and authorize customer refund requests awaiting branch manager approval"
                actions={
                    <Button variant="secondary" onClick={loadRefunds} loading={loading} icon={<BsArrowRepeat size={14} />}>
                        Refresh
                    </Button>
                }
            />

            <ManagerDataTable
                columns={columns}
                rows={refunds}
                loading={loading}
                error={error}
                onRetry={loadRefunds}
                total={refunds.length}
                emptyText="No pending refund approvals for this branch."
            />

            <ManagerRejectModal
                open={Boolean(rejectTarget)}
                title="Reject Refund Request"
                reason={rejectReason}
                onReasonChange={setRejectReason}
                error={rejectError}
                busy={Boolean(busyKey)}
                onClose={() => setRejectTarget(null)}
                onSubmit={handleRejectSubmit}
            />
        </PageContainer>
    );
};

export default ManagerPendingRefundsPage;
