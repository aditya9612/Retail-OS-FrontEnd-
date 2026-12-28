import React from 'react';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import { Button, Modal } from '../../../components/ui';

/**
 * Shared Stock Item Details modal used by Branch Stock and Low Stock pages.
 */
const StockDetailsModal = ({ state, onClose }) => (
    <Modal
        open={Boolean(state?.open)}
        onClose={onClose}
        title="Stock Item Details"
        size="md"
        footer={
            <Button variant="secondary" onClick={onClose}>
                Close
            </Button>
        }
    >
        {state?.loading ? (
            <div style={{ padding: '24px 0', textAlign: 'center', color: '#64748b' }}>Loading stock details...</div>
        ) : state?.data ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                {[
                    ['ID', state.data.id],
                    ['Tenant ID', state.data.tenant_id],
                    ['Store ID', state.data.store_id],
                    ['Product ID', state.data.product_id],
                    ['Supplier ID', state.data.supplier_id],
                    ['Quantity', state.data.quantity],
                    ['Min Stock Level', state.data.min_stock_level],
                    ['Max Stock Level', state.data.max_stock_level],
                    ['Reorder Point', state.data.reorder_point],
                    ['Low Stock Threshold', state.data.low_stock_threshold],
                    ['Stock Status', state.data.stock_status],
                    ['Stock Status Label', state.data.stock_status_label],
                    ['Availability Label', state.data.availability_label],
                    ['Is Low Stock', String(Boolean(state.data.is_low_stock))],
                    ['Batch Number', state.data.batch_number || '—'],
                    ['Expiry Date', state.data.expiry_date || '—'],
                    ['Product Name', state.data.product_name || '—'],
                    ['Product SKU', state.data.product_sku || '—'],
                    ['Store Name', state.data.store_name || '—'],
                    ['Supplier Name', state.data.supplier_name || '—'],
                    ['Cost Price', state.data.cost_price != null ? formatExactCurrency(state.data.cost_price) : '—'],
                    ['Selling Price', state.data.selling_price != null ? formatExactCurrency(state.data.selling_price) : '—'],
                    ['Created At', state.data.created_at ? new Date(state.data.created_at).toLocaleString('en-IN') : '—'],
                ].map(([label, val]) => (
                    <div key={label} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 10px' }}>
                        <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b' }}>{label}</div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>{val ?? '—'}</div>
                    </div>
                ))}
            </div>
        ) : null}
    </Modal>
);

export default StockDetailsModal;
