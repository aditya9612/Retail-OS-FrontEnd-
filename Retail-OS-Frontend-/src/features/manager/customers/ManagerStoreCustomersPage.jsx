import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { BsArrowRepeat, BsEye, BsPeopleFill, BsPlus } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import {
    createCustomer,
    getCustomerOrders,
    getCustomers,
    getCustomerWallet,
} from '../../../services/customer';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import {
    ActionButton,
    Button,
    FormField,
    InlineAlert,
    Modal,
    PageContainer,
    PageHeader,
    SearchInput,
    SlideDrawer,
    TextInput,
} from '../../../components/ui';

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

    const [custDrawer, setCustDrawer] = useState(null);
    const [custOrders, setCustOrders] = useState([]);
    const [custWallet, setCustWallet] = useState(null);
    const [custModal, setCustModal] = useState(false);
    const [custForm, setCustForm] = useState({ name: '', phone: '', address: '', credit_limit: '0' });
    const [custBusy, setCustBusy] = useState(false);
    const [custErr, setCustErr] = useState('');

    const loadCustomers = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const res = await getCustomers({ store_id: storeId, search, page, page_size: pageSize });
            const norm = normalizeListResponse(res, pageSize);
            setRows(norm.items);
            setTotal(norm.total);
            setTotalPages(norm.totalPages);
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load branch customer records.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, search, page, pageSize]);

    useEffect(() => {
        loadCustomers();
    }, [loadCustomers]);

    const openCustomerDrawer = async (c) => {
        setCustDrawer(c);
        setCustOrders([]);
        setCustWallet(null);
        try {
            const [w, o] = await Promise.all([
                getCustomerWallet(c.id).catch(() => null),
                getCustomerOrders(c.id, { store_id: storeId }).catch(() => []),
            ]);
            setCustWallet(w);
            setCustOrders(normalizeListResponse(o).items);
        } catch {
            // Non-blocking
        }
    };

    const handleSaveCustomer = async (e) => {
        e.preventDefault();
        if (custBusy) return;
        setCustBusy(true);
        setCustErr('');
        try {
            await createCustomer({
                name: custForm.name.trim(),
                phone: custForm.phone.trim(),
                address: custForm.address.trim() || 'Local Branch Customer',
                credit_limit: Number(custForm.credit_limit || 0),
                store_id: Number(storeId),
            });
            toast.success('Customer created.');
            setCustModal(false);
            setCustForm({ name: '', phone: '', address: '', credit_limit: '0' });
            loadCustomers();
        } catch (err) {
            setCustErr(extractManagerError(err, 'Could not create customer.').message);
        } finally {
            setCustBusy(false);
        }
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
        {
            key: 'actions',
            label: 'Profile',
            align: 'right',
            render: (r) => (
                <ActionButton intent="view" onClick={() => openCustomerDrawer(r)} icon={<BsEye size={12} />}>
                    View Ledger
                </ActionButton>
            ),
        },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsPeopleFill />}
                title="Store Customers"
                subtitle="View branch customer profiles, credit limits, khata balances, and order history"
                actions={
                    <>
                        <Button variant="secondary" onClick={loadCustomers} loading={loading} icon={<BsArrowRepeat size={14} />}>
                            Refresh
                        </Button>
                        <PermissionGate permission="customers:create">
                            <Button variant="primary" onClick={() => setCustModal(true)} icon={<BsPlus size={16} />}>
                                Add Customer
                            </Button>
                        </PermissionGate>
                    </>
                }
            />

            <ManagerDataTable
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

            <Modal
                open={custModal}
                onClose={() => !custBusy && setCustModal(false)}
                title="Add Branch Customer"
                size="sm"
                disableBackdropClose={custBusy}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setCustModal(false)} disabled={custBusy}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-customer-form" variant="primary" loading={custBusy}>
                            {custBusy ? 'Saving…' : 'Create'}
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
