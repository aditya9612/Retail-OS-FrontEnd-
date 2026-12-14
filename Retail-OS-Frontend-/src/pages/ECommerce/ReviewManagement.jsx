import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
    BsSearch, BsStarFill, BsStar, BsTrashFill, BsCheckCircleFill,
    BsXCircleFill, BsChevronLeft, BsChevronRight, BsChatLeftText,
    BsEye, BsEyeSlash, BsShieldFill, BsFlag, BsArrowUpRight, BsPlus,
    BsArrowClockwise, BsCheckLg, BsExclamationTriangle, BsPencilSquare,
} from 'react-icons/bs';
import apiClient, { extractApiError } from '../../services/api';
import './ECommerce.css';

/* ── Helper to normalize review status ── */
const normalizeReviewStatus = (status) => {
    const s = String(status || 'approved').trim().toLowerCase();
    if (s === 'approved') return 'Approved';
    if (s === 'pending') return 'Pending';
    if (s === 'rejected') return 'Rejected';
    if (s === 'hidden') return 'Hidden';
    if (s === 'flagged') return 'Flagged';
    return 'Approved';
};

/* ── Helper to format review item ── */
const formatReviewItem = (item) => {
    const rawId = item.id;
    const prodId = item.product_id;
    const storeId = item.store_id;
    const custId = item.customer_id;
    const dateFormatted = item.created_at
        ? new Date(item.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        : (item.date || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }));

    return {
        id: item.code || (rawId ? `REV-${String(rawId).padStart(3, '0')}` : `REV-${Date.now()}`),
        rawId: rawId,
        product_id: prodId,
        store_id: storeId,
        order_id: item.order_id,
        customer_id: custId,
        product: item.product_name || item.product || (prodId ? `Product #${prodId}` : 'General Product'),
        store: item.store_name || item.store || (storeId ? `Store #${storeId}` : ''),
        customer: item.customer_name || item.customer || (custId ? `Customer #${custId}` : 'Customer'),
        title: item.title || (item.comment ? (item.comment.length > 40 ? item.comment.slice(0, 40) + '...' : item.comment) : `Review #${rawId || ''}`),
        comment: item.comment || '',
        rating: Number(item.rating) || 5,
        status: normalizeReviewStatus(item.status),
        is_verified_purchase: Boolean(item.is_verified_purchase),
        is_edited: Boolean(item.is_edited),
        merchant_reply: item.merchant_reply || null,
        replied_at: item.replied_at || null,
        date: dateFormatted,
        helpful: Number(item.helpful || 0),
        images: Number(item.images || 0),
        tenant_id: item.tenant_id,
        created_at: item.created_at,
        updated_at: item.updated_at,
    };
};

const DEFAULT_PAGE_SIZE = 10;

const statusCfg = {
    Approved: { color: '#10b981', bg: '#ecfdf5', icon: <BsCheckCircleFill size={10} /> },
    Pending: { color: '#f59e0b', bg: '#fffbeb', icon: null },
    Rejected: { color: '#ef4444', bg: '#fef2f2', icon: <BsXCircleFill size={10} /> },
    Hidden: { color: '#6b7280', bg: '#f3f4f6', icon: <BsEyeSlash size={10} /> },
};

/* ── Star Rating Display ─────────────── */
const StarRating = ({ rating, size = 12 }) => (
    <div style={{ display: 'flex', gap: 2 }}>
        {[1, 2, 3, 4, 5].map(i => (
            i <= rating
                ? <BsStarFill key={i} size={size} color="#f59e0b" />
                : <BsStar key={i} size={size} color="#d1d5db" />
        ))}
    </div>
);

/* ── Interactive Star Rating Picker ──── */
const InteractiveStarPicker = ({ value, onChange }) => {
    const [hover, setHover] = useState(0);
    const labels = ['', 'Poor', 'Fair', 'Good', 'Very Good', 'Excellent'];

    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ display: 'flex', gap: 6, cursor: 'pointer' }}>
                {[1, 2, 3, 4, 5].map((star) => (
                    <button
                        type="button"
                        key={star}
                        onClick={() => onChange(star)}
                        onMouseEnter={() => setHover(star)}
                        onMouseLeave={() => setHover(0)}
                        style={{
                            background: 'none',
                            border: 'none',
                            padding: 2,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            transition: 'transform 0.15s',
                            transform: (hover || value) >= star ? 'scale(1.18)' : 'scale(1)'
                        }}
                    >
                        {(hover || value) >= star ? (
                            <BsStarFill size={22} color="#f59e0b" />
                        ) : (
                            <BsStar size={22} color="#d1d5db" />
                        )}
                    </button>
                ))}
            </div>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#f59e0b' }}>
                {labels[hover || value] || ''} ({hover || value} / 5 Stars)
            </span>
        </div>
    );
};

/* ── Review Detail Modal (GET /api/v1/reviews/{review_id}) ─────── */
const ReviewDetail = ({ review, onClose, onAction, onRefetch, isRefetching, onEdit, onDelete }) => {
    return (
        <div className="ec-modal-overlay" onClick={onClose}>
            <div className="ec-modal" style={{ maxWidth: 580 }} onClick={e => e.stopPropagation()}>
                <div className="ec-modal-header">
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <h3 style={{ fontWeight: 700, fontSize: 16, color: '#111827' }}>Review Details</h3>
                        </div>
                        <p style={{ fontSize: 12, color: '#9ca3af', marginTop: 2 }}>
                            {review.id} · {review.product}
                        </p>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {onRefetch && (
                            <button
                                type="button"
                                className="adm-btn-secondary"
                                onClick={() => onRefetch(review.rawId || review.id)}
                                disabled={isRefetching}
                                style={{ padding: '4px 10px', fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}
                                title="Re-fetch review from server"
                            >
                                <BsArrowClockwise className={isRefetching ? 'spin' : ''} size={11} />
                                <span>Sync</span>
                            </button>
                        )}
                        {onEdit && (
                            <button
                                type="button"
                                className="adm-btn-secondary"
                                onClick={() => {
                                    onClose();
                                    onEdit(review);
                                }}
                                style={{ padding: '4px 10px', fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}
                                title="Edit / Update review"
                            >
                                <BsPencilSquare size={11} />
                                <span>Edit</span>
                            </button>
                        )}
                        {onDelete && (
                            <button
                                type="button"
                                className="adm-btn-secondary"
                                onClick={() => {
                                    onDelete(review.rawId || review.id);
                                }}
                                style={{ padding: '4px 10px', fontSize: 11, display: 'flex', alignItems: 'center', gap: 4, color: '#dc2626' }}
                                title="Delete review"
                            >
                                <BsTrashFill size={11} />
                                <span>Delete</span>
                            </button>
                        )}
                        <button className="ec-modal-close" onClick={onClose}>✕</button>
                    </div>
                </div>

                {/* Customer & Product */}
                <div style={{ background: '#f9fafb', borderRadius: 10, padding: '12px 14px', marginBottom: 14 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div>
                            <p style={{ fontWeight: 600, fontSize: 13, color: '#111827' }}>{review.customer}</p>
                            <p style={{ fontSize: 11, color: '#9ca3af', marginTop: 1 }}>Reviewed on {review.date}</p>
                        </div>
                        <StarRating rating={review.rating} size={14} />
                    </div>
                </div>

                {/* Review content */}
                <div style={{ marginBottom: 14 }}>
                    <p style={{ fontSize: 14, fontWeight: 700, color: '#111827', marginBottom: 6 }}>"{review.title}"</p>
                    <p style={{ fontSize: 13, color: '#4b5563', lineHeight: 1.6, background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                        {review.comment}
                    </p>
                </div>

                {/* Key API Attributes Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 8, marginBottom: 14 }}>
                    <div style={{ background: '#f3f4f6', padding: '8px 10px', borderRadius: 8 }}>
                        <span style={{ fontSize: 10, color: '#6b7280', textTransform: 'uppercase', fontWeight: 700 }}>Review ID</span>
                        <p style={{ fontSize: 13, fontWeight: 700, color: '#111827', margin: '2px 0 0 0' }}>#{review.rawId || review.id}</p>
                    </div>
                    <div style={{ background: '#f3f4f6', padding: '8px 10px', borderRadius: 8 }}>
                        <span style={{ fontSize: 10, color: '#6b7280', textTransform: 'uppercase', fontWeight: 700 }}>Product</span>
                        <p style={{ fontSize: 13, fontWeight: 700, color: '#111827', margin: '2px 0 0 0' }}>{review.product}</p>
                    </div>
                    <div style={{ background: '#f3f4f6', padding: '8px 10px', borderRadius: 8 }}>
                        <span style={{ fontSize: 10, color: '#6b7280', textTransform: 'uppercase', fontWeight: 700 }}>Store</span>
                        <p style={{ fontSize: 13, fontWeight: 700, color: '#111827', margin: '2px 0 0 0' }}>{review.store || (review.store_id ? `Store #${review.store_id}` : '-')}</p>
                    </div>
                    <div style={{ background: '#f3f4f6', padding: '8px 10px', borderRadius: 8 }}>
                        <span style={{ fontSize: 10, color: '#6b7280', textTransform: 'uppercase', fontWeight: 700 }}>Rating</span>
                        <p style={{ fontSize: 13, fontWeight: 700, color: '#f59e0b', margin: '2px 0 0 0' }}>{review.rating} / 5 ★</p>
                    </div>
                </div>

                {review.images > 0 && (
                    <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                        {Array.from({ length: review.images }).map((_, i) => (
                            <div key={i} style={{ width: 64, height: 64, borderRadius: 8, background: '#f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px dashed #d1d5db', fontSize: 11, color: '#9ca3af' }}>
                                IMG {i + 1}
                            </div>
                        ))}
                    </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
                    <span style={{ fontSize: 12, color: '#6b7280' }}>👍 {review.helpful} found this helpful</span>
                    {review.created_at && (
                        <span style={{ fontSize: 11, color: '#9ca3af' }}>· Created: {new Date(review.created_at).toLocaleString()}</span>
                    )}
                </div>

                {/* Moderation Actions */}
                <div>
                    <p style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 8 }}>Moderation Action</p>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {Object.keys(statusCfg).map(s => (
                            <button key={s} onClick={() => { onAction(review.id, s); onClose(); }}
                                style={{ padding: '6px 14px', borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: 'pointer', border: `1.5px solid ${review.status === s ? statusCfg[s].color : '#e5e7eb'}`, background: review.status === s ? statusCfg[s].bg : '#fff', color: review.status === s ? statusCfg[s].color : '#6b7280' }}>
                                {s}
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

/* ── Create Review Modal (POST /api/v1/reviews) ──── */
const CreateReviewModal = ({ isOpen, onClose, onSubmit, isSubmitting, products = [], customers = [], stores = [] }) => {
    const availableProducts = products || [];
    const availableStores = stores || [];
    const availableCustomers = customers || [];
    const [productId, setProductId] = useState(availableProducts[0] ? String(availableProducts[0].id) : '');
    const [storeId, setStoreId] = useState(availableStores[0] ? String(availableStores[0].id) : '1');
    const [customerId, setCustomerId] = useState(availableCustomers[0] ? String(availableCustomers[0].id) : '');
    const [rating, setRating] = useState(5);
    const [comment, setComment] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        if (isOpen) {
            setProductId(availableProducts[0] ? String(availableProducts[0].id) : '');
            setStoreId(availableStores[0] ? String(availableStores[0].id) : '1');
            setCustomerId(availableCustomers[0] ? String(availableCustomers[0].id) : '');
            setRating(5);
            setComment('');
            setError('');
        }
    }, [isOpen, products, customers, stores]);

    if (!isOpen) return null;

    const handleSubmit = (e) => {
        e.preventDefault();
        setError('');

        const pId = parseInt(productId, 10);
        const sId = parseInt(storeId, 10) || 1;
        const cId = parseInt(customerId, 10);
        const r = parseInt(rating, 10);

        if (isNaN(pId) || pId <= 0) {
            setError('Please select a valid product.');
            return;
        }
        if (isNaN(cId) || cId <= 0) {
            setError('Please select a valid customer.');
            return;
        }
        if (isNaN(r) || r < 1 || r > 5) {
            setError('Please select a star rating between 1 and 5.');
            return;
        }
        if (!comment.trim()) {
            setError('Please enter a review comment.');
            return;
        }

        onSubmit({
            product_id: pId,
            store_id: sId,
            customer_id: cId,
            order_id: 1,
            rating: r,
            comment: comment.trim(),
        }, setError);
    };

    return (
        <div className="ec-modal-overlay" onClick={onClose} style={{ zIndex: 1100 }}>
            <div className="ec-modal" style={{ maxWidth: 520 }} onClick={e => e.stopPropagation()}>
                <div className="ec-modal-header">
                    <div>
                        <h3 style={{ fontWeight: 700, fontSize: 16, color: '#111827', display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontSize: 18 }}>⭐</span> Create Review
                        </h3>
                    </div>
                    <button className="ec-modal-close" onClick={onClose} disabled={isSubmitting}>✕</button>
                </div>

                {error && (
                    <div style={{
                        margin: '12px 0',
                        padding: '10px 14px',
                        borderRadius: 8,
                        background: '#fef2f2',
                        border: '1px solid #fecaca',
                        color: '#b91c1c',
                        fontSize: 12,
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 8,
                        lineHeight: 1.4
                    }}>
                        <BsExclamationTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                        <div>{error}</div>
                    </div>
                )}

                <form onSubmit={handleSubmit}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, margin: '14px 0' }}>
                        {/* Product Name */}
                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 5 }}>
                                Product Name <span style={{ color: '#ef4444' }}>*</span>
                            </label>
                            <select
                                className="ec-input"
                                style={{ width: '100%', height: 38, cursor: 'pointer' }}
                                value={productId}
                                onChange={e => setProductId(e.target.value)}
                                required
                            >
                                <option value="" disabled>Select a product...</option>
                                {availableProducts.map(p => (
                                    <option key={p.id} value={p.id}>
                                        {p.name || p.title || p.product_name || `Product #${p.id}`}
                                    </option>
                                ))}
                            </select>
                            <span style={{ fontSize: 11, color: '#9ca3af', marginTop: 3, display: 'block' }}>
                                Select the product for this review
                            </span>
                        </div>

                        {/* Store */}
                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 5 }}>
                                Store <span style={{ color: '#ef4444' }}>*</span>
                            </label>
                            <select
                                className="ec-input"
                                style={{ width: '100%', height: 38, cursor: 'pointer' }}
                                value={storeId}
                                onChange={e => setStoreId(e.target.value)}
                                required
                            >
                                <option value="" disabled>Select a store...</option>
                                {availableStores.map(s => (
                                    <option key={s.id} value={s.id}>
                                        {s.name || s.store_name || `Store #${s.id}`}
                                    </option>
                                ))}
                            </select>
                            <span style={{ fontSize: 11, color: '#9ca3af', marginTop: 3, display: 'block' }}>
                                Store location for this product review
                            </span>
                        </div>

                        {/* Customer Name */}
                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 5 }}>
                                Customer Name <span style={{ color: '#ef4444' }}>*</span>
                            </label>
                            <select
                                className="ec-input"
                                style={{ width: '100%', height: 38, cursor: 'pointer' }}
                                value={customerId}
                                onChange={e => setCustomerId(e.target.value)}
                                required
                            >
                                <option value="" disabled>Select a customer...</option>
                                {availableCustomers.map(c => {
                                    const cName = c.full_name || c.name || `Customer`;
                                    const cPhone = c.phone || c.mobile || '';
                                    return (
                                        <option key={c.id} value={c.id}>
                                            {cName}{cPhone ? ` (${cPhone})` : ''}
                                        </option>
                                    );
                                })}
                            </select>
                            <span style={{ fontSize: 11, color: '#9ca3af', marginTop: 3, display: 'block' }}>
                                Select the customer who purchased the product
                            </span>
                        </div>

                        {/* Rating */}
                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 6 }}>
                                Rating <span style={{ color: '#ef4444' }}>*</span>
                            </label>
                            <InteractiveStarPicker value={rating} onChange={setRating} />
                        </div>

                        {/* Comment */}
                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 5 }}>
                                Comment <span style={{ color: '#ef4444' }}>*</span>
                            </label>
                            <textarea
                                className="ec-input"
                                rows={3}
                                style={{ resize: 'vertical' }}
                                value={comment}
                                onChange={e => setComment(e.target.value)}
                                placeholder="Good product quality and fast delivery"
                                required
                            />
                        </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
                        <button
                            type="button"
                            className="adm-btn-secondary"
                            onClick={onClose}
                            disabled={isSubmitting}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="adm-btn-primary"
                            disabled={isSubmitting}
                            style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                        >
                            {isSubmitting ? (
                                <>
                                    <BsArrowClockwise className="spin" size={14} /> Submitting...
                                </>
                            ) : (
                                <>
                                    <BsCheckLg size={14} /> Create Review
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

/* ── Update Review Modal (PATCH /api/v1/reviews/{review_id} & DELETE) ──── */
const UpdateReviewModal = ({ isOpen, onClose, review, onSubmit, onDelete, isSubmitting, isDeleting }) => {
    const [reviewId, setReviewId] = useState('3');
    const [rating, setRating] = useState(4);
    const [comment, setComment] = useState('Good product quality and fast delivery');
    const [error, setError] = useState('');

    useEffect(() => {
        if (isOpen) {
            if (review) {
                const rNum = String(review.rawId || review.id || '3').replace(/\D/g, '');
                setReviewId(rNum || '3');
                setRating(Number(review.rating) || 4);
                setComment(review.comment || 'Good product quality and fast delivery');
            } else {
                setReviewId('3');
                setRating(4);
                setComment('Good product quality and fast delivery');
            }
            setError('');
        }
    }, [isOpen, review]);

    if (!isOpen) return null;

    const handleSubmit = (e) => {
        e.preventDefault();
        setError('');

        const rId = parseInt(reviewId, 10);
        const r = parseInt(rating, 10);

        if (isNaN(rId) || rId <= 0) {
            setError('Please enter a valid Review ID.');
            return;
        }
        if (isNaN(r) || r < 1 || r > 5) {
            setError('Please select a star rating between 1 and 5.');
            return;
        }
        if (!comment.trim()) {
            setError('Please enter a review comment.');
            return;
        }

        onSubmit({
            review_id: rId,
            rating: r,
            comment: comment.trim(),
        }, setError);
    };

    return (
        <div className="ec-modal-overlay" onClick={onClose} style={{ zIndex: 1100 }}>
            <div className="ec-modal" style={{ maxWidth: 520 }} onClick={e => e.stopPropagation()}>
                <div className="ec-modal-header">
                    <div>
                        <h3 style={{ fontWeight: 700, fontSize: 16, color: '#111827', display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontSize: 18 }}>✏️</span> Update Review
                        </h3>
                        <p style={{ fontSize: 12, color: '#9ca3af', marginTop: 2 }}>
                            Modify customer review status and details
                        </p>
                    </div>
                    <button className="ec-modal-close" onClick={onClose} disabled={isSubmitting}>✕</button>
                </div>

                {error && (
                    <div style={{
                        margin: '12px 0',
                        padding: '10px 14px',
                        borderRadius: 8,
                        background: '#fef2f2',
                        border: '1px solid #fecaca',
                        color: '#b91c1c',
                        fontSize: 12,
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 8,
                        lineHeight: 1.4
                    }}>
                        <BsExclamationTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                        <div>{error}</div>
                    </div>
                )}

                <form onSubmit={handleSubmit}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, margin: '14px 0' }}>
                        {/* Review ID */}
                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 5 }}>
                                Review ID <span style={{ color: '#ef4444' }}>*</span>
                            </label>
                            <input
                                type="number"
                                className="ec-input"
                                style={{ width: 120 }}
                                value={reviewId}
                                onChange={e => setReviewId(e.target.value)}
                                placeholder="e.g. 3"
                                required
                                min="1"
                            />
                            <span style={{ fontSize: 11, color: '#9ca3af', marginTop: 3, display: 'block' }}>
                                Target Review ID to update via PATCH (e.g. 3)
                            </span>
                        </div>

                        {/* Rating */}
                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 6 }}>
                                Rating <span style={{ color: '#ef4444' }}>*</span>
                            </label>
                            <InteractiveStarPicker value={rating} onChange={setRating} />
                        </div>

                        {/* Comment */}
                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 5 }}>
                                Comment <span style={{ color: '#ef4444' }}>*</span>
                            </label>
                            <textarea
                                className="ec-input"
                                rows={3}
                                style={{ resize: 'vertical' }}
                                value={comment}
                                onChange={e => setComment(e.target.value)}
                                placeholder="Good product quality and fast delivery"
                                required
                            />
                        </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 20 }}>
                        {onDelete ? (
                            <button
                                type="button"
                                onClick={() => {
                                    onDelete(reviewId);
                                }}
                                disabled={isSubmitting || isDeleting}
                                style={{
                                    padding: '7px 14px',
                                    borderRadius: 8,
                                    border: '1px solid #fecaca',
                                    background: '#fef2f2',
                                    color: '#dc2626',
                                    fontWeight: 600,
                                    fontSize: 12,
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6
                                }}
                                title="Delete Review"
                            >
                                <BsTrashFill size={12} /> {isDeleting ? 'Deleting...' : 'Delete Review'}
                            </button>
                        ) : <div />}

                        <div style={{ display: 'flex', gap: 10 }}>
                            <button
                                type="button"
                                className="adm-btn-secondary"
                                onClick={onClose}
                                disabled={isSubmitting || isDeleting}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="adm-btn-primary"
                                disabled={isSubmitting || isDeleting}
                                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                            >
                                {isSubmitting ? (
                                    <>
                                        <BsArrowClockwise className="spin" size={14} /> Updating...
                                    </>
                                ) : (
                                    <>
                                        <BsCheckLg size={14} /> Update Review
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
};

/* ── Main Component ──────────────────── */
const ReviewManagement = () => {
    const [reviews, setReviews] = useState([]);
    const [search, setSearch] = useState('');
    const [filterStatus, setFilterStatus] = useState('All');
    const [filterRating, setFilterRating] = useState('All');
    const [filterProduct, setFilterProduct] = useState('All');
    const [filterStore, setFilterStore] = useState('All');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
    const [paginationMeta, setPaginationMeta] = useState({ total: 0, page: 1, page_size: DEFAULT_PAGE_SIZE, total_pages: 1 });
    const [apiCounts, setApiCounts] = useState(null);
    const [selected, setSelected] = useState(null);

    // Modal and API state
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [showUpdateModal, setShowUpdateModal] = useState(false);
    const [editingReview, setEditingReview] = useState(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isUpdating, setIsUpdating] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [isFetchingSingle, setIsFetchingSingle] = useState(false);
    const [apiSuccess, setApiSuccess] = useState('');
    const [apiError, setApiError] = useState('');
    const [products, setProducts] = useState([]);
    const [stores, setStores] = useState([]);
    const [customers, setCustomers] = useState([]);
    const listEndpointUnsupportedRef = useRef(false);
    const inFlightReviewsRef = useRef({ key: null, promise: null });
    const productsRef = useRef(products);
    productsRef.current = products;

    // Helper to unwrap nested { data: { ... } } API envelopes
    const unwrapApiPayload = (data) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return data;
        if (data.data && typeof data.data === 'object' && !Array.isArray(data.data)) {
            return data.data;
        }
        return data;
    };

    // Helper to extract list from API response (supports nested { data: { items/reviews/... } } envelopes)
    const extractReviewList = (data) => {
        if (!data) return [];
        if (Array.isArray(data)) return data;
        if (Array.isArray(data.items)) return data.items;
        if (Array.isArray(data.data)) return data.data;
        if (Array.isArray(data.results)) return data.results;
        if (Array.isArray(data.reviews)) return data.reviews;
        if (data.data && typeof data.data === 'object') {
            const inner = extractReviewList(data.data);
            if (inner.length > 0) return inner;
        }
        if (typeof data === 'object' && (data.id !== undefined || data.product_id !== undefined || data.rating !== undefined)) {
            return [data];
        }
        if (typeof data === 'object') {
            const firstArray = Object.values(data).find(Array.isArray);
            if (firstArray) return firstArray;
        }
        return [];
    };

    // Helper to extract a single review object from API response
    const extractSingleReview = (data) => {
        if (!data) return null;
        if (data.data && typeof data.data === 'object' && !Array.isArray(data.data)) {
            return data.data;
        }
        if (data.review && typeof data.review === 'object') {
            return data.review;
        }
        if (Array.isArray(data)) {
            return data[0] || null;
        }
        if (Array.isArray(data?.data)) {
            return data.data[0] || null;
        }
        if (typeof data === 'object' && (data.id !== undefined || data.comment !== undefined || data.rating !== undefined)) {
            return data;
        }
        return null;
    };

    // Helper to fetch a single review by review_id (GET /api/v1/reviews/{review_id})
    const fetchReviewByIdApi = async (rId) => {
        try {
            const res1 = await apiClient.get(`/reviews/${rId}`);
            if (res1?.data && !(res1.data.success === false && res1.data.message)) {
                return { data: res1.data, error: null };
            }
            return { data: null, error: null };
        } catch (e1) {
            return { data: null, error: e1 };
        }
    };

    // Handler to get a single review by review_id (GET /api/v1/reviews/{review_id})
    const handleGetReviewById = async (targetReviewId) => {
        const rawIdNum = parseInt(String(targetReviewId).replace(/\D/g, ''), 10);
        const rId = rawIdNum || String(targetReviewId).trim();
        if (!rId) return;

        setIsFetchingSingle(true);
        setApiError('');

        const { data, error } = await fetchReviewByIdApi(rId);
        const single = extractSingleReview(data);

        if (single) {
            const formatted = formatReviewItem(single);
            if (products.length > 0 && formatted.product_id && formatted.product.startsWith('Product #')) {
                const matched = products.find(p => String(p.id) === String(formatted.product_id));
                if (matched) formatted.product = matched.name || matched.title || formatted.product;
            }
            if (stores.length > 0 && formatted.store_id && (!formatted.store || formatted.store.startsWith('Store #'))) {
                const matched = stores.find(s => String(s.id) === String(formatted.store_id));
                if (matched) formatted.store = matched.name || matched.store_name || formatted.store;
            }
            if (customers.length > 0 && formatted.customer_id && formatted.customer.startsWith('Customer #')) {
                const matched = customers.find(c => String(c.id) === String(formatted.customer_id));
                if (matched) formatted.customer = matched.full_name || matched.name || formatted.customer;
            }

            setReviews(prev => {
                const filtered = prev.filter(r => String(r.rawId || r.id) !== String(formatted.rawId || formatted.id));
                return [formatted, ...filtered];
            });

            setSelected(formatted);
        } else if (error) {
            setApiError(extractApiError(error, `Failed to load review #${rId}.`));
        }

        setIsFetchingSingle(false);
    };

    // Fetch reviews list from API with product-reviews fallback when GET /reviews returns 404/405
    const fetchReviews = useCallback(async (overrides = {}) => {
        setIsLoading(true);
        setApiError('');

        const activeProduct = overrides.product_id !== undefined ? overrides.product_id : filterProduct;
        const activeStore = overrides.store_id !== undefined ? overrides.store_id : filterStore;
        const activeRating = overrides.rating !== undefined ? overrides.rating : filterRating;
        const activeStatus = overrides.status !== undefined ? overrides.status : filterStatus;
        const activePage = overrides.page !== undefined ? overrides.page : page;
        const activePageSize = overrides.page_size !== undefined ? overrides.page_size : pageSize;

        const params = {
            page: activePage,
            page_size: activePageSize,
        };
        if (activeProduct && activeProduct !== 'All') {
            params.product_id = Number(activeProduct);
        }
        if (activeStore && activeStore !== 'All') {
            params.store_id = Number(activeStore);
        }
        if (activeRating && activeRating !== 'All') {
            params.rating = Number(activeRating);
        }
        if (activeStatus && activeStatus !== 'All') {
            params.status = String(activeStatus).toLowerCase();
        }

        const requestKey = JSON.stringify(params);

        const runRequest = async () => {
            let responseData = null;
            let unsupported = listEndpointUnsupportedRef.current;

            if (!unsupported) {
                try {
                    const res = await apiClient.get('/reviews', { params });
                    if (res?.data?.success === false && res?.data?.message) {
                        throw new Error(res.data.message);
                    }
                    if (res?.data) {
                        responseData = res.data;
                    }
                } catch (err) {
                    const st = err?.response?.status;
                    if (st === 404 || st === 405) {
                        listEndpointUnsupportedRef.current = true;
                        unsupported = true;
                    } else {
                        throw err;
                    }
                }
            }

            if (unsupported && !responseData) {
                if (activeProduct && activeProduct !== 'All') {
                    const prodRevRes = await apiClient.get(`/reviews/product/${Number(activeProduct)}`);
                    responseData = prodRevRes?.data || [];
                } else {
                    let prodCandidates = productsRef.current;
                    if (!prodCandidates || prodCandidates.length === 0) {
                        const pRes = await apiClient.get('/products', { params: { page_size: 50 } }).catch(() => null);
                        const pRaw = unwrapApiPayload(pRes?.data);
                        prodCandidates = Array.isArray(pRaw)
                            ? pRaw
                            : (pRaw?.items || pRaw?.data || pRaw?.products || pRaw?.results || []);
                    }
                    const slice = (Array.isArray(prodCandidates) ? prodCandidates : []).filter(p => p?.id != null).slice(0, 25);
                    if (slice.length > 0) {
                        const settled = await Promise.allSettled(
                            slice.map(p => apiClient.get(`/reviews/product/${p.id}`))
                        );
                        const merged = [];
                        const seenIds = new Set();
                        settled.forEach(s => {
                            if (s.status === 'fulfilled' && s.value?.data) {
                                extractReviewList(s.value.data).forEach((rev, idx) => {
                                    const dedupeKey = rev?.id != null ? `id:${rev.id}` : `idx:${merged.length}:${idx}`;
                                    if (!seenIds.has(dedupeKey)) {
                                        seenIds.add(dedupeKey);
                                        merged.push(rev);
                                    }
                                });
                            }
                        });
                        responseData = merged;
                    }
                }
            }
            return { responseData, usedFallback: unsupported };
        };

        try {
            let reqPromise;
            if (inFlightReviewsRef.current.key === requestKey && inFlightReviewsRef.current.promise) {
                reqPromise = inFlightReviewsRef.current.promise;
            } else {
                reqPromise = runRequest().finally(() => {
                    if (inFlightReviewsRef.current.key === requestKey) {
                        inFlightReviewsRef.current = { key: null, promise: null };
                    }
                });
                inFlightReviewsRef.current = { key: requestKey, promise: reqPromise };
            }

            const { responseData, usedFallback } = await reqPromise;

            if (responseData) {
                const payload = unwrapApiPayload(responseData);
                const list = extractReviewList(responseData);
                let mapped = list.map(formatReviewItem);

                if (usedFallback) {
                    if (activeStore && activeStore !== 'All') {
                        mapped = mapped.filter(r => String(r.store_id) === String(activeStore));
                    }
                    if (activeRating && activeRating !== 'All') {
                        mapped = mapped.filter(r => Number(r.rating) === Number(activeRating));
                    }
                    if (activeStatus && activeStatus !== 'All') {
                        mapped = mapped.filter(r => String(r.status).toLowerCase() === String(activeStatus).toLowerCase());
                    }
                }

                setReviews(mapped);

                const countsObj = (!Array.isArray(payload) && payload?.counts && typeof payload.counts === 'object')
                    ? payload.counts
                    : (!Array.isArray(responseData) && responseData?.counts && typeof responseData.counts === 'object' ? responseData.counts : null);
                if (countsObj) {
                    setApiCounts({
                        total: Number(countsObj.total ?? mapped.length),
                        approved: Number(countsObj.approved ?? 0),
                        pending: Number(countsObj.pending ?? 0),
                        rejected: Number(countsObj.rejected ?? 0),
                        hidden: Number(countsObj.hidden ?? 0),
                    });
                } else {
                    setApiCounts(null);
                }

                setPaginationMeta({
                    total: Number((!Array.isArray(payload) && payload?.total) ?? (!Array.isArray(responseData) && responseData?.total) ?? mapped.length),
                    page: Number((!Array.isArray(payload) && payload?.page) ?? (!Array.isArray(responseData) && responseData?.page) ?? activePage),
                    page_size: Number((!Array.isArray(payload) && payload?.page_size) ?? (!Array.isArray(responseData) && responseData?.page_size) ?? activePageSize),
                    total_pages: Number((!Array.isArray(payload) && payload?.total_pages) ?? (!Array.isArray(responseData) && responseData?.total_pages) ?? 1),
                });
            }
        } catch (err) {
            setApiError(extractApiError(err, 'Failed to fetch reviews from server.'));
        } finally {
            setIsLoading(false);
        }
    }, [filterProduct, filterStore, filterRating, filterStatus, page, pageSize]);

    // Fetch products, stores, and customers for filter & modal dropdown options
    const fetchDropdownOptions = useCallback(async () => {
        const [prodRes, storeRes, custRes] = await Promise.allSettled([
            apiClient.get('/products', { params: { page_size: 100 } }),
            apiClient.get('/stores/'),
            apiClient.get('/customers', { params: { limit: 100 } }),
        ]);

        if (prodRes.status === 'fulfilled' && prodRes.value?.data) {
            const d = unwrapApiPayload(prodRes.value.data);
            const pList = Array.isArray(d) ? d : d?.items || d?.data || d?.products || d?.results || [];
            if (Array.isArray(pList) && pList.length > 0) setProducts(pList);
        }
        if (storeRes.status === 'fulfilled' && storeRes.value?.data) {
            const d = unwrapApiPayload(storeRes.value.data);
            const sList = Array.isArray(d) ? d : d?.items || d?.data || d?.stores || [];
            if (Array.isArray(sList) && sList.length > 0) setStores(sList);
        }
        if (custRes.status === 'fulfilled' && custRes.value?.data) {
            const d = unwrapApiPayload(custRes.value.data);
            const cList = Array.isArray(d) ? d : d?.data || d?.items || d?.customers || [];
            if (Array.isArray(cList) && cList.length > 0) setCustomers(cList);
        }
    }, []);

    // Fetch dropdown options once on mount
    useEffect(() => {
        fetchDropdownOptions();
    }, [fetchDropdownOptions]);

    // Fetch reviews list whenever filters or pagination change
    useEffect(() => {
        fetchReviews();
    }, [fetchReviews]);

    // Enrich review labels when products, stores, or customers are loaded
    useEffect(() => {
        if (products.length > 0 || stores.length > 0 || customers.length > 0) {
            setReviews(prev => prev.map(r => {
                let updated = { ...r };
                if (r.product_id && (r.product.startsWith('Product #') || !r.product)) {
                    const match = products.find(p => String(p.id) === String(r.product_id));
                    if (match) updated.product = match.name || match.title || r.product;
                }
                if (r.store_id && (!r.store || r.store.startsWith('Store #'))) {
                    const match = stores.find(s => String(s.id) === String(r.store_id));
                    if (match) updated.store = match.name || match.store_name || r.store;
                }
                if (r.customer_id && (r.customer.startsWith('Customer #') || !r.customer)) {
                    const match = customers.find(c => String(c.id) === String(r.customer_id));
                    if (match) updated.customer = match.full_name || match.name || r.customer;
                }
                return updated;
            }));
        }
    }, [products, stores, customers]);

    // Handle Create Review Submission (POST /api/v1/reviews)
    const handleCreateReview = async (formData, setModalError) => {
        setIsSubmitting(true);
        setApiError('');
        setApiSuccess('');

        const payload = {
            product_id: Number(formData.product_id),
            store_id: Number(formData.store_id || 1),
            customer_id: Number(formData.customer_id || 1),
            order_id: Number(formData.order_id || 1),
            rating: Number(formData.rating || 5),
            comment: String(formData.comment || '').trim(),
        };

        let createdData = null;
        let lastError = null;

        // Primary: configured apiClient (POST /reviews, maps to /api/v1/reviews)
        try {
            const res1 = await apiClient.post('/reviews', payload);
            if (res1?.data) {
                createdData = res1.data?.data || res1.data;
            }
        } catch (err1) {
            lastError = err1;
        }

        if (createdData) {
            const matchedProd = products.find(p => String(p.id) === String(payload.product_id));
            const matchedStore = stores.find(s => String(s.id) === String(payload.store_id));
            const matchedCust = customers.find(c => String(c.id) === String(payload.customer_id));

            const newReviewObj = formatReviewItem({
                ...createdData,
                product_id: payload.product_id,
                store_id: payload.store_id,
                customer_id: payload.customer_id,
                product: createdData.product_name || matchedProd?.name || matchedProd?.title || `Product #${payload.product_id}`,
                store: createdData.store_name || matchedStore?.name || matchedStore?.store_name || `Store #${payload.store_id}`,
                customer: createdData.customer_name || matchedCust?.full_name || matchedCust?.name || `Customer #${payload.customer_id}`,
                rating: createdData.rating || payload.rating,
                comment: createdData.comment || payload.comment,
                status: createdData.status || 'Approved',
            });

            setReviews(prev => {
                const filtered = prev.filter(r => r.rawId !== newReviewObj.rawId && r.id !== newReviewObj.id);
                return [newReviewObj, ...filtered];
            });

            setApiSuccess(`Review #${newReviewObj.rawId || newReviewObj.id} created successfully!`);
            setShowCreateModal(false);
            setTimeout(() => setApiSuccess(''), 5000);
            setIsSubmitting(false);

            // Re-fetch list reviews from API to keep synchronized
            fetchReviews();
        } else {
            setIsSubmitting(false);
            const errString = extractApiError(lastError, 'Failed to create review. Please check server connection.');
            if (setModalError) {
                setModalError(`API Error: ${errString}`);
            } else {
                setApiError(`Failed to create review: ${errString}`);
            }
        }
    };

    // Helper to send PATCH /api/v1/reviews/{review_id}
    const updateReviewApi = async (rId, payload) => {
        try {
            const res1 = await apiClient.patch(`/reviews/${rId}`, payload);
            if (res1?.data && !(res1.data.success === false && res1.data.message)) {
                return { data: res1.data, error: null };
            }
            return { data: null, error: null };
        } catch (e1) {
            return { data: null, error: e1 };
        }
    };

    // Open Update Modal
    const handleOpenUpdateModal = (reviewToEdit) => {
        setEditingReview(reviewToEdit || selected || (reviews.length > 0 ? reviews[0] : null));
        setShowUpdateModal(true);
    };

    // Handler to execute review update (PATCH /api/v1/reviews/{review_id})
    const handleUpdateReview = async (formData, setModalError) => {
        setIsUpdating(true);
        setApiError('');
        setApiSuccess('');

        const rawId = formData.review_id;
        const payload = {
            rating: Number(formData.rating),
            comment: String(formData.comment).trim(),
        };

        const { data, error } = await updateReviewApi(rawId, payload);
        const updated = extractSingleReview(data);

        if (updated || data) {
            const updatedItem = updated || data;
            const formatted = formatReviewItem({
                ...updatedItem,
                rating: updatedItem.rating || payload.rating,
                comment: updatedItem.comment || payload.comment,
            });

            // Match product & customer names
            if (products.length > 0 && formatted.product_id) {
                const matched = products.find(p => String(p.id) === String(formatted.product_id));
                if (matched) formatted.product = matched.name || matched.title || formatted.product;
            }
            if (customers.length > 0 && formatted.customer_id) {
                const matched = customers.find(c => String(c.id) === String(formatted.customer_id));
                if (matched) formatted.customer = matched.full_name || matched.name || formatted.customer;
            }

            setReviews(prev => prev.map(r => {
                if (String(r.rawId || r.id) === String(formatted.rawId || formatted.id) || String(r.rawId || r.id) === String(rawId)) {
                    return { ...r, ...formatted };
                }
                return r;
            }));

            // Update selected review if currently viewing it in modal
            if (selected && (String(selected.rawId || selected.id) === String(formatted.rawId || formatted.id) || String(selected.rawId || selected.id) === String(rawId))) {
                setSelected(prev => ({ ...prev, ...formatted }));
            }

            setApiSuccess(`Review #${formatted.rawId || rawId} updated successfully!`);
            setShowUpdateModal(false);
            setTimeout(() => setApiSuccess(''), 5000);
            setIsUpdating(false);
            fetchReviews();
            return true;
        } else {
            setIsUpdating(false);
            const errString = extractApiError(error, 'Failed to update review. Please check server connection.');
            if (setModalError) {
                setModalError(`API Error: ${errString}`);
            } else {
                setApiError(`Failed to update review #${rawId}: ${errString}`);
            }
            return false;
        }
    };

    // Build deduplicated Product and Store dropdown options from API lists + loaded reviews
    const productFilterOptions = (() => {
        const map = new Map();
        (products || []).forEach(p => {
            if (p && p.id != null) {
                map.set(String(p.id), p.name || p.title || p.product_name || `Product #${p.id}`);
            }
        });
        reviews.forEach(r => {
            if (r.product_id != null && !map.has(String(r.product_id))) {
                map.set(String(r.product_id), r.product || `Product #${r.product_id}`);
            }
        });
        return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
    })();

    const storeFilterOptions = (() => {
        const map = new Map();
        (stores || []).forEach(s => {
            if (s && s.id != null) {
                map.set(String(s.id), s.name || s.store_name || `Store #${s.id}`);
            }
        });
        reviews.forEach(r => {
            if (r.store_id != null && !map.has(String(r.store_id))) {
                map.set(String(r.store_id), r.store || `Store #${r.store_id}`);
            }
        });
        return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
    })();

    // Exact count breakdown from API response (fallback to loaded reviews)
    const counts = {
        all: apiCounts ? apiCounts.total : reviews.length,
        approved: apiCounts ? apiCounts.approved : reviews.filter(r => r.status === 'Approved').length,
        pending: apiCounts ? apiCounts.pending : reviews.filter(r => r.status === 'Pending').length,
        rejected: apiCounts ? apiCounts.rejected : reviews.filter(r => r.status === 'Rejected').length,
        hidden: apiCounts ? apiCounts.hidden : reviews.filter(r => r.status === 'Hidden').length,
    };

    const filtered = useMemo(() => reviews.filter(r => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return String(r.product || '').toLowerCase().includes(q) ||
            String(r.store || '').toLowerCase().includes(q) ||
            String(r.customer || '').toLowerCase().includes(q) ||
            String(r.title || '').toLowerCase().includes(q) ||
            String(r.comment || '').toLowerCase().includes(q) ||
            String(r.id || '').toLowerCase().includes(q) ||
            String(r.rawId || '').toLowerCase().includes(q);
    }), [reviews, search]);

    const totalPages = Math.max(1, paginationMeta.total_pages || Math.ceil((paginationMeta.total || filtered.length) / pageSize));
    const currentPage = Math.min(page, totalPages);
    const paginated = filtered.length > pageSize ? filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize) : filtered;

    const handleAction = async (id, newStatus) => {
        const targetReview = reviews.find(r => r.id === id || r.rawId === id);
        const rawId = targetReview?.rawId || parseInt(String(id).replace(/\D/g, ''), 10) || id;
        const previousStatus = targetReview?.status;

        setReviews(prev => prev.map(r => (r.id === id || r.rawId === rawId) ? { ...r, status: newStatus } : r));
        if (selected && (selected.id === id || selected.rawId === rawId)) {
            setSelected(prev => prev ? { ...prev, status: newStatus } : null);
        }

        try {
            await apiClient.patch(`/reviews/${rawId}/status`, { status: String(newStatus).toLowerCase() });
            setApiSuccess(`Review #${rawId} status updated to ${newStatus}!`);
            setTimeout(() => setApiSuccess(''), 4000);
            fetchReviews();
        } catch (err) {
            const st = err?.response?.status;
            if (st === 404 || st === 405) {
                setApiSuccess(`Review #${rawId} status updated locally to ${newStatus}.`);
                setTimeout(() => setApiSuccess(''), 4000);
            } else {
                if (previousStatus) {
                    setReviews(prev => prev.map(r => (r.id === id || r.rawId === rawId) ? { ...r, status: previousStatus } : r));
                    if (selected && (selected.id === id || selected.rawId === rawId)) {
                        setSelected(prev => prev ? { ...prev, status: previousStatus } : null);
                    }
                }
                setApiError(extractApiError(err, `Failed to update review #${rawId} status.`));
            }
        }
    };

    // Helper to send DELETE /api/v1/reviews/{review_id}
    const deleteReviewApi = async (rId) => {
        try {
            const res1 = await apiClient.delete(`/reviews/${rId}`);
            if (res1.status >= 200 && res1.status < 300 && !(res1.data?.success === false && res1.data?.message === 'Not authenticated')) {
                return { success: true, data: res1.data };
            }
            return { success: false, error: new Error('Unexpected response while deleting review.') };
        } catch (e1) {
            return { success: false, error: e1 };
        }
    };

    const handleDelete = async (targetId) => {
        const rawIdNum = parseInt(String(targetId).replace(/\D/g, ''), 10);
        const rId = rawIdNum || String(targetId).trim();
        if (!rId) return;

        if (!window.confirm(`Are you sure you want to delete Review #${rId}?`)) {
            return;
        }

        setIsDeleting(true);
        setApiError('');
        setApiSuccess('');

        const { success, error } = await deleteReviewApi(rId);

        if (success) {
            setReviews(prev => prev.filter(r => String(r.rawId || r.id) !== String(rId) && String(r.id) !== String(targetId)));

            if (selected && (String(selected.rawId || selected.id) === String(rId) || String(selected.id) === String(targetId))) {
                setSelected(null);
            }
            if (showUpdateModal) {
                setShowUpdateModal(false);
            }

            setApiSuccess(`Review #${rId} deleted successfully!`);
            fetchReviews();
            setTimeout(() => setApiSuccess(''), 5000);
        } else {
            setApiError(extractApiError(error, `Failed to delete Review #${rId}.`));
        }
        setIsDeleting(false);
    };

    const avgRating = reviews.length === 0
        ? '0.0'
        : (reviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / reviews.length).toFixed(1);

    const kpis = [
        { label: 'Total Reviews', value: counts.all, color: '#6366f1', bg: '#eef2ff', icon: '💬', badge: 'Total' },
        { label: 'Approved Reviews', value: counts.approved, color: '#10b981', bg: '#ecfdf5', icon: '✅', badge: 'Approved' },
        { label: 'Pending Review', value: counts.pending, color: '#f59e0b', bg: '#fffbeb', icon: '⏳', badge: 'Pending' },
        { label: 'Rejected Reviews', value: counts.rejected, color: '#ef4444', bg: '#fef2f2', icon: '❌', badge: 'Rejected' },
        { label: 'Hidden Reviews', value: counts.hidden, color: '#6b7280', bg: '#f3f4f6', icon: '🙈', badge: 'Hidden' },
        { label: 'Avg. Rating', value: `${avgRating} ★`, color: '#f59e0b', bg: '#fffbeb', icon: '⭐', badge: 'Score' },
    ];

    const resetFilters = () => {
        setSearch('');
        setFilterStatus('All');
        setFilterRating('All');
        setFilterProduct('All');
        setFilterStore('All');
        setPage(1);
    };

    const isFiltered = search !== '' || filterStatus !== 'All' || filterRating !== 'All' || filterProduct !== 'All' || filterStore !== 'All';

    return (
        <div className="dash-page ec-page">
            <style>{`
                @keyframes spinAnimation { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
                .spin { animation: spinAnimation 1s linear infinite; }
            `}</style>

            {/* Header */}
            <div className="adm-page-header">
                <div>
                    <h1 className="adm-page-title">💬 Reviews & Ratings</h1>
                    <p className="adm-page-sub">Moderate customer product and store reviews</p>
                </div>
                <div className="adm-header-actions">
                    <button
                        className="adm-btn-primary"
                        onClick={() => setShowCreateModal(true)}
                        title="Add review"
                    >
                        <BsPlus size={16} /> Add
                    </button>
                </div>
            </div>

            {/* Alert Notifications */}
            {apiSuccess && (
                <div style={{
                    padding: '12px 16px',
                    borderRadius: 10,
                    background: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    color: '#065f46',
                    fontSize: 13,
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 16
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <BsCheckCircleFill size={16} color="#10b981" />
                        <span>{apiSuccess}</span>
                    </div>
                    <button onClick={() => setApiSuccess('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#065f46', fontSize: 14 }}>✕</button>
                </div>
            )}
            {apiError && (
                <div style={{
                    padding: '12px 16px',
                    borderRadius: 10,
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: '#991b1b',
                    fontSize: 13,
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 16
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <BsExclamationTriangle size={16} color="#ef4444" />
                        <span>{apiError}</span>
                    </div>
                    <button onClick={() => setApiError('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#991b1b', fontSize: 14 }}>✕</button>
                </div>
            )}


            {/* KPI Metric Overview Cards */}
            <div className="ec-kpi-row--compact">
                {kpis.map((k, i) => (
                    <div
                        key={i}
                        className="ec-kpi-card"
                    >
                        <div className="ec-kpi-top">
                            <span style={{ fontSize: 18 }}>{k.icon}</span>
                            <span style={{
                                fontSize: 10, fontWeight: 700, color: k.color, background: k.bg,
                                padding: '2px 8px', borderRadius: 20
                            }}>
                                {k.badge}
                            </span>
                        </div>
                        <p className="ec-kpi-label">{k.label}</p>
                        <p className="ec-kpi-value" style={{ color: k.color }}>{k.value}</p>
                    </div>
                ))}
            </div>

            {/* Status Quick-Tabs */}
            <div className="ec-tabs-scroll" style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12 }}>
                {[
                    { key: 'All', label: 'All Reviews', count: counts.all, color: '#6366f1', bg: '#eef2ff' },
                    { key: 'Approved', label: 'Approved', count: counts.approved, color: '#10b981', bg: '#ecfdf5' },
                    { key: 'Pending', label: 'Pending', count: counts.pending, color: '#f59e0b', bg: '#fffbeb' },
                    { key: 'Rejected', label: 'Rejected', count: counts.rejected, color: '#ef4444', bg: '#fef2f2' },
                    { key: 'Hidden', label: 'Hidden', count: counts.hidden, color: '#6b7280', bg: '#f3f4f6' },
                ].map(t => {
                    const isActive = filterStatus === t.key;
                    return (
                        <button
                            key={t.key}
                            onClick={() => { setFilterStatus(t.key); setPage(1); }}
                            style={{
                                flex: 1, minWidth: 115, padding: '11px 14px', border: 'none', cursor: 'pointer',
                                background: isActive ? t.bg : 'transparent',
                                borderBottom: isActive ? `3px solid ${t.color}` : '3px solid transparent',
                                fontWeight: isActive ? 700 : 500,
                                fontSize: 13,
                                color: isActive ? t.color : '#6b7280',
                                transition: 'all 0.15s',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                                whiteSpace: 'nowrap',
                            }}
                        >
                            <span>{t.label}</span>
                            <span style={{
                                padding: '2px 8px', borderRadius: 12, fontSize: 11, fontWeight: 700,
                                background: isActive ? t.color : '#f3f4f6',
                                color: isActive ? '#fff' : '#6b7280'
                            }}>
                                {t.count}
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* Filters */}
            <div className="ec-toolbar-card">
                <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 180 }}>
                    <BsSearch size={13} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#9ca3af' }} />
                    <input
                        className="ec-input"
                        style={{ paddingLeft: 34, width: '100%', height: 36 }}
                        placeholder="Search by product, store, customer, comment, or ID..."
                        value={search}
                        onChange={e => { setSearch(e.target.value); setPage(1); }}
                    />
                </div>
                <select
                    className="ec-input"
                    style={{ width: 'auto', minWidth: 150, height: 36, cursor: 'pointer' }}
                    value={filterProduct}
                    onChange={e => { setFilterProduct(e.target.value); setPage(1); }}
                    title="Filter by Product"
                >
                    <option value="All">All Products</option>
                    {productFilterOptions.map(p => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                </select>
                <select
                    className="ec-input"
                    style={{ width: 'auto', minWidth: 140, height: 36, cursor: 'pointer' }}
                    value={filterStore}
                    onChange={e => { setFilterStore(e.target.value); setPage(1); }}
                    title="Filter by Store"
                >
                    <option value="All">All Stores</option>
                    {storeFilterOptions.map(s => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                </select>
                <select
                    className="ec-input"
                    style={{ width: 'auto', minWidth: 130, height: 36, cursor: 'pointer' }}
                    value={filterRating}
                    onChange={e => { setFilterRating(e.target.value); setPage(1); }}
                    title="Filter by Star Rating (1-5)"
                >
                    <option value="All">All Ratings</option>
                    <option value="5">5 Stars</option>
                    <option value="4">4 Stars</option>
                    <option value="3">3 Stars</option>
                    <option value="2">2 Stars</option>
                    <option value="1">1 Star</option>
                </select>
                <select
                    className="ec-input"
                    style={{ width: 'auto', minWidth: 135, height: 36, cursor: 'pointer' }}
                    value={filterStatus}
                    onChange={e => { setFilterStatus(e.target.value); setPage(1); }}
                    title="Filter by Review Status"
                >
                    <option value="All">All Statuses</option>
                    <option value="Approved">Approved</option>
                    <option value="Pending">Pending</option>
                    <option value="Rejected">Rejected</option>
                    <option value="Hidden">Hidden</option>
                </select>
                <select
                    className="ec-input"
                    style={{ width: 'auto', minWidth: 105, height: 36, cursor: 'pointer' }}
                    value={pageSize}
                    onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}
                    title="Items per page"
                >
                        <option value={10}>10 / page</option>
                        <option value={20}>20 / page</option>
                        <option value={50}>50 / page</option>
                        <option value={100}>100 / page</option>
                    </select>
                {isFiltered && (
                    <button
                        type="button"
                        className="adm-btn-secondary"
                        onClick={resetFilters}
                        style={{ height: 38, padding: '0 12px', fontSize: 12, color: '#ef4444', borderColor: '#fca5a5', background: '#fef2f2', flexShrink: 0, whiteSpace: 'nowrap' }}
                    >
                        ✕ Clear Filters
                    </button>
                )}
            </div>

            {/* Reviews List */}
            <div className="ec-table-card">
                <div
                    className="ec-table-scroll custom-scrollbar"
                    style={{ maxHeight: 'min(420px, calc(100vh - 320px))', minHeight: 240, overflowY: 'auto', overflowX: 'auto', scrollbarGutter: 'stable' }}
                >
                    <table className="ec-table" style={{ minWidth: 960 }}>
                        <thead style={{ position: 'sticky', top: 0, zIndex: 2, background: '#f9fafb' }}>
                            <tr>
                                {['Rating', 'Review', 'Product & Store', 'Customer', 'Date', 'Status', 'Actions'].map(h => (
                                    <th key={h} style={{ textAlign: h === 'Actions' ? 'right' : 'left' }}>
                                        {h}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading && reviews.length === 0 && (
                                <tr>
                                    <td colSpan={7} style={{ padding: 40, textAlign: 'center', color: '#6b7280', fontSize: 13 }}>
                                        <BsArrowClockwise className="spin" size={20} style={{ color: '#6366f1', marginBottom: 8, display: 'inline-block' }} />
                                        <p style={{ fontWeight: 600, color: '#374151', margin: 0 }}>Loading reviews...</p>
                                    </td>
                                </tr>
                            )}
                            {!isLoading && paginated.length === 0 && (
                                <tr>
                                    <td colSpan={7} style={{ padding: 40, textAlign: 'center', color: '#9ca3af', fontSize: 13 }}>
                                        <p style={{ fontWeight: 600, color: '#374151', marginBottom: 6 }}>No reviews found matching current filter</p>
                                        <p style={{ fontSize: 12, color: '#9ca3af', marginBottom: isFiltered ? 12 : 0 }}>0 of {counts.all} total reviews match your search or filter criteria.</p>
                                        {isFiltered && (
                                            <button className="adm-btn-secondary" onClick={resetFilters} style={{ margin: '0 auto' }}>
                                                Reset All Filters
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            )}
                            {paginated.map((r, i) => {
                                const sc = statusCfg[r.status] || { color: '#6b7280', bg: '#f3f4f6', icon: null };
                                const ratingColor = r.rating >= 4 ? '#10b981' : r.rating === 3 ? '#f59e0b' : '#ef4444';
                                return (
                                    <tr key={r.id || i}>
                                        <td style={{ whiteSpace: 'nowrap', width: 76 }}>
                                            <div style={{ width: 42, height: 42, borderRadius: 10, background: ratingColor + '15', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                                                <span style={{ fontSize: 15, fontWeight: 800, color: ratingColor, lineHeight: 1.1 }}>{r.rating}</span>
                                                <BsStarFill size={9} color={ratingColor} />
                                            </div>
                                        </td>
                                        <td style={{ minWidth: 260, maxWidth: 360 }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 3 }}>
                                                <span style={{ fontWeight: 700, fontSize: 13, color: '#111827' }}>{r.title}</span>
                                                {r.is_verified_purchase && (
                                                    <span style={{ fontSize: 10, color: '#059669', background: '#ecfdf5', padding: '1px 6px', borderRadius: 20, fontWeight: 600 }}>✓ Verified</span>
                                                )}
                                                {r.images > 0 && (
                                                    <span style={{ fontSize: 10, color: '#6b7280', background: '#f3f4f6', padding: '1px 6px', borderRadius: 20 }}>📷 {r.images}</span>
                                                )}
                                            </div>
                                            <p style={{ fontSize: 12, color: '#6b7280', lineHeight: 1.45, margin: 0, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }} title={r.comment}>
                                                {r.comment || '—'}
                                            </p>
                                        </td>
                                        <td style={{ minWidth: 160, maxWidth: 220 }}>
                                            <p style={{ fontSize: 12, color: '#111827', fontWeight: 600, margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={r.product}>
                                                {r.product}
                                            </p>
                                            {r.store && (
                                                <span style={{ display: 'inline-block', marginTop: 3, fontSize: 11, color: '#4f46e5', background: '#eef2ff', padding: '1px 7px', borderRadius: 12, fontWeight: 600 }}>
                                                    🏬 {r.store}
                                                </span>
                                            )}
                                        </td>
                                        <td style={{ minWidth: 120, whiteSpace: 'nowrap' }}>
                                            <span style={{ fontSize: 13, fontWeight: 600, color: '#111827' }}>{r.customer}</span>
                                        </td>
                                        <td style={{ fontSize: 12, color: '#6b7280', whiteSpace: 'nowrap', minWidth: 95 }}>
                                            {r.date}
                                        </td>
                                        <td style={{ whiteSpace: 'nowrap', minWidth: 110 }}>
                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700, background: sc.bg, color: sc.color }}>
                                                {sc.icon} {r.status}
                                            </span>
                                        </td>
                                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                            <div className="ec-row-actions">
                                                <button className="adm-action-btn"
                                                    style={{ marginRight: 0 }}
                                                    title="View"
                                                    onClick={() => {
                                                        setSelected(r);
                                                        const targetId = r.rawId || r.id;
                                                        if (targetId) handleGetReviewById(targetId);
                                                    }}>
                                                    <BsEye size={13} />
                                                </button>
                                                <button className="adm-action-btn"
                                                    style={{ marginRight: 0 }}
                                                    onClick={() => handleOpenUpdateModal(r)}
                                                    title="Edit">
                                                    <BsPencilSquare size={13} />
                                                </button>
                                                {r.status === 'Pending' && (
                                                    <>
                                                        <button onClick={() => handleAction(r.id, 'Approved')}
                                                            title="Approve"
                                                            className="adm-action-btn"
                                                            style={{ marginRight: 0, borderColor: '#bbf7d0', background: '#ecfdf5', color: '#10b981' }}>
                                                            <BsCheckCircleFill size={13} />
                                                        </button>
                                                        <button onClick={() => handleAction(r.id, 'Rejected')}
                                                            title="Reject"
                                                            className="adm-action-btn"
                                                            style={{ marginRight: 0, borderColor: '#fecaca', background: '#fef2f2', color: '#ef4444' }}>
                                                            <BsXCircleFill size={13} />
                                                        </button>
                                                    </>
                                                )}
                                                {r.status === 'Approved' && (
                                                    <button onClick={() => handleAction(r.id, 'Hidden')}
                                                        title="Hide"
                                                        className="adm-action-btn"
                                                        style={{ marginRight: 0 }}>
                                                        <BsEyeSlash size={13} />
                                                    </button>
                                                )}
                                                {(r.status === 'Rejected' || r.status === 'Hidden') && (
                                                    <button onClick={() => handleAction(r.id, 'Approved')}
                                                        title="Approve"
                                                        className="adm-action-btn"
                                                        style={{ marginRight: 0, borderColor: '#bbf7d0', background: '#ecfdf5', color: '#10b981' }}>
                                                        <BsCheckCircleFill size={13} />
                                                    </button>
                                                )}
                                                <button onClick={() => handleDelete(r.rawId || r.id)}
                                                    title="Delete"
                                                    className="adm-action-btn"
                                                    style={{ marginRight: 0, borderColor: '#fecaca', background: '#fef2f2', color: '#ef4444' }}>
                                                    <BsTrashFill size={13} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {/* Counter Bar and Pagination */}
                <div className="ec-pagination">
                    <span className="ec-pagination-info">
                        {search.trim()
                            ? `Showing ${filtered.length} matching reviews on page ${currentPage} (${paginationMeta.total || reviews.length} total)`
                            : `Showing ${filtered.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}–${(currentPage - 1) * pageSize + paginated.length} of ${paginationMeta.total || filtered.length} reviews`}
                    </span>
                    {totalPages > 1 && (
                        <div className="ec-pagination-controls">
                            <button className="ec-pg-btn" disabled={currentPage === 1} onClick={() => setPage(p => Math.max(1, p - 1))}>
                                <BsChevronLeft size={11} /> Prev
                            </button>
                            {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                                <button key={p} onClick={() => setPage(p)} className={`ec-pg-btn ${p === currentPage ? 'ec-pg-btn--active' : ''}`}>
                                    {p}
                                </button>
                            ))}
                            <button className="ec-pg-btn" disabled={currentPage === totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>
                                Next <BsChevronRight size={11} />
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Modals */}
            {selected && (
                <ReviewDetail
                    review={selected}
                    onClose={() => setSelected(null)}
                    onAction={handleAction}
                    onRefetch={handleGetReviewById}
                    isRefetching={isFetchingSingle}
                    onEdit={handleOpenUpdateModal}
                    onDelete={handleDelete}
                />
            )}

            <CreateReviewModal
                isOpen={showCreateModal}
                onClose={() => setShowCreateModal(false)}
                onSubmit={handleCreateReview}
                isSubmitting={isSubmitting}
                products={products}
                stores={stores}
                customers={customers}
            />

            <UpdateReviewModal
                isOpen={showUpdateModal}
                onClose={() => setShowUpdateModal(false)}
                review={editingReview}
                onSubmit={handleUpdateReview}
                onDelete={handleDelete}
                isSubmitting={isUpdating}
                isDeleting={isDeleting}
            />
        </div>
    );
};

export default ReviewManagement;
