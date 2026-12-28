import React, { useCallback, useEffect, useState } from 'react';
import { BsArrowRepeat, BsEyeFill, BsShieldCheck } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { getAuditLogs } from '../../../services/managerService';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import {
    ActionButton,
    ActionButtonGroup,
    Button,
    DateInput,
    FilterBar,
    InlineAlert,
    Modal,
    PageContainer,
    PageHeader,
    SearchInput,
    StatusBadge,
    TextInput,
} from '../../../components/ui';

const ManagerAuditLogsPage = () => {
    const { storeId } = useAuth();
    const todayIso = new Date().toISOString().slice(0, 10);
    const defaultStartIso = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);

    const [startDate, setStartDate] = useState(defaultStartIso);
    const [endDate, setEndDate] = useState(todayIso);
    const [auditRows, setAuditRows] = useState([]);
    const [auditTotal, setAuditTotal] = useState(0);
    const [auditTotalPages, setAuditTotalPages] = useState(1);
    const [auditPage, setAuditPage] = useState(1);
    const [auditPageSize, setAuditPageSize] = useState(20);
    const [auditActionFilter, setAuditActionFilter] = useState('');
    const [entityTypeFilter, setEntityTypeFilter] = useState('');
    const [userIdFilter, setUserIdFilter] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [selectedLog, setSelectedLog] = useState(null);

    const loadAuditLogs = useCallback(async () => {
        if (!storeId) {
            setAuditRows([]);
            setAuditTotal(0);
            setAuditTotalPages(1);
            setLoading(false);
            return;
        }
        setLoading(true);
        setError('');
        try {
            const parsedUserId = userIdFilter.trim() ? Number(userIdFilter.trim()) : undefined;
            const res = await getAuditLogs({
                store_id: storeId,
                action: auditActionFilter.trim() || undefined,
                entity_type: entityTypeFilter.trim() || undefined,
                user_id: Number.isInteger(parsedUserId) && parsedUserId > 0 ? parsedUserId : undefined,
                date_from: startDate ? `${startDate}T00:00:00` : undefined,
                date_to: endDate ? `${endDate}T23:59:59` : undefined,
                page: auditPage,
                page_size: auditPageSize,
            });
            const norm = normalizeListResponse(res, auditPageSize);
            setAuditRows(norm.items);
            setAuditTotal(norm.total);
            setAuditTotalPages(norm.totalPages);
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load branch audit logs.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, startDate, endDate, auditPage, auditPageSize, auditActionFilter, entityTypeFilter, userIdFilter]);

    useEffect(() => {
        loadAuditLogs();
    }, [loadAuditLogs]);

    const hasActiveFilters = Boolean(
        auditActionFilter.trim() ||
        entityTypeFilter.trim() ||
        userIdFilter.trim() ||
        startDate !== defaultStartIso ||
        endDate !== todayIso
    );

    const handleResetFilters = () => {
        setStartDate(defaultStartIso);
        setEndDate(todayIso);
        setAuditActionFilter('');
        setEntityTypeFilter('');
        setUserIdFilter('');
        setAuditPage(1);
    };

    const auditCols = [
        {
            key: 'created_at',
            label: 'Timestamp',
            render: (r) => (r.created_at ? new Date(r.created_at).toLocaleString('en-IN') : '—'),
        },
        {
            key: 'action',
            label: 'Action',
            render: (r) => <StatusBadge variant="indigo" label={r.action} />,
        },
        {
            key: 'entity_type',
            label: 'Entity',
            render: (r) => (r.entity_id ? `${r.entity_type || '—'} #${r.entity_id}` : r.entity_type || '—'),
        },
        {
            key: 'user_id',
            label: 'Actor',
            render: (r) => r.user_name || r.actor_name || (r.user_id != null ? `User #${r.user_id}` : 'System'),
        },
        { key: 'ip_address', label: 'IP Address', render: (r) => r.ip_address || '—' },
        {
            key: 'details',
            label: 'Changes',
            align: 'right',
            render: (r) => (
                <ActionButtonGroup align="end">
                    <ActionButton
                        intent="view"
                        iconOnly
                        tooltip="Inspect Old / New Values"
                        onClick={() => setSelectedLog(r)}
                        icon={<BsEyeFill size={12} />}
                    />
                </ActionButtonGroup>
            ),
        },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsShieldCheck />}
                title="Audit Logs"
                subtitle="Review immutable store activity records including voids, shift closes, and approvals"
                actions={
                    <Button variant="secondary" onClick={loadAuditLogs} loading={loading} icon={<BsArrowRepeat size={14} />}>
                        Refresh
                    </Button>
                }
            />

            {!storeId && (
                <InlineAlert
                    variant="warning"
                    message="No assigned store found for your account. Audit Logs require an active store assignment."
                    style={{ marginBottom: 16 }}
                />
            )}

            <ManagerDataTable
                columns={auditCols}
                rows={auditRows}
                loading={loading}
                error={error}
                onRetry={loadAuditLogs}
                page={auditPage}
                pageSize={auditPageSize}
                total={auditTotal}
                totalPages={auditTotalPages}
                onPageChange={setAuditPage}
                onPageSizeChange={(s) => { setAuditPageSize(s); setAuditPage(1); }}
                emptyText="No audit log entries match your filters."
                toolbar={
                    <FilterBar
                        hasActiveFilters={hasActiveFilters}
                        onReset={handleResetFilters}
                        search={
                            <SearchInput
                                value={auditActionFilter}
                                onChange={(e) => { setAuditActionFilter(e.target.value); setAuditPage(1); }}
                                onClear={() => { setAuditActionFilter(''); setAuditPage(1); }}
                                placeholder="Action (e.g. void, approve)…"
                            />
                        }
                    >
                        <TextInput
                            value={entityTypeFilter}
                            onChange={(e) => { setEntityTypeFilter(e.target.value); setAuditPage(1); }}
                            placeholder="Entity type (e.g. sale, shift)"
                            style={{ width: 170 }}
                        />
                        <TextInput
                            type="number"
                            min="1"
                            value={userIdFilter}
                            onChange={(e) => { setUserIdFilter(e.target.value); setAuditPage(1); }}
                            placeholder="User ID"
                            style={{ width: 105 }}
                        />
                        <div className="ros-filter-select-wrap ros-filter-select-wrap--inline">
                            <label className="ros-filter-select-label">From</label>
                            <DateInput value={startDate} onChange={(e) => { setStartDate(e.target.value); setAuditPage(1); }} style={{ width: 'auto' }} />
                        </div>
                        <div className="ros-filter-select-wrap ros-filter-select-wrap--inline">
                            <label className="ros-filter-select-label">To</label>
                            <DateInput value={endDate} onChange={(e) => { setEndDate(e.target.value); setAuditPage(1); }} style={{ width: 'auto' }} />
                        </div>
                    </FilterBar>
                }
            />

            <Modal
                open={Boolean(selectedLog)}
                onClose={() => setSelectedLog(null)}
                title={selectedLog ? `Audit Log #${selectedLog.id} — ${selectedLog.action}` : 'Audit Details'}
                size="md"
                footer={
                    <Button variant="secondary" onClick={() => setSelectedLog(null)}>
                        Close
                    </Button>
                }
            >
                {selectedLog && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, padding: 10, background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                            <div><strong>Timestamp:</strong> {selectedLog.created_at ? new Date(selectedLog.created_at).toLocaleString('en-IN') : '—'}</div>
                            <div><strong>Actor:</strong> {selectedLog.user_id != null ? `User #${selectedLog.user_id}` : 'System'}</div>
                            <div><strong>Entity:</strong> {selectedLog.entity_type} {selectedLog.entity_id ? `#${selectedLog.entity_id}` : ''}</div>
                            <div><strong>IP Address:</strong> {selectedLog.ip_address || '—'}</div>
                        </div>
                        <div>
                            <div style={{ fontWeight: 700, marginBottom: 4 }}>Old Values</div>
                            <pre style={{ margin: 0, padding: 10, background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12, overflowX: 'auto' }}>
                                {selectedLog.old_values ? JSON.stringify(selectedLog.old_values, null, 2) : 'None'}
                            </pre>
                        </div>
                        <div>
                            <div style={{ fontWeight: 700, marginBottom: 4 }}>New Values</div>
                            <pre style={{ margin: 0, padding: 10, background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12, overflowX: 'auto' }}>
                                {selectedLog.new_values ? JSON.stringify(selectedLog.new_values, null, 2) : 'None'}
                            </pre>
                        </div>
                    </div>
                )}
            </Modal>
        </PageContainer>
    );
};

export default ManagerAuditLogsPage;
