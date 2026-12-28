import React, { useCallback, useEffect, useState } from 'react';
import { BsArrowRepeat, BsBagCheck } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { getOrders } from '../../../services/orderService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import { Button, PageContainer, PageHeader, SearchInput } from '../../../components/ui';

const ManagerOrdersPage = () => {
    const { storeId } = useAuth();

    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const loadOrders = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const res = await getOrders({ store_id: storeId, search, page, page_size: pageSize });
            const norm = normalizeListResponse(res, pageSize);
            setRows(norm.items);
            setTotal(norm.total);
            setTotalPages(norm.totalPages);
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load branch orders.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, search, page, pageSize]);

    useEffect(() => {
        loadOrders();
    }, [loadOrders]);

    const columns = [
        { key: 'order_number', label: 'Order Number', render: (r) => <strong>{r.order_number || r.id}</strong> },
        { key: 'customer_name', label: 'Customer', render: (r) => r.customer_name || 'Customer' },
        { key: 'channel', label: 'Source', render: (r) => r.order_source || r.channel || 'POS / Online' },
        { key: 'total_amount', label: 'Amount', align: 'right', render: (r) => <strong>{formatExactCurrency(r.total_amount ?? 0)}</strong> },
        { key: 'status', label: 'Status', render: (r) => String(r.status || 'pending').toUpperCase() },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsBagCheck />}
                title="Orders"
                subtitle="Track POS and online branch orders, channel sources, and fulfillment statuses"
                actions={
                    <Button variant="secondary" onClick={loadOrders} loading={loading} icon={<BsArrowRepeat size={14} />}>
                        Refresh
                    </Button>
                }
            />

            <ManagerDataTable
                columns={columns}
                rows={rows}
                loading={loading}
                error={error}
                onRetry={loadOrders}
                page={page}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
                onPageChange={setPage}
                onPageSizeChange={(s) => {
                    setPageSize(s);
                    setPage(1);
                }}
                emptyText="No orders found for this branch."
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
                        placeholder="Search order #, customer…"
                    />
                }
            />
        </PageContainer>
    );
};

export default ManagerOrdersPage;
