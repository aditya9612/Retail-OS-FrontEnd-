import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BsArrowRepeat, BsPersonBadge } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { getCashierPerformanceReport } from '../../../services/managerService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import { extractManagerError } from '../../../components/manager/managerErrorUtils';
import {
    Button,
    DateInput,
    FilterBar,
    InlineAlert,
    PageContainer,
    PageHeader,
    SearchInput,
} from '../../../components/ui';

const ManagerCashierPerformancePage = () => {
    const { storeId } = useAuth();
    const todayIso = new Date().toISOString().slice(0, 10);
    const defaultStartIso = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);

    const [startDate, setStartDate] = useState(defaultStartIso);
    const [endDate, setEndDate] = useState(todayIso);
    const [searchQuery, setSearchQuery] = useState('');
    const [cashierRows, setCashierRows] = useState([]);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const loadCashiers = useCallback(async () => {
        if (!storeId) {
            setCashierRows([]);
            setLoading(false);
            return;
        }
        setLoading(true);
        setError('');
        try {
            const res = await getCashierPerformanceReport({
                store_id: storeId,
                start_date: startDate || undefined,
                end_date: endDate || undefined,
            });
            const list = Array.isArray(res) ? res : (res?.items || res?.cashiers || res?.data || []);
            setCashierRows(list);
            setPage(1);
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load cashier performance metrics.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, startDate, endDate]);

    useEffect(() => {
        loadCashiers();
    }, [loadCashiers]);

    const filteredRows = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return cashierRows;
        return cashierRows.filter((r) => {
            const name = String(r.cashier_name || r.full_name || r.name || '').toLowerCase();
            return name.includes(q);
        });
    }, [cashierRows, searchQuery]);

    const pagedRows = useMemo(() => {
        const start = (page - 1) * pageSize;
        return filteredRows.slice(start, start + pageSize);
    }, [filteredRows, page, pageSize]);

    const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));

    const hasActiveFilters = Boolean(
        searchQuery.trim() || startDate !== defaultStartIso || endDate !== todayIso
    );

    const handleReset = () => {
        setStartDate(defaultStartIso);
        setEndDate(todayIso);
        setSearchQuery('');
        setPage(1);
    };

    const cashierCols = [
        {
            key: 'cashier_name',
            label: 'Cashier',
            render: (r) => <strong>{r.cashier_name || r.full_name || r.name || (r.cashier_id ? `Cashier #${r.cashier_id}` : 'Cashier')}</strong>,
        },
        {
            key: 'shifts_count',
            label: 'Shifts',
            align: 'right',
            render: (r) => r.shifts_count ?? r.total_shifts ?? 0,
        },
        {
            key: 'invoices_count',
            label: 'Bills / Transactions',
            align: 'right',
            render: (r) => r.invoices_count ?? r.total_transactions ?? r.orders_count ?? 0,
        },
        {
            key: 'refunds',
            label: 'Refunds',
            align: 'right',
            render: (r) => formatExactCurrency(r.total_refunds ?? r.refund_amount ?? 0),
        },
        {
            key: 'total_sales',
            label: 'Total Sales',
            align: 'right',
            render: (r) => <strong>{formatExactCurrency(r.total_sales ?? r.net_sales ?? 0)}</strong>,
        },
        {
            key: 'cash_variance',
            label: 'Net Cash Variance',
            align: 'right',
            render: (r) => {
                const variance = Number(r.total_cash_variance ?? r.cash_variance ?? 0);
                return (
                    <span style={{ color: variance === 0 ? '#047857' : '#dc2626', fontWeight: 700 }}>
                        {formatExactCurrency(variance)}
                    </span>
                );
            },
        },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsPersonBadge />}
                title="Cashier Performance"
                subtitle="Compare cashier shift counts, billing volume, collections, and drawer variances"
                actions={
                    <Button variant="secondary" onClick={loadCashiers} loading={loading} icon={<BsArrowRepeat size={14} />}>
                        Refresh
                    </Button>
                }
            />

            {!storeId && (
                <InlineAlert
                    variant="warning"
                    message="No assigned store found for your account. Cashier Performance requires an active store assignment."
                    style={{ marginBottom: 16 }}
                />
            )}

            <ManagerDataTable
                columns={cashierCols}
                rows={pagedRows}
                loading={loading}
                error={error}
                onRetry={loadCashiers}
                page={page}
                pageSize={pageSize}
                total={filteredRows.length}
                totalPages={totalPages}
                onPageChange={setPage}
                onPageSizeChange={(s) => { setPageSize(s); setPage(1); }}
                emptyText="No cashier performance metrics found for this date range."
                toolbar={
                    <FilterBar
                        hasActiveFilters={hasActiveFilters}
                        onReset={handleReset}
                        search={
                            <SearchInput
                                value={searchQuery}
                                onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
                                onClear={() => { setSearchQuery(''); setPage(1); }}
                                placeholder="Filter cashier by name…"
                            />
                        }
                    >
                        <div className="ros-filter-select-wrap ros-filter-select-wrap--inline">
                            <label className="ros-filter-select-label">From</label>
                            <DateInput value={startDate} onChange={(e) => setStartDate(e.target.value)} style={{ width: 'auto' }} />
                        </div>
                        <div className="ros-filter-select-wrap ros-filter-select-wrap--inline">
                            <label className="ros-filter-select-label">To</label>
                            <DateInput value={endDate} onChange={(e) => setEndDate(e.target.value)} style={{ width: 'auto' }} />
                        </div>
                    </FilterBar>
                }
            />
        </PageContainer>
    );
};

export default ManagerCashierPerformancePage;
