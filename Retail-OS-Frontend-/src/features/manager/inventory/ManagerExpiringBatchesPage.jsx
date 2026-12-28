import React, { useCallback, useEffect, useState } from 'react';
import { BsArrowRepeat, BsClockHistory } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { getInventoryExpiry } from '../../../services/inventoryService';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import { extractManagerError } from '../../../components/manager/managerErrorUtils';
import { Button, PageContainer, PageHeader } from '../../../components/ui';

const ManagerExpiringBatchesPage = () => {
    const { storeId } = useAuth();

    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const loadExpiring = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const res = await getInventoryExpiry(storeId);
            const list = Array.isArray(res) ? res : (res?.items || res?.data || res?.batches || []);
            setRows(list);
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load expiring batch records.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId]);

    useEffect(() => {
        loadExpiring();
    }, [loadExpiring]);

    const columns = [
        { key: 'product', label: 'Product', render: (r) => <strong>{r.product_name || r.name || 'Product'}</strong> },
        { key: 'batch', label: 'Batch Number', render: (r) => r.batch_number || '—' },
        { key: 'qty', label: 'Qty', align: 'right', render: (r) => r.quantity ?? 0 },
        { key: 'expiry', label: 'Expiry Date', render: (r) => <span style={{ color: '#d97706', fontWeight: 700 }}>{r.expiry_date || '—'}</span> },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsClockHistory />}
                title="Expiring Batches"
                subtitle="Monitor branch inventory batches nearing shelf-life expiry dates"
                actions={
                    <Button variant="secondary" onClick={loadExpiring} loading={loading} icon={<BsArrowRepeat size={14} />}>
                        Refresh
                    </Button>
                }
            />

            <ManagerDataTable
                columns={columns}
                rows={rows}
                loading={loading}
                error={error}
                onRetry={loadExpiring}
                total={rows.length}
                emptyText="No near-expiry batches reported for this branch."
            />
        </PageContainer>
    );
};

export default ManagerExpiringBatchesPage;
