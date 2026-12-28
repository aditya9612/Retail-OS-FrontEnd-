import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import {
    BsArrowRepeat,
    BsBullseye,
    BsCheckCircleFill,
    BsPencilFill,
    BsPlus,
    BsTrashFill,
    BsTrophy,
} from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { storeTargetService } from '../../../services/storeTargetService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import {
    ActionButton,
    ActionButtonGroup,
    Button,
    ConfirmDialog,
    DateInput,
    FilterBar,
    FilterSelect,
    FormField,
    FormGrid,
    InlineAlert,
    KpiCard,
    KpiGrid,
    Modal,
    PageContainer,
    PageHeader,
    SectionCard,
    SelectInput,
    StatusBadge,
    TextInput,
} from '../../../components/ui';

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
        target_type: 'Sales Target',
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
            const trimmedType = typeFilter.trim() || undefined;
            const [tgtRes, sumRes, lbRes] = await Promise.all([
                storeTargetService.getTargets({
                    store_id: storeId,
                    period: periodFilter || undefined,
                    status: statusFilter || undefined,
                    target_type: trimmedType,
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
                        target_type: trimmedType,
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
            target_type: tgt?.target_type || 'Sales Target',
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
                    target_type: targetForm.target_type.trim(),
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
                    target_type: targetForm.target_type.trim(),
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

    const hasActiveFilters = Boolean(periodFilter || statusFilter !== 'active' || typeFilter.trim());
    const resetFilters = () => {
        setPeriodFilter('');
        setStatusFilter('active');
        setTypeFilter('');
    };

    return (
        <PageContainer>
            <PageHeader
                icon={<BsBullseye />}
                title="Targets & Leaderboard"
                subtitle="Track branch revenue goals, real-time achievement progress, and cross-store rankings"
                actions={
                    <>
                        <Button variant="secondary" onClick={loadTargets} loading={loading} icon={<BsArrowRepeat size={14} />}>
                            Refresh
                        </Button>
                        <PermissionGate anyOf={['store_targets:create', 'stores:create']}>
                            <Button variant="primary" onClick={() => openTargetModal()} disabled={!storeId} icon={<BsPlus size={16} />}>
                                New Target
                            </Button>
                        </PermissionGate>
                    </>
                }
            />

            {!storeId && (
                <InlineAlert
                    variant="warning"
                    message="No assigned store found for your account. Targets require an active store assignment."
                    style={{ marginBottom: 16 }}
                />
            )}

            {summary && (
                <KpiGrid columns={4}>
                    <KpiCard
                        variant="indigo"
                        icon={<BsBullseye />}
                        title="TARGET GOAL TOTAL"
                        value={formatExactCurrency(summary.total_target_value ?? 0)}
                        subtitle={`${summary.total_targets ?? targets.length} targets tracked`}
                    />
                    <KpiCard
                        variant="profit"
                        icon={<BsCheckCircleFill />}
                        title="CURRENT ACHIEVED"
                        value={formatExactCurrency(summary.total_current_value ?? 0)}
                        subtitle={`${summary.achieved_targets_count ?? 0} targets achieved`}
                    />
                    <KpiCard
                        variant="info"
                        icon={<BsTrophy />}
                        title="OVERALL ACHIEVEMENT"
                        value={`${Number(summary.overall_achievement_percentage ?? 0).toFixed(1)}%`}
                        subtitle={`${summary.on_track_targets_count ?? 0} on track · ${summary.lagging_targets_count ?? 0} lagging`}
                    />
                    <KpiCard
                        variant="warning"
                        icon={<BsTrophy />}
                        title="LEADERBOARD RANKED"
                        value={leaderboardTotalRanked}
                        subtitle={periodFilter ? `Period: ${periodFilter}` : 'All active periods'}
                    />
                </KpiGrid>
            )}

            <FilterBar hasActiveFilters={hasActiveFilters} onReset={resetFilters} style={{ marginBottom: 18 }}>
                <FilterSelect
                    label="Period"
                    value={periodFilter}
                    allLabel="All Periods"
                    options={TARGET_PERIOD_OPTIONS}
                    onChange={(e) => setPeriodFilter(e.target.value)}
                />
                <FilterSelect
                    label="Status"
                    value={statusFilter}
                    allLabel="All Statuses"
                    options={TARGET_STATUS_OPTIONS}
                    onChange={(e) => setStatusFilter(e.target.value)}
                />
                <TextInput
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    placeholder="Filter by target type (e.g. Sales)"
                    style={{ width: 210 }}
                />
            </FilterBar>

            {error && (
                <InlineAlert
                    variant="error"
                    message={error}
                    action={<Button variant="secondary" size="sm" onClick={loadTargets}>Retry</Button>}
                    style={{ marginBottom: 16 }}
                />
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
                                                        ? `${formatExactCurrency(achievedVal)} / ${formatExactCurrency(t.target_value)} · Remaining: ${formatExactCurrency(prog.remaining_value ?? 0)}`
                                                        : `Goal: ${formatExactCurrency(t.target_value)}`}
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
                                            <div style={{ width: `${pctBar}%`, height: '100%', background: pctRaw >= 100 ? '#059669' : '#6366f1' }} />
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
                                                #{row.rank ?? idx + 1} {row.store_name || `Store #${row.store_id}`}
                                                {isCurrentStore && (
                                                    <span style={{ marginLeft: 6, fontSize: 11, color: '#4f46e5', fontWeight: 700 }}>(Your Branch)</span>
                                                )}
                                            </div>
                                            <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                                                {row.target_type} ({row.period}) · {formatExactCurrency(row.current_value ?? 0)} / {formatExactCurrency(row.target_value ?? 0)}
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
                            <TextInput type="text" required value={targetForm.target_type} onChange={(e) => setTargetForm((p) => ({ ...p, target_type: e.target.value }))} placeholder="e.g. Sales Target" />
                        </FormField>
                        <FormField label="Target Value (₹)" required error={targetFieldErrors.target_value}>
                            <TextInput type="number" step="0.01" min="0.01" required value={targetForm.target_value} onChange={(e) => setTargetForm((p) => ({ ...p, target_value: e.target.value }))} placeholder="50000.00" />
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
                message={deleteTarget ? `Permanently delete ${deleteTarget.target_type} (${deleteTarget.period}) goal of ${formatExactCurrency(deleteTarget.target_value)}?` : ''}
                confirmText="Delete Target"
                variant="danger"
                loading={deleteBusy}
            />
        </PageContainer>
    );
};

export default ManagerTargetsPage;
