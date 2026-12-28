import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { BsArrowRepeat, BsChatQuote, BsStarFill } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { getStoreReviews, replyToReview, updateReviewStatus } from '../../../services/reviewService';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import {
    ActionButton,
    ActionButtonGroup,
    Button,
    FormField,
    Modal,
    PageContainer,
    PageHeader,
    StatusBadge,
    TextareaInput,
} from '../../../components/ui';

const ManagerCustomerReviewsPage = () => {
    const { storeId } = useAuth();

    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [replyReview, setReplyReview] = useState(null);
    const [replyText, setReplyText] = useState('');
    const [replyBusy, setReplyBusy] = useState(false);

    const loadReviews = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const res = await getStoreReviews(storeId, { page, page_size: pageSize });
            const norm = normalizeListResponse(res, pageSize);
            setRows(norm.items);
            setTotal(norm.total);
            setTotalPages(norm.totalPages);
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load branch customer reviews.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, page, pageSize]);

    useEffect(() => {
        loadReviews();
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
                    <ActionButtonGroup align="end">
                        <ActionButton size="xs" intent="approve" onClick={() => handleModeration(r.id, 'approved')}>Approve</ActionButton>
                        <ActionButton size="xs" intent="delete" onClick={() => handleModeration(r.id, 'hidden')}>Hide</ActionButton>
                        <ActionButton size="xs" intent="neutral" onClick={() => { setReplyReview(r); setReplyText(r.merchant_reply || ''); }}>Reply</ActionButton>
                    </ActionButtonGroup>
                </PermissionGate>
            ),
        },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsChatQuote />}
                title="Customer Reviews"
                subtitle="Moderate branch customer ratings, respond to feedback, and manage public visibility"
                actions={
                    <Button variant="secondary" onClick={loadReviews} loading={loading} icon={<BsArrowRepeat size={14} />}>
                        Refresh
                    </Button>
                }
            />

            <ManagerDataTable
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
                emptyText="No customer reviews found for this branch."
            />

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

export default ManagerCustomerReviewsPage;
