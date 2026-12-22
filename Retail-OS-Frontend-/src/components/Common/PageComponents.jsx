import React from 'react';
import { BsChevronLeft, BsChevronRight } from 'react-icons/bs';
import {
    PageContainer,
    PageHeader,
    PageTitle,
    PageSubtitle,
    KpiGrid,
    KpiCard,
    PageToolbar,
    SearchInput,
    DataTable,
    SectionCard,
    StatusBadge,
    getPaginationMeta,
    buildPaginationRange,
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
    SearchInput,
    DataTable,
    SectionCard,
    StatusBadge,
};

/**
 * Pagination — Standardized Admin pagination bar (Left: Rows per page | Center: Showing X–Y of Z records | Right: Prev | numbered pages & ellipses | Next)
 * Shares range & page calculation logic with ui/TablePagination while preserving Admin DOM and CSS classes.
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
    const {
        safeTotalItems,
        safePageSize,
        safeTotalPages,
        safePage,
        startItem,
        endItem,
    } = getPaginationMeta({ page, totalPages, totalItems, pageSize });

    const pages = buildPaginationRange(safePage, safeTotalPages);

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
                    <BsChevronLeft size={12} />
                    <span>Prev</span>
                </button>
                {pages.map((p, idx) =>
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
                    <span>Next</span>
                    <BsChevronRight size={12} />
                </button>
            </div>
        </div>
    );
};
   