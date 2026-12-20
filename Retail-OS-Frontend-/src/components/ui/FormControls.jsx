import React from 'react';
import { BsExclamationTriangle, BsSearch, BsX } from 'react-icons/bs';
import Button from './Button';
import './ui.css';

export const PageToolbar = ({ children, className = '', style = {}, ...props }) => (
    <div className={`page-toolbar ${className}`.trim()} style={style} {...props}>
        {children}
    </div>
);

/**
 * Consolidated SearchInput compatible with both .ros-search-* (ui) and .search-input-* (Admin) selectors.
 */
export const SearchInput = ({
    value,
    onChange,
    onClear,
    placeholder = 'Search...',
    className = '',
    inputClassName = '',
    style = {},
    icon,
    ...props
}) => (
    <div className={`ros-search-wrap search-input-wrap ${className}`.trim()} style={style}>
        <span className="ros-search-icon search-input-icon">
            {icon !== undefined ? icon : <BsSearch size={14} />}
        </span>
        <input
            type="text"
            className={`ros-search-input search-input-field ${value && onClear ? 'ros-search-input--clearable' : ''} ${inputClassName}`.trim()}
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

/**
 * Shared filter dropdown for toolbars and FilterBar. Supports declarative options arrays or custom <option> children.
 */
export const FilterSelect = ({
    label = '',
    inline = true,
    value,
    onChange,
    options = [],
    allLabel = '',
    allValue = '',
    placeholder = '',
    hasError = false,
    disabled = false,
    id,
    className = '',
    selectClassName = '',
    style = {},
    children,
    ...props
}) => (
    <div
        className={`ros-filter-select-wrap ${inline ? 'ros-filter-select-wrap--inline' : ''} ${className}`.trim()}
        style={style}
    >
        {label && (
            <label htmlFor={id} className="ros-filter-select-label">
                {label}
            </label>
        )}
        <select
            id={id}
            value={value}
            onChange={onChange}
            disabled={disabled}
            className={`ros-select ros-filter-select ${hasError ? 'ros-input--error' : ''} ${selectClassName}`.trim()}
            {...props}
        >
            {placeholder && (
                <option value="" disabled>
                    {placeholder}
                </option>
            )}
            {allLabel && <option value={allValue}>{allLabel}</option>}
            {Array.isArray(options) && options.length > 0
                ? options.map((opt) => {
                      const optValue = typeof opt === 'object' && opt !== null ? opt.value : opt;
                      const optLabel = typeof opt === 'object' && opt !== null ? (opt.label ?? opt.value) : opt;
                      const optDisabled = typeof opt === 'object' && opt !== null ? Boolean(opt.disabled) : false;
                      return (
                          <option key={String(optValue)} value={optValue} disabled={optDisabled}>
                              {optLabel}
                          </option>
                      );
                  })
                : null}
            {children}
        </select>
    </div>
);

/**
 * Standardized FilterBar combining optional SearchInput, FilterSelect controls, and right-aligned reset/actions.
 */
export const FilterBar = ({
    search = null,
    actions = null,
    hasActiveFilters = false,
    onReset = null,
    resetLabel = 'Clear Filters',
    alwaysShowReset = false,
    children,
    className = '',
    style = {},
    ...props
}) => (
    <div className={`page-toolbar ros-filter-bar ${className}`.trim()} style={style} {...props}>
        <div className="ros-filter-bar-controls">
            {search}
            {children}
        </div>
        {(actions || (onReset && (hasActiveFilters || alwaysShowReset))) && (
            <div className="ros-filter-bar-actions">
                {onReset && (hasActiveFilters || alwaysShowReset) && (
                    <Button
                        variant="secondary"
                        size="sm"
                        onClick={onReset}
                        disabled={!hasActiveFilters && alwaysShowReset}
                        icon={<BsX size={15} />}
                    >
                        {resetLabel}
                    </Button>
                )}
                {actions}
            </div>
        )}
    </div>
);

export const FormGrid = ({ columns = 2, children, className = '', style = {}, ...props }) => (
    <div
        className={`ros-form-grid ${columns === 3 ? 'ros-form-grid--3' : ''} ${className}`.trim()}
        style={style}
        {...props}
    >
        {children}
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
