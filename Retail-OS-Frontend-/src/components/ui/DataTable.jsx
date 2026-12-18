import React from 'react';
import { BsArrowRepeat, BsChevronLeft, BsChevronRight, BsExclamationCircle } from 'react-icons/bs';
import Button from './Button';
import './ui.css';

/**
 * Standardized 3-zone Pagination Footer matching Retail OS Invoice Management:
 * Left: Rows per page | Center: Showing X–Y of Z records | Right: Prev | [page] | Next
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
    className = '',
    style = {},
}) => {
    const resolvedTotal = Number(totalItems ?? total ?? 0);
    if (resolvedTotal <= 0) return null;

    const resolvedPages = Math.max(1, Number(totalPages || Math.ceil(resolvedTotal / Math.max(1, pageSize))));
    const startRec = (page - 1) * pageSize + 1;
    const endRec = Math.min(page * pageSize, resolvedTotal);

    return (
        <div className={`ros-pagination ${className}`.trim()} style={style}>
            <div className="ros-pagination-left">
                {typeof onPageSizeChange === 'function' || onPageSizeChange === undefined ? (
                    <div className="common-page-size-wrap">
                        <span className="common-page-size-label">Rows per page:</span>
                        <select
                            className="common-page-size-select"
                            value={pageSize}
                            onChange={(e) => onPageSizeChange && onPageSizeChange(Number(e.target.value))}
                            disabled={!onPageSizeChange}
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
                Showing <strong>{startRec}</strong>–<strong>{endRec}</strong> of <strong>{resolvedTotal}</strong> {itemLabel}
            </div>

            <div className="ros-pagination-right">
                <button
                    type="button"
                    className="ros-page-btn"
                    onClick={() => onPageChange && onPageChange(Math.max(1, page - 1))}
                    disabled={page <= 1 || !onPageChange}
                    aria-label="Previous page"
                    title="Previous page"
                >
                    <BsChevronLeft size={11} />
                    <span>Prev</span>
                </button>
                <span className="ros-page-pill" aria-current="page">
                    {page}
                </span>
                <button
                    type="button"
                    className="ros-page-btn"
                    onClick={() => onPageChange && onPageChange(Math.min(resolvedPages, page + 1))}
                    disabled={page >= resolvedPages || !onPageChange}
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
    totalPages = 1,
    onPageChange,
    onPageSizeChange,
    pageSizeOptions = [10, 20, 50, 100],
    itemLabel = 'records',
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
                total={total}
                totalPages={totalPages}
                onPageChange={onPageChange}
                onPageSizeChange={onPageSizeChange}
                pageSizeOptions={pageSizeOptions}
                itemLabel={itemLabel}
            />
        </div>
    );
};

export default DataTable;
