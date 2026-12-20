import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './ui.css';

/**
 * Section label inside ActionMenu dropdowns.
 */
export const ActionMenuSection = ({ title, children, className = '', style = {} }) => (
    <div className={`ros-action-menu-section ${className}`.trim()} style={style}>
        {title ?? children}
    </div>
);

/**
 * Thin horizontal divider between ActionMenu groups.
 */
export const ActionMenuDivider = ({ className = '', style = {} }) => (
    <div role="separator" className={`ros-action-menu-divider ${className}`.trim()} style={style} />
);

/**
 * Standardized interactive item inside ActionMenu.
 */
export const ActionMenuItem = ({
    icon = null,
    label,
    children,
    tone = 'default', // 'default' | 'primary' | 'success' | 'danger' | 'warning'
    disabled = false,
    onClick,
    className = '',
    style = {},
    ...props
}) => (
    <button
        type="button"
        role="menuitem"
        disabled={disabled}
        onClick={onClick}
        className={`ros-action-menu-item ros-action-menu-item--${tone} ${className}`.trim()}
        style={style}
        {...props}
    >
        {icon && <span className="ros-action-menu-item-icon">{icon}</span>}
        <span className="ros-action-menu-item-label">{label ?? children}</span>
    </button>
);

/**
 * Viewport-safe Floating Action Menu (promoted from BillingActionMenu).
 * Portals to document.body and flips upward or becomes internally scrollable
 * whenever space below the trigger button is limited.
 */
export const ActionMenu = ({
    open,
    isOpen,
    anchorEl,
    onClose,
    minWidth = 220,
    align = 'end', // 'end' | 'start'
    items = null,
    className = '',
    style = {},
    children,
}) => {
    const visible = Boolean(open ?? isOpen);
    const menuRef = useRef(null);
    const safeMinWidth =
        typeof window !== 'undefined'
            ? Math.min(minWidth, Math.max(160, window.innerWidth - 24))
            : minWidth;
    const [coords, setCoords] = useState({
        top: 0,
        left: undefined,
        right: 12,
        maxHeight: undefined,
        ready: false,
    });

    useLayoutEffect(() => {
        if (!visible || !anchorEl || !menuRef.current) {
            setCoords((prev) => (prev.ready ? { ...prev, ready: false } : prev));
            return;
        }

        const updatePosition = () => {
            if (!anchorEl || !menuRef.current) return;
            const rect = anchorEl.getBoundingClientRect();
            const menuRect = menuRef.current.getBoundingClientRect();
            const viewportH = window.innerHeight;
            const viewportW = window.innerWidth;
            const margin = 12;
            const gap = 6;
            const currentMinWidth = Math.min(minWidth, Math.max(160, viewportW - margin * 2));

            const measuredHeight = menuRef.current.scrollHeight || menuRect.height || 300;
            const measuredWidth = Math.min(
                viewportW - margin * 2,
                Math.max(currentMinWidth, menuRect.width || currentMinWidth)
            );

            const spaceBelow = viewportH - rect.bottom - margin - gap;
            const spaceAbove = rect.top - margin - gap;

            const openUpward = measuredHeight > spaceBelow && spaceAbove > spaceBelow;
            const availableSpace = Math.max(140, openUpward ? spaceAbove : spaceBelow);
            const renderedHeight = Math.min(measuredHeight, availableSpace);

            const top = openUpward
                ? Math.max(margin, rect.top - gap - renderedHeight)
                : Math.min(rect.bottom + gap, viewportH - margin - renderedHeight);

            if (align === 'start') {
                const maxLeft = Math.max(margin, viewportW - measuredWidth - margin);
                const left = Math.max(margin, Math.min(rect.left, maxLeft));
                setCoords({
                    top,
                    left,
                    right: undefined,
                    maxHeight: measuredHeight > availableSpace ? availableSpace : undefined,
                    ready: true,
                });
            } else {
                let right = viewportW - rect.right;
                right = Math.max(margin, Math.min(right, viewportW - measuredWidth - margin));
                setCoords({
                    top,
                    left: undefined,
                    right,
                    maxHeight: measuredHeight > availableSpace ? availableSpace : undefined,
                    ready: true,
                });
            }
        };

        updatePosition();
        window.addEventListener('resize', updatePosition);
        return () => window.removeEventListener('resize', updatePosition);
    }, [visible, anchorEl, minWidth, align, items, children]);

    useEffect(() => {
        if (!visible) return undefined;

        const handleOutsideClick = (e) => {
            if (menuRef.current && menuRef.current.contains(e.target)) return;
            if (anchorEl && anchorEl.contains(e.target)) return;
            onClose?.();
        };

        const handleScroll = (e) => {
            if (menuRef.current && menuRef.current.contains(e.target)) return;
            onClose?.();
        };

        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                onClose?.();
                if (anchorEl && typeof anchorEl.focus === 'function') {
                    anchorEl.focus();
                }
                return;
            }
            if (!menuRef.current) return;
            const focusable = Array.from(
                menuRef.current.querySelectorAll('[role="menuitem"]:not(:disabled)')
            );
            if (focusable.length === 0) return;
            const currentIdx = focusable.indexOf(document.activeElement);
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                const next = focusable[(currentIdx + 1) % focusable.length];
                next?.focus();
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                const prev = focusable[(currentIdx - 1 + focusable.length) % focusable.length];
                prev?.focus();
            } else if (e.key === 'Home') {
                e.preventDefault();
                focusable[0]?.focus();
            } else if (e.key === 'End') {
                e.preventDefault();
                focusable[focusable.length - 1]?.focus();
            }
        };

        document.addEventListener('click', handleOutsideClick);
        window.addEventListener('scroll', handleScroll, true);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('click', handleOutsideClick);
            window.removeEventListener('scroll', handleScroll, true);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [visible, anchorEl, onClose]);

    if (!visible || !anchorEl) return null;

    return createPortal(
        <div
            ref={menuRef}
            role="menu"
            className={`custom-scrollbar ros-action-menu ${className}`.trim()}
            onClick={(e) => e.stopPropagation()}
            style={{
                position: 'fixed',
                top: coords.top,
                left: coords.left,
                right: coords.right,
                zIndex: 3000,
                minWidth: safeMinWidth,
                maxHeight: coords.maxHeight,
                overflowY: coords.maxHeight ? 'auto' : 'visible',
                visibility: coords.ready ? 'visible' : 'hidden',
                ...style,
            }}
        >
            {Array.isArray(items) &&
                items.map((item, idx) => {
                    if (!item || item.hidden) return null;
                    if (item.type === 'divider') {
                        return <ActionMenuDivider key={item.id || `div-${idx}`} />;
                    }
                    if (item.type === 'section') {
                        return <ActionMenuSection key={item.id || `sec-${idx}`} title={item.label || item.title} />;
                    }
                    return (
                        <ActionMenuItem
                            key={item.id || item.label || idx}
                            id={item.id}
                            icon={item.icon}
                            label={item.label}
                            tone={item.tone || item.variant || 'default'}
                            disabled={Boolean(item.disabled)}
                            title={item.title}
                            onClick={() => {
                                if (item.closeOnClick !== false) onClose?.();
                                item.onClick?.();
                            }}
                        />
                    );
                })}
            {children}
        </div>,
        document.body
    );
};

export default ActionMenu;
