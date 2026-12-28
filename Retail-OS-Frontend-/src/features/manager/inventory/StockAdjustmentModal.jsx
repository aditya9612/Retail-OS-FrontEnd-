import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { adjustInventory, stockIn, stockOut } from '../../../services/inventoryService';
import { extractManagerError } from '../../../components/manager/managerErrorUtils';
import { Button, FormField, InlineAlert, Modal, SelectInput, TextInput } from '../../../components/ui';

/**
 * Shared Stock In / Stock Out / Adjustment modal for Branch Stock and Low Stock pages.
 */
const StockAdjustmentModal = ({ modalState, storeId, onClose, onSaved }) => {
    const [adjustType, setAdjustType] = useState('increase');
    const [adjustQty, setAdjustQty] = useState('1');
    const [adjustReason, setAdjustReason] = useState('');
    const [adjustBatch, setAdjustBatch] = useState('');
    const [adjustExpiryDate, setAdjustExpiryDate] = useState('');
    const [errMsg, setErrMsg] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!modalState) return;
        setAdjustType('increase');
        setAdjustQty('1');
        setAdjustReason('');
        setAdjustBatch('');
        setAdjustExpiryDate('');
        setErrMsg('');
    }, [modalState]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!modalState || busy) return;
        const qty = Number(adjustQty);
        const prodId = modalState.item?.product_id ?? modalState.item?.id;
        if (!prodId || !Number.isFinite(qty) || qty <= 0) {
            setErrMsg('Enter a valid positive quantity.');
            return;
        }
        setBusy(true);
        setErrMsg('');
        try {
            if (modalState.mode === 'in') {
                await stockIn({
                    store_id: storeId,
                    product_id: prodId,
                    quantity: qty,
                    batch_number: adjustBatch,
                    notes: adjustReason || 'Manager stock-in',
                    ...(adjustExpiryDate ? { expiry_date: adjustExpiryDate } : {}),
                });
                toast.success('Stock added successfully.');
            } else if (modalState.mode === 'out') {
                await stockOut({
                    store_id: storeId,
                    product_id: prodId,
                    quantity: qty,
                    notes: adjustReason || 'Manager stock-out',
                });
                toast.success('Stock deducted successfully.');
            } else {
                if (adjustReason.trim().length < 3) {
                    setErrMsg('Reason is required (min 3 characters).');
                    setBusy(false);
                    return;
                }
                await adjustInventory({
                    store_id: Number(storeId),
                    product_id: Number(prodId),
                    quantity: qty,
                    adjustment_type: adjustType,
                    reason: adjustReason.trim(),
                });
                toast.success('Stock adjustment applied.');
            }
            onClose?.();
            onSaved?.();
        } catch (err) {
            setErrMsg(extractManagerError(err, 'Inventory update failed.').message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal
            open={Boolean(modalState)}
            onClose={() => !busy && onClose?.()}
            title={
                modalState
                    ? `${modalState.mode === 'in' ? 'Stock In' : modalState.mode === 'out' ? 'Stock Out' : 'Stock Adjustment'} · ${modalState.item?.product_name || modalState.item?.name || ''}`
                    : ''
            }
            size="sm"
            disableBackdropClose={busy}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose} disabled={busy}>
                        Cancel
                    </Button>
                    <Button type="submit" form="mgr-inv-adjust-form" variant="primary" loading={busy}>
                        {busy ? 'Saving…' : 'Apply'}
                    </Button>
                </>
            }
        >
            <form id="mgr-inv-adjust-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {modalState?.mode === 'adjust' && (
                    <FormField label="Adjustment Type">
                        <SelectInput value={adjustType} onChange={(e) => setAdjustType(e.target.value)}>
                            <option value="increase">Increase (+)</option>
                            <option value="decrease">Decrease (-)</option>
                        </SelectInput>
                    </FormField>
                )}
                <FormField label="Quantity" required>
                    <TextInput type="number" min="1" value={adjustQty} onChange={(e) => setAdjustQty(e.target.value)} />
                </FormField>
                {modalState?.mode === 'in' && (
                    <>
                        <FormField label="Batch Number (Optional)">
                            <TextInput type="text" value={adjustBatch} onChange={(e) => setAdjustBatch(e.target.value)} />
                        </FormField>
                        <FormField label="Expiry Date (Optional)">
                            <TextInput type="date" value={adjustExpiryDate} onChange={(e) => setAdjustExpiryDate(e.target.value)} />
                        </FormField>
                    </>
                )}
                <FormField label="Reason / Notes" required={modalState?.mode === 'adjust'}>
                    <TextInput
                        type="text"
                        value={adjustReason}
                        onChange={(e) => setAdjustReason(e.target.value)}
                        placeholder="e.g., Damaged unit write-off / Cycle count"
                    />
                </FormField>
                <InlineAlert variant="error" message={errMsg} />
            </form>
        </Modal>
    );
};

export default StockAdjustmentModal;
