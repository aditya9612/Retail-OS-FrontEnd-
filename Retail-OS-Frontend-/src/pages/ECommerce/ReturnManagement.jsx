import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    BsClockHistory, BsCheckCircleFill, BsTruck, BsCurrencyRupee,
    BsXCircleFill, BsDownload, BsSearch, BsEye,
    BsChevronLeft, BsChevronRight, BsArrowRepeat,
    BsPlusLg, BsCheckLg, BsBoxSeam, BsPrinter, BsPencilSquare,
    BsXCircle, BsArrowLeftRight, BsCheck2Circle, BsExclamationTriangleFill,
    BsThreeDotsVertical
} from 'react-icons/bs';
import { extractApiError } from '../../services/api';
import './ECommerce.css';
import {
    getOrderReturns,
    getOrderReturnStats,
    getOrderReturnById,
    createOrderReturn,
    updateOrderReturn,
    updateOrderReturnStatus,
    approveOrderReturn,
    rejectOrderReturn,
    completeOrderReturn,
    createExchangeOrder,
    getOrderReturnSlip,
} from '../../services/returnRefundService';

const resolveActiveStoreId = () => {
    try {
        const storageCandidate =
            localStorage.getItem('selected_store_id') ||
            sessionStorage.getItem('selectedStoreId') ||
            localStorage.getItem('selectedStoreId');
        if (storageCandidate !== null && String(storageCandidate).trim() !== '') {
            const parsedStorage = parseInt(storageCandidate, 10);
            if (!isNaN(parsedStorage) && parsedStorage > 0) {
                return parsedStorage;
            }
        }
        const savedUser = JSON.parse(localStorage.getItem('user') || '{}') || {};
        const userCandidate = savedUser?.store_id ?? savedUser?.storeId ?? savedUser?.store?.id;
        if (userCandidate !== null && userCandidate !== undefined && String(userCandidate).trim() !== '') {
            const parsedUserStore = parseInt(userCandidate, 10);
            if (!isNaN(parsedUserStore) && parsedUserStore > 0) {
                return parsedUserStore;
            }
        }
    } catch (_) {
        // ignore storage parse errors
    }
    return undefined;
};

const PAGE_SIZE = 6;
const fmt = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');

const defaultStatusCfg = { color: '#6b7280', bg: '#f3f4f6', icon: <BsClockHistory size={10} /> };

const statusCfg = {
    Pending: { color: '#f59e0b', bg: '#fffbeb', icon: <BsClockHistory size={10} /> },
    Approved: { color: '#6366f1', bg: '#eef2ff', icon: <BsCheckCircleFill size={10} /> },
    'Pickup Scheduled': { color: '#0ea5e9', bg: '#f0f9ff', icon: <BsTruck size={10} /> },
    Refunded: { color: '#10b981', bg: '#ecfdf5', icon: <BsCurrencyRupee size={10} /> },
    Rejected: { color: '#ef4444', bg: '#fef2f2', icon: <BsXCircleFill size={10} /> },
    Processing: { color: '#3b82f6', bg: '#eff6ff', icon: <BsClockHistory size={10} /> },
    Completed: { color: '#10b981', bg: '#ecfdf5', icon: <BsCheckCircleFill size={10} /> },
    Cancelled: { color: '#ef4444', bg: '#fef2f2', icon: <BsXCircleFill size={10} /> },
};

const defaultReasonCfg = { color: '#6b7280', bg: '#f3f4f6', icon: '📦' };

const reasonCfg = {
    'Defective Product': { color: '#ef4444', bg: '#fef2f2', icon: '🔧' },
    'Wrong Product': { color: '#f59e0b', bg: '#fffbeb', icon: '📦' },
    'Damaged Product': { color: '#8b5cf6', bg: '#f5f3ff', icon: '💥' },
};

/* ── Return Decision Modal ─────────────── */
const ReturnModal = ({
    request,
    onClose,
    onAction,
    onApprove,
    onComplete,
    onReject,
    onPrintSlip,
    onExchange,
    onEdit
}) => {
    const [decision, setDecision] = useState(request.status);
    const [refundMethod, setRefundMethod] = useState(request.refundMethod === 'N/A' ? 'Original Payment' : request.refundMethod);
    const [pickupDate, setPickupDate] = useState(request.pickupDate || '');
    const [notes, setNotes] = useState('');

    const workflow = ['Pending', 'Approved', 'Pickup Scheduled', 'Refunded'];
    const currentStep = workflow.indexOf(request.status);

    return (
        <div className="ec-modal-overlay" onClick={onClose}>
            <div className="ec-modal" style={{ maxWidth: 620 }} onClick={e => e.stopPropagation()}>
                <div className="ec-modal-header">
                    <div>
                        <h3 style={{ fontWeight: 700, fontSize: 16, color: '#111827' }}>Return Request {request.id}</h3>
                        <p style={{ fontSize: 12, color: '#9ca3af', marginTop: 2 }}>Order {request.orderId} · {request.date}</p>
                    </div>
                    <button className="ec-modal-close" onClick={onClose}>✕</button>
                </div>

                {/* Return Workflow */}
                <div style={{ background: '#f9fafb', borderRadius: 10, padding: '14px 16px', marginBottom: 16 }}>
                    <p style={{ fontSize: 11, fontWeight: 700, color: '#374151', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Return Workflow</p>
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                        {workflow.map((step, i) => (
                            <React.Fragment key={step}>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                                    <div style={{ width: 24, height: 24, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: i <= currentStep ? '#6366f1' : '#e5e7eb', color: '#fff', fontSize: 10, fontWeight: 700, flexShrink: 0 }}>
                                        {i < currentStep ? '✓' : i + 1}
                                    </div>
                                    <span style={{ fontSize: 9, color: i <= currentStep ? '#6366f1' : '#9ca3af', fontWeight: 600, textAlign: 'center', whiteSpace: 'nowrap', maxWidth: 60 }}>{step}</span>
                                </div>
                                {i < workflow.length - 1 && (
                                    <div style={{ flex: 1, height: 2, background: i < currentStep ? '#6366f1' : '#e5e7eb', margin: '0 4px', marginBottom: 20 }} />
                                )}
                            </React.Fragment>
                        ))}
                    </div>
                </div>

                {/* Modal Quick Actions */}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16, padding: '10px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                    <button
                        type="button"
                        className="adm-btn-secondary"
                        style={{ padding: '6px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6, color: '#4f46e5', borderColor: '#c7d2fe' }}
                        onClick={() => onPrintSlip && onPrintSlip(request)}
                        title="Print / View Printable RMA Return Slip"
                    >
                        <BsPrinter size={13} /> Print RMA Slip
                    </button>
                    {request.status !== 'Approved' && request.status !== 'Refunded' && request.status !== 'Rejected' && (
                        <button
                            type="button"
                            className="adm-btn-secondary"
                            style={{ padding: '6px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6, color: '#16a34a', borderColor: '#bbf7d0', background: '#f0fdf4' }}
                            onClick={() => { onApprove && onApprove(request); onClose(); }}
                            title="Approve Return Request"
                        >
                            <BsCheckLg size={13} /> Approve Return
                        </button>
                    )}
                    {(request.status === 'Approved' || request.status === 'Pickup Scheduled') && (
                        <button
                            type="button"
                            className="adm-btn-secondary"
                            style={{ padding: '6px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6, color: '#059669', borderColor: '#a7f3d0', background: '#ecfdf5' }}
                            onClick={() => { onComplete && onComplete(request); onClose(); }}
                            title="Complete Return & Restock"
                        >
                            <BsBoxSeam size={13} /> Complete & Restock
                        </button>
                    )}
                    {request.status !== 'Refunded' && (
                        <button
                            type="button"
                            className="adm-btn-secondary"
                            style={{ padding: '6px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6, color: '#0284c7', borderColor: '#bae6fd' }}
                            onClick={() => { onExchange && onExchange(request); onClose(); }}
                            title="Generate Replacement Exchange Order"
                        >
                            <BsArrowLeftRight size={13} /> Exchange Order
                        </button>
                    )}
                    <button
                        type="button"
                        className="adm-btn-secondary"
                        style={{ padding: '6px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6, color: '#2563eb', borderColor: '#bfdbfe' }}
                        onClick={() => { onEdit && onEdit(request); onClose(); }}
                        title="Edit Return Details (PATCH)"
                    >
                        <BsPencilSquare size={13} /> Edit Details
                    </button>
                </div>

                {/* Details */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
                    {[
                        { label: 'Customer', value: request.customer },
                        { label: 'Customer Email', value: request.email },
                        { label: 'Product', value: (request.product && request.product.toLowerCase() !== 'product') ? request.product : '—' },
                        { label: 'Product SKU', value: request.sku || '—' },
                        { label: 'Quantity', value: `${request.qty} item(s)` },
                        { label: 'Condition', value: request.condition ? String(request.condition).toUpperCase() : 'SELLABLE' },
                        { label: 'Return Reason', value: request.reason },
                        { label: 'Refund Amount', value: fmt(request.amount) },
                        { label: 'Refund Method', value: request.refundMethod },
                        { label: 'Refund Status', value: request.refundStatus },
                    ].map((f, i) => (
                        <div key={i} style={{ background: '#f9fafb', borderRadius: 8, padding: '8px 12px' }}>
                            <p style={{ fontSize: 10, color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>{f.label}</p>
                            <p style={{ fontSize: 13, fontWeight: 600, color: '#111827', marginTop: 2 }}>{f.value}</p>
                        </div>
                    ))}
                </div>

                {/* Returned Items Breakdown (if items array present) */}
                {request.items && request.items.length > 0 && (
                    <div style={{ marginBottom: 16 }}>
                        <p style={{ fontSize: 11, fontWeight: 700, color: '#374151', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            Returned Items Breakdown ({request.items.length})
                        </p>
                        <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, overflow: 'hidden' }}>
                            {request.items.map((it, idx) => (
                                <div key={idx} style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '8px 12px',
                                    borderBottom: idx < request.items.length - 1 ? '1px solid #f3f4f6' : 'none',
                                    background: idx % 2 === 0 ? '#fff' : '#f9fafb',
                                    fontSize: 12
                                }}>
                                    <div>
                                        <p style={{ fontWeight: 600, color: '#111827' }}>{it.product_name || it.name || request.product}</p>
                                        <div style={{ display: 'flex', gap: 6, fontSize: 11, color: '#64748b', marginTop: 2, flexWrap: 'wrap' }}>
                                            {it.sku && <span style={{ fontFamily: 'monospace' }}>SKU: {it.sku}</span>}
                                            {it.condition && <span>• Condition: <strong>{it.condition}</strong></span>}
                                            {it.reason && <span>• Reason: {it.reason}</span>}
                                        </div>
                                    </div>
                                    <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: 10 }}>
                                        <p style={{ fontWeight: 700, color: '#111827' }}>
                                            {it.total_amount ? fmt(it.total_amount) : (it.unit_price ? fmt(Number(it.unit_price) * (Number(it.quantity) || 1)) : fmt(request.amount))}
                                        </p>
                                        <p style={{ fontSize: 11, color: '#9ca3af' }}>Qty: {it.quantity || 1} {it.unit_price ? `@ ${fmt(it.unit_price)}` : ''}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Customer description */}
                <div style={{ background: '#fef9c3', borderRadius: 8, padding: '10px 14px', marginBottom: 16, border: '1px solid #fde047' }}>
                    <p style={{ fontSize: 11, fontWeight: 700, color: '#854d0e', marginBottom: 4 }}>📝 Customer's Description</p>
                    <p style={{ fontSize: 12, color: '#78350f', lineHeight: 1.5 }}>{request.description}</p>
                </div>

                {/* Decision */}
                <div>
                    <p style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 8 }}>Update Status</p>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
                        {['Pending', 'Approved', 'Pickup Scheduled', 'Refunded'].map(s => {
                            const sc = statusCfg[s] || defaultStatusCfg;
                            const isSelected = decision === s;
                            return (
                                <button key={s} onClick={() => setDecision(s)}
                                    style={{ padding: '5px 12px', borderRadius: 20, fontSize: 11, fontWeight: 600, cursor: 'pointer', border: `1.5px solid ${isSelected ? sc.color : '#e5e7eb'}`, background: isSelected ? sc.bg : '#fff', color: isSelected ? sc.color : '#6b7280' }}>
                                    {s}
                                </button>
                            );
                        })}
                        <button onClick={() => { onReject && onReject(request); onClose(); }}
                            style={{ padding: '5px 12px', borderRadius: 20, fontSize: 11, fontWeight: 600, cursor: 'pointer', border: '1.5px solid #ef4444', background: '#fef2f2', color: '#ef4444' }}>
                            Reject
                        </button>
                    </div>

                    {(decision === 'Approved' || decision === 'Pickup Scheduled') && (
                        <div className="ec-form-row" style={{ marginBottom: 12 }}>
                            <div className="ec-field">
                                <label>Refund Method</label>
                                <select className="ec-input" value={refundMethod} onChange={e => setRefundMethod(e.target.value)}>
                                    <option>Original Payment</option>
                                    <option>Wallet Credit</option>
                                </select>
                            </div>
                            <div className="ec-field">
                                <label>Pickup Date</label>
                                <input className="ec-input" type="date" value={pickupDate} onChange={e => setPickupDate(e.target.value)} />
                            </div>
                        </div>
                    )}

                    <div className="ec-field" style={{ marginBottom: 14 }}>
                        <label>Internal Notes (Optional)</label>
                        <textarea className="ec-textarea" rows={2} placeholder="Add notes for the team..." value={notes} onChange={e => setNotes(e.target.value)} />
                    </div>

                    <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                        <button className="adm-btn-secondary" onClick={onClose}>Cancel</button>
                        <button className="adm-btn-primary" onClick={() => { onAction(request.id, decision, notes); onClose(); }}>
                            <BsCheckCircleFill size={13} /> Update Status
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

/* ── Create Return Modal (POST /api/v1/order-returns) ──────────────── */
const CreateReturnModal = ({ onClose, onSuccess }) => {
    const [orderId, setOrderId] = useState('');
    const [customerId, setCustomerId] = useState('');
    const [reason, setReason] = useState('Incorrect size');
    const [customReason, setCustomReason] = useState('');
    const [returnType, setReturnType] = useState('refund');
    const [orderItemId, setOrderItemId] = useState('');
    const [quantity, setQuantity] = useState(1);
    const [condition, setCondition] = useState('sellable');
    const [remarks, setRemarks] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!orderId) {
            setError('Order ID is required.');
            return;
        }
        if (!customerId) {
            setError('Customer ID is required.');
            return;
        }
        const finalReason = reason === 'Other' ? (customReason.trim() || 'Other reason') : reason;
        if (!finalReason || finalReason.trim().length < 3) {
            setError('Reason must be at least 3 characters.');
            return;
        }

        setSubmitting(true);
        setError('');
        try {
            const payload = {
                order_id: Number(orderId),
                customer_id: Number(customerId),
                reason: finalReason,
                return_type: returnType,
                remarks: remarks.trim(),
            };
            if (orderItemId) {
                payload.items = [{
                    order_item_id: Number(orderItemId),
                    quantity: Number(quantity) || 1,
                    reason: finalReason,
                    condition: condition,
                }];
            }
            await createOrderReturn(payload);
            onSuccess('Return request created successfully!');
            onClose();
        } catch (err) {
            setError(err.message || 'Failed to create return request.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="ec-modal-overlay" onClick={onClose}>
            <div className="ec-modal" style={{ maxWidth: 520 }} onClick={e => e.stopPropagation()}>
                <div className="ec-modal-header">
                    <div>
                        <h3 style={{ fontWeight: 700, fontSize: 16, color: '#111827' }}>Create New Return Request</h3>
                        <p style={{ fontSize: 12, color: '#9ca3af', marginTop: 2 }}>Submit a customer order return or exchange</p>
                    </div>
                    <button className="ec-modal-close" onClick={onClose}>✕</button>
                </div>

                <form onSubmit={handleSubmit} style={{ padding: '6px 0' }}>
                    {error && (
                        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '8px 12px', borderRadius: 8, fontSize: 12, marginBottom: 14 }}>
                            {error}
                        </div>
                    )}

                    <div className="ec-form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                        <div className="ec-field">
                            <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Order ID *</label>
                            <input
                                className="ec-input"
                                type="number"
                                placeholder="e.g. 60"
                                value={orderId}
                                onChange={e => setOrderId(e.target.value)}
                                required
                            />
                        </div>
                        <div className="ec-field">
                            <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Customer ID *</label>
                            <input
                                className="ec-input"
                                type="number"
                                placeholder="e.g. 1"
                                value={customerId}
                                onChange={e => setCustomerId(e.target.value)}
                                required
                            />
                        </div>
                    </div>

                    <div className="ec-form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                        <div className="ec-field">
                            <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Return Type</label>
                            <select className="ec-input" value={returnType} onChange={e => setReturnType(e.target.value)}>
                                <option value="refund">Refund</option>
                                <option value="exchange">Exchange</option>
                            </select>
                        </div>
                        <div className="ec-field">
                            <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Reason *</label>
                            <select className="ec-input" value={reason} onChange={e => setReason(e.target.value)}>
                                <option value="Incorrect size">Incorrect size</option>
                                <option value="Defective Product">Defective Product</option>
                                <option value="Wrong Product">Wrong Product</option>
                                <option value="Damaged in transit">Damaged in transit</option>
                                <option value="Other">Other Reason</option>
                            </select>
                        </div>
                    </div>

                    {reason === 'Other' && (
                        <div className="ec-field" style={{ marginBottom: 12 }}>
                            <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Specific Reason *</label>
                            <input
                                className="ec-input"
                                placeholder="Describe return reason..."
                                value={customReason}
                                onChange={e => setCustomReason(e.target.value)}
                            />
                        </div>
                    )}

                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 12px', marginBottom: 12 }}>
                        <p style={{ fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: 8 }}>Item Details (Optional)</p>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                            <div className="ec-field">
                                <label style={{ fontSize: 10, color: '#64748b' }}>Order Item ID</label>
                                <input
                                    className="ec-input"
                                    type="number"
                                    placeholder="e.g. 59"
                                    value={orderItemId}
                                    onChange={e => setOrderItemId(e.target.value)}
                                />
                            </div>
                            <div className="ec-field">
                                <label style={{ fontSize: 10, color: '#64748b' }}>Quantity</label>
                                <input
                                    className="ec-input"
                                    type="number"
                                    min="1"
                                    value={quantity}
                                    onChange={e => setQuantity(e.target.value)}
                                />
                            </div>
                            <div className="ec-field">
                                <label style={{ fontSize: 10, color: '#64748b' }}>Condition</label>
                                <select className="ec-input" value={condition} onChange={e => setCondition(e.target.value)}>
                                    <option value="sellable">Sellable</option>
                                    <option value="defective">Defective</option>
                                    <option value="damaged">Damaged</option>
                                </select>
                            </div>
                        </div>
                    </div>

                    <div className="ec-field" style={{ marginBottom: 16 }}>
                        <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Remarks / Notes</label>
                        <textarea
                            className="ec-textarea"
                            rows={2}
                            placeholder="Customer note or internal remarks..."
                            value={remarks}
                            onChange={e => setRemarks(e.target.value)}
                        />
                    </div>

                    <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                        <button type="button" className="adm-btn-secondary" onClick={onClose} disabled={submitting}>Cancel</button>
                        <button type="submit" className="adm-btn-primary" disabled={submitting}>
                            {submitting ? 'Creating...' : <><BsPlusLg size={13} /> Create Return</>}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

/* ── Edit Return Modal (PATCH /api/v1/order-returns/{id}) ──────────── */
const EditReturnModal = ({ request, onClose, onSuccess }) => {
    const [reason, setReason] = useState(request.reason || '');
    const [remarks, setRemarks] = useState(request.description !== '—' ? request.description : '');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        setError('');
        try {
            await updateOrderReturn(request.rawId, {
                reason: reason.trim(),
                remarks: remarks.trim(),
            });
            onSuccess(`Return ${request.id} updated successfully!`);
            onClose();
        } catch (err) {
            setError(err.message || 'Failed to update return details.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="ec-modal-overlay" onClick={onClose}>
            <div className="ec-modal" style={{ maxWidth: 480 }} onClick={e => e.stopPropagation()}>
                <div className="ec-modal-header">
                    <div>
                        <h3 style={{ fontWeight: 700, fontSize: 16, color: '#111827' }}>Edit Return Details</h3>
                        <p style={{ fontSize: 12, color: '#9ca3af', marginTop: 2 }}>Update return reason and remarks for {request.id}</p>
                    </div>
                    <button className="ec-modal-close" onClick={onClose}>✕</button>
                </div>

                <form onSubmit={handleSubmit} style={{ padding: '6px 0' }}>
                    {error && (
                        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '8px 12px', borderRadius: 8, fontSize: 12, marginBottom: 14 }}>
                            {error}
                        </div>
                    )}

                    <div className="ec-field" style={{ marginBottom: 14 }}>
                        <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Return Reason</label>
                        <input
                            className="ec-input"
                            value={reason}
                            onChange={e => setReason(e.target.value)}
                            required
                        />
                    </div>

                    <div className="ec-field" style={{ marginBottom: 16 }}>
                        <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Remarks / Notes</label>
                        <textarea
                            className="ec-textarea"
                            rows={3}
                            value={remarks}
                            onChange={e => setRemarks(e.target.value)}
                        />
                    </div>

                    <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                        <button type="button" className="adm-btn-secondary" onClick={onClose} disabled={submitting}>Cancel</button>
                        <button type="submit" className="adm-btn-primary" disabled={submitting}>
                            {submitting ? 'Saving...' : 'Save Changes'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

/* ── Reject Return Modal (POST /api/v1/order-returns/{id}/reject) ──── */
const RejectReturnModal = ({ request, onClose, onSuccess }) => {
    const [reason, setReason] = useState('Return policy terms not met');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    const handleReject = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        setError('');
        try {
            await rejectOrderReturn(request.rawId, reason.trim() || 'Return policy terms not met');
            onSuccess(`Return ${request.id} rejected.`);
            onClose();
        } catch (err) {
            setError(err.message || 'Failed to reject return.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="ec-modal-overlay" onClick={onClose}>
            <div className="ec-modal" style={{ maxWidth: 440 }} onClick={e => e.stopPropagation()}>
                <div className="ec-modal-header">
                    <div>
                        <h3 style={{ fontWeight: 700, fontSize: 16, color: '#ef4444' }}>Reject Return {request.id}</h3>
                        <p style={{ fontSize: 12, color: '#9ca3af', marginTop: 2 }}>Provide a reason for rejecting this return</p>
                    </div>
                    <button className="ec-modal-close" onClick={onClose}>✕</button>
                </div>

                <form onSubmit={handleReject} style={{ padding: '6px 0' }}>
                    {error && (
                        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '8px 12px', borderRadius: 8, fontSize: 12, marginBottom: 14 }}>
                            {error}
                        </div>
                    )}

                    <p style={{ fontSize: 13, color: '#374151', marginBottom: 12 }}>
                        Are you sure you want to reject return request <strong>{request.id}</strong>?
                    </p>

                    <div className="ec-field" style={{ marginBottom: 16 }}>
                        <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Rejection Reason</label>
                        <textarea
                            className="ec-textarea"
                            rows={3}
                            value={reason}
                            onChange={e => setReason(e.target.value)}
                            required
                        />
                    </div>

                    <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                        <button type="button" className="adm-btn-secondary" onClick={onClose} disabled={submitting}>Cancel</button>
                        <button type="submit" className="adm-btn-primary" style={{ background: '#ef4444', borderColor: '#ef4444' }} disabled={submitting}>
                            {submitting ? 'Rejecting...' : 'Confirm Rejection'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

/* ── Exchange Modal (POST /api/v1/order-returns/{id}/exchange) ──────── */
const ExchangeModal = ({ request, onClose, onSuccess }) => {
    const [notes, setNotes] = useState('Exchange order generated for replacement');
    const [productId, setProductId] = useState('');
    const [quantity, setQuantity] = useState(request.qty || 1);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    const handleExchange = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        setError('');
        try {
            const payload = {
                notes: notes.trim(),
                exchange_items: productId ? [{ product_id: Number(productId), quantity: Number(quantity) || 1 }] : [],
            };
            await createExchangeOrder(request.rawId, payload);
            onSuccess(`Exchange order generated for ${request.id}!`);
            onClose();
        } catch (err) {
            setError(err.message || 'Failed to generate exchange order.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="ec-modal-overlay" onClick={onClose}>
            <div className="ec-modal" style={{ maxWidth: 460 }} onClick={e => e.stopPropagation()}>
                <div className="ec-modal-header">
                    <div>
                        <h3 style={{ fontWeight: 700, fontSize: 16, color: '#111827' }}>Generate Exchange Order</h3>
                        <p style={{ fontSize: 12, color: '#9ca3af', marginTop: 2 }}>Create replacement order for {request.id}</p>
                    </div>
                    <button className="ec-modal-close" onClick={onClose}>✕</button>
                </div>

                <form onSubmit={handleExchange} style={{ padding: '6px 0' }}>
                    {error && (
                        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '8px 12px', borderRadius: 8, fontSize: 12, marginBottom: 14 }}>
                            {error}
                        </div>
                    )}

                    <div className="ec-form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                        <div className="ec-field">
                            <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Replacement Product ID</label>
                            <input
                                className="ec-input"
                                type="number"
                                placeholder="e.g. 3"
                                value={productId}
                                onChange={e => setProductId(e.target.value)}
                            />
                        </div>
                        <div className="ec-field">
                            <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Quantity</label>
                            <input
                                className="ec-input"
                                type="number"
                                min="1"
                                value={quantity}
                                onChange={e => setQuantity(e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="ec-field" style={{ marginBottom: 16 }}>
                        <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Exchange Notes</label>
                        <textarea
                            className="ec-textarea"
                            rows={3}
                            value={notes}
                            onChange={e => setNotes(e.target.value)}
                        />
                    </div>

                    <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                        <button type="button" className="adm-btn-secondary" onClick={onClose} disabled={submitting}>Cancel</button>
                        <button type="submit" className="adm-btn-primary" disabled={submitting}>
                            {submitting ? 'Generating...' : <><BsArrowLeftRight size={13} /> Create Exchange</>}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

/* ── Main Component ──────────────────── */
const ReturnManagement = () => {
    const [requests, setRequests] = useState([]);
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [filterStatus, setFilterStatus] = useState('All');
    const [filterReason, setFilterReason] = useState('All Reasons');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [selected, setSelected] = useState(null);
    const [toast, setToast] = useState(null);
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [editTarget, setEditTarget] = useState(null);
    const [rejectTarget, setRejectTarget] = useState(null);
    const [exchangeTarget, setExchangeTarget] = useState(null);
    const [actionLoading, setActionLoading] = useState(null);
    const [openActionMenuId, setOpenActionMenuId] = useState(null);

    React.useEffect(() => {
        document.title = 'Order Returns - Retail-OS';
    }, []);

    React.useEffect(() => {
        if (!openActionMenuId) return undefined;
        const closeMenu = () => setOpenActionMenuId(null);
        document.addEventListener('click', closeMenu);
        return () => document.removeEventListener('click', closeMenu);
    }, [openActionMenuId]);

    const showToast = (text, type = 'success') => {
        setToast({ text, type });
        setTimeout(() => setToast(null), 5000);
    };

    const allStatuses = ['All', 'Pending', 'Approved', 'Pickup Scheduled', 'Refunded', 'Rejected'];

    const allReasons = React.useMemo(() => {
        const fromData = requests.map(r => r.reason).filter(Boolean);
        return Array.from(new Set(['All Reasons', ...fromData]));
    }, [requests]);

    const normalizeStatus = (raw) => {
        if (!raw) return 'Pending';
        const s = String(raw).trim().toLowerCase().replace(/[_-]/g, ' ');
        if (s.includes('pickup') || s.includes('schedule')) return 'Pickup Scheduled';
        if (s.includes('refund') || s.includes('complete') || s.includes('return')) return 'Refunded';
        if (s.includes('reject') || s.includes('declin') || s.includes('cancel')) return 'Rejected';
        if (s.includes('approv') || s.includes('accept')) return 'Approved';
        if (s.includes('process') || s.includes('progress')) return 'Processing';
        if (s.includes('pend') || s.includes('request') || s.includes('open') || s.includes('init')) return 'Pending';
        return s.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    };

    const fetchReturns = React.useCallback(async () => {
        setLoading(true);
        try {
            const storeId = resolveActiveStoreId();
            const storeParams = storeId ? { store_id: storeId } : {};

            const [listRes, statsRes] = await Promise.allSettled([
                getOrderReturns(storeParams),
                getOrderReturnStats(storeParams),
            ]);

            if (statsRes.status === 'fulfilled' && statsRes.value && typeof statsRes.value === 'object') {
                const rawStats = (statsRes.value.data && typeof statsRes.value.data === 'object' && !Array.isArray(statsRes.value.data))
                    ? statsRes.value.data
                    : statsRes.value;
                setStats(rawStats);
            } else {
                setStats(null);
            }

            if (listRes.status === 'rejected') {
                throw listRes.reason;
            }

            const raw = listRes.value;
            const list = Array.isArray(raw)
                ? raw
                : Array.isArray(raw?.data)
                ? raw.data
                : Array.isArray(raw?.data?.items)
                ? raw.data.items
                : Array.isArray(raw?.data?.returns)
                ? raw.data.returns
                : Array.isArray(raw?.items)
                ? raw.items
                : Array.isArray(raw?.returns)
                ? raw.returns
                : Array.isArray(raw?.results)
                ? raw.results
                : (raw && typeof raw === 'object' && Object.values(raw).find(Array.isArray)) || [];

            const mapped = list.map(item => {
                const itemsList = Array.isArray(item.items)
                    ? item.items
                    : Array.isArray(item.order_items)
                    ? item.order_items
                    : Array.isArray(item.return_items)
                    ? item.return_items
                    : [];

                const extractName = (it) => {
                    if (!it) return '';
                    if (typeof it === 'string') {
                        const trimmed = it.trim();
                        return (trimmed.toLowerCase() === 'product' || trimmed.toLowerCase() === 'product name') ? '' : trimmed;
                    }
                    const name = it.product_name || it.name || it.product_title || it.title || '';
                    if (name && typeof name === 'string') {
                        const trimmed = name.trim();
                        return (trimmed.toLowerCase() === 'product' || trimmed.toLowerCase() === 'product name') ? '' : trimmed;
                    }
                    if (it.product) return extractName(it.product);
                    return '';
                };

                const productNamesFromItems = itemsList.map(extractName).filter(Boolean).join(', ');
                const directProductName = extractName(item.product_name) || extractName(item.product);
                const finalProductName = productNamesFromItems || directProductName || (itemsList[0]?.sku ? `SKU: ${itemsList[0].sku}` : (item.sku ? `SKU: ${item.sku}` : '—'));

                const itemsQty = itemsList.reduce((sum, it) => sum + (Number(it.quantity || it.qty) || 0), 0);
                const finalQty = itemsQty > 0 ? itemsQty : (Number(item.quantity || item.qty) || 1);

                const itemsTotalAmount = itemsList.reduce((sum, it) => {
                    const itAmt = Number(it.total_amount) || (Number(it.unit_price || 0) * Number(it.quantity || 1)) || 0;
                    return sum + itAmt;
                }, 0);
                const finalAmount = Number(item.refund_amount || item.amount || 0) || itemsTotalAmount || 0;

                const firstItem = itemsList[0] || {};
                const sku = firstItem.sku || item.sku || '';
                const condition = firstItem.condition || item.condition || '';
                const unitPrice = firstItem.unit_price || item.unit_price || null;

                // Prefer concise reason from item (e.g. "Incorrect size") or top-level reason
                const rawReason = firstItem.reason || item.reason || item.return_reason || 'Wrong Product';
                const reasonText = (rawReason && typeof rawReason === 'string') ? rawReason : 'Wrong Product';

                const notesOrDesc = item.notes || item.description || item.remarks || (item.reason && item.reason !== reasonText ? item.reason : '') || '—';

                // Customer resolution
                const customerName = (typeof item.customer === 'string' && item.customer.toLowerCase() !== 'customer' ? item.customer : '') ||
                    item.customer_name ||
                    (item.customer && typeof item.customer === 'object' ? (item.customer.name || item.customer.full_name || item.customer.customer_name) : '') ||
                    (item.user && typeof item.user === 'object' ? (item.user.name || item.user.full_name) : '') ||
                    item.user_name ||
                    (item.order && typeof item.order === 'object' ? (item.order.customer_name || item.order.customer) : '') ||
                    (item.customer_id ? `Customer #${item.customer_id}` : 'Customer');

                const customerEmail = item.customer_email ||
                    item.email ||
                    (item.customer && typeof item.customer === 'object' ? item.customer.email : '') ||
                    (item.user && typeof item.user === 'object' ? item.user.email : '') ||
                    (item.order && typeof item.order === 'object' ? (item.order.customer_email || item.order.email) : '') ||
                    '—';

                const normalizedSt = normalizeStatus(item.status);
                const isAlreadyRefunded = normalizedSt === 'Refunded' ||
                    String(item.status || '').toLowerCase().includes('refund') ||
                    String(item.status || '').toLowerCase().includes('complete');

                const refundStatus = item.refund_status
                    ? (item.refund_status.toLowerCase() === 'completed' || item.refund_status.toLowerCase() === 'refunded' ? 'Completed' : item.refund_status)
                    : (isAlreadyRefunded ? 'Completed' : 'Pending');

                return {
                    id: item.id ? `RET-${String(item.id).padStart(3, '0')}` : item.return_number || `RET-${Date.now()}`,
                    rawId: item.id,
                    orderId: item.order_number || (item.order_id ? `ONL-${item.order_id}` : '—'),
                    customer: customerName,
                    email: customerEmail,
                    date: item.created_at ? new Date(item.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : (item.date || '—'),
                    product: finalProductName,
                    qty: finalQty,
                    amount: finalAmount,
                    reason: reasonText,
                    description: notesOrDesc,
                    status: normalizedSt,
                    pickupDate: item.pickup_date || null,
                    refundMethod: item.refund_method || 'Original Payment',
                    refundStatus: refundStatus,
                    items: itemsList,
                    sku: sku,
                    condition: condition,
                    unitPrice: unitPrice,
                    raw: item,
                };
            });
            setRequests(mapped);
        } catch (err) {
            console.warn('[ReturnManagement] Failed to fetch returns:', err.message);
            showToast(extractApiError(err, 'Failed to fetch return requests.'), 'error');
        } finally {
            setLoading(false);
        }
    }, []);

    React.useEffect(() => {
        fetchReturns();
    }, [fetchReturns]);

    const filtered = useMemo(() => requests.filter(r => {
        const query = search.toLowerCase();
        const matchSearch = String(r.id).toLowerCase().includes(query) ||
            String(r.orderId).toLowerCase().includes(query) ||
            String(r.customer).toLowerCase().includes(query) ||
            String(r.product).toLowerCase().includes(query) ||
            String(r.sku || '').toLowerCase().includes(query);
        const matchStatus = filterStatus === 'All' || r.status === filterStatus;
        const matchReason = filterReason === 'All Reasons' || r.reason === filterReason;
        return matchSearch && matchStatus && matchReason;
    }), [requests, search, filterStatus, filterReason]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

    // ── CRUD Action Handlers (Wired to OpenAPI Endpoints) ──
    const handleView = async (r) => {
        setSelected(r);
        try {
            if (r.rawId) {
                const fresh = await getOrderReturnById(r.rawId);
                const freshData = fresh?.data || fresh;
                if (freshData && typeof freshData === 'object') {
                    setSelected(prev => ({
                        ...prev,
                        ...(freshData.status ? { status: normalizeStatus(freshData.status) } : {}),
                        ...(freshData.refund_amount !== undefined ? { amount: Number(freshData.refund_amount) } : {}),
                        ...(freshData.remarks ? { description: freshData.remarks } : {}),
                        raw: freshData,
                    }));
                }
            }
        } catch (err) {
            showToast(extractApiError(err, 'Could not refresh return details from server.'), 'error');
        }
    };

    const handleApprove = async (r) => {
        setActionLoading(r.id);
        try {
            await approveOrderReturn(r.rawId);
            showToast(`Return ${r.id} approved successfully!`);
            await fetchReturns();
        } catch (err) {
            showToast(extractApiError(err, 'Failed to approve return.'), 'error');
        } finally {
            setActionLoading(null);
        }
    };

    const handleComplete = async (r) => {
        setActionLoading(r.id);
        try {
            await completeOrderReturn(r.rawId);
            showToast(`Return ${r.id} completed & inventory restocked!`);
            await fetchReturns();
        } catch (err) {
            showToast(extractApiError(err, 'Failed to complete return.'), 'error');
        } finally {
            setActionLoading(null);
        }
    };

    const openPrintableReturnSlip = (r) => {
        const escapeHtml = (val) => String(val ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
        const win = window.open('', '_blank', 'width=720,height=840');
        if (!win) {
            showToast('Return slip fallback blocked by browser popup settings.', 'error');
            return;
        }
        win.document.write(`<!doctype html>
<html>
<head>
<title>Return Slip - ${escapeHtml(r.id)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #111827; padding: 32px; }
  h1 { margin: 0 0 4px; font-size: 20px; }
  .sub { color: #6b7280; font-size: 13px; margin-bottom: 24px; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; }
  th, td { border: 1px solid #e5e7eb; padding: 10px 12px; text-align: left; font-size: 13px; }
  th { background: #f9fafb; color: #374151; }
</style>
</head>
<body>
  <h1>Return Authorization Slip</h1>
  <div class="sub">Return ${escapeHtml(r.id)} · Order ${escapeHtml(r.orderId)} · ${escapeHtml(r.date)}</div>
  <table>
    <tr><th>Customer</th><td>${escapeHtml(r.customer)} (${escapeHtml(r.email)})</td></tr>
    <tr><th>Product</th><td>${escapeHtml(r.product)}${r.sku ? ` (SKU: ${escapeHtml(r.sku)})` : ''}</td></tr>
    <tr><th>Quantity</th><td>${escapeHtml(r.qty)}</td></tr>
    <tr><th>Refund Amount</th><td>${escapeHtml(fmt(r.amount))}</td></tr>
    <tr><th>Reason</th><td>${escapeHtml(r.reason)}</td></tr>
    <tr><th>Status</th><td>${escapeHtml(r.status)}</td></tr>
    <tr><th>Notes</th><td>${escapeHtml(r.description)}</td></tr>
  </table>
  <script>window.print();</script>
</body>
</html>`);
        win.document.close();
    };

    const handlePrintSlip = async (r) => {
        try {
            showToast(`Generating Return Slip for ${r.id}...`);
            await getOrderReturnSlip(r.rawId, 'view');
        } catch (err) {
            const msg = extractApiError(err, 'Failed to generate return slip.');
            if (msg.includes('404') || msg.toLowerCase().includes('not found')) {
                openPrintableReturnSlip(r);
                showToast(`Opened printable return slip for ${r.id}.`);
            } else {
                showToast(msg, 'error');
            }
        }
    };

    const mapReturnUiStatusToApi = (uiStatus) => {
        const key = String(uiStatus || '').trim().toLowerCase();
        if (key === 'pending') return 'requested';
        if (key === 'approved' || key === 'pickup scheduled') return 'approved';
        if (key === 'refunded' || key === 'completed') return 'completed';
        if (key === 'rejected' || key === 'cancelled') return 'rejected';
        return key || 'requested';
    };

    const handleStatusUpdate = async (id, newStatus, remarks = '') => {
        const target = requests.find(r => r.id === id);
        if (target && target.rawId) {
            try {
                const apiStatus = mapReturnUiStatusToApi(newStatus);
                const cleanRemarks = String(remarks || '').trim() || `Status updated to ${newStatus}`;
                await updateOrderReturnStatus(target.rawId, apiStatus, cleanRemarks);
                showToast(`Return ${id} status updated to ${newStatus}!`);
                await fetchReturns();
            } catch (err) {
                showToast(extractApiError(err, 'Failed to update status.'), 'error');
            }
        }
    };

    const handleAction = handleStatusUpdate;

    const handleExport = () => {
        const listToExport = filtered.length > 0 ? filtered : requests;
        if (!listToExport || listToExport.length === 0) return;
        const headers = ['Return ID', 'Order ID', 'Customer', 'Email', 'Product', 'SKU', 'Condition', 'Qty', 'Amount', 'Reason', 'Refund Method', 'Refund Status', 'Date', 'Status'];
        const rows = listToExport.map(r => [
            `"${r.id}"`,
            `"${r.orderId}"`,
            `"${r.customer}"`,
            `"${r.email}"`,
            `"${r.product}"`,
            `"${r.sku || ''}"`,
            `"${r.condition || ''}"`,
            r.qty,
            r.amount,
            `"${r.reason}"`,
            `"${r.refundMethod}"`,
            `"${r.refundStatus}"`,
            `"${r.date}"`,
            `"${r.status}"`
        ]);
        const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `returns_${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    };

    const kpis = [
        {
            label: 'Total Requests',
            statusFilter: 'All',
            value: stats?.total_returns ?? requests.length,
            color: '#6366f1',
            bg: '#eef2ff',
            badgeBg: '#eef2ff',
            badgeColor: '#6366f1',
            badgeText: 'Total',
            icon: <BsArrowRepeat size={18} />,
            sub: 'All return records'
        },
        {
            label: 'Pending Review',
            statusFilter: 'Pending',
            value: stats?.requested_count ?? stats?.pending_count ?? requests.filter(r => r.status === 'Pending').length,
            color: '#f59e0b',
            bg: '#fffbeb',
            badgeBg: '#fffbeb',
            badgeColor: '#f59e0b',
            badgeText: 'Pending',
            icon: <BsClockHistory size={18} />,
            sub: 'Awaiting action'
        },
        {
            label: 'Pickup Scheduled',
            statusFilter: 'Pickup Scheduled',
            value: stats?.pickup_scheduled_count ?? stats?.in_transit_count ?? requests.filter(r => r.status === 'Pickup Scheduled').length,
            color: '#0ea5e9',
            bg: '#f0f9ff',
            badgeBg: '#f0f9ff',
            badgeColor: '#0ea5e9',
            badgeText: 'In Transit',
            icon: <BsTruck size={18} />,
            sub: 'Courier pickup scheduled'
        },
        {
            label: 'Refund Completed',
            statusFilter: 'Refunded',
            value: stats?.completed_count ?? requests.filter(r => r.status === 'Refunded').length,
            color: '#10b981',
            bg: '#ecfdf5',
            badgeBg: '#ecfdf5',
            badgeColor: '#10b981',
            badgeText: 'Completed',
            icon: <BsCheckCircleFill size={18} />,
            sub: 'Successfully refunded'
        },
    ];

    return (
        <div className="dash-page ec-page">
            {/* Header */}
            <div className="adm-page-header">
                <div>
                    <h1 className="adm-page-title">↩️ Order Returns</h1>
                    <p className="adm-page-sub">Process customer order returns and manage refunds</p>
                </div>
                <div className="adm-header-actions">
                    <button
                        className="adm-btn-secondary"
                        onClick={handleExport}
                        title="Export returns CSV"
                    >
                        <BsDownload size={14} /> Export
                    </button>
                    <button
                        className="adm-btn-primary"
                        onClick={() => setShowCreateModal(true)}
                        title="Add return request"
                    >
                        <BsPlusLg size={13} /> Add
                    </button>
                </div>
            </div>

            {/* Live Action Notification Toast */}
            {toast && (
                <div style={{
                    padding: '10px 14px',
                    borderRadius: 8,
                    fontSize: 13,
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: toast.type === 'error' ? '#fef2f2' : '#f0fdf4',
                    color: toast.type === 'error' ? '#dc2626' : '#15803d',
                    border: `1px solid ${toast.type === 'error' ? '#fca5a5' : '#86efac'}`,
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {toast.type === 'error' ? <BsExclamationTriangleFill size={16} /> : <BsCheckCircleFill size={16} />}
                        <span>{toast.text}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setToast(null)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 700, fontSize: 16 }}
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* KPIs */}
            <div className="ec-kpi-row">
                {kpis.map((k, i) => {
                    const isSelected = filterStatus === k.statusFilter && filterStatus !== 'All';
                    return (
                        <div
                            key={i}
                            className={`ec-kpi-card ${isSelected ? 'ec-kpi-card--active' : ''}`}
                            onClick={() => {
                                setFilterStatus(k.statusFilter);
                                setPage(1);
                            }}
                            title={`Click to filter by ${k.label}`}
                            style={{
                                borderColor: isSelected ? k.color : '#e5e7eb',
                                cursor: 'pointer',
                            }}
                        >
                            <div className="ec-kpi-top">
                                <div className="ec-kpi-icon" style={{ background: k.bg, color: k.color }}>
                                    {k.icon}
                                </div>
                                <span style={{
                                    fontSize: 10,
                                    fontWeight: 700,
                                    padding: '2px 8px',
                                    borderRadius: 20,
                                    background: k.badgeBg,
                                    color: k.badgeColor,
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.04em'
                                }}>
                                    {k.badgeText}
                                </span>
                            </div>
                            <p className="ec-kpi-label">{k.label}</p>
                            <p className="ec-kpi-value">{k.value}</p>
                            <p className="ec-kpi-sub">{k.sub}</p>
                        </div>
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
                        placeholder="Search by return ID, customer or product..."
                        value={search}
                        onChange={e => { setSearch(e.target.value); setPage(1); }}
                    />
                </div>
                <select
                    className="ec-input"
                    style={{ width: 'auto', minWidth: 150, height: 36, cursor: 'pointer' }}
                    value={filterStatus}
                    onChange={e => { setFilterStatus(e.target.value); setPage(1); }}
                >
                    {allStatuses.map(s => (
                        <option key={s} value={s}>{s === 'All' ? 'All Statuses' : s}</option>
                    ))}
                </select>
                <select
                    className="ec-input"
                    style={{ width: 'auto', minWidth: 170, height: 36, cursor: 'pointer' }}
                    value={filterReason}
                    onChange={e => { setFilterReason(e.target.value); setPage(1); }}
                >
                    {allReasons.map(r => (
                        <option key={r} value={r}>{r}</option>
                    ))}
                </select>
                {(search || filterStatus !== 'All' || filterReason !== 'All Reasons') && (
                    <button
                        className="adm-btn-secondary"
                        style={{ fontSize: 12 }}
                        onClick={() => { setSearch(''); setFilterStatus('All'); setFilterReason('All Reasons'); setPage(1); }}
                    >
                        ✕ Reset
                    </button>
                )}
            </div>

            {/* Table */}
            <div className="ec-table-card">
                <div className="ec-table-scroll">
                <table className="ec-table">
                    <thead>
                        <tr>
                            {['Return ID', 'Customer', 'Product', 'Reason', 'Amount', 'Refund', 'Date', 'Status', 'Actions'].map(h => (
                                <th key={h} style={{ textAlign: h === 'Actions' ? 'right' : 'left' }}>
                                    {h}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {loading && (
                            <tr>
                                <td colSpan={9} style={{ padding: 40, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                                    Loading real-time return requests…
                                </td>
                            </tr>
                        )}
                        {!loading && paginated.map((r, i) => {
                            const sc = statusCfg[r.status] || defaultStatusCfg;
                            const rc = reasonCfg[r.reason] || defaultReasonCfg;
                            const canApprove = r.status !== 'Approved' && r.status !== 'Refunded' && r.status !== 'Rejected';
                            const canComplete = r.status === 'Approved' || r.status === 'Pickup Scheduled';
                            const canExchange = r.status !== 'Refunded';
                            const canReject = r.status !== 'Rejected' && r.status !== 'Refunded';
                            const hasMoreActions = canApprove || canComplete || canExchange || canReject;
                            const isMenuOpen = openActionMenuId === (r.id || i);
                            return (
                                <tr key={r.id || i} style={{ borderBottom: '1px solid #f3f4f6' }}
                                    onMouseEnter={e => e.currentTarget.style.background = '#fafafa'}
                                    onMouseLeave={e => e.currentTarget.style.background = ''}>
                                    <td style={{ padding: '12px 14px', fontFamily: 'monospace', fontSize: 11, color: '#6b7280', fontWeight: 600, minWidth: 95, whiteSpace: 'nowrap' }}>
                                        <p style={{ color: '#4f46e5', fontWeight: 700, margin: 0 }}>{r.id}</p>
                                        <p style={{ color: '#9ca3af', marginTop: 2, fontSize: 10 }}>{r.orderId}</p>
                                    </td>
                                    <td style={{ padding: '12px 14px', minWidth: 140, maxWidth: 190 }}>
                                        <p style={{ fontSize: 13, fontWeight: 600, color: '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={r.customer}>{r.customer}</p>
                                        <p style={{ fontSize: 11, color: '#9ca3af', marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={r.email}>{r.email}</p>
                                    </td>
                                    <td style={{ padding: '12px 14px', fontSize: 12, color: '#374151', minWidth: 170, maxWidth: 220 }}>
                                        <p style={{ fontWeight: 600, color: '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: 1.35 }} title={r.product}>
                                            {r.product && r.product.toLowerCase() !== 'product' ? r.product : '—'}
                                        </p>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'nowrap', overflow: 'hidden', marginTop: 3 }}>
                                            <span style={{ color: '#64748b', fontSize: 11, fontWeight: 500, whiteSpace: 'nowrap' }}>{r.qty} item(s)</span>
                                            {r.sku && (
                                                <span style={{ color: '#64748b', fontSize: 10, fontFamily: 'monospace', background: '#f1f5f9', padding: '1px 5px', borderRadius: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    {r.sku}
                                                </span>
                                            )}
                                            {r.condition && (
                                                <span style={{ color: r.condition === 'sellable' ? '#059669' : '#d97706', fontSize: 10, textTransform: 'capitalize', fontWeight: 500, whiteSpace: 'nowrap' }}>
                                                    • {r.condition}
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                    <td style={{ padding: '12px 14px', minWidth: 140, maxWidth: 200 }}>
                                        <span style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 5,
                                            padding: '4px 10px',
                                            borderRadius: 20,
                                            fontSize: 11,
                                            fontWeight: 600,
                                            background: rc?.bg || '#f3f4f6',
                                            color: rc?.color || '#374151',
                                            lineHeight: 1.3,
                                            maxWidth: '100%',
                                            whiteSpace: 'nowrap',
                                            overflow: 'hidden',
                                        }} title={r.description && r.description !== '—' ? r.description : r.reason}>
                                            {rc?.icon} <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.reason}</span>
                                        </span>
                                    </td>
                                    <td style={{ padding: '12px 14px', fontSize: 13, fontWeight: 700, color: '#111827', minWidth: 80, whiteSpace: 'nowrap' }}>
                                        {fmt(r.amount)}
                                    </td>
                                    <td style={{ padding: '12px 14px', minWidth: 120, whiteSpace: 'nowrap' }}>
                                        <p style={{ fontSize: 12, color: '#374151', fontWeight: 500 }}>{r.refundMethod}</p>
                                        <p style={{
                                            fontSize: 11,
                                            color: r.refundStatus === 'Completed' || r.refundStatus === 'Refunded' ? '#10b981' : '#f59e0b',
                                            fontWeight: 600,
                                            marginTop: 1
                                        }}>
                                            {r.refundStatus}
                                        </p>
                                    </td>
                                    <td style={{ padding: '12px 14px', fontSize: 12, color: '#6b7280', whiteSpace: 'nowrap', minWidth: 95 }}>{r.date}</td>
                                    <td style={{ padding: '12px 14px', minWidth: 120, whiteSpace: 'nowrap' }}>
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700, background: sc?.bg || '#f3f4f6', color: sc?.color || '#374151' }}>
                                            {sc?.icon || <BsClockHistory size={10} />} {r.status}
                                        </span>
                                    </td>
                                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap', position: 'relative' }}>
                                        <div className="ec-row-actions" style={{ flexWrap: 'nowrap' }}>
                                            {/* 1. View */}
                                            <button
                                                type="button"
                                                className="adm-action-btn"
                                                style={{ marginRight: 0 }}
                                                onClick={() => handleView(r)}
                                                title="View"
                                            >
                                                <BsEye size={13} />
                                            </button>

                                            {/* 2. Download / Print Slip */}
                                            <button
                                                type="button"
                                                className="adm-action-btn"
                                                style={{ marginRight: 0, color: '#0284c7', borderColor: '#bae6fd', background: '#f0f9ff' }}
                                                onClick={() => handlePrintSlip(r)}
                                                title="Download Slip"
                                            >
                                                <BsPrinter size={12} />
                                            </button>

                                            {/* 3. Edit */}
                                            <button
                                                type="button"
                                                className="adm-action-btn"
                                                style={{ marginRight: 0, color: '#2563eb', borderColor: '#bfdbfe', background: '#eff6ff' }}
                                                onClick={() => setEditTarget(r)}
                                                title="Edit"
                                            >
                                                <BsPencilSquare size={12} />
                                            </button>

                                            {/* 4. Consistent Workflow Actions Slot (Approve / Complete / Exchange / Reject) */}
                                            <div style={{ position: 'relative', display: 'inline-flex' }}>
                                                <button
                                                    type="button"
                                                    className="adm-action-btn"
                                                    style={{ marginRight: 0, opacity: hasMoreActions ? 1 : 0.45, cursor: hasMoreActions ? 'pointer' : 'not-allowed' }}
                                                    disabled={!hasMoreActions}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        const key = r.id || i;
                                                        setOpenActionMenuId(prev => (prev === key ? null : key));
                                                    }}
                                                    title={hasMoreActions ? 'More actions' : 'No workflow actions remaining'}
                                                >
                                                    <BsThreeDotsVertical size={12} />
                                                </button>
                                                {isMenuOpen && hasMoreActions && (
                                                    <div
                                                        onClick={(e) => e.stopPropagation()}
                                                        style={{
                                                            position: 'absolute',
                                                            right: '100%',
                                                            top: '50%',
                                                            transform: 'translateY(-50%)',
                                                            marginRight: 6,
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: 4,
                                                            background: '#ffffff',
                                                            border: '1px solid #e2e8f0',
                                                            borderRadius: 10,
                                                            padding: '4px 6px',
                                                            boxShadow: '0 6px 18px rgba(15, 23, 42, 0.14)',
                                                            zIndex: 30,
                                                            whiteSpace: 'nowrap',
                                                        }}
                                                    >
                                                        {canApprove && (
                                                            <button
                                                                type="button"
                                                                className="adm-action-btn"
                                                                style={{ marginRight: 0, color: '#16a34a', borderColor: '#bbf7d0', background: '#f0fdf4' }}
                                                                onClick={() => { setOpenActionMenuId(null); handleApprove(r); }}
                                                                disabled={actionLoading === r.id}
                                                                title="Approve"
                                                            >
                                                                <BsCheckLg size={12} />
                                                            </button>
                                                        )}
                                                        {canComplete && (
                                                            <button
                                                                type="button"
                                                                className="adm-action-btn"
                                                                style={{ marginRight: 0, color: '#059669', borderColor: '#a7f3d0', background: '#ecfdf5' }}
                                                                onClick={() => { setOpenActionMenuId(null); handleComplete(r); }}
                                                                disabled={actionLoading === r.id}
                                                                title="Complete Return & Restock"
                                                            >
                                                                <BsBoxSeam size={12} />
                                                            </button>
                                                        )}
                                                        {canExchange && (
                                                            <button
                                                                type="button"
                                                                className="adm-action-btn"
                                                                style={{ marginRight: 0, color: '#8b5cf6', borderColor: '#ddd6fe', background: '#f5f3ff' }}
                                                                onClick={() => { setOpenActionMenuId(null); setExchangeTarget(r); }}
                                                                title="Exchange"
                                                            >
                                                                <BsArrowLeftRight size={12} />
                                                            </button>
                                                        )}
                                                        {canReject && (
                                                            <button
                                                                type="button"
                                                                className="adm-action-btn"
                                                                style={{ marginRight: 0, color: '#dc2626', borderColor: '#fecaca', background: '#fef2f2' }}
                                                                onClick={() => { setOpenActionMenuId(null); setRejectTarget(r); }}
                                                                title="Reject"
                                                            >
                                                                <BsXCircle size={12} />
                                                            </button>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                        {!loading && paginated.length === 0 && (
                            <tr><td colSpan={9} style={{ padding: 40, textAlign: 'center', color: '#9ca3af', fontSize: 13 }}>No return requests found</td></tr>
                        )}
                    </tbody>
                </table>
                </div>

                {/* Pagination */}
                <div className="ec-pagination">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                        <span className="ec-pagination-info">
                            {filtered.length === 0
                                ? 'No return requests'
                                : <>Showing <strong>{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)}</strong> of <strong>{filtered.length}</strong> entries</>
                            }
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ fontSize: 11, color: '#94a3b8' }}>Rows per page:</span>
                            <select
                                value={pageSize}
                                onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}
                                style={{
                                    padding: '3px 8px',
                                    borderRadius: 6,
                                    border: '1px solid #cbd5e1',
                                    background: '#fff',
                                    fontSize: 12,
                                    color: '#334155',
                                    cursor: 'pointer',
                                    outline: 'none'
                                }}
                            >
                                {[5, 10, 20, 50].map(sz => (
                                    <option key={sz} value={sz}>{sz}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                    {totalPages > 1 && (
                        <div className="ec-pagination-controls">
                            <button
                                type="button"
                                className="ec-pg-btn"
                                disabled={page === 1}
                                onClick={() => setPage(p => Math.max(1, p - 1))}
                            >
                                <BsChevronLeft size={11} /> Prev
                            </button>
                            {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                                <button
                                    key={p}
                                    type="button"
                                    onClick={() => setPage(p)}
                                    className={`ec-pg-btn ${p === page ? 'ec-pg-btn--active' : ''}`}
                                >
                                    {p}
                                </button>
                            ))}
                            <button
                                type="button"
                                className="ec-pg-btn"
                                disabled={page >= totalPages}
                                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                            >
                                Next <BsChevronRight size={11} />
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {selected && (
                <ReturnModal
                    request={selected}
                    onClose={() => setSelected(null)}
                    onAction={handleAction}
                    onApprove={handleApprove}
                    onComplete={handleComplete}
                    onReject={setRejectTarget}
                    onPrintSlip={handlePrintSlip}
                    onExchange={setExchangeTarget}
                    onEdit={setEditTarget}
                />
            )}

            {showCreateModal && (
                <CreateReturnModal
                    onClose={() => setShowCreateModal(false)}
                    onSuccess={() => {
                        setShowCreateModal(false);
                        showToast('New return request created successfully!');
                        fetchReturns();
                    }}
                />
            )}

            {editTarget && (
                <EditReturnModal
                    request={editTarget}
                    onClose={() => setEditTarget(null)}
                    onSuccess={() => {
                        setEditTarget(null);
                        showToast(`Return ${editTarget.id} updated successfully!`);
                        fetchReturns();
                    }}
                />
            )}

            {rejectTarget && (
                <RejectReturnModal
                    request={rejectTarget}
                    onClose={() => setRejectTarget(null)}
                    onSuccess={() => {
                        setRejectTarget(null);
                        showToast(`Return ${rejectTarget.id} marked as rejected.`);
                        fetchReturns();
                    }}
                />
            )}

            {exchangeTarget && (
                <ExchangeModal
                    request={exchangeTarget}
                    onClose={() => setExchangeTarget(null)}
                    onSuccess={(exOrder) => {
                        setExchangeTarget(null);
                        showToast(`Exchange order created successfully${exOrder?.id ? ` (Order #${exOrder.id})` : ''}!`);
                        fetchReturns();
                    }}
                />
            )}
        </div>
    );
};

export default ReturnManagement;
