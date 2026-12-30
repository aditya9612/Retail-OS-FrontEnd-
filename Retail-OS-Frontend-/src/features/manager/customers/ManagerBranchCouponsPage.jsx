import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { BsCheckCircleFill, BsTicketPerforated } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { createCoupon, deleteCoupon, getCouponRedemptions, getCouponStats, getCoupons, updateCoupon } from '../../../services/couponService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import PermissionGate from '../../../components/manager/PermissionGate';
import StatusToggle from '../../../components/manager/StatusToggle';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import {
    ActionGroup,
    CancelButton,
    CreateButton,
    DeleteButton,
    EditButton,
    ExportCsvButton,
    UpdateButton,
    ViewButton,
} from '@/components/ui/actions';
import {
    DateInput,
    FormField,
    InlineAlert,
    Modal,
    PageContainer,
    PageHeader,
    KpiCard,
    KpiGrid,
    SelectInput,
    StatusBadge,
    SearchInput,
    TextInput,
} from '../../../components/ui';
import './managerCustomers.css';

const ManagerBranchCouponsPage = () => {
    const { storeId } = useAuth();

    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [couponStats, setCouponStats] = useState(null);

    const [couponModal, setCouponModal] = useState(false);
    const [editingCoupon, setEditingCoupon] = useState(null);
    const [redemptionCoupon, setRedemptionCoupon] = useState(null);
    const [redemptions, setRedemptions] = useState([]);
    const [redemptionBusy, setRedemptionBusy] = useState(false);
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
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    const exportCoupons = () => {
        const csv = [['Code', 'Discount', 'Status'], ...rows.map((r) => [r.code || '', r.discount_type === 'percentage' ? `${r.discount_value}%` : formatExactCurrency(r.discount_value), r.is_active ? 'ACTIVE' : 'INACTIVE'])]
            .map((line) => line.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(','))
            .join('\n');
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `branch-coupons-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    };

    const loadCoupons = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const [res, statsRes] = await Promise.all([
                getCoupons({ store_id: storeId, page, page_size: pageSize, search: search.trim(), ...(statusFilter === 'all' ? {} : { is_active: statusFilter === 'active' }) }),
                getCouponStats({ store_id: storeId }).catch(() => null),
            ]);
            const norm = normalizeListResponse(res, pageSize);
            setRows(norm.items);
            setTotal(norm.total);
            setTotalPages(norm.totalPages);
            if (statsRes) setCouponStats(statsRes?.data || statsRes);
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load branch coupons.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, page, pageSize, search, statusFilter]);

    useEffect(() => {
        loadCoupons();
    }, [loadCoupons]);

    useEffect(() => {
        const timer = window.setInterval(loadCoupons, 30000);
        return () => window.clearInterval(timer);
    }, [loadCoupons]);

    const handleCreateCoupon = async (e) => {
        e.preventDefault();
        if (couponBusy) return;
        setCouponBusy(true);
        setCouponErr('');
        try {
            const cleanCode = couponForm.code.trim().toUpperCase();
            const payload = {
                code: cleanCode,
                description: couponForm.description.trim() || `${cleanCode} branch discount coupon`,
                discount_type: couponForm.discount_type,
                discount_value: Number(couponForm.discount_value),
                minimum_order_amount: Number(couponForm.minimum_order_amount || 0),
                usage_limit: Number(couponForm.usage_limit || 100),
                start_date: couponForm.start_date,
                end_date: couponForm.end_date,
                store_id: Number(storeId),
            };
            if (editingCoupon) { await updateCoupon(editingCoupon.id, payload); toast.success('Coupon updated.'); }
            else { await createCoupon(payload); toast.success('Coupon created.'); }
            setCouponModal(false);
            setEditingCoupon(null);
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
            loadCoupons();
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
            loadCoupons();
        } catch (err) {
            toast.error(extractManagerError(err, 'Could not update coupon.').message);
        }
    };

    const handleDeleteCoupon = async (c) => {
        if (!window.confirm(`Delete coupon ${c.code}? This cannot be undone.`)) return;
        try { await deleteCoupon(c.id); toast.success('Coupon deleted.'); loadCoupons(); }
        catch (err) { toast.error(extractManagerError(err, 'Could not delete coupon.').message); }
    };

    const openRedemptions = async (coupon) => {
        setRedemptionCoupon(coupon); setRedemptionBusy(true);
        try { setRedemptions(normalizeListResponse(await getCouponRedemptions(coupon.id, { store_id: storeId })).items); }
        catch (err) { toast.error(extractManagerError(err, 'Could not load coupon redemptions.').message); setRedemptions([]); }
        finally { setRedemptionBusy(false); }
    };

    const columns = [
        { key: 'code', label: 'Code', render: (r) => <strong>{r.code}</strong> },
        { key: 'discount', label: 'Discount', render: (r) => (r.discount_type === 'percentage' ? `${r.discount_value}%` : formatExactCurrency(r.discount_value)) },
        { key: 'status', label: 'Status', render: (r) => <StatusBadge variant={r.is_active ? 'success' : 'neutral'} label={r.is_active ? 'ACTIVE' : 'INACTIVE'} /> },
        { key: 'expiry', label: 'Expiry', render: (r) => <span style={{ color: r.end_date && new Date(r.end_date) < new Date() ? '#dc2626' : '#475569', fontWeight: 600 }}>{r.end_date || '—'}</span> },
        {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (r) => (
                <PermissionGate permission="coupons:update">
                    <ActionGroup align="end" gap="xs" wrap={false}>
                        <StatusToggle
                            checked={Boolean(r.is_active)}
                            onChange={() => handleToggleCoupon(r)}
                            title={r.is_active ? 'Deactivate coupon' : 'Activate coupon'}
                        />
                        <EditButton size="sm" iconOnly onClick={() => { setEditingCoupon(r); setCouponForm({ code: r.code || '', description: r.description || '', discount_type: r.discount_type || 'percentage', discount_value: String(r.discount_value ?? ''), minimum_order_amount: String(r.minimum_order_amount ?? 0), usage_limit: String(r.usage_limit ?? 100), start_date: r.start_date || new Date().toISOString().slice(0, 10), end_date: r.end_date || new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10) }); setCouponModal(true); }} />
                        <ViewButton size="sm" iconOnly tooltip="Usage" onClick={() => openRedemptions(r)} />
                        <DeleteButton size="sm" iconOnly onClick={() => handleDeleteCoupon(r)} />
                    </ActionGroup>
                </PermissionGate>
            ),
        },
    ];

    return (
        <PageContainer className="manager-cr-page">
            <PageHeader
                icon={<BsTicketPerforated />}
                title="Branch Coupons"
                subtitle="Create, activate, or pause promotional discount codes scoped to this branch"
                actions={
                    <ActionGroup align="end">
                        <ExportCsvButton size="lg" onClick={exportCoupons} />
                        <PermissionGate permission="coupons:create">
                            <CreateButton size="lg" label="Create Coupon" onClick={() => setCouponModal(true)} />
                        </PermissionGate>
                    </ActionGroup>
                }
            />

            <KpiGrid columns={4}>
                <KpiCard title="Total Coupons" value={couponStats?.total_coupons ?? total} icon={<BsTicketPerforated />} accentColor="#6366f1" />
                <KpiCard title="Active Coupons" value={couponStats?.active_coupons ?? 0} icon={<BsCheckCircleFill />} accentColor="#10b981" />
                <KpiCard title="Expired Coupons" value={couponStats?.expired_coupons ?? 0} icon={<BsTicketPerforated />} accentColor="#ef4444" />
                <KpiCard title="Total Redemptions" value={couponStats?.total_used ?? 0} icon={<BsCheckCircleFill />} accentColor="#0ea5e9" />
            </KpiGrid>

            <ManagerDataTable
                className="manager-cr-table"
                columns={columns}
                rows={rows}
                loading={loading}
                error={error}
                onRetry={loadCoupons}
                page={page}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
                onPageChange={setPage}
                onPageSizeChange={(s) => {
                    setPageSize(s);
                    setPage(1);
                }}
                emptyText="No promotional coupons found for this branch."
                toolbar={
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'nowrap', alignItems: 'center', width: '100%' }}>
                        <SearchInput style={{ width: 360, flex: '1 1 360px' }} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} onClear={() => { setSearch(''); setPage(1); }} placeholder="Search coupon code…" />
                        <SelectInput style={{ width: 145, flex: '0 0 145px' }} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
                            <option value="all">All statuses</option>
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                        </SelectInput>
                    </div>
                }
            />

            <Modal
                open={couponModal}
                onClose={() => !couponBusy && setCouponModal(false)}
                title={editingCoupon ? 'Edit Branch Coupon' : 'Create Branch Coupon'}
                size="sm"
                disableBackdropClose={couponBusy}
                footer={
                    <>
                        <CancelButton size="md" onClick={() => setCouponModal(false)} disabled={couponBusy} />
                        {editingCoupon ? (
                            <UpdateButton type="submit" form="mgr-coupon-form" size="md" loading={couponBusy} loadingLabel="Saving…" />
                        ) : (
                            <CreateButton type="submit" form="mgr-coupon-form" size="md" label="Create" loading={couponBusy} loadingLabel="Saving…" />
                        )}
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

            <Modal open={Boolean(redemptionCoupon)} onClose={() => setRedemptionCoupon(null)} title={redemptionCoupon ? `${redemptionCoupon.code} Redemptions` : 'Redemptions'} size="md">
                {redemptionBusy ? <div style={{ padding: 24, textAlign: 'center', color: '#64748b' }}>Loading redemptions…</div> : redemptions.length === 0 ? <div style={{ padding: 24, textAlign: 'center', color: '#64748b' }}>No redemptions found for this coupon.</div> : <div style={{ display: 'grid', gap: 8 }}>{redemptions.map((item, index) => <div key={item.id || index} style={{ padding: 10, border: '1px solid #e2e8f0', borderRadius: 8, display: 'flex', justifyContent: 'space-between' }}><span>{item.customer_name || item.customer_phone || 'Customer'}</span><strong>{formatExactCurrency(item.discount_amount ?? item.amount ?? 0)}</strong></div>)}</div>}
            </Modal>
        </PageContainer>
    );
};

export default ManagerBranchCouponsPage;
