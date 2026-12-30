import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { BsCheckCircleFill, BsDownload, BsEye, BsPeopleFill, BsPlus, BsStarFill, BsWallet2 } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import {
    createCustomer,
    getCustomerOrders,
    getCustomerStats,
    getCustomers,
    getCustomerWallet,
    getCustomerLedger,
    getLoyaltyStats,
    updateCustomer,
    updateCustomerStatus,
    deleteCustomer,
    recordCustomerLedgerPayment,
} from '../../../services/customer';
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
    Modal,
    PageContainer,
    PageHeader,
    KpiCard,
    KpiGrid,
    SearchInput,
    SelectInput,
    SlideDrawer,
    StatusBadge,
    TextInput,
} from '../../../components/ui';
import './managerCustomers.css';

const ManagerStoreCustomersPage = () => {
    const { storeId } = useAuth();

    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [customerStats, setCustomerStats] = useState(null);
    const [loyaltyStats, setLoyaltyStats] = useState(null);

    const [custDrawer, setCustDrawer] = useState(null);
    const [custOrders, setCustOrders] = useState([]);
    const [custWallet, setCustWallet] = useState(null);
    const [custLedger, setCustLedger] = useState([]);
    const [paymentModal, setPaymentModal] = useState(false);
    const [paymentForm, setPaymentForm] = useState({ amount: '', payment_method: 'cash', note: '' });
    const [paymentBusy, setPaymentBusy] = useState(false);
    const [custModal, setCustModal] = useState(false);
    const [editingCustomer, setEditingCustomer] = useState(null);
    const [custForm, setCustForm] = useState({ name: '', phone: '', address: '', credit_limit: '0' });
    const [custBusy, setCustBusy] = useState(false);
    const [custErr, setCustErr] = useState('');

    const exportCustomers = () => {
        const csv = [['Name', 'Phone', 'Credit Limit', 'Wallet / Khata'], ...rows.map((r) => [r.name || '', r.phone || '', r.credit_limit ?? 0, r.wallet_balance ?? r.balance ?? 0])]
            .map((line) => line.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(','))
            .join('\n');
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `store-customers-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    };

    const loadCustomers = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const [res, statsRes, loyaltyRes] = await Promise.all([
                getCustomers({
                store_id: storeId,
                ...(search.trim() ? { search: search.trim() } : {}),
                page,
                page_size: pageSize,
                }),
                getCustomerStats({ store_id: storeId }).catch(() => null),
                getLoyaltyStats({ store_id: storeId }).catch(() => null),
            ]);
            const norm = normalizeListResponse(res, pageSize);
            setRows(norm.items);
            setTotal(norm.total);
            setTotalPages(norm.totalPages);
            if (statsRes) setCustomerStats(statsRes?.data || statsRes);
            if (loyaltyRes) setLoyaltyStats(loyaltyRes?.data || loyaltyRes);
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load branch customer records.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, search, page, pageSize]);

    useEffect(() => {
        loadCustomers();
    }, [loadCustomers]);

    useEffect(() => {
        const timer = window.setInterval(loadCustomers, 30000);
        return () => window.clearInterval(timer);
    }, [loadCustomers]);

    const openCustomerDrawer = async (c) => {
        setCustDrawer(c);
        setCustOrders([]);
        setCustWallet(null);
        setCustLedger([]);
        try {
            const [w, o, l] = await Promise.all([
                getCustomerWallet(c.id).catch(() => null),
                getCustomerOrders(c.id, { store_id: storeId }).catch(() => []),
                getCustomerLedger(c.id, { store_id: storeId }).catch(() => []),
            ]);
            setCustWallet(w);
            setCustOrders(normalizeListResponse(o).items);
            setCustLedger(normalizeListResponse(l).items);
        } catch {
            // Non-blocking
        }
    };

    const handleLedgerPayment = async (e) => {
        e.preventDefault();
        if (!custDrawer || paymentBusy || Number(paymentForm.amount) <= 0) return;
        setPaymentBusy(true);
        try {
            await recordCustomerLedgerPayment(custDrawer.id, { amount: Number(paymentForm.amount), payment_method: paymentForm.payment_method, note: paymentForm.note.trim(), store_id: Number(storeId) });
            toast.success('Ledger payment recorded.');
            setPaymentModal(false);
            setPaymentForm({ amount: '', payment_method: 'cash', note: '' });
            openCustomerDrawer(custDrawer);
            loadCustomers();
        } catch (err) { toast.error(extractManagerError(err, 'Could not record ledger payment.').message); }
        finally { setPaymentBusy(false); }
    };

    const handleSaveCustomer = async (e) => {
        e.preventDefault();
        if (custBusy) return;
        setCustBusy(true);
        setCustErr('');
        try {
            const payload = {
                name: custForm.name.trim(),
                phone: custForm.phone.trim(),
                address: custForm.address.trim() || 'Local Branch Customer',
                credit_limit: Number(custForm.credit_limit || 0),
                store_id: Number(storeId),
            };
            if (editingCustomer) {
                await updateCustomer(editingCustomer.id, payload);
                toast.success('Customer updated.');
            } else {
                await createCustomer(payload);
                toast.success('Customer created.');
            }
            setCustModal(false);
            setEditingCustomer(null);
            setCustForm({ name: '', phone: '', address: '', credit_limit: '0' });
            loadCustomers();
        } catch (err) {
            setCustErr(extractManagerError(err, 'Could not create customer.').message);
        } finally {
            setCustBusy(false);
        }
    };

    const handleCustomerStatus = async (customer) => {
        const nextStatus = String(customer.status || 'active').toLowerCase() === 'active' ? 'inactive' : 'active';
        if (!window.confirm(`${nextStatus === 'active' ? 'Activate' : 'Deactivate'} ${customer.name}?`)) return;
        try {
            await updateCustomerStatus(customer.id, nextStatus);
            toast.success(`Customer ${nextStatus}.`);
            loadCustomers();
        } catch (err) { toast.error(extractManagerError(err, 'Could not update customer status.').message); }
    };

    const handleDeleteCustomer = async (customer) => {
        if (!window.confirm(`Delete ${customer.name}? This cannot be undone.`)) return;
        try { await deleteCustomer(customer.id); toast.success('Customer deleted.'); loadCustomers(); }
        catch (err) { toast.error(extractManagerError(err, 'Could not delete customer.').message); }
    };

    const columns = [
        {
            key: 'name',
            label: 'Customer',
            render: (r) => (
                <div>
                    <strong>{r.name}</strong>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>{r.phone}</div>
                </div>
            ),
        },
        { key: 'credit_limit', label: 'Credit Limit', align: 'right', render: (r) => formatExactCurrency(r.credit_limit ?? 0) },
        { key: 'wallet', label: 'Wallet / Khata', align: 'right', render: (r) => formatExactCurrency(r.wallet_balance ?? r.balance ?? 0) },
        { key: 'status', label: 'Status', render: (r) => <StatusBadge variant={String(r.status || 'active').toLowerCase() === 'active' ? 'success' : 'neutral'} label={String(r.status || 'active').toUpperCase()} /> },
        {
            key: 'actions',
            label: 'Profile',
            align: 'right',
            render: (r) => (
                <ActionButtonGroup align="end">
                    <ActionButton intent="view" onClick={() => openCustomerDrawer(r)} icon={<BsEye size={12} />}>View Ledger</ActionButton>
                    <ActionButton intent="neutral" onClick={() => { setEditingCustomer(r); setCustForm({ name: r.name || '', phone: r.phone || '', address: r.address || '', credit_limit: String(r.credit_limit ?? 0) }); setCustModal(true); }}>Edit</ActionButton>
                    <ActionButton intent="neutral" onClick={() => handleCustomerStatus(r)}>{String(r.status || 'active').toLowerCase() === 'active' ? 'Deactivate' : 'Activate'}</ActionButton>
                    <ActionButton intent="delete" onClick={() => handleDeleteCustomer(r)}>Delete</ActionButton>
                </ActionButtonGroup>
            ),
        },
    ];

    return (
        <PageContainer className="manager-cr-page">
            <PageHeader
                icon={<BsPeopleFill />}
                title="Store Customers"
                subtitle="View branch customer profiles, credit limits, khata balances, and order history"
                actions={
                    <>
                        <Button variant="secondary" onClick={exportCustomers} icon={<BsDownload size={14} />}>Export CSV</Button>
                        <PermissionGate permission="customers:create">
                            <Button variant="primary" onClick={() => setCustModal(true)} icon={<BsPlus size={16} />}>
                                Add Customer
                            </Button>
                        </PermissionGate>
                    </>
                }
            />

            <KpiGrid columns={4}>
                <KpiCard title="Total Customers" value={customerStats?.total_customers ?? total} icon={<BsPeopleFill />} accentColor="#6366f1" />
                <KpiCard title="Active Customers" value={customerStats?.active_customers ?? 0} icon={<BsCheckCircleFill />} accentColor="#10b981" />
                <KpiCard title="Branch Khata Due" value={formatExactCurrency(rows.reduce((sum, row) => sum + Number(row.outstanding_balance ?? row.balance ?? 0), 0))} icon={<BsWallet2 />} accentColor="#ef4444" />
                <KpiCard title="Loyalty Points Active" value={`${Number(loyaltyStats?.points_in_circulation ?? 0).toLocaleString('en-IN')} pts`} icon={<BsStarFill />} accentColor="#f59e0b" />
            </KpiGrid>

            <ManagerDataTable
                className="manager-cr-table"
                columns={columns}
                rows={rows}
                loading={loading}
                error={error}
                onRetry={loadCustomers}
                page={page}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
                onPageChange={setPage}
                onPageSizeChange={(s) => {
                    setPageSize(s);
                    setPage(1);
                }}
                emptyText="No customers found for this branch."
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
                        placeholder="Search customer name or phone…"
                    />
                }
            />

            <SlideDrawer
                open={Boolean(custDrawer)}
                onClose={() => setCustDrawer(null)}
                title={custDrawer?.name || ''}
                subtitle={custDrawer?.phone || ''}
                maxWidth={440}
            >
                {custDrawer && (
                    <>
                        <div style={{ padding: 12, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0', marginBottom: 14 }}>
                            <div>Wallet Balance: <strong>{formatExactCurrency(custWallet?.balance ?? custDrawer.wallet_balance ?? 0)}</strong></div>
                            <div style={{ marginTop: 4 }}>Credit Limit: <strong>{formatExactCurrency(custDrawer.credit_limit ?? 0)}</strong></div>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                            <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 700 }}>Ledger History ({custLedger.length})</h4>
                            <Button size="sm" variant="primary" onClick={() => setPaymentModal(true)}>Record Payment</Button>
                        </div>
                        {custLedger.length === 0 ? <div style={{ color: '#64748b', fontSize: 12.5, marginBottom: 14 }}>No ledger entries found.</div> : custLedger.slice(0, 5).map((entry, index) => (
                            <div key={entry.id || index} style={{ padding: 8, borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                                <span>{entry.description || entry.type || 'Ledger entry'}</span><strong>{formatExactCurrency(entry.amount ?? 0)}</strong>
                            </div>
                        ))}
                        <h4 style={{ margin: '0 0 8px', fontSize: 13.5, fontWeight: 700 }}>Recent Branch Orders ({custOrders.length})</h4>
                        {custOrders.length === 0 ? (
                            <div style={{ color: '#64748b', fontSize: 12.5 }}>No recent orders found.</div>
                        ) : (
                            custOrders.map((o) => (
                                <div key={o.id} style={{ padding: 9, borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                                    <span>{o.order_number || o.id}</span>
                                    <strong>{formatExactCurrency(o.total_amount ?? 0)}</strong>
                                </div>
                            ))
                        )}
                    </>
                )}
            </SlideDrawer>

            <Modal open={paymentModal} onClose={() => !paymentBusy && setPaymentModal(false)} title="Record Ledger Payment" size="sm">
                <form onSubmit={handleLedgerPayment} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <FormField label="Amount (₹)" required><TextInput type="number" min="1" required value={paymentForm.amount} onChange={(e) => setPaymentForm((p) => ({ ...p, amount: e.target.value }))} /></FormField>
                    <FormField label="Payment Method"><SelectInput value={paymentForm.payment_method} onChange={(e) => setPaymentForm((p) => ({ ...p, payment_method: e.target.value }))}><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank_transfer">Bank transfer</option></SelectInput></FormField>
                    <FormField label="Note"><TextInput value={paymentForm.note} onChange={(e) => setPaymentForm((p) => ({ ...p, note: e.target.value }))} placeholder="Optional note" /></FormField>
                    <Button type="submit" variant="primary" loading={paymentBusy}>{paymentBusy ? 'Saving…' : 'Save Payment'}</Button>
                </form>
            </Modal>

            <Modal
                open={custModal}
                onClose={() => !custBusy && setCustModal(false)}
                title={editingCustomer ? 'Edit Branch Customer' : 'Add Branch Customer'}
                size="sm"
                disableBackdropClose={custBusy}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setCustModal(false)} disabled={custBusy}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-customer-form" variant="primary" loading={custBusy}>
                            {custBusy ? 'Saving…' : editingCustomer ? 'Update' : 'Create'}
                        </Button>
                    </>
                }
            >
                <form id="mgr-customer-form" onSubmit={handleSaveCustomer} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <FormField label="Customer Name" required>
                        <TextInput type="text" required value={custForm.name} onChange={(e) => setCustForm((p) => ({ ...p, name: e.target.value }))} placeholder="Customer Name *" />
                    </FormField>
                    <FormField label="Phone" required>
                        <TextInput type="text" required value={custForm.phone} onChange={(e) => setCustForm((p) => ({ ...p, phone: e.target.value }))} placeholder="Phone *" />
                    </FormField>
                    <FormField label="Address">
                        <TextInput type="text" value={custForm.address} onChange={(e) => setCustForm((p) => ({ ...p, address: e.target.value }))} placeholder="Address" />
                    </FormField>
                    <FormField label="Credit Limit (₹)">
                        <TextInput type="number" min="0" value={custForm.credit_limit} onChange={(e) => setCustForm((p) => ({ ...p, credit_limit: e.target.value }))} placeholder="Credit Limit (₹)" />
                    </FormField>
                    <InlineAlert variant="error" message={custErr} />
                </form>
            </Modal>
        </PageContainer>
    );
};

export default ManagerStoreCustomersPage;
