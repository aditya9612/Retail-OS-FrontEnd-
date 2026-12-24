import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { BsChatQuote, BsEye, BsPeopleFill, BsPlus, BsStarFill, BsTicketPerforated, BsX } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import {
    createCustomer,
    getCustomerOrders,
    getCustomers,
    getCustomerWallet,
    updateCustomer,
} from '../../../services/customer';
import { createCoupon, getCoupons, updateCoupon } from '../../../services/couponService';
import { getStoreReviews, replyToReview, updateReviewStatus } from '../../../services/reviewService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import useManagerTabParam from '../../../components/manager/useManagerTabParam';
import {
    ActionButton,
    ActionButtonGroup,
    Button,
    DateInput,
    FormField,
    InlineAlert,
    Modal,
    PageContainer,
    PageHeader,
    SearchInput,
    SelectInput,
    SlideDrawer,
    StatusBadge,
    TabGroup,
    TextareaInput,
    TextInput,
} from '../../../components/ui';

const ManagerCustomersPage = () => {
    const { storeId, hasAnyPermission } = useAuth();

    const visibleCustomerTabs = useMemo(() => {
        const all = [
            { id: 'customers', label: 'Customers', icon: <BsPeopleFill size={14} />, perms: ['customers:read'] },
            { id: 'coupons', label: 'Coupons', icon: <BsTicketPerforated size={14} />, perms: ['customers:read', 'coupons:read'] },
            { id: 'reviews', label: 'Reviews', icon: <BsChatQuote size={14} />, perms: ['reviews:read'] },
        ];
        const filtered = all.filter((t) => hasAnyPermission(t.perms));
        return filtered.length > 0 ? filtered : all;
    }, [hasAnyPermission]);

    const allowedTabIds = useMemo(() => visibleCustomerTabs.map((t) => t.id), [visibleCustomerTabs]);
    const [activeTab, setActiveTab] = useManagerTabParam(allowedTabIds, 'customers'); // 'customers' | 'coupons' | 'reviews'
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // Customer drawer & create modal
    const [custDrawer, setCustDrawer] = useState(null);
    const [custOrders, setCustOrders] = useState([]);
    const [custWallet, setCustWallet] = useState(null);
    const [custModal, setCustModal] = useState(false);
    const [custForm, setCustForm] = useState({ name: '', phone: '', address: '', credit_limit: '0' });
    const [custBusy, setCustBusy] = useState(false);
    const [custErr, setCustErr] = useState('');

    // Coupon create modal (aligned with Swagger CouponCreate required fields)
    const [couponModal, setCouponModal] = useState(false);
    const [couponForm, setCouponForm] = useState({
        code: '',
        description: '',
        discount_type: 'percentage',
        discount_value: '',
        minimum_order_amount: '0',
        usage_limit: '100',
        start_date: new Date().toISOString().slice(0, 10),
        end_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    });
    const [couponBusy, setCouponBusy] = useState(false);
    const [couponErr, setCouponErr] = useState('');

    // Review reply modal
    const [replyReview, setReplyReview] = useState(null);
    const [replyText, setReplyText] = useState('');
    const [replyBusy, setReplyBusy] = useState(false);

    const loadData = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            if (activeTab === 'customers') {
                const res = await getCustomers({ store_id: storeId, search, page, page_size: pageSize });
                const norm = normalizeListResponse(res, pageSize);
                setRows(norm.items);
                setTotal(norm.total);
                setTotalPages(norm.totalPages);
            } else if (activeTab === 'coupons') {
                const res = await getCoupons({ store_id: storeId, page, page_size: pageSize });
                const norm = normalizeListResponse(res, pageSize);
                setRows(norm.items);
                setTotal(norm.total);
                setTotalPages(norm.totalPages);
            } else if (activeTab === 'reviews') {
                const res = await getStoreReviews(storeId, { page, page_size: pageSize });
                const norm = normalizeListResponse(res, pageSize);
                setRows(norm.items);
                setTotal(norm.total);
                setTotalPages(norm.totalPages);
            }
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load customer/review records.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, activeTab, search, page, pageSize]);

    useEffect(() => {
        setPage(1);
    }, [activeTab]);

    useEffect(() => {
        loadData();
    }, [loadData]);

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
            loadData();
        } catch (err) {
            setCustErr(extractManagerError(err, 'Could not create customer.').message);
        } finally {
            setCustBusy(false);
        }
    };

    const handleCreateCoupon = async (e) => {
        e.preventDefault();
        if (couponBusy) return;
        setCouponBusy(true);
        setCouponErr('');
        try {
            const cleanCode = couponForm.code.trim().toUpperCase();
            await createCoupon({
                code: cleanCode,
                description: couponForm.description.trim() || `${cleanCode} branch discount coupon`,
                discount_type: couponForm.discount_type,
                discount_value: Number(couponForm.discount_value),
                minimum_order_amount: Number(couponForm.minimum_order_amount || 0),
                usage_limit: Number(couponForm.usage_limit || 100),
                start_date: couponForm.start_date,
                end_date: couponForm.end_date,
                store_id: Number(storeId),
            });
            toast.success('Coupon created.');
            setCouponModal(false);
            setCouponForm({
                code: '',
                description: '',
                discount_type: 'percentage',
                discount_value: '',
                minimum_order_amount: '0',
                usage_limit: '100',
                start_date: new Date().toISOString().slice(0, 10),
                end_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
            });
            loadData();
        } catch (err) {
            setCouponErr(extractManagerError(err, 'Could not create coupon.').message);
        } finally {
            setCouponBusy(false);
        }
    };

    const handleToggleCoupon = async (c) => {
        try {
            await updateCoupon(c.id, { is_active: !c.is_active });
            toast.success(`Coupon ${c.code} ${c.is_active ? 'paused' : 'activated'}.`);
            loadData();
        } catch (err) {
            toast.error(extractManagerError(err, 'Could not update coupon.').message);
        }
    };

    const handleModeration = async (reviewId, status) => {
        try {
            await updateReviewStatus(reviewId, status);
            toast.success(`Review marked ${status}.`);
            loadData();
        } catch (err) {
            toast.error(extractManagerError(err, 'Review moderation failed.').message);
        }
    };

    const handleReplySubmit = async (e) => {
        e.preventDefault();
        if (!replyReview || replyBusy || !replyText.trim()) return;
        setReplyBusy(true);
        try {
            await replyToReview(replyReview.id, replyText.trim());
            toast.success('Reply posted.');
            setReplyReview(null);
            setReplyText('');
            loadData();
        } catch (err) {
            toast.error(extractManagerError(err, 'Could not post reply.').message);
        } finally {
            setReplyBusy(false);
        }
    };

    const colsByTab = {
        customers: [
            { key: 'name', label: 'Customer', render: (r) => <div><strong>{r.name}</strong><div style={{ fontSize: 11.5, color: '#64748b' }}>{r.phone}</div></div> },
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
        ],
        coupons: [
            { key: 'code', label: 'Code', render: (r) => <strong>{r.code}</strong> },
            { key: 'discount', label: 'Discount', render: (r) => (r.discount_type === 'percentage' ? `${r.discount_value}%` : formatExactCurrency(r.discount_value)) },
            { key: 'status', label: 'Status', render: (r) => (r.is_active ? 'Active' : 'Inactive') },
            {
                key: 'actions',
                label: 'Toggle',
                align: 'right',
                render: (r) => (
                    <PermissionGate permission="coupons:update">
                        <ActionButton intent={r.is_active ? 'reject' : 'approve'} onClick={() => handleToggleCoupon(r)}>
                            {r.is_active ? 'Deactivate' : 'Activate'}
                        </ActionButton>
                    </PermissionGate>
                ),
            },
        ],
        reviews: [
            { key: 'customer_name', label: 'Customer', render: (r) => <strong>{r.customer_name || 'Customer'}</strong> },
            { key: 'rating', label: 'Rating', render: (r) => <span style={{ color: '#d97706', fontWeight: 700 }}><BsStarFill size={12} /> {r.rating}/5</span> },
            { key: 'comment', label: 'Review', render: (r) => r.comment || r.review_text || '—' },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge variant={String(r.status).toLowerCase() === 'approved' ? 'success' : String(r.status).toLowerCase() === 'hidden' ? 'danger' : 'warning'} label={String(r.status || 'pending').toUpperCase()} /> },
            {
                key: 'actions',
                label: 'Moderate',
                align: 'right',
                render: (r) => (
                    <PermissionGate permission="reviews:update">
                        <ActionButtonGroup align="end">
                            <ActionButton size="xs" intent="approve" onClick={() => handleModeration(r.id, 'approved')}>Approve</ActionButton>
                            <ActionButton size="xs" intent="delete" onClick={() => handleModeration(r.id, 'hidden')}>Hide</ActionButton>
                            <ActionButton size="xs" intent="neutral" onClick={() => { setReplyReview(r); setReplyText(r.merchant_reply || ''); }}>Reply</ActionButton>
                        </ActionButtonGroup>
                    </PermissionGate>
                ),
            },
        ],
    };

    return (
        <PageContainer>
            <PageHeader
                icon={<BsPeopleFill />}
                title="Customers, Coupons & Reviews"
                subtitle="Branch customer khata, promotional coupons, and review moderation"
                actions={
                    <>
                        {activeTab === 'customers' && (
                            <PermissionGate permission="customers:create">
                                <Button variant="primary" onClick={() => setCustModal(true)} icon={<BsPlus size={16} />}>
                                    Add Customer
                                </Button>
                            </PermissionGate>
                        )}
                        {activeTab === 'coupons' && (
                            <PermissionGate permission="coupons:create">
                                <Button variant="primary" onClick={() => setCouponModal(true)} icon={<BsPlus size={16} />}>
                                    Create Coupon
                                </Button>
                            </PermissionGate>
                        )}
                    </>
                }
            />

            <TabGroup
                activeTab={activeTab}
                onChange={(id) => { setActiveTab(id); setPage(1); }}
                tabs={visibleCustomerTabs}
            />

            <ManagerDataTable
                columns={colsByTab[activeTab] || []}
                rows={rows}
                loading={loading}
                error={error}
                onRetry={loadData}
                page={page}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
                onPageChange={setPage}
                onPageSizeChange={(s) => { setPageSize(s); setPage(1); }}
                toolbar={
                    activeTab === 'customers' && (
                        <SearchInput
                            value={search}
                            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                            onClear={() => { setSearch(''); setPage(1); }}
                            placeholder="Search customer name or phone…"
                        />
                    )
                }
            />

            {/* Customer Drawer */}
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

            {/* Add Customer Modal */}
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

            {/* Add Coupon Modal */}
            <Modal
                open={couponModal}
                onClose={() => !couponBusy && setCouponModal(false)}
                title="Create Branch Coupon"
                size="sm"
                disableBackdropClose={couponBusy}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setCouponModal(false)} disabled={couponBusy}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-coupon-form" variant="primary" loading={couponBusy}>
                            {couponBusy ? 'Saving…' : 'Create'}
                        </Button>
                    </>
                }
            >
                <form id="mgr-coupon-form" onSubmit={handleCreateCoupon} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <FormField label="Coupon Code" required>
                        <TextInput type="text" required value={couponForm.code} onChange={(e) => setCouponForm((p) => ({ ...p, code: e.target.value }))} placeholder="e.g. SAVE10" />
                    </FormField>
                    <FormField label="Description" required>
                        <TextInput type="text" required value={couponForm.description} onChange={(e) => setCouponForm((p) => ({ ...p, description: e.target.value }))} placeholder="Coupon Description *" />
                    </FormField>
                    <FormField label="Discount Type">
                        <SelectInput value={couponForm.discount_type} onChange={(e) => setCouponForm((p) => ({ ...p, discount_type: e.target.value }))}>
                            <option value="percentage">Percentage (%)</option>
                            <option value="fixed">Fixed Amount (₹)</option>
                        </SelectInput>
                    </FormField>
                    <FormField label="Discount Value" required>
                        <TextInput type="number" min="1" required value={couponForm.discount_value} onChange={(e) => setCouponForm((p) => ({ ...p, discount_value: e.target.value }))} placeholder="Discount Value *" />
                    </FormField>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <FormField label="Min Order (₹)" required>
                            <TextInput type="number" min="0" required value={couponForm.minimum_order_amount} onChange={(e) => setCouponForm((p) => ({ ...p, minimum_order_amount: e.target.value }))} />
                        </FormField>
                        <FormField label="Usage Limit" required>
                            <TextInput type="number" min="1" required value={couponForm.usage_limit} onChange={(e) => setCouponForm((p) => ({ ...p, usage_limit: e.target.value }))} />
                        </FormField>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <FormField label="Start Date" required>
                            <DateInput required value={couponForm.start_date} onChange={(e) => setCouponForm((p) => ({ ...p, start_date: e.target.value }))} />
                        </FormField>
                        <FormField label="End Date" required>
                            <DateInput required value={couponForm.end_date} onChange={(e) => setCouponForm((p) => ({ ...p, end_date: e.target.value }))} />
                        </FormField>
                    </div>
                    <InlineAlert variant="error" message={couponErr} />
                </form>
            </Modal>

            {/* Reply Review Modal */}
            <Modal
                open={Boolean(replyReview)}
                onClose={() => !replyBusy && setReplyReview(null)}
                title={replyReview ? 'Reply to Review' : ''}
                size="sm"
                disableBackdropClose={replyBusy}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setReplyReview(null)} disabled={replyBusy}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-review-reply-form" variant="primary" loading={replyBusy}>
                            {replyBusy ? 'Posting…' : 'Post Reply'}
                        </Button>
                    </>
                }
            >
                <form id="mgr-review-reply-form" onSubmit={handleReplySubmit}>
                    <FormField label="Merchant Response" required>
                        <TextareaInput rows={3} required value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="Write merchant response…" />
                    </FormField>
                </form>
            </Modal>
        </PageContainer>
    );
};

export default ManagerCustomersPage;
