import React from 'react';
import {
    BsSearch,
    BsChevronLeft,
    BsChevronRight,
    BsX,
} from 'react-icons/bs';
import './billingGst.css';

/**
 * ── 1. Page Shell ───────────────────────────────────────────────────────────
 * Standard outer wrapper for Billing & GST pages with uniform padding and background.
 */
export const BillingPageShell = ({ children, style = {}, className = '' }) => (
    <div className={`bgst-page-shell ${className}`.trim()} style={style}>
        {children}
    </div>
);

/**
 * ── 2. Standardized Page Header ─────────────────────────────────────────────
 * Uniform typography, gradient icon badge, alignment, and actions.
 */
export const BillingPageHeader = ({
    icon,
    iconBg = 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
    iconColor = '#ffffff',
    iconShadow = '0 4px 10px rgba(79, 70, 229, 0.25)',
    title,
    subtitle,
    badge,
    actions,
    children,
    style = {},
}) => {
    return (
        <div
            style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                marginBottom: 24,
                flexWrap: 'wrap',
                gap: 16,
                ...style,
            }}
        >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                {icon && (
                    <div
                        style={{
                            width: 40,
                            height: 40,
                            borderRadius: 12,
                            background: iconBg,
                            color: iconColor,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 20,
                            boxShadow: iconShadow,
                            flexShrink: 0,
                        }}
                    >
                        {icon}
                    </div>
                )}
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <h1
                            style={{
                                fontSize: 22,
                                fontWeight: 800,
                                margin: 0,
                                color: '#0f172a',
                                letterSpacing: '-0.02em',
                                lineHeight: 1.2,
                            }}
                        >
                            {title}
                        </h1>
                        {badge}
                    </div>
                    {subtitle && (
                        <p style={{ fontSize: 13, color: '#64748b', margin: '3px 0 0 0', lineHeight: 1.4 }}>
                            {subtitle}
                        </p>
                    )}
                </div>
            </div>

            {(actions || children) && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    {actions}
                    {children}
                </div>
            )}
        </div>
    );
};

/**
 * ── 3. Standardized KPI Grid & Minimal Cards ────────────────────────────────
 * Uniform height, padding, borders, shadows, title/value typography, right icon badge.
 * STRICT REQUIREMENT: No subtitles or descriptive text below values/titles.
 */
export const BillingKpiGrid = ({ children, columns, style = {} }) => {
    return (
        <div
            style={{
                display: 'grid',
                gridTemplateColumns: columns
                    ? `repeat(${columns}, 1fr)`
                    : 'repeat(auto-fit, minmax(210px, 1fr))',
                gap: 16,
                marginBottom: 24,
                ...style,
            }}
        >
            {children}
        </div>
    );
};

export const BillingKpiCard = ({
    title,
    value,
    icon,
    iconBg = '#eef2ff',
    iconColor = '#4f46e5',
    valueColor = '#0f172a',
    onClick,
    style = {},
}) => {
    return (
        <div
            onClick={onClick}
            style={{
                background: '#ffffff',
                borderRadius: 14,
                padding: '18px 20px',
                border: '1px solid #f1f5f9',
                boxShadow: '0 2px 8px -2px rgba(15, 23, 42, 0.04)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                minHeight: 88,
                boxSizing: 'border-box',
                cursor: onClick ? 'pointer' : 'default',
                transition: 'box-shadow 0.2s ease, transform 0.2s ease',
                ...style,
            }}
        >
            <div>
                <div
                    style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: '#64748b',
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        lineHeight: 1.2,
                    }}
                >
                    {title}
                </div>
                <div
                    style={{
                        fontSize: 24,
                        fontWeight: 800,
                        color: valueColor,
                        marginTop: 4,
                        letterSpacing: '-0.02em',
                        lineHeight: 1.2,
                    }}
                >
                    {value}
                </div>
            </div>

            {icon && (
                <div
                    style={{
                        width: 44,
                        height: 44,
                        borderRadius: 12,
                        background: iconBg,
                        color: iconColor,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 18,
                        flexShrink: 0,
                    }}
                >
                    {icon}
                </div>
            )}
        </div>
    );
};

/**
 * ── 4. Standardized Search Bar & Filter Card ────────────────────────────────
 * Uniform search input height (40px), rounded corners (10px), internal padding & search icon.
 */
export const BillingFilterCard = ({ children, style = {} }) => {
    return (
        <div
            style={{
                background: '#ffffff',
                borderRadius: 14,
                border: '1px solid #f1f5f9',
                boxShadow: '0 2px 8px -2px rgba(15, 23, 42, 0.04)',
                padding: '14px 18px',
                marginBottom: 18,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12,
                ...style,
            }}
        >
            {children}
        </div>
    );
};

export const BillingSearchBar = ({
    value,
    onChange,
    placeholder = 'Search records...',
    onClear,
    style = {},
    minWidth = 240,
}) => {
    return (
        <div style={{ position: 'relative', flex: '1 1 240px', minWidth, ...style }}>
            <BsSearch
                size={14}
                style={{
                    position: 'absolute',
                    left: 14,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: '#94a3b8',
                    pointerEvents: 'none',
                }}
            />
            <input
                type="text"
                placeholder={placeholder}
                value={value}
                onChange={onChange}
                style={{
                    width: '100%',
                    height: 40,
                    padding: '0 36px 0 38px',
                    borderRadius: 10,
                    border: '1px solid #cbd5e1',
                    fontSize: 13.5,
                    outline: 'none',
                    background: '#ffffff',
                    color: '#0f172a',
                    boxSizing: 'border-box',
                    transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
                }}
                onFocus={(e) => {
                    e.target.style.borderColor = '#4f46e5';
                    e.target.style.boxShadow = '0 0 0 3px rgba(79, 70, 229, 0.1)';
                }}
                onBlur={(e) => {
                    e.target.style.borderColor = '#cbd5e1';
                    e.target.style.boxShadow = 'none';
                }}
            />
            {value && onClear && (
                <button
                    type="button"
                    onClick={onClear}
                    style={{
                        position: 'absolute',
                        right: 10,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        color: '#94a3b8',
                        padding: 2,
                        display: 'flex',
                        alignItems: 'center',
                    }}
                >
                    <BsX size={16} />
                </button>
            )}
        </div>
    );
};

/**
 * ── 5. Standardized Table Container ─────────────────────────────────────────
 * Clean card container with horizontal scrolling and subtle border/shadow.
 */
export const BillingTableContainer = ({ children, style = {} }) => {
    return (
        <div
            style={{
                background: '#ffffff',
                borderRadius: 14,
                border: '1px solid #f1f5f9',
                boxShadow: '0 2px 8px -2px rgba(15, 23, 42, 0.04)',
                overflow: 'hidden',
                marginBottom: 20,
                ...style,
            }}
        >
            <div style={{ overflowX: 'auto', width: '100%' }}>
                {children}
            </div>
        </div>
    );
};

/**
 * ── 6. Standardized Pagination ──────────────────────────────────────────────
 * Previous, Next, Page Numbers, Items-per-page selector, and Showing X–Y of Z text.
 */
export const BillingPagination = ({
    page = 1,
    pageSize = 10,
    totalCount = 0,
    onPageChange,
    onPageSizeChange,
    pageSizeOptions = [10, 25, 50, 100],
    style = {},
}) => {
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const startRecord = totalCount > 0 ? (page - 1) * pageSize + 1 : 0;
    const endRecord = Math.min(page * pageSize, totalCount);

    // Compute page numbers to show (e.g. current page +/- 2)
    const pageNumbers = [];
    const maxVisible = 5;
    let startPage = Math.max(1, page - Math.floor(maxVisible / 2));
    let endPage = Math.min(totalPages, startPage + maxVisible - 1);
    if (endPage - startPage + 1 < maxVisible) {
        startPage = Math.max(1, endPage - maxVisible + 1);
    }
    for (let i = startPage; i <= endPage; i++) {
        pageNumbers.push(i);
    }

    return (
        <div
            style={{
                padding: '12px 20px',
                borderTop: '1px solid #f1f5f9',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12,
                background: '#ffffff',
                ...style,
            }}
        >
            <div style={{ fontSize: 13, color: '#64748b' }}>
                Showing <strong>{startRecord}</strong>–<strong>{endRecord}</strong> of{' '}
                <strong>{totalCount}</strong> records
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                {onPageSizeChange && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 12, color: '#64748b', fontWeight: 500 }}>Rows per page:</span>
                        <select
                            value={pageSize}
                            onChange={(e) => onPageSizeChange(Number(e.target.value))}
                            className="bgst-filter-select"
                            style={{ height: 32, padding: '0 8px', fontSize: 12 }}
                        >
                            {pageSizeOptions.map((opt) => (
                                <option key={opt} value={opt}>
                                    {opt}
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <button
                        type="button"
                        onClick={() => onPageChange(page - 1)}
                        disabled={page <= 1}
                        className="bgst-page-btn"
                        title="Previous page"
                    >
                        <BsChevronLeft size={12} />
                        <span>Prev</span>
                    </button>

                    {startPage > 1 && (
                        <>
                            <button
                                type="button"
                                onClick={() => onPageChange(1)}
                                className={`bgst-page-btn ${page === 1 ? 'active' : ''}`}
                            >
                                1
                            </button>
                            {startPage > 2 && <span style={{ padding: '0 4px', color: '#94a3b8' }}>…</span>}
                        </>
                    )}

                    {pageNumbers.map((p) => (
                        <button
                            key={p}
                            type="button"
                            onClick={() => onPageChange(p)}
                            className={`bgst-page-btn ${page === p ? 'active' : ''}`}
                        >
                            {p}
                        </button>
                    ))}

                    {endPage < totalPages && (
                        <>
                            {endPage < totalPages - 1 && <span style={{ padding: '0 4px', color: '#94a3b8' }}>…</span>}
                            <button
                                type="button"
                                onClick={() => onPageChange(totalPages)}
                                className={`bgst-page-btn ${page === totalPages ? 'active' : ''}`}
                            >
                                {totalPages}
                            </button>
                        </>
                    )}

                    <button
                        type="button"
                        onClick={() => onPageChange(page + 1)}
                        disabled={page >= totalPages}
                        className="bgst-page-btn"
                        title="Next page"
                    >
                        <span>Next</span>
                        <BsChevronRight size={12} />
                    </button>
                </div>
            </div>
        </div>
    );
};
