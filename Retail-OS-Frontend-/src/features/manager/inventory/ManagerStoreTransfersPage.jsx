import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { BsArrowLeftRight, BsArrowRepeat, BsPlus } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import {
    createStoreTransfer,
    extractTransfers,
    getAvailableStoresForTransfers,
    getStoreTransfers,
} from '../../../services/storeTransferService';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError } from '../../../components/manager/managerErrorUtils';
import {
    Button,
    FormField,
    InlineAlert,
    Modal,
    PageContainer,
    PageHeader,
    SelectInput,
    StatusBadge,
    TextInput,
} from '../../../components/ui';

const ManagerStoreTransfersPage = () => {
    const { storeId } = useAuth();

    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [transferOpen, setTransferOpen] = useState(false);
    const [otherStores, setOtherStores] = useState([]);
    const [transferDir, setTransferDir] = useState('outgoing');
    const [partnerStoreId, setPartnerStoreId] = useState('');
    const [transferProductId, setTransferProductId] = useState('');
    const [transferQty, setTransferQty] = useState('1');
    const [transferErr, setTransferErr] = useState('');
    const [busy, setBusy] = useState(false);

    const loadTransfers = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const res = await getStoreTransfers({ store_id: storeId });
            setRows(extractTransfers(res));
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load store transfer history.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId]);

    useEffect(() => {
        loadTransfers();
    }, [loadTransfers]);

    const openTransferCreator = async () => {
        setTransferErr('');
        setTransferOpen(true);
        try {
            const list = await getAvailableStoresForTransfers();
            const arr = Array.isArray(list) ? list : (list?.items || list?.data || []);
            setOtherStores(arr.filter((s) => Number(s.id) !== Number(storeId)));
        } catch {
            setOtherStores([]);
        }
    };

    const handleCreateTransfer = async (e) => {
        e.preventDefault();
        if (busy) return;
        if (!partnerStoreId || !transferProductId || Number(transferQty) <= 0) {
            setTransferErr('Select a partner store, product ID, and positive quantity.');
            return;
        }
        setBusy(true);
        setTransferErr('');
        try {
            await createStoreTransfer({
                source_store_id: transferDir === 'outgoing' ? Number(storeId) : Number(partnerStoreId),
                destination_store_id: transferDir === 'outgoing' ? Number(partnerStoreId) : Number(storeId),
                items: [{ product_id: Number(transferProductId), quantity: Number(transferQty) }],
            });
            toast.success('Inter-store transfer created.');
            setTransferOpen(false);
            loadTransfers();
        } catch (err) {
            setTransferErr(extractManagerError(err, 'Could not create transfer.').message);
        } finally {
            setBusy(false);
        }
    };

    const columns = [
        { key: 'transfer_number', label: 'Transfer Number', render: (r) => <strong>{r.transfer_number || r.reference_number || r.id}</strong> },
        { key: 'route', label: 'Route', render: (r) => `${r.source_store_name || 'Source Branch'} → ${r.destination_store_name || 'Destination Branch'}` },
        {
            key: 'status',
            label: 'Status',
            render: (r) => (
                <StatusBadge
                    variant={String(r.status).toLowerCase() === 'completed' || String(r.status).toLowerCase() === 'received' ? 'success' : String(r.status).toLowerCase() === 'rejected' || String(r.status).toLowerCase() === 'cancelled' ? 'danger' : 'info'}
                    label={String(r.status || 'pending').toUpperCase()}
                />
            ),
        },
        { key: 'date', label: 'Created', render: (r) => (r.created_at ? new Date(r.created_at).toLocaleDateString('en-IN') : '—') },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsArrowLeftRight />}
                title="Store Transfers"
                subtitle="Initiate and monitor inter-store inventory transfers between your branch and partner locations"
                actions={
                    <>
                        <Button variant="secondary" onClick={loadTransfers} loading={loading} icon={<BsArrowRepeat size={14} />}>
                            Refresh
                        </Button>
                        <PermissionGate permission="inventory:create">
                            <Button variant="primary" onClick={openTransferCreator} icon={<BsPlus size={16} />}>
                                New Transfer
                            </Button>
                        </PermissionGate>
                    </>
                }
            />

            <ManagerDataTable
                columns={columns}
                rows={rows}
                loading={loading}
                error={error}
                onRetry={loadTransfers}
                total={rows.length}
                emptyText="No store transfers recorded for this branch."
            />

            <Modal
                open={transferOpen}
                onClose={() => !busy && setTransferOpen(false)}
                title="Create Inter-Store Transfer"
                size="sm"
                disableBackdropClose={busy}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setTransferOpen(false)} disabled={busy}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-inv-transfer-form" variant="primary" loading={busy}>
                            {busy ? 'Creating…' : 'Create Transfer'}
                        </Button>
                    </>
                }
            >
                <form id="mgr-inv-transfer-form" onSubmit={handleCreateTransfer} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                    <FormField label="Direction">
                        <SelectInput value={transferDir} onChange={(e) => setTransferDir(e.target.value)}>
                            <option value="outgoing">Send from My Store → Partner Store</option>
                            <option value="incoming">Request from Partner Store → My Store</option>
                        </SelectInput>
                    </FormField>
                    <FormField label="Partner Store" required>
                        <SelectInput value={partnerStoreId} onChange={(e) => setPartnerStoreId(e.target.value)}>
                            <option value="">Select partner store…</option>
                            {otherStores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </SelectInput>
                    </FormField>
                    <FormField label="Product ID" required>
                        <TextInput type="number" min="1" value={transferProductId} onChange={(e) => setTransferProductId(e.target.value)} placeholder="Product ID *" />
                    </FormField>
                    <FormField label="Quantity" required>
                        <TextInput type="number" min="1" value={transferQty} onChange={(e) => setTransferQty(e.target.value)} placeholder="Quantity *" />
                    </FormField>
                    <InlineAlert variant="error" message={transferErr} />
                </form>
            </Modal>
        </PageContainer>
    );
};

export default ManagerStoreTransfersPage;
