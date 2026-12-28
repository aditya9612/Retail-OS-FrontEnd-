import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { BsArrowRepeat, BsPlus, BsTicketPerforated } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { createCoupon, getCoupons, updateCoupon } from '../../../services/couponService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import {
    ActionButton,
    Button,
    DateInput,
    FormField,
    InlineAlert,
    Modal,
    PageContainer,
    PageHeader,
    SelectInput,
    StatusBadge,
    TextInput,
} from '../../../components/ui';

const ManagerBranchCouponsPage = () => {
    const { storeId } = useAuth();

    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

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

    const loadCoupons = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const res = await getCoupons({ store_id: storeId, page, page_size: pageSize });
            const norm = normalizeListResponse(res, pageSize);
            setRows(norm.items);
            setTotal(norm.total);
            setTotalPages(norm.totalPages);
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load branch coupons.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, page, pageSize]);

    useEffect(() => {
        loadCoupons();
    }, [loadCoupons]);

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

    const columns = [
        { key: 'code', label: 'Code', render: (r) => <strong>{r.code}</strong> },
        { key: 'discount', label: 'Discount', render: (r) => (r.discount_type === 'percentage' ? `${r.discount_value}%` : formatExactCurrency(r.discount_value)) },
        { key: 'status', label: 'Status', render: (r) => <StatusBadge variant={r.is_active ? 'success' : 'neutral'} label={r.is_active ? 'ACTIVE' : 'INACTIVE'} /> },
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
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsTicketPerforated />}
                title="Branch Coupons"
                subtitle="Create, activate, or pause promotional discount codes scoped to this branch"
                actions={
                    <>
                        <Button variant="secondary" onClick={loadCoupons} loading={loading} icon={<BsArrowRepeat size={14} />}>
                            Refresh
                        </Button>
                        <PermissionGate permission="coupons:create">
                            <Button variant="primary" onClick={() => setCouponModal(true)} icon={<BsPlus size={16} />}>
                                Create Coupon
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
            />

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
        </PageContainer>
    );
};

export default ManagerBranchCouponsPage;
