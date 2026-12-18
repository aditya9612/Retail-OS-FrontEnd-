import React from 'react';
import {
    PageContainer,
    PageHeader,
    PageTitle,
    PageSubtitle,
    KpiGrid,
    KpiCard,
    PageToolbar,
    DataTable,
    SectionCard,
    StatusBadge,
} from '../ui';
import '../../pages/Dashboard/dashboard.css';
import '../Categories/CategoryCards.css';
import './PageComponents.css';

export {
    PageContainer,
    PageHeader,
    PageTitle,
    PageSubtitle,
    KpiGrid,
    KpiCard,
    PageToolbar,
    DataTable,
    SectionCard,
    StatusBadge,
};

export const SearchInput = ({
    value,
    onChange,
    placeholder = 'Search...',
    className = '',
    style = {},
    icon,
    ...props
}) => (
    <div className={`search-input-wrap ${className}`.trim()} style={style}>
        <span className="search-input-icon">{icon}</span>
        <input
            type="text"
            className="search-input-field"
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            {...props}
        />
    </div>
);

/**
 * Pagination — Standardized Admin pagination bar (Left: Rows per page | Center: Showing X–Y of Z records | Right: Prev | numbered pages & ellipses | Next)
 */
export const Pagination = ({
    page = 1,
    totalPages = 1,
    totalItems = 0,
    pageSize = 10,
    onPageChange,
    onPageSizeChange,
    pageSizeOptions = [10, 20, 50, 100],
    itemLabel = 'records',
    disabled = false,
    className = '',
}) => {
    const safeTotalItems = Math.max(0, Number(totalItems) || 0);
    const safePageSize = Math.max(1, Number(pageSize) || 10);
    const safeTotalPages = Math.max(1, Number(totalPages) || (safeTotalItems > 0 ? Math.ceil(safeTotalItems / safePageSize) : 1));
    const safePage = Math.min(Math.max(1, Number(page) || 1), safeTotalPages);
    const startItem = safeTotalItems === 0 ? 0 : (safePage - 1) * safePageSize + 1;
    const endItem = safeTotalItems === 0 ? 0 : Math.min(safePage * safePageSize, safeTotalItems);

    const getPages = () => {
        if (safeTotalPages <= 5) {
            return Array.from({ length: safeTotalPages }, (_, i) => i + 1);
        }
        if (safePage <= 3) {
            return [1, 2, 3, 4, '...', safeTotalPages];
        }
        if (safePage >= safeTotalPages - 2) {
            return [1, '...', safeTotalPages - 2, safeTotalPages - 1, safeTotalPages];
        }
        return [1, '...', safePage - 1, safePage, safePage + 1, '...', safeTotalPages];
    };

    return (
        <div className={`dashboard-pagination common-pagination common-pagination-standardized ${className}`.trim()}>
            <div className="common-pagination-left">
                {typeof onPageSizeChange === 'function' && (
                    <div className="common-page-size-wrap">
                        <span className="common-page-size-label">Rows per page:</span>
                        <select
                            className="common-page-size-select"
                            value={safePageSize}
                            disabled={disabled}
                            onChange={(e) => onPageSizeChange(Number(e.target.value))}
                            aria-label="Rows per page"
                        >
                            {pageSizeOptions.map((opt) => (
                                <option key={opt} value={opt}>
                                    {opt}
                                </option>
                            ))}
                        </select>
                    </div>
                )}
            </div>

            <div className="common-pagination-center">
                <span className="dashboard-pagination-info">
                    Showing <strong>{startItem}&ndash;{endItem}</strong> of <strong>{safeTotalItems}</strong> {itemLabel}
                </span>
            </div>

            <div className="dashboard-pagination-controls common-pagination-right">
                <button
                    type="button"
                    className="adm-btn-secondary dashboard-pagination-nav-btn"
                    disabled={disabled || safePage <= 1}
                    onClick={() => typeof onPageChange === 'function' && onPageChange(Math.max(1, safePage - 1))}
                    aria-label="Previous page"
                    title="Previous page"
                >
                    Prev
                </button>
                {getPages().map((p, idx) =>
                    p === '...' ? (
                        <span key={`ellipsis-${idx}`} className="common-pagination-ellipsis">
                            &hellip;
                        </span>
                    ) : (
                        <button
                            key={p}
                            type="button"
                            className={`dashboard-pagination-num-btn ${p === safePage ? 'active' : ''}`.trim()}
                            disabled={disabled}
                            onClick={() => {
                                if (p !== safePage && typeof onPageChange === 'function') {
                                    onPageChange(p);
                                }
                            }}
                            aria-label={`Page ${p}`}
                            aria-current={p === safePage ? 'page' : undefined}
                        >
                            {p}
                        </button>
                    )
                )}
                <button
                    type="button"
                    className="adm-btn-secondary dashboard-pagination-nav-btn"
                    disabled={disabled || safePage >= safeTotalPages || safeTotalItems === 0}
                    onClick={() => typeof onPageChange === 'function' && onPageChange(Math.min(safeTotalPages, safePage + 1))}
                    aria-label="Next page"
                    title="Next page"
                >
                    Next
                </button>
            </div>
        </div>
    );
};
