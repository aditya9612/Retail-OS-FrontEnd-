import React from 'react';
import { BsArrowRepeat } from 'react-icons/bs';
import './ui.css';

const INTENT_MAP = {
    neutral: 'neutral',
    default: 'neutral',
    view: 'view',
    edit: 'edit',
    delete: 'delete',
    danger: 'delete',
    cancel: 'delete',
    approve: 'approve',
    success: 'approve',
    whatsapp: 'whatsapp',
    download: 'download',
    reject: 'reject',
    warning: 'reject',
    info: 'info',
    print: 'info',
    pdf: 'pdf',
    more: 'neutral',
};

/**
 * Shared compact action button for table rows, card headers, and inline toolbars.
 * Styled to match the Retail OS Invoice page action reference (28x28 crisp border, subtle semantic tints).
 */
export const ActionButton = ({
    intent = 'neutral',
    tone,
    variant,
    size = 'sm', // 'xs' | 'sm' | 'md'
    icon = null,
    label = null,
    children,
    iconOnly,
    active = false,
    loading = false,
    disabled = false,
    tooltip,
    title,
    type = 'button',
    className = '',
    ...props
}) => {
    const resolvedIntent = INTENT_MAP[intent || tone || variant] || 'neutral';
    const content = children ?? label;
    const isIconOnly = iconOnly ?? Boolean(icon && (content === null || content === undefined || content === ''));
    const resolvedTitle = title ?? tooltip;
    const sizeClass = size === 'xs' ? 'ros-action-btn--xs' : size === 'md' ? 'ros-action-btn--md' : 'ros-action-btn--sm';

    return (
        <button
            type={type}
            disabled={disabled || loading}
            title={resolvedTitle}
            aria-label={props['aria-label'] || (isIconOnly && typeof resolvedTitle === 'string' ? resolvedTitle : undefined)}
            className={[
                'ros-action-btn',
                `ros-action-btn--${resolvedIntent}`,
                sizeClass,
                isIconOnly ? 'ros-action-btn--icon-only' : '',
                active ? 'ros-action-btn--active' : '',
                className,
            ]
                .filter(Boolean)
                .join(' ')}
            {...props}
        >
            {loading ? <BsArrowRepeat size={size === 'xs' ? 12 : 13} className="spin" /> : icon}
            {content !== null && content !== undefined && content !== '' && <span>{content}</span>}
        </button>
    );
};

/**
 * Aligned container for grouping multiple ActionButton / ActionMenu triggers inside table cells or toolbars.
 */
export const ActionButtonGroup = ({
    children,
    align = 'start', // 'start' | 'center' | 'end'
    wrap = false,
    className = '',
    style = {},
    ...props
}) => {
    const alignClass =
        align === 'end'
            ? 'ros-action-group--end'
            : align === 'center'
            ? 'ros-action-group--center'
            : '';

    return (
        <div
            className={[
                'ros-action-group',
                alignClass,
                wrap ? 'ros-action-group--wrap' : '',
                className,
            ]
                .filter(Boolean)
                .join(' ')}
            style={style}
            {...props}
        >
            {children}
        </div>
    );
};

export default ActionButton;
