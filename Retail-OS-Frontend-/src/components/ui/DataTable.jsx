import React from 'react';
import { BsArrowRepeat, BsChevronLeft, BsChevronRight, BsExclamationCircle } from 'react-icons/bs';
import Button from './Button';
import './ui.css';

/**
 * Shared pagination calculation helper used by both TablePagination (ui) and Pagination (Common).
 */
export const getPaginationMeta = ({
    page = 1,
    totalPages,
    totalItems,
    total,
    pageSize = 10,
}) => {
    const safeTotalItems = Math.max(0, Number(totalItems ?? total ?? 0) || 0);
    const safePageSize = Math.max(1, Number(pageSize) || 10);
    const safeTotalPages = Math.max(
        1,
        Number(totalPages) || (safeTotalItems > 0 ? Math.ceil(safeTotalItems / safePageSize) : 1)
    );
    const safePage = Math.min(Math.max(1, Number(page) || 1), safeTotalPages);
    const startItem = safeTotalItems === 0 ? 0 : (safePage - 1) * safePageSize + 1;
    const endItem = safeTotalItems === 0 ? 0 : Math.min(safePage * safePageSize, safeTotalItems);

    return {
        safeTotalItems,
        safePageSize,
        safeTotalPages,
        safePage,
        startItem,
        endItem,
    };
};

/**
 * Shared numbered pagination range builder (1 ... p-1 p p+1 ... totalPages).
 */
export const buildPaginationRange = (currentPage = 1, totalPages = 1) => {
    const safeTotalPages = Math.max(1, Number(totalPages) || 1);
    const safePage = Math.min(Math.max(1, Number(currentPage) || 1), safeTotalPages);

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

/**
 * Standardized 3-zone Pagination Footer shared by Manager & Admin DataTables:
 * Left: Rows per page | Center: Showing X–Y of Z records | Right: Prev | numbered pages + ellipses | Next
 */
export const TablePagination = ({
    page = 1,
    totalPages,
    totalItems,
    total,
    pageSize = 10,
    onPageChange,
    onPageSizeChange,
    pageSizeOptions = [10, 20, 50, 100],
    itemLabel = 'records',
    hideWhenEmpty = true,
    disabled = false,
    className = '',
    style = {},
}) => {
    const {
        safeTotalItems,
        safePageSize,
        safeTotalPages,
        safePage,
        startItem,
        endItem,
    } = getPaginationMeta({ page, totalPages, totalItems, total, pageSize });

    if (hideWhenEmpty && safeTotalItems <= 0) return null;

    const pages = buildPaginationRange(safePage, safeTotalPages);

    return (
        <div className={`ros-pagination ${className}`.trim()} style={style}>
            <div className="ros-pagination-left">
                {typeof onPageSizeChange === 'function' || onPageSizeChange === undefined ? (
                    <div className="common-page-size-wrap">
                        <span className="common-page-size-label">Rows per page:</span>
                        <select
                            className="common-page-size-select"
                            value={safePageSize}
                            onChange={(e) => onPageSizeChange && onPageSizeChange(Number(e.target.value))}
                            disabled={disabled || !onPageSizeChange}
                            aria-label="Select rows per page"
                        >
                            {pageSizeOptions.map((size) => (
                                <option key={size} value={size}>
                                    {size}
                                </option>
                            ))}
                        </select>
                    </div>
                ) : null}
            </div>

            <div className="ros-pagination-center">
                Showing <strong>{startItem}</strong>&ndash;<strong>{endItem}</strong> of <strong>{safeTotalItems}</strong> {itemLabel}
            </div>

            <div className="ros-pagination-right">
                <button
                    type="button"
                    className="ros-page-btn"
                    onClick={() => onPageChange && onPageChange(Math.max(1, safePage - 1))}
                    disabled={disabled || safePage <= 1 || !onPageChange}
                    aria-label="Previous page"
                    title="Previous page"
                >
                    <BsChevronLeft size={11} />
                    <span>Prev</span>
                </button>
                {pages.map((p, idx) =>
                    p === '...' ? (
                        <span key={`ellipsis-${idx}`} className="common-pagination-ellipsis">
                            &hellip;
                        </span>
                    ) : p === safePage ? (
                        <span key={p} className="ros-page-pill" aria-current="page">
                            {p}
                        </span>
                    ) : (
                        <button
                            key={p}
                            type="button"
                            className="ros-page-num-btn"
                            disabled={disabled || !onPageChange}
                            onClick={() => onPageChange && onPageChange(p)}
                            aria-label={`Page ${p}`}
                        >
                            {p}
                        </button>
                    )
                )}
                <button
                    type="button"
                    className="ros-page-btn"
                    onClick={() => onPageChange && onPageChange(Math.min(safeTotalPages, safePage + 1))}
                    disabled={disabled || safePage >= safeTotalPages || safeTotalItems === 0 || !onPageChange}
                    aria-label="Next page"
                    title="Next page"
                >
                    <span>Next</span>
                    <BsChevronRight size={11} />
                </button>
            </div>
        </div>
    );
};

/**
 * Shared DataTable supporting both column-driven structured data and wrapper children mode.
 */
export const DataTable = ({
    columns = [],
    rows = [],
    rowKey = (row, idx) => row?.id ?? idx,
    loading = false,
    error = '',
    emptyText = 'No records found.',
    toolbar = null,
    page = 1,
    pageSize = 10,
    total = 0,
    totalItems,
    totalPages,
    onPageChange,
    onPageSizeChange,
    pageSizeOptions = [10, 20, 50, 100],
    itemLabel = 'records',
    hidePaginationWhenEmpty = true,
    onRetry,
    onRowClick,
    children,
    className = '',
    style = {},
    ...props
}) => {
    if (children && columns.length === 0) {
        return (
            <div className={`dashboard-table-wrap ${className}`.trim()} style={style} {...props}>
                <table className="dashboard-table">{children}</table>
            </div>
        );
    }

    const resolvedTotal = totalItems ?? total;

    return (
        <div className={`dashboard-table-wrap ${className}`.trim()} style={{ overflow: 'hidden', ...style }} {...props}>
            {toolbar && (
                <div
                    className="page-toolbar"
                    style={{
                        padding: '12px 16px',
                        borderBottom: '1px solid #e2e8f0',
                        justifyContent: 'space-between',
                        background: '#ffffff',
                        marginBottom: 0,
                    }}
                >
                    {toolbar}
                </div>
            )}

            {error ? (
                <div style={{ padding: '40px 24px', textAlign: 'center', color: '#dc2626' }}>
                    <BsExclamationCircle size={26} />
                    <div style={{ marginTop: 8, fontSize: 13.5, fontWeight: 600 }}>{error}</div>
                    {onRetry && (
                        <Button variant="secondary" size="sm" onClick={onRetry} style={{ marginTop: 12 }}>
                            Retry
                        </Button>
                    )}
                </div>
            ) : loading ? (
                <div style={{ padding: '44px 24px', textAlign: 'center', color: '#64748b' }}>
                    <BsArrowRepeat size={24} className="spin" color="#6366f1" />
                    <div style={{ marginTop: 8, fontSize: 13, fontWeight: 600 }}>Loading records…</div>
                </div>
            ) : rows.length === 0 ? (
                <div style={{ padding: '44px 24px', textAlign: 'center', color: '#64748b', fontSize: 13.5 }}>
                    {emptyText}
                </div>
            ) : (
                <div style={{ overflowX: 'auto', width: '100%' }}>
                    <table className="dashboard-table" style={{ width: '100%' }}>
                        <thead>
                            <tr>
                                {columns.map((col) => (
                                    <th
                                        key={col.key}
                                        style={{
                                            textAlign: col.align || 'left',
                                            whiteSpace: 'nowrap',
                                            ...(col.width ? { width: col.width } : {}),
                                        }}
                                    >
                                        {col.label}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row, idx) => (
                                <tr
                                    key={rowKey(row, idx)}
                                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                                    style={{
                                        cursor: onRowClick ? 'pointer' : 'default',
                                    }}
                                >
                                    {columns.map((col) => (
                                        <td
                                            key={col.key}
                                            style={{
                                                textAlign: col.align || 'left',
                                                verticalAlign: 'middle',
                                                ...(col.nowrap ? { whiteSpace: 'nowrap' } : {}),
                                            }}
                                        >
                                            {col.render ? col.render(row, idx) : (row?.[col.key] ?? '—')}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            <TablePagination
                page={page}
                pageSize={pageSize}
                total={resolvedTotal}
                totalPages={totalPages}
                onPageChange={onPageChange}
                onPageSizeChange={onPageSizeChange}
                pageSizeOptions={pageSizeOptions}
                itemLabel={itemLabel}
                hideWhenEmpty={hidePaginationWhenEmpty}
            />
        </div>
    );
};

export default DataTable;
