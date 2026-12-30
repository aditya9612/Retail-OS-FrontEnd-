import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import {
    BsBullseye,
    BsCheckCircleFill,
    BsExclamationTriangleFill,
    BsGraphUpArrow,
    BsPencilFill,
    BsPlus,
    BsTrashFill,
    BsTrophy,
    BsX,
} from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { storeTargetService } from '../../../services/storeTargetService';
import { formatCompactCurrency, formatExactCurrency } from '../../../utils/currencyFormat';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import {
    BillingKpiCard,
    BillingKpiGrid,
    BillingPageHeader,
    BillingPageShell,
} from '../../../components/BillingGst/BillingGstCommon';
import {
    ActionButton,
    ActionButtonGroup,
    Button,
    ConfirmDialog,
    DateInput,
    FormField,
    FormGrid,
    InlineAlert,
    Modal,
    SectionCard,
    SelectInput,
    StatusBadge,
    TextInput,
} from '../../../components/ui';

const TARGET_TYPES = [
    { value: 'Sales', label: 'Sales' },
    { value: 'Revenue', label: 'Revenue' },
    { value: 'Profit', label: 'Profit' },
    { value: 'Orders', label: 'Orders' },
    { value: 'Units Sold', label: 'Units Sold' },
    { value: 'New Customers', label: 'New Customers' },
    { value: 'Customer Acquisition', label: 'Customer Acquisition' },
    { value: 'Customer Retention', label: 'Customer Retention' },
];

const COUNT_TARGET_TYPES = new Set([
    'orders',
    'units sold',
    'new customers',
    'customer acquisition',
    'customer retention',
]);

const isCountTargetType = (targetType) =>
    COUNT_TARGET_TYPES.has(String(targetType || '').trim().toLowerCase());

const formatTargetMetric = (value, targetType, compact = false) => {
    if (isCountTargetType(targetType)) {
        return Number(value || 0).toLocaleString('en-IN');
    }
    return compact ? formatCompactCurrency(value) : formatExactCurrency(value);
};

const TARGET_PERIOD_OPTIONS = [
    { value: 'daily', label: 'Daily' },
    { value: 'weekly', label: 'Weekly' },
    { value: '15_days', label: '15 Days' },
    { value: 'monthly', label: 'Monthly' },
    { value: 'quarterly', label: 'Quarterly' },
    { value: 'yearly', label: 'Yearly' },
];

const TARGET_STATUS_OPTIONS = [
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' },
    { value: 'completed', label: 'Completed' },
    { value: 'cancelled', label: 'Cancelled' },
];

const toIsoDateInput = (val, fallback) => {
    if (!val) return fallback;
    const str = String(val);
    return str.length >= 10 ? str.slice(0, 10) : fallback;
};

const ManagerTargetsPage = () => {
    const { storeId } = useAuth();
    const todayIso = new Date().toISOString().slice(0, 10);
    const plus30Iso = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [targets, setTargets] = useState([]);
    const [progressById, setProgressById] = useState({});
    const [summary, setSummary] = useState(null);
    const [leaderboard, setLeaderboard] = useState([]);
    const [leaderboardTotalRanked, setLeaderboardTotalRanked] = useState(0);

    const [periodFilter, setPeriodFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState('active');
    const [typeFilter, setTypeFilter] = useState('');

    const [targetModalOpen, setTargetModalOpen] = useState(false);
    const [editingTarget, setEditingTarget] = useState(null);
    const [targetForm, setTargetForm] = useState({
        target_type: 'Sales',
        target_value: '',
        period: 'monthly',
        start_date: todayIso,
        end_date: plus30Iso,
        status: 'active',
    });
    const [targetBusy, setTargetBusy] = useState(false);
    const [targetErr, setTargetErr] = useState('');
    const [targetFieldErrors, setTargetFieldErrors] = useState({});

    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleteBusy, setDeleteBusy] = useState(false);

    const loadTargets = useCallback(async () => {
        if (!storeId) {
            setTargets([]);
            setProgressById({});
            setSummary(null);
            setLeaderboard([]);
            setLoading(false);
            return;
        }
        setLoading(true);
        setError('');
        try {
            const [tgtRes, sumRes, lbRes] = await Promise.all([
                storeTargetService.getTargets({
                    store_id: storeId,
                    period: periodFilter || undefined,
                    status: statusFilter || undefined,
                    target_type: typeFilter || undefined,
                    page: 1,
                    page_size: 50,
                }),
                storeTargetService
                    .getTargetsSummary({
                        store_id: storeId,
                        period: periodFilter || undefined,
                    })
                    .catch(() => null),
                storeTargetService
                    .getLeaderboard({
                        period: periodFilter || undefined,
                        target_type: typeFilter || undefined,
                    })
                    .catch(() => null),
            ]);

            const list = normalizeListResponse(tgtRes, 50).items;
            setTargets(list);
            setSummary(sumRes);

            const lbItems = Array.isArray(lbRes) ? lbRes : (lbRes?.leaderboard || lbRes?.items || []);
            setLeaderboard(lbItems);
            setLeaderboardTotalRanked(Number(lbRes?.total_ranked ?? lbItems.length));

            if (list.length > 0) {
                const progressEntries = await Promise.all(
                    list.map((t) =>
                        storeTargetService
                            .getTargetProgress(t.id)
                            .then((prog) => [t.id, prog])
                            .catch(() => [t.id, null])
                    )
                );
                setProgressById(Object.fromEntries(progressEntries));
            } else {
                setProgressById({});
            }
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load targets and leaderboard.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, periodFilter, statusFilter, typeFilter]);

    useEffect(() => {
        loadTargets();
    }, [loadTargets]);

    const openTargetModal = (tgt = null) => {
        setEditingTarget(tgt);
        setTargetForm({
            target_type: tgt?.target_type || 'Sales',
            target_value: tgt?.target_value != null ? String(tgt.target_value) : '',
            period: tgt?.period || 'monthly',
            start_date: toIsoDateInput(tgt?.start_date, todayIso),
            end_date: toIsoDateInput(tgt?.end_date, plus30Iso),
            status: tgt?.status || 'active',
        });
        setTargetErr('');
        setTargetFieldErrors({});
        setTargetModalOpen(true);
    };

    const handleSaveTarget = async (e) => {
        e.preventDefault();
        if (targetBusy || !storeId) return;
        const valNum = Number(targetForm.target_value);
        if (!Number.isFinite(valNum) || valNum <= 0) {
            setTargetFieldErrors({ target_value: 'Target value must be greater than 0.' });
            return;
        }
        if (targetForm.end_date < targetForm.start_date) {
            setTargetFieldErrors({ end_date: 'End date cannot be earlier than start date.' });
            return;
        }
        setTargetBusy(true);
        setTargetErr('');
        setTargetFieldErrors({});
        try {
            const startISO = `${targetForm.start_date}T00:00:00`;
            const endISO = `${targetForm.end_date}T23:59:59`;
            if (editingTarget) {
                await storeTargetService.patchTarget(editingTarget.id, {
                    target_type: targetForm.target_type,
                    target_value: valNum,
                    period: targetForm.period,
                    start_date: startISO,
                    end_date: endISO,
                    status: targetForm.status,
                });
                toast.success('Store target updated.');
            } else {
                await storeTargetService.createTarget({
                    store_id: Number(storeId),
                    target_type: targetForm.target_type,
                    target_value: valNum,
                    period: targetForm.period,
                    start_date: startISO,
                    end_date: endISO,
                    status: targetForm.status || 'active',
                });
                toast.success('Store target created.');
            }
            setTargetModalOpen(false);
            loadTargets();
        } catch (err) {
            const parsed = extractManagerError(err, 'Failed to save target.');
            setTargetErr(parsed.message);
            setTargetFieldErrors(parsed.fieldErrors);
        } finally {
            setTargetBusy(false);
        }
    };

    const handleConfirmDelete = async () => {
        if (!deleteTarget || deleteBusy) return;
        setDeleteBusy(true);
        try {
            await storeTargetService.deleteTarget(deleteTarget.id);
            toast.success('Store target deleted.');
            setDeleteTarget(null);
            loadTargets();
        } catch (err) {
            toast.error(extractManagerError(err, 'Failed to delete store target.').message);
        } finally {
            setDeleteBusy(false);
        }
    };

    const hasActiveFilters = Boolean(periodFilter || statusFilter !== 'active' || typeFilter);
    const resetFilters = () => {
        setPeriodFilter('');
        setStatusFilter('active');
        setTypeFilter('');
    };

    return (
        <BillingPageShell>
            <BillingPageHeader
                icon={<BsBullseye />}
                title="Targets & Leaderboard"
                subtitle="Track branch revenue goals, real-time achievement progress, and cross-store rankings"
                actions={
                    <PermissionGate anyOf={['store_targets:create', 'stores:create']}>
                        <button
                            type="button"
                            className="bgst-btn-primary"
                            onClick={() => openTargetModal()}
                            disabled={!storeId}
                        >
                            <BsPlus size={18} />
                            <span>New Target</span>
                        </button>
                    </PermissionGate>
                }
            />

            {!storeId && (
                <InlineAlert
                    variant="warning"
                    message="No assigned store found for your account. Targets require an active store assignment."
                    style={{ marginBottom: 16 }}
                />
            )}

            <BillingKpiGrid columns={4}>
                <BillingKpiCard
                    title="TARGET GOAL TOTAL"
                    value={loading ? '—' : formatCompactCurrency(summary?.total_target_value ?? 0)}
                    tooltip={formatExactCurrency(summary?.total_target_value ?? 0)}
                    icon={<BsBullseye />}
                    iconBg="#eef2ff"
                    iconColor="#4f46e5"
                />
                <BillingKpiCard
                    title="CURRENT ACHIEVED"
                    value={loading ? '—' : formatCompactCurrency(summary?.total_current_value ?? 0)}
                    tooltip={formatExactCurrency(summary?.total_current_value ?? 0)}
                    icon={<BsCheckCircleFill />}
                    iconBg="#ecfdf5"
                    iconColor="#059669"
                    valueColor="#059669"
                />
                <BillingKpiCard
                    title="OVERALL ACHIEVEMENT"
                    value={loading ? '—' : `${Number(summary?.overall_achievement_percentage ?? 0).toFixed(1)}%`}
                    icon={<BsGraphUpArrow />}
                    iconBg="#f0f9ff"
                    iconColor="#0284c7"
                />
                <BillingKpiCard
                    title="RANKED STORES"
                    value={loading ? '—' : leaderboardTotalRanked}
                    icon={<BsTrophy />}
                    iconBg="#fffbeb"
                    iconColor="#d97706"
                />
            </BillingKpiGrid>

            {/* Invoice-Style Filter Bar */}
            <div
                style={{
                    background: '#ffffff',
                    borderRadius: 12,
                    border: '1px solid #e5e7eb',
                    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
                    padding: '12px 16px',
                    marginBottom: 18,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 10,
                }}
            >
                <div className="bgst-filter-group">
                    <select
                        aria-label="Filter by period"
                        className="bgst-filter-select"
                        value={periodFilter}
                        onChange={(e) => setPeriodFilter(e.target.value)}
                        style={{ minWidth: 150 }}
                    >
                        <option value="">All Periods</option>
                        {TARGET_PERIOD_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                    </select>

                    <select
                        aria-label="Filter by status"
                        className="bgst-filter-select"
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        style={{ minWidth: 150 }}
                    >
                        <option value="">All Statuses</option>
                        {TARGET_STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                    </select>

                    <select
                        aria-label="Filter by target type"
                        className="bgst-filter-select"
                        value={typeFilter}
                        onChange={(e) => setTypeFilter(e.target.value)}
                        style={{ minWidth: 175 }}
                    >
                        <option value="">All Target Types</option>
                        {TARGET_TYPES.map((t) => (
                            <option key={t.value} value={t.value}>{t.label}</option>
                        ))}
                    </select>
                </div>

                {hasActiveFilters && (
                    <button
                        type="button"
                        onClick={resetFilters}
                        className="bgst-btn-secondary"
                        style={{ color: '#ef4444', borderColor: '#fca5a5', height: 40 }}
                    >
                        <BsX size={14} /> Clear Filters
                    </button>
                )}
            </div>

            {error && (
                <div
                    style={{
                        marginBottom: 16,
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
                    <button type="button" onClick={loadTargets} className="bgst-btn-secondary" style={{ height: 30, padding: '0 10px', fontSize: 11.5 }}>
                        Retry
                    </button>
                </div>
            )}

            <div className="mgr-two-col">
                <SectionCard title="Branch Targets">
                    {loading ? (
                        <div style={{ color: '#64748b', fontSize: 13 }}>Loading branch targets…</div>
                    ) : targets.length === 0 ? (
                        <div style={{ color: '#64748b', fontSize: 13 }}>No targets found matching the selected filters.</div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                            {targets.map((t) => {
                                const prog = progressById[t.id];
                                const achievedVal = Number(prog?.current_value ?? 0);
                                const pctRaw = Number(prog?.achievement_percentage ?? 0);
                                const pctBar = Math.min(100, Math.max(0, pctRaw));
                                const statusColor =
                                    t.status === 'completed' || prog?.is_achieved
                                        ? 'success'
                                        : t.status === 'active'
                                          ? 'indigo'
                                          : 'neutral';
                                return (
                                    <div key={t.id} style={{ padding: 14, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
                                            <div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                                    <strong style={{ fontSize: 13.5, color: '#0f172a' }}>{t.target_type}</strong>
                                                    <StatusBadge variant={statusColor} label={String(t.status || 'active').toUpperCase()} />
                                                    <StatusBadge variant="neutral" label={String(t.period || '').replace('_', ' ')} />
                                                </div>
                                                <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
                                                    {prog
                                                        ? `${formatTargetMetric(achievedVal, t.target_type)} / ${formatTargetMetric(t.target_value, t.target_type)} · Remaining: ${formatTargetMetric(prog.remaining_value ?? 0, t.target_type)}`
                                                        : `Goal: ${formatTargetMetric(t.target_value, t.target_type)}`}
                                                </div>
                                            </div>
                                            <ActionButtonGroup align="end">
                                                <PermissionGate anyOf={['store_targets:update', 'stores:update']}>
                                                    <ActionButton
                                                        intent="edit"
                                                        iconOnly
                                                        tooltip="Edit Target"
                                                        onClick={() => openTargetModal(t)}
                                                        icon={<BsPencilFill size={12} />}
                                                    />
                                                </PermissionGate>
                                                <PermissionGate anyOf={['store_targets:delete', 'stores:delete']}>
                                                    <ActionButton
                                                        intent="delete"
                                                        iconOnly
                                                        tooltip="Delete Target"
                                                        onClick={() => setDeleteTarget(t)}
                                                        icon={<BsTrashFill size={12} />}
                                                    />
                                                </PermissionGate>
                                            </ActionButtonGroup>
                                        </div>
                                        <div style={{ height: 8, borderRadius: 999, background: '#e2e8f0', overflow: 'hidden' }}>
                                            <div style={{ width: `${pctBar}%`, height: '100%', background: pctRaw >= 100 ? '#059669' : '#4f46e5' }} />
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: '#64748b', marginTop: 5 }}>
                                            <span>
                                                {prog ? `${pctRaw.toFixed(1)}% achieved` : 'Progress unavailable'}
                                                {prog?.days_remaining != null ? ` · ${prog.days_remaining} days remaining` : ''}
                                            </span>
                                            <span>{toIsoDateInput(t.start_date, '')} → {toIsoDateInput(t.end_date, '')}</span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </SectionCard>

                <SectionCard title="Store Leaderboard" icon={<BsTrophy size={16} color="#f59e0b" />}>
                    {loading ? (
                        <div style={{ color: '#64748b', fontSize: 13 }}>Loading leaderboard…</div>
                    ) : leaderboard.length === 0 ? (
                        <div style={{ color: '#64748b', fontSize: 13 }}>No leaderboard rankings returned.</div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {leaderboard.map((row, idx) => {
                                const isCurrentStore = Number(row.store_id) === Number(storeId);
                                return (
                                    <div
                                        key={row.target_id || `${row.store_id}-${idx}`}
                                        style={{
                                            padding: '10px 12px',
                                            borderRadius: 9,
                                            background: isCurrentStore ? '#eef2ff' : '#f8fafc',
                                            border: isCurrentStore ? '1px solid #a5b4fc' : '1px solid #e2e8f0',
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            gap: 10,
                                            fontSize: 13,
                                        }}
                                    >
                                        <div style={{ minWidth: 0 }}>
                                            <div style={{ fontWeight: 700, color: '#0f172a' }}>
                                                {row.rank ?? idx + 1}. {row.store_name || 'Branch'}
                                                {isCurrentStore && (
                                                    <span style={{ marginLeft: 6, fontSize: 11, color: '#4f46e5', fontWeight: 700 }}>(Your Branch)</span>
                                                )}
                                            </div>
                                            <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                                                {row.target_type} ({row.period}) · {formatTargetMetric(row.current_value ?? 0, row.target_type)} / {formatTargetMetric(row.target_value ?? 0, row.target_type)}
                                            </div>
                                        </div>
                                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                            <div style={{ fontWeight: 800, color: row.is_achieved ? '#047857' : '#4f46e5' }}>
                                                {Number(row.achievement_percentage ?? 0).toFixed(1)}%
                                            </div>
                                            {row.is_achieved && <StatusBadge variant="success" label="Achieved" />}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </SectionCard>
            </div>

            <Modal
                open={targetModalOpen}
                onClose={() => !targetBusy && setTargetModalOpen(false)}
                title={editingTarget ? 'Edit Branch Target' : 'Create Branch Target'}
                size="md"
                disableBackdropClose={targetBusy}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setTargetModalOpen(false)} disabled={targetBusy}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-target-form" variant="primary" loading={targetBusy}>
                            {targetBusy ? 'Saving…' : editingTarget ? 'Save Changes' : 'Create Target'}
                        </Button>
                    </>
                }
            >
                <form id="mgr-target-form" onSubmit={handleSaveTarget} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <FormGrid columns={2}>
                        <FormField label="Target Type" required error={targetFieldErrors.target_type}>
                            <SelectInput value={targetForm.target_type} onChange={(e) => setTargetForm((p) => ({ ...p, target_type: e.target.value }))}>
                                {TARGET_TYPES.map((t) => (
                                    <option key={t.value} value={t.value}>{t.label}</option>
                                ))}
                            </SelectInput>
                        </FormField>
                        <FormField
                            label={isCountTargetType(targetForm.target_type) ? 'Target Count' : 'Target Value (₹)'}
                            required
                            error={targetFieldErrors.target_value}
                        >
                            <TextInput
                                type="number"
                                step={isCountTargetType(targetForm.target_type) ? '1' : '0.01'}
                                min={isCountTargetType(targetForm.target_type) ? '1' : '0.01'}
                                required
                                value={targetForm.target_value}
                                onChange={(e) => setTargetForm((p) => ({ ...p, target_value: e.target.value }))}
                                placeholder={isCountTargetType(targetForm.target_type) ? 'e.g. 500' : '50000.00'}
                            />
                        </FormField>
                        <FormField label="Period" required error={targetFieldErrors.period}>
                            <SelectInput value={targetForm.period} onChange={(e) => setTargetForm((p) => ({ ...p, period: e.target.value }))}>
                                {TARGET_PERIOD_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                            </SelectInput>
                        </FormField>
                        <FormField label="Status" required error={targetFieldErrors.status}>
                            <SelectInput value={targetForm.status} onChange={(e) => setTargetForm((p) => ({ ...p, status: e.target.value }))}>
                                {TARGET_STATUS_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                            </SelectInput>
                        </FormField>
                        <FormField label="Start Date" required error={targetFieldErrors.start_date}>
                            <DateInput required value={targetForm.start_date} onChange={(e) => setTargetForm((p) => ({ ...p, start_date: e.target.value }))} />
                        </FormField>
                        <FormField label="End Date" required error={targetFieldErrors.end_date}>
                            <DateInput required value={targetForm.end_date} onChange={(e) => setTargetForm((p) => ({ ...p, end_date: e.target.value }))} />
                        </FormField>
                    </FormGrid>
                    <InlineAlert variant="error" message={targetErr} />
                </form>
            </Modal>

            <ConfirmDialog
                open={Boolean(deleteTarget)}
                onClose={() => !deleteBusy && setDeleteTarget(null)}
                onConfirm={handleConfirmDelete}
                title="Delete Store Target"
                message={deleteTarget ? `Permanently delete ${deleteTarget.target_type} (${deleteTarget.period}) goal of ${formatTargetMetric(deleteTarget.target_value, deleteTarget.target_type)}?` : ''}
                confirmText="Delete Target"
                variant="danger"
                loading={deleteBusy}
            />
        </BillingPageShell>
    );
};

export default ManagerTargetsPage;
