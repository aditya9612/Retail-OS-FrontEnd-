import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { BsArrowRepeat, BsSlashCircle } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { getSales, voidSale } from '../../../services/managerService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import SupervisorPinModal from '../../../components/manager/SupervisorPinModal';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import { ActionButton, Button, FormField, Modal, PageContainer, PageHeader, SearchInput, TextInput } from '../../../components/ui';

const ManagerPosSalesPage = () => {
    const { storeId } = useAuth();

    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [voidTarget, setVoidTarget] = useState(null);
    const [voidReason, setVoidReason] = useState('');
    const [pinModalOpen, setPinModalOpen] = useState(false);

    const loadSales = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const res = await getSales({ store_id: storeId, search, page, page_size: pageSize });
            const norm = normalizeListResponse(res, pageSize);
            setRows(norm.items);
            setTotal(norm.total);
            setTotalPages(norm.totalPages);
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load branch POS sales.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, search, page, pageSize]);

    useEffect(() => {
        loadSales();
    }, [loadSales]);

    const handlePinVerifiedForVoid = async ({ override_token }) => {
        if (!voidTarget) return;
        try {
            await voidSale(voidTarget.id, {
                reason: voidReason.trim() || 'Voided by Store Manager',
                supervisor_override_token: override_token,
            });
            toast.success('Sale voided.');
            setPinModalOpen(false);
            setVoidTarget(null);
            setVoidReason('');
            loadSales();
        } catch (err) {
            toast.error(extractManagerError(err, 'Failed to void sale.').message);
        }
    };

    const columns = [
        { key: 'id', label: 'Sale Reference', render: (r) => <strong>{r.invoice_number || r.sale_number || r.id}</strong> },
        { key: 'payment_method', label: 'Method', render: (r) => String(r.payment_method || 'cash').toUpperCase() },
        { key: 'total_amount', label: 'Total', align: 'right', render: (r) => <strong>{formatExactCurrency(r.total_amount ?? r.final_amount ?? 0)}</strong> },
        { key: 'status', label: 'Status', render: (r) => String(r.payment_status || r.status || 'completed').toUpperCase() },
        {
            key: 'actions',
            label: 'Void',
            align: 'right',
            render: (r) => (
                <PermissionGate anyOf={['sales:void', 'billing:refund', 'sales:delete']}>
                    <ActionButton
                        intent="delete"
                        onClick={() => {
                            setVoidTarget(r);
                            setVoidReason('');
                        }}
                        icon={<BsSlashCircle size={12} />}
                    >
                        Void Sale
                    </ActionButton>
                </PermissionGate>
            ),
        },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsSlashCircle />}
                title="POS Sales & Void"
                subtitle="Audit branch POS checkout transactions and authorize supervisor PIN-protected voids"
                actions={
                    <Button variant="secondary" onClick={loadSales} loading={loading} icon={<BsArrowRepeat size={14} />}>
                        Refresh
                    </Button>
                }
            />

            <ManagerDataTable
                columns={columns}
                rows={rows}
                loading={loading}
                error={error}
                onRetry={loadSales}
                page={page}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
                onPageChange={setPage}
                onPageSizeChange={(s) => {
                    setPageSize(s);
                    setPage(1);
                }}
                emptyText="No POS sales found for this branch."
                toolbar={
                    <SearchInput
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setPage(1);
                        }}
                        onClear={() => {
                            setSearch('');
                            setPage(1);
                        }}
                        placeholder="Search sale #, invoice #, customer…"
                    />
                }
            />

            <Modal
                open={Boolean(voidTarget && !pinModalOpen)}
                onClose={() => setVoidTarget(null)}
                title={voidTarget ? `Void Sale ${voidTarget.invoice_number || voidTarget.sale_number || ''}`.trim() : ''}
                size="sm"
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setVoidTarget(null)}>
                            Cancel
                        </Button>
                        <Button variant="danger" disabled={voidReason.trim().length < 3} onClick={() => setPinModalOpen(true)}>
                            Continue to PIN Verify
                        </Button>
                    </>
                }
            >
                <FormField label="Void Reason" required>
                    <TextInput
                        type="text"
                        value={voidReason}
                        onChange={(e) => setVoidReason(e.target.value)}
                        placeholder="e.g., Duplicate entry or customer cancelled"
                    />
                </FormField>
            </Modal>

            <SupervisorPinModal
                open={pinModalOpen}
                onClose={() => setPinModalOpen(false)}
                action="sale_void"
                resourceId={voidTarget?.id}
                title={`Authorize Void Sale ${voidTarget?.invoice_number || voidTarget?.sale_number || ''}`.trim()}
                onVerified={handlePinVerifiedForVoid}
            />
        </PageContainer>
    );
};

export default ManagerPosSalesPage;
