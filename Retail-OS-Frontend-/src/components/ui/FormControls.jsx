import React from 'react';
import { BsExclamationTriangle, BsSearch, BsX } from 'react-icons/bs';
import './ui.css';

export const PageToolbar = ({ children, className = '', style = {}, ...props }) => (
    <div className={`page-toolbar ${className}`.trim()} style={style} {...props}>
        {children}
    </div>
);

export const SearchInput = ({
    value,
    onChange,
    onClear,
    placeholder = 'Search...',
    className = '',
    style = {},
    icon,
    ...props
}) => (
    <div className={`ros-search-wrap ${className}`.trim()} style={style}>
        <span className="ros-search-icon">{icon || <BsSearch size={14} />}</span>
        <input
            type="text"
            className="ros-search-input"
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            {...props}
        />
        {value && onClear && (
            <button
                type="button"
                className="ros-search-clear"
                onClick={onClear}
                aria-label="Clear search"
            >
                <BsX size={16} />
            </button>
        )}
    </div>
);

export const FormField = ({ label, required = false, error = '', hint = '', htmlFor, children, style = {} }) => (
    <div className="ros-field" style={style}>
        {label && (
            <label htmlFor={htmlFor} className="ros-label">
                <span>{label}</span>
                {required && <span style={{ color: '#dc2626' }}>*</span>}
            </label>
        )}
        {children}
        {error ? (
            <span className="ros-field-error">{error}</span>
        ) : hint ? (
            <span className="ros-field-hint">{hint}</span>
        ) : null}
    </div>
);

export const TextInput = ({ hasError = false, className = '', ...props }) => (
    <input
        className={`ros-input ${hasError ? 'ros-input--error' : ''} ${className}`.trim()}
        {...props}
    />
);

export const DateInput = ({ hasError = false, className = '', ...props }) => (
    <input
        type="date"
        className={`ros-input ${hasError ? 'ros-input--error' : ''} ${className}`.trim()}
        {...props}
    />
);

export const SelectInput = ({ hasError = false, className = '', children, ...props }) => (
    <select
        className={`ros-select ${hasError ? 'ros-input--error' : ''} ${className}`.trim()}
        {...props}
    >
        {children}
    </select>
);

export const TextareaInput = ({ hasError = false, className = '', ...props }) => (
    <textarea
        className={`ros-textarea ${hasError ? 'ros-input--error' : ''} ${className}`.trim()}
        {...props}
    />
);

export const InlineAlert = ({ variant = 'error', title, message, children, action = null, style = {} }) => {
    const content = message ?? children;
    if (!content) return null;

    return (
        <div role={variant === 'error' ? 'alert' : 'status'} className={`ros-alert ros-alert--${variant}`} style={style}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                {variant === 'warning' && <BsExclamationTriangle size={15} />}
                <span>
                    {title && <strong style={{ marginRight: 6 }}>{title}</strong>}
                    {content}
                </span>
            </span>
            {action}
        </div>
    );
};
