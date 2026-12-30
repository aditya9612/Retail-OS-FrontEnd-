import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { BsChatQuote, BsCheckCircleFill, BsStarFill } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { deleteReview, getReviewById, getStoreReviewSummary, getStoreReviews, replyToReview, updateReviewStatus } from '../../../services/reviewService';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import {
    ActionDropdown,
    ActionGroup,
    ApproveButton,
    CancelButton,
    ExportCsvButton,
    RejectButton,
    SubmitButton,
    ViewButton,
} from '@/components/ui/actions';
import {
    FormField,
    Modal,
    PageContainer,
    PageHeader,
    KpiCard,
    KpiGrid,
    SearchInput,
    SelectInput,
    StatusBadge,
    TextareaInput,
} from '../../../components/ui';
import './managerCustomers.css';

const ManagerCustomerReviewsPage = () => {
    const { storeId } = useAuth();

    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [reviewSummary, setReviewSummary] = useState(null);

    const [replyReview, setReplyReview] = useState(null);
    const [replyText, setReplyText] = useState('');
    const [replyBusy, setReplyBusy] = useState(false);
    const [reviewDetail, setReviewDetail] = useState(null);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    const exportReviews = () => {
        const csv = [['Customer', 'Rating', 'Review', 'Status'], ...rows.map((r) => [r.customer_name || 'Customer', r.rating ?? '', r.comment || r.review_text || '', r.status || 'pending'])]
            .map((line) => line.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(','))
            .join('\n');
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `customer-reviews-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    };

    const loadReviews = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const [res, summaryRes] = await Promise.all([
                getStoreReviews(storeId, { page, page_size: pageSize, search: search.trim(), status: statusFilter }),
                getStoreReviewSummary(storeId).catch(() => null),
            ]);
            const norm = normalizeListResponse(res, pageSize);
            setRows(norm.items);
            setTotal(norm.total);
            setTotalPages(norm.totalPages);
            if (summaryRes) setReviewSummary(summaryRes?.data || summaryRes);
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load branch customer reviews.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, page, pageSize, search, statusFilter]);

    useEffect(() => {
        loadReviews();
    }, [loadReviews]);

    useEffect(() => {
        const timer = window.setInterval(loadReviews, 30000);
        return () => window.clearInterval(timer);
    }, [loadReviews]);

    const handleModeration = async (reviewId, status) => {
        try {
            await updateReviewStatus(reviewId, status);
            toast.success(`Review marked ${status}.`);
            loadReviews();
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
            loadReviews();
        } catch (err) {
            toast.error(extractManagerError(err, 'Could not post reply.').message);
        } finally {
            setReplyBusy(false);
        }
    };

    const openReviewDetail = async (review) => {
        try { setReviewDetail(await getReviewById(review.id)); }
        catch { setReviewDetail(review); }
    };

    const handleDeleteReview = async (review) => {
        if (!window.confirm('Delete this customer review? This cannot be undone.')) return;
        try { await deleteReview(review.id); toast.success('Review deleted.'); loadReviews(); }
        catch (err) { toast.error(extractManagerError(err, 'Could not delete review.').message); }
    };

    const columns = [
        { key: 'customer_name', label: 'Customer', render: (r) => <strong>{r.customer_name || 'Customer'}</strong> },
        { key: 'rating', label: 'Rating', render: (r) => <span style={{ color: '#d97706', fontWeight: 700 }}><BsStarFill size={12} /> {r.rating}/5</span> },
        { key: 'comment', label: 'Review', render: (r) => r.comment || r.review_text || '—' },
        {
            key: 'status',
            label: 'Status',
            render: (r) => (
                <StatusBadge
                    variant={String(r.status).toLowerCase() === 'approved' ? 'success' : String(r.status).toLowerCase() === 'hidden' ? 'danger' : 'warning'}
                    label={String(r.status || 'pending').toUpperCase()}
                />
            ),
        },
        {
            key: 'actions',
            label: 'Moderate',
            align: 'right',
            render: (r) => (
                <PermissionGate permission="reviews:update">
                    <ActionGroup align="end" gap="xs" wrap={false}>
                        <ApproveButton size="sm" iconOnly tooltip="Approve" onClick={() => handleModeration(r.id, 'approved')} />
                        <RejectButton size="sm" iconOnly tooltip="Hide" onClick={() => handleModeration(r.id, 'hidden')} />
                        <ViewButton size="sm" iconOnly tooltip="Details" onClick={() => openReviewDetail(r)} />
                        <ActionDropdown
                            size="sm"
                            items={[
                                { id: 'reply', label: 'Reply', onClick: () => { setReplyReview(r); setReplyText(r.merchant_reply || ''); } },
                                { type: 'divider' },
                                { id: 'delete', label: 'Delete', tone: 'danger', onClick: () => handleDeleteReview(r) },
                            ]}
                        />
                    </ActionGroup>
                </PermissionGate>
            ),
        },
    ];

    return (
        <PageContainer className="manager-cr-page">
            <PageHeader
                icon={<BsChatQuote />}
                title="Customer Reviews"
                subtitle="Moderate branch customer ratings, respond to feedback, and manage public visibility"
                actions={
                    <ActionGroup align="end">
                        <ExportCsvButton size="lg" onClick={exportReviews} />
                    </ActionGroup>
                }
            />

            <KpiGrid columns={4}>
                <KpiCard title="Store Rating" value={`${Number(reviewSummary?.average_rating ?? 0).toFixed(1)} ★`} icon={<BsStarFill />} accentColor="#f59e0b" />
                <KpiCard title="Total Reviews" value={reviewSummary?.total_reviews ?? total} icon={<BsChatQuote />} accentColor="#6366f1" />
                <KpiCard title="Approved Reviews" value={rows.filter((row) => String(row.status).toLowerCase() === 'approved').length} icon={<BsCheckCircleFill />} accentColor="#10b981" />
                <KpiCard title="Pending Moderation" value={rows.filter((row) => String(row.status || 'pending').toLowerCase() === 'pending').length} icon={<BsChatQuote />} accentColor="#0ea5e9" />
            </KpiGrid>

            <ManagerDataTable
                className="manager-cr-table"
                columns={columns}
                rows={rows}
                loading={loading}
                error={error}
                onRetry={loadReviews}
                page={page}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
                onPageChange={setPage}
                onPageSizeChange={(s) => {
                    setPageSize(s);
                    setPage(1);
                }}
                emptyText="No reviews yet — customer feedback will appear here."
                toolbar={
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'nowrap', alignItems: 'center', width: '100%' }}>
                        <SearchInput style={{ width: 360, flex: '1 1 360px' }} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} onClear={() => { setSearch(''); setPage(1); }} placeholder="Search customer or review…" />
                        <SelectInput style={{ width: 145, flex: '0 0 145px' }} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
                            <option value="all">All statuses</option>
                            <option value="pending">Pending</option>
                            <option value="approved">Approved</option>
                            <option value="hidden">Hidden</option>
                        </SelectInput>
                    </div>
                }
            />

            <Modal
                open={Boolean(replyReview)}
                onClose={() => !replyBusy && setReplyReview(null)}
                title={replyReview ? 'Reply to Review' : ''}
                size="sm"
                disableBackdropClose={replyBusy}
                footer={
                    <>
                        <CancelButton size="md" onClick={() => setReplyReview(null)} disabled={replyBusy} />
                        <SubmitButton type="submit" form="mgr-review-reply-form" size="md" label="Post Reply" loading={replyBusy} loadingLabel="Posting…" />
                    </>
                }
            >
                <form id="mgr-review-reply-form" onSubmit={handleReplySubmit}>
                    <FormField label="Merchant Response" required>
                        <TextareaInput rows={3} required value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="Write merchant response…" />
                    </FormField>
                </form>
            </Modal>

            <Modal open={Boolean(reviewDetail)} onClose={() => setReviewDetail(null)} title="Review Details" size="sm">
                {reviewDetail && (
                    <div style={{ display: 'grid', gap: 12, color: '#334155' }}>
                        <div><strong>Customer:</strong> {reviewDetail.customer_name || 'Customer'}</div>
                        <div><strong>Rating:</strong> {reviewDetail.rating ?? '—'} / 5</div>
                        <div><strong>Status:</strong> {String(reviewDetail.status || 'pending').toUpperCase()}</div>
                        <div style={{ padding: 12, borderRadius: 10, background: '#f8faff', border: '1px solid #dbe4f0' }}>{reviewDetail.comment || reviewDetail.review_text || 'No review text.'}</div>
                        {reviewDetail.merchant_reply && <div><strong>Merchant reply:</strong> {reviewDetail.merchant_reply}</div>}
                    </div>
                )}
            </Modal>
        </PageContainer>
    );
};

export default ManagerCustomerReviewsPage;
