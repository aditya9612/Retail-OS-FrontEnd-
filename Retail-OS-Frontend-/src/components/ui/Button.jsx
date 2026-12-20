import React from 'react';
import { BsArrowRepeat } from 'react-icons/bs';
import './ui.css';

/**
 * Shared Button primitive with consistent Retail OS variants and sizing.
 */
const Button = ({
    children,
    variant = 'secondary', // 'primary' | 'secondary' | 'success' | 'subtle-success' | 'danger' | 'subtle-danger' | 'ghost'
    size = 'md', // 'xs' | 'sm' | 'md'
    type = 'button',
    icon = null,
    loading = false,
    disabled = false,
    className = '',
    ...props
}) => {
    const sizeClass = size === 'xs' ? 'ros-btn--xs' : size === 'sm' ? 'ros-btn--sm' : '';
    const variantClass = `ros-btn--${variant}`;

    return (
        <button
            type={type}
            disabled={disabled || loading}
            className={`ros-btn ${variantClass} ${sizeClass} ${className}`.trim()}
            {...props}
        >
            {loading ? <BsArrowRepeat size={13} className="spin" /> : icon}
            {children}
        </button>
    );
};

export default Button;
