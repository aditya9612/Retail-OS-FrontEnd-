import React from 'react';
import { Button, FormField, InlineAlert, Modal, TextareaInput } from '../../../components/ui';

/**
 * Shared rejection-reason modal for Manager Refund, Return, and Transfer approvals.
 */
const ManagerRejectModal = ({
    open,
    title = 'Reject Request',
    reason,
    onReasonChange,
    error,
    busy = false,
    onClose,
    onSubmit,
}) => (
    <Modal
        open={open}
        onClose={() => !busy && onClose?.()}
        title={open ? title : ''}
        size="sm"
        disableBackdropClose={busy}
        footer={
            <>
                <Button variant="secondary" onClick={onClose} disabled={busy}>
                    Cancel
                </Button>
                <Button type="submit" form="mgr-reject-form" variant="danger" loading={busy}>
                    {busy ? 'Submitting…' : 'Confirm Reject'}
                </Button>
            </>
        }
    >
        <form id="mgr-reject-form" onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <FormField label="Mandatory Rejection Reason" required>
                <TextareaInput
                    rows={3}
                    value={reason}
                    onChange={(e) => onReasonChange?.(e.target.value)}
                    placeholder="Explain why this request is rejected…"
                />
            </FormField>
            <InlineAlert variant="error" message={error} />
        </form>
    </Modal>
);

export default ManagerRejectModal;
