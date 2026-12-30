import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import {
    BsArrowRepeat,
    BsBoxes,
    BsEye,
    BsPlusCircle,
    BsDashCircle,
    BsCheckCircle,
    BsCurrencyRupee,
    BsExclamationTriangle,
    BsSliders,
    BsXCircle,
} from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import {
    bulkAdjustInventory,
    getInventoryByProductId,
    inventoryDashboard,
    listInventory,
} from '../../../services/inventoryService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import {
    ActionButton,
    ActionButtonGroup,
    Button,
    FormField,
    InlineAlert,
    KpiCard,
    KpiGrid,
    Modal,
    PageContainer,
    PageHeader,
    SearchInput,
    TextInput,
} from '../../../components/ui';
import StockAdjustmentModal from './StockAdjustmentModal';
import StockDetailsModal from './StockDetailsModal';

const ManagerBranchStockPage = () => {
    const { storeId } = useAuth();

    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [dashboardStats, setDashboardStats] = useState(null);
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [adjustModal, setAdjustModal] = useState(null);
    const [viewStockModal, setViewStockModal] = useState({ open: false, loading: false, data: null });

    const [bulkOpen, setBulkOpen] = useState(false);
    const [bulkRows, setBulkRows] = useState([]);
    const [bulkRef, setBulkRef] = useState('');
    const [bulkErr, setBulkErr] = useState('');
    const [bulkBusy, setBulkBusy] = useState(false);

    const loadStock = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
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
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load branch stock inventory.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, search, page, pageSize]);

    useEffect(() => {
        loadStock();
    }, [loadStock]);

    const handleViewStock = async (r) => {
        const invId = r.id ?? r.inventory_id ?? r.product_id;
        setViewStockModal({ open: true, loading: true, data: null });
        try {
            const res = await getInventoryByProductId(invId);
            setViewStockModal({ open: true, loading: false, data: res?.data ?? res ?? r });
        } catch {
            setViewStockModal({ open: true, loading: false, data: r });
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
        if (bulkBusy || bulkRows.length === 0) return;
        setBulkBusy(true);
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
            loadStock();
        } catch (err) {
            setBulkErr(extractManagerError(err, 'Bulk adjustment failed.').message);
        } finally {
            setBulkBusy(false);
        }
    };

    const columns = [
        {
            key: 'name',
            label: 'Product',
            render: (r) => (
                <div>
                    <strong>{r.product_name || r.name}</strong>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>SKU: {r.sku || r.product_id}</div>
                </div>
            ),
        },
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
                        <ActionButton size="xs" intent="neutral" title="View Stock" data-tooltip="View Stock" aria-label="View Stock" onClick={() => handleViewStock(r)}>
                            <BsEye size={14} />
                        </ActionButton>
                        <ActionButton size="xs" intent="approve" title="Stock In" data-tooltip="Stock In" aria-label="Stock In" onClick={() => setAdjustModal({ mode: 'in', item: r })}>
                            <BsPlusCircle size={14} />
                        </ActionButton>
                        <ActionButton size="xs" intent="delete" title="Stock Out" data-tooltip="Stock Out" aria-label="Stock Out" onClick={() => setAdjustModal({ mode: 'out', item: r })}>
                            <BsDashCircle size={14} />
                        </ActionButton>
                        <ActionButton size="xs" intent="neutral" title="Adjust Stock" data-tooltip="Adjust Stock" aria-label="Adjust Stock" onClick={() => setAdjustModal({ mode: 'adjust', item: r })}>
                            <BsSliders size={14} />
                        </ActionButton>
                    </ActionButtonGroup>
                </PermissionGate>
            ),
        },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsBoxes />}
                title="Branch Stock"
                subtitle="Live branch SKU inventory quantities, valuations, stock-in/out adjustments, and cycle counts"
                actions={
                    <>
                        <Button variant="secondary" onClick={loadStock} loading={loading} icon={<BsArrowRepeat size={14} />}>
                            Refresh
                        </Button>
                        <PermissionGate permission="inventory:update">
                            <Button variant="primary" onClick={openBulkAudit} icon={<BsSliders size={13} />}>
                                Bulk Cycle Audit
                            </Button>
                        </PermissionGate>
                    </>
                }
            />

            {dashboardStats && (
                <KpiGrid columns={5}>
                    <KpiCard
                        variant="indigo"
                        icon={<BsBoxes />}
                        title="TOTAL PRODUCTS"
                        value={Number(dashboardStats.total_products ?? 0).toLocaleString('en-IN')}
                    />
                    <KpiCard
                        variant="success"
                        icon={<BsCheckCircle />}
                        title="AVAILABLE STOCK"
                        value={Number(dashboardStats.total_available_quantity ?? dashboardStats.available_stock ?? 0).toLocaleString('en-IN')}
                    />
                    <KpiCard
                        variant="warning"
                        icon={<BsExclamationTriangle />}
                        title="LOW STOCK"
                        value={Number(dashboardStats.low_stock_count ?? 0).toLocaleString('en-IN')}
                    />
                    <KpiCard
                        variant="cost"
                        icon={<BsXCircle />}
                        title="OUT OF STOCK"
                        value={Number(dashboardStats.out_of_stock_count ?? 0).toLocaleString('en-IN')}
                    />
                    <KpiCard
                        variant="total-sales"
                        icon={<BsCurrencyRupee />}
                        title="INVENTORY VALUATION"
                        value={formatExactCurrency(dashboardStats.total_stock_value ?? 0)}
                    />
                </KpiGrid>
            )}

            <ManagerDataTable
                columns={columns}
                rows={rows}
                loading={loading}
                error={error}
                onRetry={loadStock}
                page={page}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
                onPageChange={setPage}
                onPageSizeChange={(s) => {
                    setPageSize(s);
                    setPage(1);
                }}
                emptyText="No branch stock items match your search."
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
                        placeholder="Search branch SKU or product…"
                    />
                }
            />

            <StockAdjustmentModal
                modalState={adjustModal}
                storeId={storeId}
                onClose={() => setAdjustModal(null)}
                onSaved={loadStock}
            />

            <StockDetailsModal
                state={viewStockModal}
                onClose={() => setViewStockModal({ open: false, loading: false, data: null })}
            />

            <Modal
                open={bulkOpen}
                onClose={() => !bulkBusy && setBulkOpen(false)}
                title="Bulk Physical Stock Audit"
                size="lg"
                disableBackdropClose={bulkBusy}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setBulkOpen(false)} disabled={bulkBusy}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-inv-bulk-form" variant="primary" loading={bulkBusy} disabled={bulkRows.length === 0}>
                            {bulkBusy ? 'Submitting…' : 'Submit Bulk Audit'}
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
        </PageContainer>
    );
};

export default ManagerBranchStockPage;
