import React, { useCallback, useEffect, useState } from 'react';
import { BsArrowRepeat, BsExclamationTriangle } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { getInventoryByProductId, lowStock } from '../../../services/inventoryService';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError } from '../../../components/manager/managerErrorUtils';
import { ActionButton, ActionButtonGroup, Button, PageContainer, PageHeader } from '../../../components/ui';
import StockAdjustmentModal from './StockAdjustmentModal';
import StockDetailsModal from './StockDetailsModal';

const ManagerLowStockPage = () => {
    const { storeId } = useAuth();

    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [adjustModal, setAdjustModal] = useState(null);
    const [viewStockModal, setViewStockModal] = useState({ open: false, loading: false, data: null });

    const loadLowStock = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const res = await lowStock(storeId);
            const list = Array.isArray(res) ? res : (res?.items || res?.data || []);
            setRows(list);
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load low stock alerts.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId]);

    useEffect(() => {
        loadLowStock();
    }, [loadLowStock]);

    const handleViewLowStock = async (r) => {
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
    };

    const columns = [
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
                    <ActionButton size="xs" intent="neutral" onClick={() => handleViewLowStock(r)}>
                        View
                    </ActionButton>
                    <PermissionGate anyOf={['inventory:update', 'inventory:create']}>
                        <ActionButton size="xs" intent="approve" onClick={() => setAdjustModal({ mode: 'in', item: r })}>
                            +In
                        </ActionButton>
                    </PermissionGate>
                </ActionButtonGroup>
            ),
        },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsExclamationTriangle />}
                title="Low Stock Alerts"
                subtitle="SKUs at or below reorder threshold requiring branch stock replenishment"
                actions={
                    <Button variant="secondary" onClick={loadLowStock} loading={loading} icon={<BsArrowRepeat size={14} />}>
                        Refresh
                    </Button>
                }
            />

            <ManagerDataTable
                columns={columns}
                rows={rows}
                loading={loading}
                error={error}
                onRetry={loadLowStock}
                total={rows.length}
                emptyText="All branch items are adequately stocked."
            />

            <StockAdjustmentModal
                modalState={adjustModal}
                storeId={storeId}
                onClose={() => setAdjustModal(null)}
                onSaved={loadLowStock}
            />

            <StockDetailsModal
                state={viewStockModal}
                onClose={() => setViewStockModal({ open: false, loading: false, data: null })}
            />
        </PageContainer>
    );
};

export default ManagerLowStockPage;
