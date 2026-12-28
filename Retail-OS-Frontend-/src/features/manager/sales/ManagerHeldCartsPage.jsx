import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { BsArrowRepeat, BsCartDash } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { cancelHeldCart, getHeldCarts } from '../../../services/billingService';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import { extractManagerError } from '../../../components/manager/managerErrorUtils';
import { ActionButton, Button, PageContainer, PageHeader } from '../../../components/ui';

const ManagerHeldCartsPage = () => {
    const { storeId } = useAuth();

    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const loadHeldCarts = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const res = await getHeldCarts({ store_id: storeId });
            const list = Array.isArray(res) ? res : (res?.items || res?.held_carts || res?.data || []);
            setRows(list);
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load held POS carts.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId]);

    useEffect(() => {
        loadHeldCarts();
    }, [loadHeldCarts]);

    const handleCancelHeld = async (holdId) => {
        try {
            await cancelHeldCart(holdId);
            toast.success('Held cart cancelled.');
            loadHeldCarts();
        } catch (err) {
            toast.error(extractManagerError(err, 'Failed to cancel held cart.').message);
        }
    };

    const columns = [
        { key: 'id', label: 'Hold Reference', render: (r) => <strong>{r.hold_number || r.id}</strong> },
        { key: 'customer_name', label: 'Customer', render: (r) => r.customer_name || 'Walk-in' },
        { key: 'notes', label: 'Notes', render: (r) => r.notes || '—' },
        {
            key: 'actions',
            label: 'Action',
            align: 'right',
            render: (r) => (
                <ActionButton intent="delete" size="xs" onClick={() => handleCancelHeld(r.id)}>
                    Cancel Hold
                </ActionButton>
            ),
        },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsCartDash />}
                title="Held POS Carts"
                subtitle="Monitor and clear parked cashier bills currently held across branch counters"
                actions={
                    <Button variant="secondary" onClick={loadHeldCarts} loading={loading} icon={<BsArrowRepeat size={14} />}>
                        Refresh
                    </Button>
                }
            />

            <ManagerDataTable
                columns={columns}
                rows={rows}
                loading={loading}
                error={error}
                onRetry={loadHeldCarts}
                total={rows.length}
                emptyText="No held POS carts for this branch."
            />
        </PageContainer>
    );
};

export default ManagerHeldCartsPage;
