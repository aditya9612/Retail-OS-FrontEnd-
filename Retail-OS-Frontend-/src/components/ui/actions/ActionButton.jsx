import React, { useContext, useState } from 'react';
import { BsArrowRepeat } from 'react-icons/bs';
import AuthContext from '../../../context/AuthContext';
import { checkActionPermission } from './actionConfig';
import { getActionIcon } from './actionIcons';
import { ActionConfirmDialog } from './ActionConfirmDialog';
import '../ui.css';
import './actions.css';

const VARIANT_CLASS_MAP = {
    primary: 'primary',
    secondary: 'secondary',
    outline: 'outline',
    ghost: 'ghost',
    danger: 'danger',
    success: 'success',
    warning: 'warning',
    neutral: 'neutral',
    default: 'neutral',
    view: 'view',
    edit: 'edit',
    info: 'info',
    pdf: 'pdf',
    whatsapp: 'whatsapp',
    download: 'download',
    approve: 'approve',
    reject: 'reject',
    delete: 'delete',
    cancel: 'delete',
    print: 'info',
    more: 'neutral',
    'subtle-success': 'approve',
    'subtle-danger': 'delete',
};

const ICON_SIZE_MAP = {
    xs: 12,
    sm: 13,
    md: 14,
    lg: 15,
};

/**
 * Centralized base ActionButton for all Retail OS modules.
 * Supports visual variants, icon-only/label modes, loading & disabled states,
 * RBAC permission visibility, and optional confirmation dialogs.
 */
export const ActionButton = ({
    variant,
    intent,
    tone,
    size = 'md', // 'xs' | 'sm' | 'md' | 'lg'
    icon,
    iconKey,
    iconPosition = 'left', // 'left' | 'right'
    label,
    children,
    iconOnly,
    hideLabel = false,
    loading = false,
    loadingLabel,
    disabled = false,
    active = false,
    tooltip,
    title,
    permission,
    anyPermissions,
    allPermissions,
    canPerform,
    unauthorizedBehavior = 'hide', // 'hide' | 'disable'
    confirm = false,
    confirmTitle,
    confirmMessage,
    confirmText,
    cancelText,
    confirmVariant,
    onConfirm,
    onClick,
    type = 'button',
    className = '',
    ...props
}) => {
    const authCtx = useContext(AuthContext);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [confirmBusy, setConfirmBusy] = useState(false);

    const isPermitted = checkActionPermission(authCtx?.user ?? null, {
        permission,
        anyPermissions,
        allPermissions,
        canPerform,
    });

    if (!isPermitted && unauthorizedBehavior === 'hide') {
        return null;
    }

    const rawVariant = variant ?? intent ?? tone ?? 'secondary';
    const resolvedVariant = VARIANT_CLASS_MAP[rawVariant] || 'secondary';
    const resolvedSize = ['xs', 'sm', 'md', 'lg'].includes(size) ? size : 'md';
    const iconSize = ICON_SIZE_MAP[resolvedSize] || 14;

    const rawContent = children ?? label;
    const displayContent = loading && loadingLabel ? loadingLabel : rawContent;

    const resolvedIcon =
        icon !== undefined
            ? icon
            : iconKey
            ? getActionIcon(iconKey, iconSize)
            : null;

    const hasVisibleContent = rawContent !== null && rawContent !== undefined && rawContent !== '';
    const showIconOnly = Boolean(
        iconOnly !== undefined
            ? iconOnly
            : (hideLabel || (resolvedIcon && !hasVisibleContent))
    );

    const resolvedTitle =
        !isPermitted
            ? 'You do not have permission for this action'
            : (title ?? tooltip ?? (showIconOnly && typeof rawContent === 'string' ? rawContent : undefined));

    const resolvedAriaLabel =
        props['aria-label'] ||
        (showIconOnly
            ? (typeof resolvedTitle === 'string'
                ? resolvedTitle
                : (typeof rawContent === 'string' ? rawContent : 'Action button'))
            : undefined);

    const isDisabled = Boolean(disabled || loading || !isPermitted);

    const confirmCfg = typeof confirm === 'object' && confirm !== null ? confirm : {};
    const requiresConfirm = Boolean(confirm);

    const handleButtonClick = (e) => {
        if (isDisabled) return;
        if (requiresConfirm) {
            setConfirmOpen(true);
            return;
        }
        onClick?.(e);
    };

    const handleConfirmExecute = async () => {
        const handler = onConfirm || onClick;
        if (!handler) {
            setConfirmOpen(false);
            return;
        }
        try {
            const maybePromise = handler();
            if (maybePromise && typeof maybePromise.then === 'function') {
                setConfirmBusy(true);
                await maybePromise;
            }
            setConfirmOpen(false);
        } finally {
            setConfirmBusy(false);
        }
    };

    const sizeClass =
        resolvedSize === 'xs'
            ? 'ros-action-btn--xs'
            : resolvedSize === 'lg'
            ? 'ros-action-btn--lg'
            : resolvedSize === 'md'
            ? 'ros-action-btn--md'
            : '';

    const spinnerEl = <BsArrowRepeat size={iconSize} className="spin" aria-hidden="true" />;
    const visualIcon = loading ? spinnerEl : resolvedIcon;

    return (
        <>
            <button
                type={type}
                disabled={isDisabled}
                title={resolvedTitle}
                aria-label={resolvedAriaLabel}
                aria-busy={loading || undefined}
                className={[
                    'ros-action-btn',
                    `ros-action-btn--${resolvedVariant}`,
                    sizeClass,
                    showIconOnly ? 'ros-action-btn--icon-only' : '',
                    active ? 'ros-action-btn--active' : '',
                    className,
                ]
                    .filter(Boolean)
                    .join(' ')}
                onClick={handleButtonClick}
                {...props}
            >
                {iconPosition !== 'right' && visualIcon}
                {!showIconOnly && displayContent !== null && displayContent !== undefined && displayContent !== '' && (
                    <span>{displayContent}</span>
                )}
                {iconPosition === 'right' && visualIcon}
            </button>

            {requiresConfirm && (
                <ActionConfirmDialog
                    open={confirmOpen}
                    onClose={() => {
                        if (!confirmBusy) setConfirmOpen(false);
                    }}
                    onConfirm={handleConfirmExecute}
                    loading={confirmBusy}
                    title={confirmCfg.title ?? confirmTitle ?? 'Confirm Action'}
                    message={confirmCfg.message ?? confirmMessage ?? 'Are you sure you want to proceed?'}
                    confirmText={confirmCfg.confirmText ?? confirmText ?? (typeof rawContent === 'string' ? rawContent : 'Confirm')}
                    cancelText={confirmCfg.cancelText ?? cancelText ?? 'Cancel'}
                    variant={confirmCfg.variant ?? confirmVariant ?? (resolvedVariant === 'danger' ? 'danger' : 'primary')}
                />
            )}
        </>
    );
};

export default ActionButton;
