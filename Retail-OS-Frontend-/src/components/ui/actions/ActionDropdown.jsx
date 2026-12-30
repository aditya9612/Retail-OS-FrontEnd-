import React, { useContext, useMemo, useRef, useState } from 'react';
import { BsChevronDown, BsThreeDotsVertical } from 'react-icons/bs';
import AuthContext from '../../../context/AuthContext';
import { ActionMenu, ActionMenuDivider, ActionMenuItem, ActionMenuSection } from '../ActionMenu';
import { checkActionPermission } from './actionConfig';
import { ActionButton } from './ActionButton';
import { ActionConfirmDialog } from './ActionConfirmDialog';

/**
 * Self-contained ActionDropdown combining an accessible trigger ActionButton
 * with the viewport-safe portal ActionMenu, RBAC permission filtering,
 * and optional confirmation prompts on dangerous menu items.
 */
export const ActionDropdown = ({
    items = [],
    label = '',
    icon,
    iconOnly,
    variant = 'secondary',
    size = 'sm',
    tooltip = 'More Actions',
    align = 'end', // 'start' | 'end'
    minWidth = 220,
    disabled = false,
    loading = false,
    showCaret = true,
    permission,
    anyPermissions,
    allPermissions,
    canPerform,
    unauthorizedBehavior = 'hide',
    triggerProps = {},
    children,
}) => {
    const authCtx = useContext(AuthContext);
    const triggerRef = useRef(null);
    const [open, setOpen] = useState(false);
    const [pendingConfirmItem, setPendingConfirmItem] = useState(null);
    const [confirmBusy, setConfirmBusy] = useState(false);

    const isTriggerPermitted = checkActionPermission(authCtx?.user ?? null, {
        permission,
        anyPermissions,
        allPermissions,
        canPerform,
    });

    const visibleItems = useMemo(() => {
        if (!Array.isArray(items)) return [];
        const filtered = items.filter((item) => {
            if (!item || item.hidden) return false;
            if (item.type === 'divider' || item.type === 'section') return true;
            return checkActionPermission(authCtx?.user ?? null, item);
        });
        // Strip leading, trailing, or consecutive dividers left after permission filtering
        return filtered.filter((item, idx, arr) => {
            if (item.type !== 'divider') return true;
            const prev = arr[idx - 1];
            const next = arr[idx + 1];
            if (!prev || !next) return false;
            if (prev.type === 'divider') return false;
            return true;
        });
    }, [items, authCtx?.user]);

    if (!isTriggerPermitted && unauthorizedBehavior === 'hide') {
        return null;
    }

    const isIconOnlyTrigger = iconOnly ?? !label;
    const defaultIcon = icon ?? (isIconOnlyTrigger ? <BsThreeDotsVertical size={14} /> : undefined);

    const handleItemSelect = (item) => {
        if (item.closeOnClick !== false) setOpen(false);
        if (item.confirm) {
            setPendingConfirmItem(item);
            return;
        }
        item.onClick?.();
    };

    const handleConfirmExecute = async () => {
        const target = pendingConfirmItem;
        if (!target?.onClick) {
            setPendingConfirmItem(null);
            return;
        }
        try {
            const res = target.onClick();
            if (res && typeof res.then === 'function') {
                setConfirmBusy(true);
                await res;
            }
            setPendingConfirmItem(null);
        } finally {
            setConfirmBusy(false);
        }
    };

    const confirmCfg =
        pendingConfirmItem && typeof pendingConfirmItem.confirm === 'object'
            ? pendingConfirmItem.confirm
            : {};

    return (
        <div style={{ position: 'relative', display: 'inline-flex' }}>
            <ActionButton
                ref={triggerRef}
                variant={variant}
                size={size}
                icon={defaultIcon}
                iconOnly={isIconOnlyTrigger}
                label={
                    isIconOnlyTrigger
                        ? undefined
                        : (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                <span>{label}</span>
                                {showCaret && <BsChevronDown size={11} aria-hidden="true" />}
                            </span>
                        )
                }
                tooltip={tooltip}
                disabled={disabled || !isTriggerPermitted}
                loading={loading}
                active={open}
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={(e) => {
                    e?.stopPropagation?.();
                    setOpen((prev) => !prev);
                }}
                {...triggerProps}
            />

            <ActionMenu
                open={open}
                anchorEl={triggerRef.current}
                onClose={() => setOpen(false)}
                minWidth={minWidth}
                align={align}
            >
                {visibleItems.map((item, idx) => {
                    if (item.type === 'divider') {
                        return <ActionMenuDivider key={item.id || `div-${idx}`} />;
                    }
                    if (item.type === 'section') {
                        return (
                            <ActionMenuSection
                                key={item.id || `sec-${idx}`}
                                title={item.label || item.title}
                            />
                        );
                    }
                    return (
                        <ActionMenuItem
                            key={item.id || item.label || idx}
                            id={item.id}
                            icon={item.icon}
                            label={item.label}
                            tone={item.tone || item.variant || 'default'}
                            disabled={Boolean(item.disabled)}
                            title={item.title || item.tooltip}
                            onClick={() => handleItemSelect(item)}
                        />
                    );
                })}
                {children}
            </ActionMenu>

            <ActionConfirmDialog
                open={Boolean(pendingConfirmItem)}
                onClose={() => {
                    if (!confirmBusy) setPendingConfirmItem(null);
                }}
                onConfirm={handleConfirmExecute}
                loading={confirmBusy}
                title={confirmCfg.title ?? pendingConfirmItem?.confirmTitle ?? 'Confirm Action'}
                message={
                    confirmCfg.message ??
                    pendingConfirmItem?.confirmMessage ??
                    `Proceed with "${pendingConfirmItem?.label || 'this action'}"?`
                }
                confirmText={
                    confirmCfg.confirmText ??
                    pendingConfirmItem?.confirmText ??
                    pendingConfirmItem?.label ??
                    'Confirm'
                }
                cancelText={confirmCfg.cancelText ?? pendingConfirmItem?.cancelText ?? 'Cancel'}
                variant={
                    confirmCfg.variant ??
                    pendingConfirmItem?.confirmVariant ??
                    (pendingConfirmItem?.tone === 'danger' ? 'danger' : 'primary')
                }
            />
        </div>
    );
};

export default ActionDropdown;
