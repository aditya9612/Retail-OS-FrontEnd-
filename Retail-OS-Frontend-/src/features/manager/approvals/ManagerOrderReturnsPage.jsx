import React, { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { toast } from 'react-toastify';
import { BsArrowRepeat, BsArrowReturnLeft } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import {
    approveOrderReturn,
    completeOrderReturn,
    getOrderReturns,
    rejectOrderReturn,
} from '../../../services/returnRefundService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import { ActionButton, ActionButtonGroup, Button, PageContainer, PageHeader, SelectInput } from '../../../components/ui';
import ManagerRejectModal from './ManagerRejectModal';

const ManagerOrderReturnsPage = () => {
    const outletCtx = useOutletContext() || {};
    const { storeId } = useAuth();

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [returns, setReturns] = useState([]);
    const [statusFilter, setStatusFilter] = useState('requested');
    const [busyKey, setBusyKey] = useState('');

    const [rejectTarget, setRejectTarget] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    const [rejectError, setRejectError] = useState('');

    const loadReturns = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const res = await getOrderReturns({
                store_id: storeId,
                force: true,
                ...(statusFilter && statusFilter !== 'all' ? { status: statusFilter } : {}),
            });
            setReturns(normalizeListResponse(res).items);
            if (outletCtx.refreshApprovalBadge) outletCtx.refreshApprovalBadge();
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load branch order returns.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, statusFilter, outletCtx.refreshApprovalBadge]);

    useEffect(() => {
        loadReturns();
    }, [loadReturns]);

    const runAction = async (key, fn, successMessage) => {
        if (busyKey) return;
        setBusyKey(key);
        try {
            await fn();
            toast.success(successMessage);
            await loadReturns();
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
        setBusyKey(`reject:return:${rejectTarget.id}`);
        try {
            await rejectOrderReturn(rejectTarget.id, clean);
            toast.success('Order return rejected.');
            setRejectTarget(null);
            setRejectReason('');
            await loadReturns();
        } catch (err) {
            setRejectError(extractManagerError(err, 'Failed to submit rejection.').message);
        } finally {
            setBusyKey('');
        }
    };

    const columns = [
        { key: 'return_number', label: 'RMA Number', render: (r) => <strong>{r.return_number || r.id || '—'}</strong> },
        { key: 'customer_name', label: 'Customer', render: (r) => r.customer_name || 'Walk-in Customer' },
        { key: 'refund_amount', label: 'Return Value', align: 'right', render: (r) => <strong>{formatExactCurrency(r.refund_amount ?? r.total_amount ?? 0)}</strong> },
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
                            onClick={() => runAction(`app-ret:${r.id}`, () => approveOrderReturn(r.id), 'Return approved.')}
                        >
                            Approve
                        </ActionButton>
                        <ActionButton
                            intent="neutral"
                            disabled={!!busyKey}
                            onClick={() => runAction(`comp-ret:${r.id}`, () => completeOrderReturn(r.id), 'Return completed.')}
                        >
                            Complete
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
                    </ActionButtonGroup>
                </PermissionGate>
            ),
        },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsArrowReturnLeft />}
                title="Order Returns"
                subtitle="Approve, complete restocking, or reject customer order return requests for this branch"
                actions={
                    <>
                        <SelectInput
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            aria-label="Filter returns by status"
                            style={{ width: 'auto', minWidth: 155, height: 36 }}
                        >
                            <option value="requested">Requested</option>
                            <option value="approved">Approved</option>
                            <option value="completed">Completed</option>
                            <option value="rejected">Rejected</option>
                            <option value="all">All Statuses</option>
                        </SelectInput>
                        <Button variant="secondary" onClick={loadReturns} loading={loading} icon={<BsArrowRepeat size={14} />}>
                            Refresh
                        </Button>
                    </>
                }
            />

            <ManagerDataTable
                columns={columns}
                rows={returns}
                loading={loading}
                error={error}
                onRetry={loadReturns}
                total={returns.length}
                emptyText="No customer order returns match the selected status."
            />

            <ManagerRejectModal
                open={Boolean(rejectTarget)}
                title="Reject Order Return Request"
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

export default ManagerOrderReturnsPage;
