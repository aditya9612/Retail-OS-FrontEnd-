import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { BsArrowRepeat, BsCheckCircle, BsClipboardCheck } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import {
    getGRNById,
    getGRNs,
    qualityCheckGRN,
    receiveGRN,
    rejectGRN,
} from '../../../services/grnService';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import {
    ActionButton,
    Button,
    InlineAlert,
    Modal,
    PageContainer,
    PageHeader,
    SearchInput,
    StatusBadge,
    TextInput,
} from '../../../components/ui';

const ManagerGrnReceivingPage = () => {
    const { storeId } = useAuth();

    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [grnModal, setGrnModal] = useState(null);
    const [grnQcItems, setGrnQcItems] = useState([]);
    const [grnErr, setGrnErr] = useState('');
    const [busy, setBusy] = useState(false);

    const loadGrns = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const res = await getGRNs({ store_id: storeId, search, page, page_size: pageSize });
            const norm = normalizeListResponse(res, pageSize);
            setRows(norm.items);
            setTotal(norm.total);
            setTotalPages(norm.totalPages);
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load GRN receiving queue.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, search, page, pageSize]);

    useEffect(() => {
        loadGrns();
    }, [loadGrns]);

    const openGrnQc = async (grn) => {
        setGrnErr('');
        try {
            const detail = await getGRNById(grn.id);
            const rawItems = detail?.items || grn?.items || [];
            setGrnQcItems(
                rawItems.map((it) => ({
                    grn_item_id: it.id ?? it.grn_item_id,
                    name: it.product_name || it.name || 'Item',
                    ordered_qty: Number(it.ordered_quantity ?? it.received_quantity ?? it.quantity ?? 0),
                    accepted_quantity: Number(it.accepted_quantity ?? it.received_quantity ?? it.quantity ?? 0),
                    rejected_quantity: Number(it.rejected_quantity ?? 0),
                    damage_reason: it.damage_reason || '',
                    batch_number: it.batch_number || '',
                }))
            );
            setGrnModal(detail || grn);
        } catch (err) {
            toast.error(extractManagerError(err, 'Could not load GRN details.').message);
        }
    };

    const handleGrnQcAndReceive = async (mode) => {
        if (!grnModal || busy) return;
        setBusy(true);
        setGrnErr('');
        try {
            if (mode === 'reject') {
                await rejectGRN(grnModal.id, 'Rejected during Manager QC');
                toast.success(`${grnModal.grn_number || 'GRN'} rejected.`);
            } else {
                if (grnQcItems.length > 0) {
                    await qualityCheckGRN(grnModal.id, {
                        items: grnQcItems.map((it) => ({
                            grn_item_id: Number(it.grn_item_id),
                            accepted_quantity: Number(it.accepted_quantity || 0),
                            rejected_quantity: Number(it.rejected_quantity || 0),
                            ...(it.damage_reason ? { damage_reason: it.damage_reason } : {}),
                            ...(it.batch_number ? { batch_number: it.batch_number } : {}),
                        })),
                    });
                }
                if (mode === 'receive') {
                    await receiveGRN(grnModal.id);
                    toast.success(`${grnModal.grn_number || 'GRN'} QC passed & received into store stock.`);
                } else {
                    toast.success(`${grnModal.grn_number || 'GRN'} quality check saved.`);
                }
            }
            setGrnModal(null);
            loadGrns();
        } catch (err) {
            setGrnErr(extractManagerError(err, 'GRN operation failed.').message);
        } finally {
            setBusy(false);
        }
    };

    const columns = [
        { key: 'grn_number', label: 'GRN Number', render: (r) => <strong>{r.grn_number || r.id || '—'}</strong> },
        { key: 'supplier', label: 'Supplier', render: (r) => r.supplier_name || 'Supplier' },
        {
            key: 'status',
            label: 'Status',
            render: (r) => (
                <StatusBadge
                    variant={String(r.status).toLowerCase() === 'received' || String(r.status).toLowerCase() === 'approved' ? 'success' : String(r.status).toLowerCase() === 'rejected' ? 'danger' : 'warning'}
                    label={String(r.status || 'pending').toUpperCase()}
                />
            ),
        },
        {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (r) => (
                <PermissionGate anyOf={['grn:create', 'inventory:update']}>
                    <ActionButton size="xs" intent="view" onClick={() => openGrnQc(r)}>
                        QC &amp; Receive
                    </ActionButton>
                </PermissionGate>
            ),
        },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsClipboardCheck />}
                title="GRN Receiving"
                subtitle="Perform inward Goods Receipt Note quality checks and receive supplier deliveries into branch stock"
                actions={
                    <Button variant="secondary" onClick={loadGrns} loading={loading} icon={<BsArrowRepeat size={14} />}>
                        Refresh
                    </Button>
                }
            />

            <ManagerDataTable
                columns={columns}
                rows={rows}
                loading={loading}
                error={error}
                onRetry={loadGrns}
                page={page}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
                onPageChange={setPage}
                onPageSizeChange={(s) => {
                    setPageSize(s);
                    setPage(1);
                }}
                emptyText="No GRN records found for this branch."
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
                        placeholder="Search GRN or PO…"
                    />
                }
            />

            <Modal
                open={Boolean(grnModal)}
                onClose={() => !busy && setGrnModal(null)}
                title={grnModal ? `${grnModal.grn_number || 'GRN'} · Quality Check & Receive` : ''}
                size="lg"
                disableBackdropClose={busy}
                footer={
                    <>
                        <Button variant="subtle-danger" disabled={busy} onClick={() => handleGrnQcAndReceive('reject')}>
                            Reject GRN
                        </Button>
                        <Button variant="secondary" disabled={busy} onClick={() => handleGrnQcAndReceive('qc')}>
                            Save QC Only
                        </Button>
                        <Button variant="success" loading={busy} onClick={() => handleGrnQcAndReceive('receive')} icon={<BsCheckCircle size={13} />}>
                            QC &amp; Receive Stock
                        </Button>
                    </>
                }
            >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {grnQcItems.length === 0 ? (
                        <div style={{ fontSize: 13, color: '#64748b' }}>No line items returned on this GRN. You can still Receive directly.</div>
                    ) : grnQcItems.map((it, idx) => (
                        <div key={it.grn_item_id || idx} style={{ padding: 10, borderRadius: 9, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>{it.name} (Ordered: {it.ordered_qty})</div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.4fr', gap: 8 }}>
                                <TextInput type="number" min="0" value={it.accepted_quantity} onChange={(e) => setGrnQcItems((p) => p.map((r, i) => (i === idx ? { ...r, accepted_quantity: Number(e.target.value || 0) } : r)))} placeholder="Accepted" style={{ height: 34 }} />
                                <TextInput type="number" min="0" value={it.rejected_quantity} onChange={(e) => setGrnQcItems((p) => p.map((r, i) => (i === idx ? { ...r, rejected_quantity: Number(e.target.value || 0) } : r)))} placeholder="Rejected" style={{ height: 34 }} />
                                <TextInput type="text" value={it.damage_reason} onChange={(e) => setGrnQcItems((p) => p.map((r, i) => (i === idx ? { ...r, damage_reason: e.target.value } : r)))} placeholder="Damage reason" style={{ height: 34 }} />
                            </div>
                        </div>
                    ))}
                    <InlineAlert variant="error" message={grnErr} />
                </div>
            </Modal>
        </PageContainer>
    );
};

export default ManagerGrnReceivingPage;
