import React, { useCallback, useEffect, useState } from 'react';
import { BsArrowRepeat } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { listMovements } from '../../../services/inventoryService';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import { Button, PageContainer, PageHeader } from '../../../components/ui';

const ManagerStockMovementsPage = () => {
    const { storeId } = useAuth();

    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const loadMovements = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const res = await listMovements({ store_id: storeId, page, page_size: pageSize });
            const norm = normalizeListResponse(res, pageSize);
            setRows(norm.items);
            setTotal(norm.total);
            setTotalPages(norm.totalPages);
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load stock movement ledger.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, page, pageSize]);

    useEffect(() => {
        loadMovements();
    }, [loadMovements]);

    const columns = [
        { key: 'product', label: 'Product', render: (r) => <strong>{r.product_name || r.name || 'Product'}</strong> },
        { key: 'type', label: 'Movement', render: (r) => <span style={{ textTransform: 'uppercase', fontSize: 11.5, fontWeight: 700 }}>{r.movement_type || r.type}</span> },
        { key: 'qty', label: 'Qty', align: 'right', render: (r) => r.quantity ?? 0 },
        { key: 'reason', label: 'Reason / Notes', render: (r) => r.reason || r.notes || '—' },
        { key: 'date', label: 'Date', render: (r) => (r.created_at ? new Date(r.created_at).toLocaleString('en-IN') : '—') },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsArrowRepeat />}
                title="Stock Movements"
                subtitle="Audit branch stock-in, stock-out, transfer, sale, and cycle adjustment ledger entries"
                actions={
                    <Button variant="secondary" onClick={loadMovements} loading={loading} icon={<BsArrowRepeat size={14} />}>
                        Refresh
                    </Button>
                }
            />

            <ManagerDataTable
                columns={columns}
                rows={rows}
                loading={loading}
                error={error}
                onRetry={loadMovements}
                page={page}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
                onPageChange={setPage}
                onPageSizeChange={(s) => {
                    setPageSize(s);
                    setPage(1);
                }}
                emptyText="No stock movements recorded for this branch."
            />
        </PageContainer>
    );
};

export default ManagerStockMovementsPage;
