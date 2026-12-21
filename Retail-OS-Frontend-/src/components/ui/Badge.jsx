import React from 'react';
import './ui.css';

/**
 * StatusBadge — Reusable pill matching Retail OS .status-pill semantic colors.
 */
export const StatusBadge = ({
    label,
    children,
    variant = 'neutral', // 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'indigo'
    className = '',
    style = {},
    ...props
}) => (
    <span
        className={`status-pill ros-badge status-badge-${variant} ${className}`.trim()}
        style={style}
        {...props}
    >
        {label ?? children}
    </span>
);

export default StatusBadge;
