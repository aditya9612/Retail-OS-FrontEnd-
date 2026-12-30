import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    BsActivity,
    BsExclamationTriangleFill,
    BsEyeFill,
    BsJournalText,
    BsLayers,
    BsPeopleFill,
    BsSearch,
    BsX,
} from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { getAuditLogs } from '../../../services/managerService';
import storeService from '../../../services/storeService';
import userService from '../../../services/userService';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import {
    BillingKpiCard,
    BillingKpiGrid,
    BillingPageHeader,
    BillingPageShell,
    BillingPagination,
} from '../../../components/BillingGst/BillingGstCommon';
import {
    ActionButton,
    ActionButtonGroup,
    Button,
    DateInput,
    InlineAlert,
    Modal,
} from '../../../components/ui';

function formatDateTime(value) {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    });
}

function getActionBadgeStyle(action) {
    const norm = String(action || '').toLowerCase();
    if (norm.includes('delete') || norm.includes('void') || norm.includes('reject')) {
        return { bg: '#fef2f2', color: '#b91c1c' };
    }
    if (norm.includes('create') || norm.includes('approve') || norm.includes('close')) {
        return { bg: '#ecfdf5', color: '#15803d' };
    }
    if (norm.includes('update') || norm.includes('edit') || norm.includes('reopen')) {
        return { bg: '#fffbeb', color: '#b45309' };
    }
    return { bg: '#eef2ff', color: '#4f46e5' };
}

function summarizeChange(oldValues, newValues) {
    const changedKeys = new Set([
        ...(oldValues && typeof oldValues === 'object' ? Object.keys(oldValues) : []),
        ...(newValues && typeof newValues === 'object' ? Object.keys(newValues) : []),
    ]);
    if (changedKeys.size === 0) return 'No field diff recorded';
    const keys = Array.from(changedKeys).slice(0, 3).join(', ');
    return changedKeys.size > 3 ? `${keys} (+${changedKeys.size - 3} more)` : keys;
}

function extractStaffArray(res, storeId) {
    if (Array.isArray(res)) return res;
    if (Array.isArray(res?.staff)) return res.staff;
    if (Array.isArray(res?.users)) return res.users;
    if (Array.isArray(res?.stores)) {
        const matchingStores = storeId
            ? res.stores.filter((s) => Number(s?.store_id ?? s?.id) === Number(storeId))
            : res.stores;
        return matchingStores.flatMap((s) => (Array.isArray(s?.users) ? s.users : []));
    }
    const norm = normalizeListResponse(res);
    return Array.isArray(norm?.items) ? norm.items : [];
}

const ManagerAuditLogsPage = () => {
    const { storeId } = useAuth();

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [logs, setLogs] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [totalPages, setTotalPages] = useState(1);

    const [staffList, setStaffList] = useState([]);

    const [actionFilter, setActionFilter] = useState('');
    const [entityFilter, setEntityFilter] = useState('');
    const [debouncedAction, setDebouncedAction] = useState('');
    const [debouncedEntity, setDebouncedEntity] = useState('');
    const [actorUserId, setActorUserId] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);

    const [selectedLog, setSelectedLog] = useState(null);

    useEffect(() => {
        if (!storeId) {
            setStaffList([]);
            return;
        }
        let cancelled = false;
        storeService
            .getStoreStaff(storeId)
            .catch(async () => {
                const fallback = await userService.getUsersByStore({ store_id: storeId });
                return fallback?.data || fallback;
            })
            .then((res) => {
                if (cancelled) return;
                const list = extractStaffArray(res, storeId);
                setStaffList(Array.isArray(list) ? list : []);
            })
            .catch(() => {
                if (!cancelled) setStaffList([]);
            });
        return () => {
            cancelled = true;
        };
    }, [storeId]);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedAction(actionFilter);
            setDebouncedEntity(entityFilter);
        }, 300);
        return () => clearTimeout(timer);
    }, [actionFilter, entityFilter]);

    const staffById = useMemo(() => {
        const map = new Map();
        const list = Array.isArray(staffList) ? staffList : [];
        list.forEach((m) => {
            const idNum = Number(m?.id ?? m?.user_id);
            const label = m?.full_name || m?.name || m?.email;
            if (Number.isFinite(idNum) && label) {
                map.set(idNum, label);
            }
        });
        return map;
    }, [staffList]);

    const staffOptions = useMemo(() => {
        const list = Array.isArray(staffList) ? staffList : [];
        return list
            .map((m) => ({
                id: m?.id ?? m?.user_id,
                label: m?.full_name || m?.name || m?.email || 'Staff Member',
            }))
            .filter((item) => item.id != null)
            .sort((a, b) => a.label.localeCompare(b.label));
    }, [staffList]);

    const loadAuditLogs = useCallback(async () => {
        if (!storeId) {
            setLogs([]);
            setTotalCount(0);
            setTotalPages(1);
            setLoading(false);
            return;
        }
        setLoading(true);
        setError('');
        try {
            const parsedUserId = actorUserId ? Number(actorUserId) : undefined;
            const res = await getAuditLogs({
                store_id: storeId,
                action: debouncedAction.trim() || undefined,
                entity_type: debouncedEntity.trim() || undefined,
                user_id: Number.isFinite(parsedUserId) ? parsedUserId : undefined,
                date_from: startDate ? `${startDate}T00:00:00` : undefined,
                date_to: endDate ? `${endDate}T23:59:59` : undefined,
                page,
                page_size: pageSize,
            });
            const norm = normalizeListResponse(res, pageSize);
            const items = Array.isArray(norm?.items) ? norm.items : [];
            setLogs(items);
            const total = Number(res?.total ?? norm?.total ?? items.length) || 0;
            const pages = Math.max(1, Number(res?.total_pages ?? norm?.totalPages ?? Math.ceil(total / pageSize)) || 1);
            setTotalCount(total);
            setTotalPages(pages);
        } catch (err) {
            setLogs([]);
            setTotalCount(0);
            setTotalPages(1);
            setError(extractManagerError(err, 'Unable to load store audit logs.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, debouncedAction, debouncedEntity, actorUserId, startDate, endDate, page, pageSize]);

    useEffect(() => {
        loadAuditLogs();
    }, [loadAuditLogs]);

    const resolveActorName = (row) => {
        if (!row) return 'System';
        return (
            row.user_name ||
            row.actor_name ||
            staffById.get(Number(row.user_id)) ||
            (row.user_id != null ? 'Branch Staff' : 'System')
        );
    };

    const hasActiveFilters = Boolean(
        actionFilter.trim() || entityFilter.trim() || actorUserId || startDate || endDate
    );

    const handleResetFilters = () => {
        setActionFilter('');
        setEntityFilter('');
        setDebouncedAction('');
        setDebouncedEntity('');
        setActorUserId('');
        setStartDate('');
        setEndDate('');
        setPage(1);
    };

    return (
        <BillingPageShell>
            <BillingPageHeader
                icon={<BsJournalText />}
                title="Audit Logs"
                subtitle="Inspect branch audit trails, staff actions, and before/after record modifications"
            />

            {!storeId && (
                <InlineAlert
                    variant="warning"
                    message="No assigned store found for your account. Audit logs require an active store assignment."
                    style={{ marginBottom: 16 }}
                />
            )}

            <BillingKpiGrid columns={4}>
                <BillingKpiCard
                    title="TOTAL AUDIT EVENTS"
                    value={loading ? '—' : totalCount}
                    icon={<BsJournalText />}
                    iconBg="#eef2ff"
                    iconColor="#4f46e5"
                />
                <BillingKpiCard
                    title="EVENTS ON PAGE"
                    value={loading ? '—' : logs.length}
                    icon={<BsActivity />}
                    iconBg="#f0f9ff"
                    iconColor="#0284c7"
                />
                <BillingKpiCard
                    title="BRANCH STAFF DIRECTORY"
                    value={staffOptions.length}
                    icon={<BsPeopleFill />}
                    iconBg="#ecfdf5"
                    iconColor="#15803d"
                />
                <BillingKpiCard
                    title="CURRENT PAGE"
                    value={`${page} / ${totalPages}`}
                    icon={<BsLayers />}
                    iconBg="#fffbeb"
                    iconColor="#d97706"
                />
            </BillingKpiGrid>

            <div
                style={{
                    background: '#ffffff',
                    border: '1px solid #e5e7eb',
                    borderRadius: 12,
                    overflow: 'hidden',
                    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
                }}
            >
                <div style={{ padding: '12px 16px', borderBottom: '1px solid #f3f4f6' }}>
                    <div className="bgst-toolbar-row">
                        <div className="bgst-search-box">
                            <div style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'center' }}>
                                <BsSearch size={14} style={{ position: 'absolute', left: 14, color: '#94a3b8', pointerEvents: 'none' }} />
                                <input
                                    type="text"
                                    placeholder="Filter by action (e.g. create, update, void)…"
                                    value={actionFilter}
                                    onChange={(e) => {
                                        setActionFilter(e.target.value);
                                        setPage(1);
                                    }}
                                    style={{
                                        width: '100%',
                                        height: 40,
                                        padding: actionFilter ? '0 36px 0 38px' : '0 14px 0 38px',
                                        borderRadius: 10,
                                        border: '1px solid #cbd5e1',
                                        fontSize: 13.5,
                                        outline: 'none',
                                        background: '#ffffff',
                                        color: '#0f172a',
                                        boxSizing: 'border-box',
                                    }}
                                />
                                {Boolean(actionFilter) && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setActionFilter('');
                                            setPage(1);
                                        }}
                                        style={{
                                            position: 'absolute',
                                            right: 10,
                                            background: 'none',
                                            border: 'none',
                                            cursor: 'pointer',
                                            color: '#94a3b8',
                                            display: 'flex',
                                            alignItems: 'center',
                                        }}
                                        aria-label="Clear action filter"
                                    >
                                        <BsX size={16} />
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="bgst-filter-group">
                            <select
                                aria-label="Filter by staff actor"
                                className="bgst-filter-select"
                                value={actorUserId}
                                onChange={(e) => {
                                    setActorUserId(e.target.value);
                                    setPage(1);
                                }}
                                style={{ minWidth: 165 }}
                            >
                                <option value="">All Actors</option>
                                {staffOptions.map((s) => (
                                    <option key={s.id} value={String(s.id)}>
                                        {s.label}
                                    </option>
                                ))}
                            </select>

                            <input
                                type="text"
                                aria-label="Filter by entity type"
                                placeholder="Entity type (e.g. invoice)"
                                value={entityFilter}
                                onChange={(e) => {
                                    setEntityFilter(e.target.value);
                                    setPage(1);
                                }}
                                style={{
                                    height: 40,
                                    padding: '0 12px',
                                    borderRadius: 10,
                                    border: '1px solid #cbd5e1',
                                    fontSize: 13,
                                    color: '#0f172a',
                                    background: '#ffffff',
                                    outline: 'none',
                                    minWidth: 160,
                                    boxSizing: 'border-box',
                                }}
                            />

                            <DateInput
                                aria-label="From date"
                                value={startDate}
                                onChange={(e) => {
                                    setStartDate(e.target.value);
                                    setPage(1);
                                }}
                                style={{ height: 40, width: 'auto' }}
                            />
                            <DateInput
                                aria-label="To date"
                                value={endDate}
                                onChange={(e) => {
                                    setEndDate(e.target.value);
                                    setPage(1);
                                }}
                                style={{ height: 40, width: 'auto' }}
                            />

                            {hasActiveFilters && (
                                <button
                                    type="button"
                                    onClick={handleResetFilters}
                                    className="bgst-btn-secondary"
                                    style={{ color: '#ef4444', borderColor: '#fca5a5', height: 40 }}
                                >
                                    <BsX size={14} /> Clear Filters
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {error && (
                    <div
                        style={{
                            margin: '12px 16px 0',
                            background: '#fef2f2',
                            border: '1px solid #fecaca',
                            borderRadius: 8,
                            padding: '10px 14px',
                            color: '#b91c1c',
                            fontSize: 12.5,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <BsExclamationTriangleFill size={14} />
                            <span>{error}</span>
                        </div>
                        <button type="button" onClick={loadAuditLogs} className="bgst-btn-secondary" style={{ height: 30, padding: '0 10px', fontSize: 11.5 }}>
                            Retry
                        </button>
                    </div>
                )}

                <div style={{ overflowX: 'auto', width: '100%' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                        <thead>
                            <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                <th style={{ padding: '11px 8px', width: 55, textAlign: 'center', whiteSpace: 'nowrap' }}>Sr. No.</th>
                                <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Timestamp</th>
                                <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Actor</th>
                                <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Action</th>
                                <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Entity Type</th>
                                <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Change Summary</th>
                                <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>IP Address</th>
                                <th style={{ padding: '11px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr>
                                    <td colSpan={8} style={{ textAlign: 'center', padding: '44px 0', color: '#64748b', fontWeight: 600 }}>
                                        Loading audit trail…
                                    </td>
                                </tr>
                            ) : logs.length === 0 ? (
                                <tr>
                                    <td colSpan={8} style={{ textAlign: 'center', padding: '44px 16px', color: '#94a3b8' }}>
                                        No audit log entries match the selected filters.
                                    </td>
                                </tr>
                            ) : (
                                logs.map((row, idx) => {
                                    const srNo = (page - 1) * pageSize + idx + 1;
                                    const badge = getActionBadgeStyle(row.action);
                                    return (
                                        <tr
                                            key={row.id || idx}
                                            style={{ borderBottom: '1px solid #f3f4f6', transition: 'background-color 0.15s ease' }}
                                            onMouseEnter={(e) => { e.currentTarget.style.background = '#f9fafb'; }}
                                            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                                        >
                                            <td style={{ padding: '11px 8px', textAlign: 'center', color: '#6b7280', fontWeight: 600, fontSize: 12 }}>
                                                {srNo}
                                            </td>
                                            <td style={{ padding: '11px 14px', whiteSpace: 'nowrap', color: '#334155', fontSize: 12.5 }}>
                                                {formatDateTime(row.created_at)}
                                            </td>
                                            <td style={{ padding: '11px 14px', fontWeight: 700, color: '#0f172a' }}>
                                                {resolveActorName(row)}
                                            </td>
                                            <td style={{ padding: '11px 14px' }}>
                                                <span
                                                    className="dash-badge"
                                                    style={{
                                                        background: badge.bg,
                                                        color: badge.color,
                                                        fontWeight: 700,
                                                        fontSize: 11,
                                                        padding: '3px 9px',
                                                        borderRadius: 6,
                                                        textTransform: 'uppercase',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                    }}
                                                >
                                                    {row.action || 'EVENT'}
                                                </span>
                                            </td>
                                            <td style={{ padding: '11px 14px', color: '#334155', fontWeight: 600, textTransform: 'capitalize' }}>
                                                {String(row.entity_type || '—').replace(/_/g, ' ')}
                                            </td>
                                            <td style={{ padding: '11px 14px', color: '#475569', maxWidth: 250 }}>
                                                {summarizeChange(row.old_values, row.new_values)}
                                            </td>
                                            <td style={{ padding: '11px 14px', color: '#64748b', fontFamily: 'monospace', fontSize: 12 }}>
                                                {row.ip_address || '—'}
                                            </td>
                                            <td style={{ padding: '11px 14px', textAlign: 'center' }}>
                                                <ActionButtonGroup align="center">
                                                    <ActionButton
                                                        intent="view"
                                                        iconOnly
                                                        tooltip="View Change Details"
                                                        onClick={() => setSelectedLog(row)}
                                                        icon={<BsEyeFill size={12} />}
                                                    />
                                                </ActionButtonGroup>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                <BillingPagination
                    page={page}
                    pageSize={pageSize}
                    totalCount={totalCount}
                    onPageChange={setPage}
                    onPageSizeChange={(sz) => {
                        setPageSize(sz);
                        setPage(1);
                    }}
                    pageSizeOptions={[10, 20, 50, 100]}
                    recordLabel="events"
                />
            </div>

            <Modal
                open={Boolean(selectedLog)}
                onClose={() => setSelectedLog(null)}
                title="Audit Event Details"
                size="lg"
                footer={
                    <Button variant="secondary" onClick={() => setSelectedLog(null)}>
                        Close
                    </Button>
                }
            >
                {selectedLog && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                        <div
                            style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                                gap: 12,
                                padding: 14,
                                borderRadius: 10,
                                background: '#f8fafc',
                                border: '1px solid #e2e8f0',
                            }}
                        >
                            <div>
                                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Actor</div>
                                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>{resolveActorName(selectedLog)}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Action</div>
                                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>{selectedLog.action || '—'}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Entity Type</div>
                                <div style={{ fontSize: 13.5, fontWeight: 600, color: '#334155', marginTop: 2, textTransform: 'capitalize' }}>
                                    {String(selectedLog.entity_type || '—').replace(/_/g, ' ')}
                                </div>
                            </div>
                            <div>
                                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Timestamp</div>
                                <div style={{ fontSize: 13, fontWeight: 600, color: '#334155', marginTop: 2 }}>{formatDateTime(selectedLog.created_at)}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>IP Address</div>
                                <div style={{ fontSize: 13, fontWeight: 600, color: '#334155', marginTop: 2, fontFamily: 'monospace' }}>{selectedLog.ip_address || '—'}</div>
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
                            <div style={{ border: '1px solid #fecaca', borderRadius: 10, overflow: 'hidden' }}>
                                <div style={{ padding: '8px 12px', background: '#fef2f2', color: '#b91c1c', fontSize: 12, fontWeight: 700 }}>
                                    Previous Values
                                </div>
                                <pre
                                    style={{
                                        margin: 0,
                                        padding: 12,
                                        fontSize: 12,
                                        lineHeight: 1.5,
                                        color: '#334155',
                                        background: '#ffffff',
                                        overflowX: 'auto',
                                        maxHeight: 280,
                                    }}
                                >
                                    {selectedLog.old_values ? JSON.stringify(selectedLog.old_values, null, 2) : 'No previous values recorded.'}
                                </pre>
                            </div>

                            <div style={{ border: '1px solid #bbf7d0', borderRadius: 10, overflow: 'hidden' }}>
                                <div style={{ padding: '8px 12px', background: '#f0fdf4', color: '#15803d', fontSize: 12, fontWeight: 700 }}>
                                    Updated Values
                                </div>
                                <pre
                                    style={{
                                        margin: 0,
                                        padding: 12,
                                        fontSize: 12,
                                        lineHeight: 1.5,
                                        color: '#334155',
                                        background: '#ffffff',
                                        overflowX: 'auto',
                                        maxHeight: 280,
                                    }}
                                >
                                    {selectedLog.new_values ? JSON.stringify(selectedLog.new_values, null, 2) : 'No updated values recorded.'}
                                </pre>
                            </div>
                        </div>
                    </div>
                )}
            </Modal>
        </BillingPageShell>
    );
};

export default ManagerAuditLogsPage;
