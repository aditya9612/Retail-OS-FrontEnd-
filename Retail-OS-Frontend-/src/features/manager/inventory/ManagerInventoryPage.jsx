import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import {
    BsArrowLeftRight,
    BsArrowRepeat,
    BsBoxes,
    BsCheckCircle,
    BsClipboardCheck,
    BsClockHistory,
    BsExclamationTriangle,
    BsPlus,
    BsSliders,
    BsX,
} from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import {
    adjustInventory,
    bulkAdjustInventory,
    getInventoryByProductId,
    getInventoryExpiry,
    getNearExpiryInventory,
    inventoryDashboard,
    listInventory,
    listMovements,
    lowStock,
    stockIn,
    stockOut,
} from '../../../services/inventoryService';
import {
    getGRNById,
    getGRNs,
    qualityCheckGRN,
    receiveGRN,
    rejectGRN,
} from '../../../services/grnService';
import {
    createStoreTransfer,
    extractTransfers,
    getAvailableStoresForTransfers,
    getStoreTransfers,
} from '../../../services/storeTransferService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import useManagerTabParam from '../../../components/manager/useManagerTabParam';
import {
    ActionButton,
    ActionButtonGroup,
    Button,
    FormField,
    InlineAlert,
    Modal,
    PageContainer,
    PageHeader,
    SearchInput,
    SelectInput,
    StatusBadge,
    TabGroup,
    TextInput,
} from '../../../components/ui';

const ManagerInventoryPage = () => {
    const { storeId, hasAnyPermission } = useAuth();

    const visibleInventoryTabs = useMemo(() => {
        const all = [
            { id: 'stock', label: 'Branch Stock', icon: <BsBoxes size={14} />, perms: ['inventory:read'] },
            { id: 'low', label: 'Low Stock', icon: <BsExclamationTriangle size={14} />, perms: ['inventory:read'] },
            { id: 'expiry', label: 'Expiring Batches', icon: <BsClockHistory size={14} />, perms: ['inventory:read', 'batches:read'] },
            { id: 'movements', label: 'Stock Movements', icon: <BsArrowRepeat size={14} />, perms: ['inventory:read'] },
            { id: 'grn', label: 'GRN Receiving', icon: <BsClipboardCheck size={14} />, perms: ['grn:read', 'inventory:read'] },
            { id: 'transfers', label: 'Transfers', icon: <BsArrowLeftRight size={14} />, perms: ['inventory:read'] },
        ];
        const filtered = all.filter((t) => hasAnyPermission(t.perms));
        return filtered.length > 0 ? filtered : all;
    }, [hasAnyPermission]);

    const allowedTabIds = useMemo(() => visibleInventoryTabs.map((t) => t.id), [visibleInventoryTabs]);
    const [activeTab, setActiveTab] = useManagerTabParam(allowedTabIds, 'stock'); // 'stock' | 'low' | 'expiry' | 'movements' | 'grn' | 'transfers'
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [dashboardStats, setDashboardStats] = useState(null);
    const [viewStockModal, setViewStockModal] = useState({ open: false, loading: false, data: null });
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    // Modals
    const [adjustModal, setAdjustModal] = useState(null); // { mode: 'adjust'|'in'|'out', item }
    const [adjustType, setAdjustType] = useState('increase');
    const [adjustQty, setAdjustQty] = useState('1');
    const [adjustReason, setAdjustReason] = useState('');
    const [adjustBatch, setAdjustBatch] = useState('');
    const [adjustExpiryDate, setAdjustExpiryDate] = useState('');
    const [adjustModalErr, setAdjustModalErr] = useState('');

    // Bulk audit modal
    const [bulkOpen, setBulkOpen] = useState(false);
    const [bulkRows, setBulkRows] = useState([]);
    const [bulkRef, setBulkRef] = useState('');
    const [bulkErr, setBulkErr] = useState('');

    // GRN QC modal
    const [grnModal, setGrnModal] = useState(null);
    const [grnQcItems, setGrnQcItems] = useState([]);
    const [grnErr, setGrnErr] = useState('');

    // Transfer Creator modal
    const [transferOpen, setTransferOpen] = useState(false);
    const [otherStores, setOtherStores] = useState([]);
    const [transferDir, setTransferDir] = useState('outgoing'); // 'outgoing' (this store -> target) | 'incoming'
    const [partnerStoreId, setPartnerStoreId] = useState('');
    const [transferProductId, setTransferProductId] = useState('');
    const [transferQty, setTransferQty] = useState('1');
    const [transferErr, setTransferErr] = useState('');

    const loadTabData = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            if (activeTab === 'stock') {
                const [res, dashRes] = await Promise.all([
                    listInventory({ store_id: storeId, search, page, page_size: pageSize }),
                    inventoryDashboard(storeId).catch(() => null),
                ]);
                const norm = normalizeListResponse(res, pageSize);
                setRows(norm.items);
                setTotal(norm.total);
                setTotalPages(norm.totalPages);
                if (dashRes && typeof dashRes === 'object') {
                    setDashboardStats(dashRes?.data ?? dashRes);
                }
            } else if (activeTab === 'low') {
                const res = await lowStock(storeId);
                const list = Array.isArray(res) ? res : (res?.items || res?.data || []);
                setRows(list);
                setTotal(list.length);
                setTotalPages(1);
            } else if (activeTab === 'expiry') {
                const [nearRes, expRes] = await Promise.all([
                    getNearExpiryInventory(30, storeId).catch(() => null),
                    getInventoryExpiry(storeId).catch(() => null),
                ]);
                const nearList = Array.isArray(nearRes) ? nearRes : (nearRes?.items || nearRes?.data || []);
                const expList = Array.isArray(expRes) ? expRes : (expRes?.items || expRes?.data || []);
                const list = nearList.length > 0 ? nearList : expList;
                setRows(list);
                setTotal(list.length);
                setTotalPages(1);
            } else if (activeTab === 'movements') {
                const res = await listMovements({ store_id: storeId, page, page_size: pageSize });
                const norm = normalizeListResponse(res, pageSize);
                setRows(norm.items);
                setTotal(norm.total);
                setTotalPages(norm.totalPages);
            } else if (activeTab === 'grn') {
                const res = await getGRNs({ store_id: storeId, search, page, page_size: pageSize });
                const norm = normalizeListResponse(res, pageSize);
                setRows(norm.items);
                setTotal(norm.total);
                setTotalPages(norm.totalPages);
            } else if (activeTab === 'transfers') {
                const res = await getStoreTransfers({ store_id: storeId });
                const list = extractTransfers(res);
                setRows(list);
                setTotal(list.length);
                setTotalPages(1);
            }
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load branch inventory data.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, activeTab, search, page, pageSize]);

    useEffect(() => {
        setPage(1);
    }, [activeTab]);

    useEffect(() => {
        loadTabData();
    }, [loadTabData]);

    const openStockModal = (mode, item) => {
        setAdjustModal({ mode, item });
        setAdjustType('increase');
        setAdjustQty('1');
        setAdjustReason('');
        setAdjustBatch('');
        setAdjustModalErr('');
    };

    const handleAdjustSubmit = async (e) => {
        e.preventDefault();
        if (!adjustModal || busy) return;
        const qty = Number(adjustQty);
        const prodId = adjustModal.item?.product_id ?? adjustModal.item?.id;
        if (!prodId || !Number.isFinite(qty) || qty <= 0) {
            setAdjustModalErr('Enter a valid positive quantity.');
            return;
        }
        setBusy(true);
        setAdjustModalErr('');
        try {
            if (adjustModal.mode === 'in') {
                await stockIn({
                    store_id: storeId,
                    product_id: prodId,
                    quantity: qty,
                    batch_number: adjustBatch,
                    notes: adjustReason || 'Manager stock-in',
                    ...(adjustExpiryDate ? { expiry_date: adjustExpiryDate } : {}),
                });
                toast.success('Stock added successfully.');
            } else if (adjustModal.mode === 'out') {
                await stockOut({
                    store_id: storeId,
                    product_id: prodId,
                    quantity: qty,
                    notes: adjustReason || 'Manager stock-out',
                });
                toast.success('Stock deducted successfully.');
            } else {
                if (adjustReason.trim().length < 3) {
                    setAdjustModalErr('Reason is required (min 3 characters).');
                    setBusy(false);
                    return;
                }
                await adjustInventory({
                    store_id: Number(storeId),
                    product_id: Number(prodId),
                    quantity: qty,
                    adjustment_type: adjustType,
                    reason: adjustReason.trim(),
                });
                toast.success('Stock adjustment applied.');
            }
            setAdjustModal(null);
            loadTabData();
        } catch (err) {
            setAdjustModalErr(extractManagerError(err, 'Inventory update failed.').message);
        } finally {
            setBusy(false);
        }
    };

    const openBulkAudit = () => {
        const seed = (rows || []).slice(0, 15).map((r) => ({
            product_id: Number(r.product_id ?? r.id),
            name: r.product_name || r.name || r.sku || 'Product',
            current_qty: Number(r.quantity ?? r.current_stock ?? 0),
            counted_quantity: Number(r.quantity ?? r.current_stock ?? 0),
            reason: 'Cycle count',
        }));
        setBulkRows(seed);
        setBulkRef(`AUDIT-${new Date().toISOString().slice(0, 10)}`);
        setBulkErr('');
        setBulkOpen(true);
    };

    const handleBulkSubmit = async (e) => {
        e.preventDefault();
        if (busy || bulkRows.length === 0) return;
        setBusy(true);
        setBulkErr('');
        try {
            await bulkAdjustInventory({
                store_id: Number(storeId),
                audit_reference: bulkRef.trim() || undefined,
                items: bulkRows.map((r) => ({
                    product_id: Number(r.product_id),
                    counted_quantity: Number(r.counted_quantity || 0),
                    reason: r.reason?.trim() || 'Branch cycle count',
                })),
            });
            toast.success('Bulk cycle count audit submitted.');
            setBulkOpen(false);
            loadTabData();
        } catch (err) {
            setBulkErr(extractManagerError(err, 'Bulk adjustment failed.').message);
        } finally {
            setBusy(false);
        }
    };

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
            loadTabData();
        } catch (err) {
            setGrnErr(extractManagerError(err, 'GRN operation failed.').message);
        } finally {
            setBusy(false);
        }
    };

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
            setActiveTab('transfers');
            loadTabData();
        } catch (err) {
            setTransferErr(extractManagerError(err, 'Could not create transfer.').message);
        } finally {
            setBusy(false);
        }
    };

    const columnsByTab = {
        stock: [
            { key: 'name', label: 'Product', render: (r) => <div><strong>{r.product_name || r.name}</strong><div style={{ fontSize: 11.5, color: '#64748b' }}>SKU: {r.sku || r.product_id}</div></div> },
            { key: 'category', label: 'Category', render: (r) => r.category_name || r.category || '—' },
            { key: 'qty', label: 'On Hand', align: 'right', render: (r) => <strong>{r.quantity ?? r.current_stock ?? 0}</strong> },
            { key: 'price', label: 'Selling Price', align: 'right', render: (r) => formatExactCurrency(r.selling_price ?? r.price ?? 0) },
            {
                key: 'actions',
                label: 'Stock Actions',
                align: 'right',
                render: (r) => (
                    <PermissionGate anyOf={['inventory:update', 'inventory:create']}>
                        <ActionButtonGroup align="end">
                            <ActionButton
                                size="xs"
                                intent="neutral"
                                onClick={async () => {
                                    const invId = r.id ?? r.inventory_id ?? r.product_id;
                                    setViewStockModal({ open: true, loading: true, data: null });
                                    try {
                                        const res = await getInventoryByProductId(invId);
                                        setViewStockModal({ open: true, loading: false, data: res?.data ?? res ?? r });
                                    } catch {
                                        setViewStockModal({ open: true, loading: false, data: r });
                                    }
                                }}
                            >
                                View
                            </ActionButton>
                            <ActionButton size="xs" intent="approve" onClick={() => openStockModal('in', r)}>+In</ActionButton>
                            <ActionButton size="xs" intent="delete" onClick={() => openStockModal('out', r)}>-Out</ActionButton>
                            <ActionButton size="xs" intent="neutral" onClick={() => openStockModal('adjust', r)}>Adjust</ActionButton>
                        </ActionButtonGroup>
                    </PermissionGate>
                ),
            },
        ],
        low: [
            { key: 'name', label: 'Product', render: (r) => <strong>{r.product_name || r.name}</strong> },
            { key: 'sku', label: 'SKU', render: (r) => r.sku || '—' },
            { key: 'qty', label: 'Remaining', align: 'right', render: (r) => <span style={{ color: '#dc2626', fontWeight: 700 }}>{r.quantity ?? r.current_stock ?? 0}</span> },
            { key: 'threshold', label: 'Reorder Level', align: 'right', render: (r) => r.min_stock_level ?? r.reorder_level ?? '—' },
            {
                key: 'actions',
                label: 'Actions',
                align: 'right',
                render: (r) => (
                    <ActionButtonGroup align="end">
                        <ActionButton
                            size="xs"
                            intent="neutral"
                            onClick={async () => {
                                const invId = r.inventory_id ?? r.id;
                                if (!invId) {
                                    setViewStockModal({ open: true, loading: false, data: r });
                                    return;
                                }
                                setViewStockModal({ open: true, loading: true, data: null });
                                try {
                                    const res = await getInventoryByProductId(invId);
                                    setViewStockModal({ open: true, loading: false, data: res?.data ?? res ?? r });
                                } catch {
                                    setViewStockModal({ open: true, loading: false, data: r });
                                }
                            }}
                        >
                            View
                        </ActionButton>
                        <PermissionGate anyOf={['inventory:update', 'inventory:create']}>
                            <ActionButton size="xs" intent="delete" onClick={() => openStockModal('out', r)}>-Out</ActionButton>
                            <ActionButton size="xs" intent="neutral" onClick={() => openStockModal('adjust', r)}>Adjust</ActionButton>
                        </PermissionGate>
                        <PermissionGate anyOf={['inventory:update', 'inventory:create']}>
                            <ActionButton size="xs" intent="approve" onClick={() => openStockModal('in', r)}>+In</ActionButton>
                        </PermissionGate>
                    </ActionButtonGroup>
                ),
            },
        ],
        expiry: [
            { key: 'product', label: 'Product', render: (r) => <strong>{r.product_name || r.name || 'Product'}</strong> },
            { key: 'batch', label: 'Batch Number', render: (r) => r.batch_number || '—' },
            { key: 'qty', label: 'Qty', align: 'right', render: (r) => r.quantity ?? 0 },
            { key: 'expiry', label: 'Expiry Date', render: (r) => <span style={{ color: '#d97706', fontWeight: 700 }}>{r.expiry_date || '—'}</span> },
            {
                key: 'actions',
                label: 'Actions',
                align: 'right',
                render: (r) => (
                    <ActionButtonGroup align="end">
                        <ActionButton
                            size="xs"
                            intent="neutral"
                            onClick={async () => {
                                const invId = r.inventory_id ?? r.id;
                                if (!invId) {
                                    setViewStockModal({ open: true, loading: false, data: r });
                                    return;
                                }
                                setViewStockModal({ open: true, loading: true, data: null });
                                try {
                                    const res = await getInventoryByProductId(invId);
                                    setViewStockModal({ open: true, loading: false, data: res?.data ?? res ?? r });
                                } catch {
                                    setViewStockModal({ open: true, loading: false, data: r });
                                }
                            }}
                        >
                            View
                        </ActionButton>
                        <PermissionGate anyOf={['inventory:update', 'inventory:create']}>
                            <ActionButton size="xs" intent="delete" onClick={() => openStockModal('out', r)}>-Out</ActionButton>
                            <ActionButton size="xs" intent="neutral" onClick={() => openStockModal('adjust', r)}>Adjust</ActionButton>
                        </PermissionGate>
                    </ActionButtonGroup>
                ),
            },
        ],
        movements: [
            { key: 'product', label: 'Product', render: (r) => <strong>{r.product_name || r.name || 'Product'}</strong> },
            { key: 'type', label: 'Movement', render: (r) => <span style={{ textTransform: 'uppercase', fontSize: 11.5, fontWeight: 700 }}>{r.movement_type || r.type}</span> },
            { key: 'qty', label: 'Qty', align: 'right', render: (r) => r.quantity ?? 0 },
            { key: 'reason', label: 'Reason / Notes', render: (r) => r.reason || r.notes || '—' },
            { key: 'date', label: 'Date', render: (r) => (r.created_at ? new Date(r.created_at).toLocaleString('en-IN') : '—') },
            {
                key: 'actions',
                label: 'Actions',
                align: 'right',
                render: (r) => (
                    <ActionButtonGroup align="end">
                        <ActionButton
                            size="xs"
                            intent="neutral"
                            onClick={async () => {
                                const invId = r.inventory_id ?? r.id;
                                if (!invId) {
                                    setViewStockModal({ open: true, loading: false, data: r });
                                    return;
                                }
                                setViewStockModal({ open: true, loading: true, data: null });
                                try {
                                    const res = await getInventoryByProductId(invId);
                                    setViewStockModal({ open: true, loading: false, data: res?.data ?? res ?? r });
                                } catch {
                                    setViewStockModal({ open: true, loading: false, data: r });
                                }
                            }}
                        >
                            View
                        </ActionButton>
                    </ActionButtonGroup>
                ),
            },
        ],
        grn: [
            { key: 'grn_number', label: 'GRN Number', render: (r) => <strong>{r.grn_number || r.id || '—'}</strong> },
            { key: 'supplier', label: 'Supplier', render: (r) => r.supplier_name || 'Supplier' },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge variant={String(r.status).toLowerCase() === 'received' || String(r.status).toLowerCase() === 'approved' ? 'success' : String(r.status).toLowerCase() === 'rejected' ? 'danger' : 'warning'} label={String(r.status || 'pending').toUpperCase()} /> },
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
        ],
        transfers: [
            { key: 'transfer_number', label: 'Transfer Number', render: (r) => <strong>{r.transfer_number || r.reference_number || r.id}</strong> },
            { key: 'route', label: 'Route', render: (r) => `${r.source_store_name || 'Source Branch'} → ${r.destination_store_name || 'Destination Branch'}` },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge variant={String(r.status).toLowerCase() === 'completed' || String(r.status).toLowerCase() === 'received' ? 'success' : String(r.status).toLowerCase() === 'rejected' || String(r.status).toLowerCase() === 'cancelled' ? 'danger' : 'info'} label={String(r.status || 'pending').toUpperCase()} /> },
            { key: 'date', label: 'Created', render: (r) => (r.created_at ? new Date(r.created_at).toLocaleDateString('en-IN') : '—') },
        ],
    };

    return (
        <PageContainer>
            <PageHeader
                icon={<BsBoxes />}
                title="Inventory & GRN"
                subtitle="Branch stock levels, expiry tracking, bulk cycle counts, GRN receiving, and transfers"
                actions={
                    <>
                        <PermissionGate permission="inventory:update">
                            <Button variant="secondary" onClick={openBulkAudit} icon={<BsSliders size={13} />}>
                                Bulk Cycle Audit
                            </Button>
                        </PermissionGate>
                        <PermissionGate permission="inventory:create">
                            <Button variant="primary" onClick={openTransferCreator} icon={<BsPlus size={16} />}>
                                New Transfer
                            </Button>
                        </PermissionGate>
                    </>
                }
            />

            <TabGroup
                activeTab={activeTab}
                onChange={(id) => {
                    setActiveTab(id);
                    setPage(1);
                }}
                tabs={visibleInventoryTabs}
            />

            {activeTab === 'stock' && dashboardStats && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 16 }}>
                    {[
                        { label: 'Total Products', value: Number(dashboardStats.total_products ?? 0).toLocaleString('en-IN') },
                        { label: 'Available Stock', value: Number(dashboardStats.total_available_quantity ?? dashboardStats.available_stock ?? 0).toLocaleString('en-IN') },
                        { label: 'Low Stock', value: Number(dashboardStats.low_stock_count ?? 0).toLocaleString('en-IN') },
                        { label: 'Out Of Stock', value: Number(dashboardStats.out_of_stock_count ?? 0).toLocaleString('en-IN') },
                        { label: 'Inventory Valuation', value: formatExactCurrency(dashboardStats.total_stock_value ?? 0) },
                    ].map((k) => (
                        <div key={k.label} style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 14px' }}>
                            <div style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>{k.label}</div>
                            <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a' }}>{k.value}</div>
                        </div>
                    ))}
                </div>
            )}

            <ManagerDataTable
                columns={columnsByTab[activeTab] || []}
                rows={rows}
                loading={loading}
                error={error}
                onRetry={loadTabData}
                page={page}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
                onPageChange={setPage}
                onPageSizeChange={(s) => {
                    setPageSize(s);
                    setPage(1);
                }}
                toolbar={
                    (activeTab === 'stock' || activeTab === 'grn') && (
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
                            placeholder={activeTab === 'grn' ? 'Search GRN or PO…' : 'Search branch SKU or product…'}
                        />
                    )
                }
            />

            {/* Stock In / Out / Adjustment Modal */}
            <Modal
                open={Boolean(adjustModal)}
                onClose={() => !busy && setAdjustModal(null)}
                title={
                    adjustModal
                        ? `${adjustModal.mode === 'in' ? 'Stock In' : adjustModal.mode === 'out' ? 'Stock Out' : 'Stock Adjustment'} · ${adjustModal.item?.product_name || adjustModal.item?.name || ''}`
                        : ''
                }
                size="sm"
                disableBackdropClose={busy}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setAdjustModal(null)} disabled={busy}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-inv-adjust-form" variant="primary" loading={busy}>
                            {busy ? 'Saving…' : 'Apply'}
                        </Button>
                    </>
                }
            >
                <form id="mgr-inv-adjust-form" onSubmit={handleAdjustSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {adjustModal?.mode === 'adjust' && (
                        <FormField label="Adjustment Type">
                            <SelectInput value={adjustType} onChange={(e) => setAdjustType(e.target.value)}>
                                <option value="increase">Increase (+)</option>
                                <option value="decrease">Decrease (-)</option>
                            </SelectInput>
                        </FormField>
                    )}
                    <FormField label="Quantity" required>
                        <TextInput type="number" min="1" value={adjustQty} onChange={(e) => setAdjustQty(e.target.value)} />
                    </FormField>
                    {adjustModal?.mode === 'in' && (
                        <>
                            <FormField label="Batch Number (Optional)">
                                <TextInput type="text" value={adjustBatch} onChange={(e) => setAdjustBatch(e.target.value)} />
                            </FormField>
                            <FormField label="Expiry Date (Optional)">
                                <TextInput type="date" value={adjustExpiryDate} onChange={(e) => setAdjustExpiryDate(e.target.value)} />
                            </FormField>
                        </>
                    )}
                    <FormField label="Reason / Notes" required={adjustModal?.mode === 'adjust'}>
                        <TextInput
                            type="text"
                            value={adjustReason}
                            onChange={(e) => setAdjustReason(e.target.value)}
                            placeholder="e.g., Damaged unit write-off / Cycle count"
                        />
                    </FormField>
                    <InlineAlert variant="error" message={adjustModalErr} />
                </form>
            </Modal>

            {/* Bulk Audit Sheet */}
            <Modal
                open={bulkOpen}
                onClose={() => !busy && setBulkOpen(false)}
                title="Bulk Physical Stock Audit"
                size="lg"
                disableBackdropClose={busy}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setBulkOpen(false)} disabled={busy}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-inv-bulk-form" variant="primary" loading={busy} disabled={bulkRows.length === 0}>
                            {busy ? 'Submitting…' : 'Submit Bulk Audit'}
                        </Button>
                    </>
                }
            >
                <form id="mgr-inv-bulk-form" onSubmit={handleBulkSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <FormField label="Audit Reference">
                        <TextInput type="text" value={bulkRef} onChange={(e) => setBulkRef(e.target.value)} placeholder="Audit Reference" />
                    </FormField>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {bulkRows.map((row, idx) => (
                            <div key={row.product_id} style={{ display: 'grid', gridTemplateColumns: '1.5fr 100px 1fr', gap: 8, alignItems: 'center', padding: 8, background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                <div style={{ fontSize: 12.5, fontWeight: 600 }}>
                                    {row.name} <span style={{ color: '#64748b' }}>(Sys: {row.current_qty})</span>
                                </div>
                                <TextInput
                                    type="number"
                                    min="0"
                                    value={row.counted_quantity}
                                    onChange={(e) => {
                                        const v = Number(e.target.value || 0);
                                        setBulkRows((prev) => prev.map((r, i) => (i === idx ? { ...r, counted_quantity: v } : r)));
                                    }}
                                    style={{ height: 34 }}
                                />
                                <TextInput
                                    type="text"
                                    value={row.reason}
                                    onChange={(e) => {
                                        const v = e.target.value;
                                        setBulkRows((prev) => prev.map((r, i) => (i === idx ? { ...r, reason: v } : r)));
                                    }}
                                    placeholder="Reason"
                                    style={{ height: 34 }}
                                />
                            </div>
                        ))}
                    </div>
                    <InlineAlert variant="error" message={bulkErr} />
                </form>
            </Modal>

            {/* GRN Quality Check & Receive Modal */}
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

            {/* Create Store Transfer Modal */}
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

            <Modal
                open={viewStockModal.open}
                onClose={() => setViewStockModal({ open: false, loading: false, data: null })}
                title="Stock Item Details"
                size="md"
                footer={
                    <Button variant="secondary" onClick={() => setViewStockModal({ open: false, loading: false, data: null })}>
                        Close
                    </Button>
                }
            >
                {viewStockModal.loading ? (
                    <div style={{ padding: '24px 0', textAlign: 'center', color: '#64748b' }}>Loading stock details...</div>
                ) : viewStockModal.data ? (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                        {[
                            ['ID', viewStockModal.data.id],
                            ['Tenant ID', viewStockModal.data.tenant_id],
                            ['Store ID', viewStockModal.data.store_id],
                            ['Product ID', viewStockModal.data.product_id],
                            ['Supplier ID', viewStockModal.data.supplier_id],
                            ['Quantity', viewStockModal.data.quantity],
                            ['Min Stock Level', viewStockModal.data.min_stock_level],
                            ['Max Stock Level', viewStockModal.data.max_stock_level],
                            ['Reorder Point', viewStockModal.data.reorder_point],
                            ['Low Stock Threshold', viewStockModal.data.low_stock_threshold],
                            ['Stock Status', viewStockModal.data.stock_status],
                            ['Stock Status Label', viewStockModal.data.stock_status_label],
                            ['Availability Label', viewStockModal.data.availability_label],
                            ['Is Low Stock', String(Boolean(viewStockModal.data.is_low_stock))],
                            ['Batch Number', viewStockModal.data.batch_number || '—'],
                            ['Expiry Date', viewStockModal.data.expiry_date || '—'],
                            ['Product Name', viewStockModal.data.product_name || '—'],
                            ['Product SKU', viewStockModal.data.product_sku || '—'],
                            ['Store Name', viewStockModal.data.store_name || '—'],
                            ['Supplier Name', viewStockModal.data.supplier_name || '—'],
                            ['Cost Price', viewStockModal.data.cost_price != null ? formatExactCurrency(viewStockModal.data.cost_price) : '—'],
                            ['Selling Price', viewStockModal.data.selling_price != null ? formatExactCurrency(viewStockModal.data.selling_price) : '—'],
                            ['Created At', viewStockModal.data.created_at ? new Date(viewStockModal.data.created_at).toLocaleString('en-IN') : '—'],
                        ].map(([label, val]) => (
                            <div key={label} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 10px' }}>
                                <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b' }}>{label}</div>
                                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>{val ?? '—'}</div>
                            </div>
                        ))}
                    </div>
                ) : null}
            </Modal>
        </PageContainer>
    );
};

export default ManagerInventoryPage;
