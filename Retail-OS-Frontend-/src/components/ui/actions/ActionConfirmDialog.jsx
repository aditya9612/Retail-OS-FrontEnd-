import React from 'react';
import { BsExclamationTriangle, BsShieldCheck, BsCheckCircleFill } from 'react-icons/bs';
import { Modal } from '../Modal';
import Button from '../Button';

const TONE_ICON_STYLES = {
    danger: { bg: '#fef2f2', color: '#dc2626', Icon: BsExclamationTriangle },
    warning: { bg: '#fffbeb', color: '#d97706', Icon: BsExclamationTriangle },
    success: { bg: '#ecfdf5', color: '#059669', Icon: BsCheckCircleFill },
    primary: { bg: '#eef2ff', color: '#4f46e5', Icon: BsShieldCheck },
};

/**
 * Reusable confirmation modal for dangerous or irreversible actions.
 * Built directly on top of the shared Retail OS Modal & Button primitives.
 */
export const ActionConfirmDialog = ({
    open,
    isOpen,
    onClose,
    onConfirm,
    title = 'Confirm Action',
    message = 'Are you sure you want to continue?',
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    variant = 'danger', // 'danger' | 'warning' | 'primary' | 'success'
    loading = false,
}) => {
    const visible = Boolean(open ?? isOpen);
    const tone = TONE_ICON_STYLES[variant] || TONE_ICON_STYLES.danger;
    const ToneIcon = tone.Icon;
    const buttonVariant = variant === 'warning' ? 'primary' : variant;

    return (
        <Modal
            open={visible}
            onClose={onClose}
            title={title}
            size="sm"
            disableBackdropClose={loading}
            icon={<ToneIcon size={18} style={{ color: tone.color }} />}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose} disabled={loading}>
                        {cancelText}
                    </Button>
                    <Button variant={buttonVariant} onClick={onConfirm} loading={loading}>
                        {confirmText}
                    </Button>
                </>
            }
        >
            <p style={{ margin: 0, fontSize: 13.5, color: '#475569', lineHeight: 1.55 }}>
                {message}
            </p>
        </Modal>
    );
};

export default ActionConfirmDialog;
