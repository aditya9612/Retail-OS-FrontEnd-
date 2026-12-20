import React, { useEffect } from 'react';
import { BsX } from 'react-icons/bs';
import Button from './Button';
import './ui.css';

export const Modal = ({
    open,
    isOpen,
    onClose,
    title,
    subtitle = '',
    icon = null,
    size = 'md', // 'sm' | 'md' | 'lg' | 'xl'
    headerExtras = null,
    footer = null,
    disableBackdropClose = false,
    bodyStyle = {},
    children,
}) => {
    const visible = Boolean(open ?? isOpen);

    useEffect(() => {
        if (!visible || disableBackdropClose || typeof document === 'undefined') return undefined;
        const handleEsc = (e) => {
            if (e.key === 'Escape' && onClose) onClose();
        };
        document.addEventListener('keydown', handleEsc);
        return () => document.removeEventListener('keydown', handleEsc);
    }, [visible, disableBackdropClose, onClose]);

    if (!visible) return null;

    return (
        <div
            className="ros-overlay"
            onClick={() => {
                if (!disableBackdropClose && onClose) onClose();
            }}
        >
            <div
                className={`ros-modal ros-modal--${size}`}
                role="dialog"
                aria-modal="true"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="ros-modal-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        {icon && (
                            <div
                                style={{
                                    width: 36,
                                    height: 36,
                                    borderRadius: 10,
                                    background: '#eef2ff',
                                    color: '#6366f1',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                }}
                            >
                                {icon}
                            </div>
                        )}
                        <div style={{ minWidth: 0 }}>
                            {title && <h3 className="ros-modal-title">{title}</h3>}
                            {subtitle && <div className="ros-modal-subtitle">{subtitle}</div>}
                        </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {headerExtras}
                        <button
                            type="button"
                            className="ros-modal-close"
                            onClick={onClose}
                            disabled={disableBackdropClose}
                            aria-label="Close modal"
                        >
                            <BsX size={22} />
                        </button>
                    </div>
                </div>

                <div className="ros-modal-body custom-scrollbar" style={bodyStyle}>
                    {children}
                </div>

                {footer && <div className="ros-modal-footer">{footer}</div>}
            </div>
        </div>
    );
};

export const SlideDrawer = ({
    open,
    isOpen,
    onClose,
    title,
    subtitle = '',
    maxWidth = 460,
    footer = null,
    children,
}) => {
    const visible = Boolean(open ?? isOpen);

    useEffect(() => {
        if (!visible || typeof document === 'undefined') return undefined;
        const handleEsc = (e) => {
            if (e.key === 'Escape' && onClose) onClose();
        };
        document.addEventListener('keydown', handleEsc);
        return () => document.removeEventListener('keydown', handleEsc);
    }, [visible, onClose]);

    if (!visible) return null;

    return (
        <div className="ros-overlay ros-overlay--drawer" onClick={onClose}>
            <div
                className="ros-drawer"
                role="dialog"
                aria-modal="true"
                style={{ maxWidth }}
                onClick={(e) => e.stopPropagation()}
            >
                <div className="ros-modal-header">
                    <div style={{ minWidth: 0 }}>
                        {title && <h3 className="ros-modal-title">{title}</h3>}
                        {subtitle && <div className="ros-modal-subtitle">{subtitle}</div>}
                    </div>
                    <button
                        type="button"
                        className="ros-modal-close"
                        onClick={onClose}
                        aria-label="Close drawer"
                    >
                        <BsX size={22} />
                    </button>
                </div>

                <div className="ros-modal-body custom-scrollbar">{children}</div>
                {footer && <div className="ros-modal-footer">{footer}</div>}
            </div>
        </div>
    );
};

export const ConfirmDialog = ({
    open,
    isOpen,
    onClose,
    onConfirm,
    title = 'Confirm Action',
    message = 'Are you sure you want to proceed?',
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    variant = 'danger', // 'danger' | 'primary' | 'success'
    loading = false,
}) => (
    <Modal
        open={open ?? isOpen}
        onClose={onClose}
        title={title}
        size="sm"
        disableBackdropClose={loading}
        footer={
            <>
                <Button variant="secondary" onClick={onClose} disabled={loading}>
                    {cancelText}
                </Button>
                <Button variant={variant} onClick={onConfirm} loading={loading}>
                    {confirmText}
                </Button>
            </>
        }
    >
        <p style={{ margin: 0, fontSize: 13.5, color: '#475569', lineHeight: 1.55 }}>{message}</p>
    </Modal>
);

export default Modal;
