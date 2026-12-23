import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import {
    BsBullseye,
    BsCalendarCheck,
    BsCashStack,
    BsPencilFill,
    BsPlus,
    BsTrashFill,
    BsTrophy,
    BsX,
} from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import {
    createStoreExpense,
    deleteStoreExpense,
    getStoreExpenses,
    getStoreExpenseSummary,
    STORE_EXPENSE_CATEGORIES,
    STORE_EXPENSE_PAYMENT_METHODS,
    updateStoreExpense,
} from '../../../services/storeExpenseService';
import { storeTargetService } from '../../../services/storeTargetService';
import { getStoreEodReports, performStoreEodClose } from '../../../services/managerService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import useManagerTabParam from '../../../components/manager/useManagerTabParam';
import {
    ActionButton,
    ActionButtonGroup,
    Button,
    DateInput,
    FormField,
    InlineAlert,
    KpiCard,
    KpiGrid,
    Modal,
    PageContainer,
    PageHeader,
    SectionCard,
    SelectInput,
    TabGroup,
    TextareaInput,
    TextInput,
} from '../../../components/ui';

const ManagerFinancePage = () => {
    const { storeId, hasAnyPermission } = useAuth();

    const visibleFinanceTabs = useMemo(() => {
        const all = [
            { id: 'expenses', label: 'Store Expenses', icon: <BsCashStack size={14} />, perms: ['store_expenses:read'] },
            { id: 'targets', label: 'Targets & Leaderboard', icon: <BsBullseye size={14} />, perms: ['store_targets:read', 'stores:read'] },
            { id: 'eod', label: 'EOD Close History', icon: <BsCalendarCheck size={14} />, perms: ['store_expenses:read', 'stores:read', 'store_targets:read'] },
        ];
        const filtered = all.filter((t) => hasAnyPermission(t.perms));
        return filtered.length > 0 ? filtered : all;
    }, [hasAnyPermission]);

    const allowedTabIds = useMemo(() => visibleFinanceTabs.map((t) => t.id), [visibleFinanceTabs]);
    const [activeTab, setActiveTab] = useManagerTabParam(allowedTabIds, 'expenses'); // 'expenses' | 'targets' | 'eod'
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // Expenses state
    const [expenses, setExpenses] = useState([]);
    const [expenseSummary, setExpenseSummary] = useState(null);
    const [expModalOpen, setExpModalOpen] = useState(false);
    const [editingExpense, setEditingExpense] = useState(null);
    const [expForm, setExpForm] = useState({
        amount: '',
        category: STORE_EXPENSE_CATEGORIES[0],
        payment_method: 'cash',
        expense_date: new Date().toISOString().slice(0, 10),
        description: '',
        reference_number: '',
    });
    const [expBusy, setExpBusy] = useState(false);
    const [expErr, setExpErr] = useState('');
    const [expFieldErrors, setExpFieldErrors] = useState({});

    // Targets & Leaderboard state
    const [targets, setTargets] = useState([]);
    const [leaderboard, setLeaderboard] = useState([]);
    const [targetModalOpen, setTargetModalOpen] = useState(false);
    const [targetForm, setTargetForm] = useState({
        target_type: 'Sales Target',
        target_value: '',
        period: 'monthly',
        start_date: new Date().toISOString().slice(0, 10),
        end_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    });
    const [targetBusy, setTargetBusy] = useState(false);
    const [targetErr, setTargetErr] = useState('');

    // EOD Close state
    const [eodReports, setEodReports] = useState([]);
    const [eodModalOpen, setEodModalOpen] = useState(false);
    const [eodForm, setEodForm] = useState({
        business_date: new Date().toISOString().slice(0, 10),
        counted_cash: '',
        safe_deposit_amount: '',
        bank_deposit_ref: '',
        notes: '',
    });
    const [eodBusy, setEodBusy] = useState(false);
    const [eodErr, setEodErr] = useState('');

    const loadTab = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            if (activeTab === 'expenses') {
                const [listRes, sumRes] = await Promise.all([
                    getStoreExpenses({ store_id: storeId, limit: 100 }),
                    getStoreExpenseSummary({ store_id: storeId }).catch(() => null),
                ]);
                setExpenses(normalizeListResponse(listRes, 100).items);
                setExpenseSummary(sumRes);
            } else if (activeTab === 'targets') {
                const [tgtRes, lbRes] = await Promise.all([
                    storeTargetService.getTargets({ store_id: storeId }),
                    storeTargetService.getLeaderboard({ period: 'monthly' }).catch(() => []),
                ]);
                setTargets(normalizeListResponse(tgtRes).items);
                setLeaderboard(Array.isArray(lbRes) ? lbRes : (lbRes?.items || lbRes?.leaderboard || []));
            } else if (activeTab === 'eod') {
                const res = await getStoreEodReports(storeId, { page: 1, page_size: 20 });
                setEodReports(normalizeListResponse(res, 20).items);
            }
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load branch financial data.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, activeTab]);

    useEffect(() => {
        loadTab();
    }, [loadTab]);

    const openExpenseModal = (exp = null) => {
        setEditingExpense(exp);
        setExpForm({
            amount: exp ? String(exp.amount ?? '') : '',
            category: exp?.category || STORE_EXPENSE_CATEGORIES[0],
            payment_method: exp?.payment_method || 'cash',
            expense_date: exp?.expense_date ? String(exp.expense_date).slice(0, 10) : new Date().toISOString().slice(0, 10),
            description: exp?.description || '',
            reference_number: exp?.reference_number || '',
        });
        setExpErr('');
        setExpFieldErrors({});
        setExpModalOpen(true);
    };

    const handleSaveExpense = async (e) => {
        e.preventDefault();
        if (expBusy) return;
        const amt = Number(expForm.amount);
        if (!Number.isFinite(amt) || amt <= 0) {
            setExpFieldErrors({ amount: 'Amount must be greater than 0.' });
            return;
        }
        setExpBusy(true);
        setExpErr('');
        setExpFieldErrors({});
        try {
            const payload = {
                store_id: Number(storeId),
                amount: amt,
                category: expForm.category,
                payment_method: expForm.payment_method,
                expense_date: expForm.expense_date,
                ...(expForm.description.trim() ? { description: expForm.description.trim() } : {}),
                ...(expForm.reference_number.trim() ? { reference_number: expForm.reference_number.trim() } : {}),
            };
            if (editingExpense) {
                await updateStoreExpense(editingExpense.id, payload);
                toast.success('Expense updated.');
            } else {
                await createStoreExpense(payload);
                toast.success('Expense logged.');
            }
            setExpModalOpen(false);
            loadTab();
        } catch (err) {
            const parsed = extractManagerError(err, 'Failed to save store expense.');
            setExpErr(parsed.message);
            setExpFieldErrors(parsed.fieldErrors);
        } finally {
            setExpBusy(false);
        }
    };

    const handleDeleteExpense = async (expId) => {
        try {
            await deleteStoreExpense(expId);
            toast.success('Expense removed.');
            loadTab();
        } catch (err) {
            toast.error(extractManagerError(err, 'Could not delete expense.').message);
        }
    };

    const handleCreateTarget = async (e) => {
        e.preventDefault();
        if (targetBusy) return;
        setTargetBusy(true);
        setTargetErr('');
        try {
            await storeTargetService.createTarget({
                store_id: Number(storeId),
                target_type: targetForm.target_type,
                target_value: Number(targetForm.target_value),
                period: targetForm.period,
                start_date: targetForm.start_date,
                end_date: targetForm.end_date,
            });
            toast.success('Store target created.');
            setTargetModalOpen(false);
            loadTab();
        } catch (err) {
            setTargetErr(extractManagerError(err, 'Failed to create target.').message);
        } finally {
            setTargetBusy(false);
        }
    };

    const handlePerformEod = async (e) => {
        e.preventDefault();
        if (eodBusy) return;
        setEodBusy(true);
        setEodErr('');
        try {
            await performStoreEodClose(storeId, {
                business_date: eodForm.business_date,
                ...(eodForm.counted_cash !== '' ? { counted_cash: Number(eodForm.counted_cash) } : {}),
                ...(eodForm.safe_deposit_amount !== '' ? { safe_deposit_amount: Number(eodForm.safe_deposit_amount) } : {}),
                ...(eodForm.bank_deposit_ref.trim() ? { bank_deposit_ref: eodForm.bank_deposit_ref.trim() } : {}),
                ...(eodForm.notes.trim() ? { notes: eodForm.notes.trim() } : {}),
            });
            toast.success('Store End-of-Day close completed.');
            setEodModalOpen(false);
            loadTab();
        } catch (err) {
            setEodErr(extractManagerError(err, 'Store EOD close failed.').message);
        } finally {
            setEodBusy(false);
        }
    };

    const expenseCols = [
        { key: 'expense_date', label: 'Date', render: (r) => r.expense_date || '—' },
        { key: 'category', label: 'Category', render: (r) => <strong>{r.category}</strong> },
        { key: 'payment_method', label: 'Method', render: (r) => String(r.payment_method || '').toUpperCase() },
        { key: 'description', label: 'Description', render: (r) => r.description || r.reference_number || '—' },
        { key: 'amount', label: 'Amount', align: 'right', render: (r) => <strong>{formatExactCurrency(r.amount)}</strong> },
        {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (r) => (
                <ActionButtonGroup align="end">
                    <PermissionGate permission="store_expenses:update">
                        <ActionButton
                            intent="edit"
                            iconOnly
                            tooltip="Edit Expense"
                            onClick={() => openExpenseModal(r)}
                            icon={<BsPencilFill size={12} />}
                        />
                    </PermissionGate>
                    <PermissionGate permission="store_expenses:delete">
                        <ActionButton
                            intent="delete"
                            iconOnly
                            tooltip="Delete Expense"
                            onClick={() => handleDeleteExpense(r.id)}
                            icon={<BsTrashFill size={12} />}
                        />
                    </PermissionGate>
                </ActionButtonGroup>
            ),
        },
    ];

    const eodCols = [
        { key: 'business_date', label: 'Business Date', render: (r) => <strong>{r.business_date}</strong> },
        { key: 'closed_shifts_count', label: 'Closed Shifts', align: 'right' },
        { key: 'total_sales', label: 'Total Sales', align: 'right', render: (r) => formatExactCurrency(r.total_sales) },
        { key: 'expected_cash', label: 'Expected Cash', align: 'right', render: (r) => formatExactCurrency(r.expected_cash) },
        { key: 'counted_cash', label: 'Counted Cash', align: 'right', render: (r) => formatExactCurrency(r.counted_cash) },
        {
            key: 'cash_variance',
            label: 'Variance',
            align: 'right',
            render: (r) => (
                <strong style={{ color: Number(r.cash_variance || 0) === 0 ? '#047857' : '#dc2626' }}>
                    {formatExactCurrency(r.cash_variance)}
                </strong>
            ),
        },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsCashStack />}
                title="Expenses, Targets & EOD"
                subtitle="Branch operating expenses, sales targets, leaderboard, and daily EOD financial close"
                actions={
                    <>
                        <PermissionGate permission="store_expenses:create">
                            <Button variant="primary" onClick={() => openExpenseModal()} icon={<BsPlus size={16} />}>
                                Record Expense
                            </Button>
                        </PermissionGate>
                        <PermissionGate anyOf={['store_targets:create', 'stores:create']}>
                            <Button variant="secondary" onClick={() => setTargetModalOpen(true)} icon={<BsBullseye size={13} />}>
                                New Target
                            </Button>
                        </PermissionGate>
                        <Button variant="subtle-success" onClick={() => setEodModalOpen(true)} icon={<BsCalendarCheck size={13} />}>
                            Store EOD Close
                        </Button>
                    </>
                }
            />

            <TabGroup
                activeTab={activeTab}
                onChange={setActiveTab}
                tabs={visibleFinanceTabs}
            />

            {activeTab === 'expenses' && (
                <>
                    {expenseSummary && (
                        <KpiGrid columns={4}>
                            <KpiCard variant="cost" icon={<BsCashStack />} title="TOTAL EXPENSES" value={formatExactCurrency(expenseSummary.total_expenses ?? 0)} />
                            <KpiCard variant="warning" icon={<BsCashStack />} title="CASH PAYOUTS" value={formatExactCurrency(expenseSummary.cash_expenses ?? 0)} />
                            <KpiCard variant="info" icon={<BsCashStack />} title="DIGITAL / BANK" value={formatExactCurrency(expenseSummary.digital_expenses ?? 0)} />
                            <KpiCard variant="indigo" icon={<BsCalendarCheck />} title="ENTRIES COUNT" value={expenseSummary.total_count ?? expenses.length} />
                        </KpiGrid>
                    )}
                    <ManagerDataTable columns={expenseCols} rows={expenses} loading={loading} error={error} onRetry={loadTab} total={expenses.length} emptyText="No store expenses recorded yet." />
                </>
            )}

            {activeTab === 'targets' && (
                <div className="mgr-two-col">
                    <SectionCard title="Branch Targets">
                        {targets.length === 0 ? (
                            <div style={{ color: '#64748b', fontSize: 13 }}>No active targets found for this branch.</div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                {targets.map((t) => {
                                    const pct = Math.min(100, Math.max(0, Number(t.achievement_percentage ?? t.progress_percentage ?? 0)));
                                    return (
                                        <div key={t.id} style={{ padding: 12, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700, marginBottom: 6 }}>
                                                <span>{t.target_type} ({t.period})</span>
                                                <span>{formatExactCurrency(t.achieved_value ?? 0)} / {formatExactCurrency(t.target_value)}</span>
                                            </div>
                                            <div style={{ height: 8, borderRadius: 999, background: '#e2e8f0', overflow: 'hidden' }}>
                                                <div style={{ width: `${pct}%`, height: '100%', background: pct >= 100 ? '#059669' : '#6366f1' }} />
                                            </div>
                                            <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 4 }}>{pct.toFixed(1)}% achieved · {t.start_date} to {t.end_date}</div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </SectionCard>

                    <SectionCard title="Store Leaderboard" icon={<BsTrophy size={16} color="#f59e0b" />}>
                        {leaderboard.length === 0 ? (
                            <div style={{ color: '#64748b', fontSize: 13 }}>No leaderboard rankings returned.</div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {leaderboard.map((row, idx) => (
                                    <div key={row.store_id || idx} style={{ padding: '9px 12px', borderRadius: 9, background: Number(row.store_id) === Number(storeId) ? '#eef2ff' : '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                                        <strong>{idx + 1}. {row.store_name || 'Branch'}</strong>
                                        <span style={{ fontWeight: 700, color: '#4f46e5' }}>{Number(row.achievement_percentage ?? 0).toFixed(1)}%</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </SectionCard>
                </div>
            )}

            {activeTab === 'eod' && (
                <ManagerDataTable columns={eodCols} rows={eodReports} loading={loading} error={error} onRetry={loadTab} total={eodReports.length} emptyText="No End-of-Day reports filed yet." />
            )}

            {/* Expense Modal */}
            <Modal
                open={expModalOpen}
                onClose={() => !expBusy && setExpModalOpen(false)}
                title={editingExpense ? 'Edit Expense' : 'Record Store Expense'}
                size="md"
                disableBackdropClose={expBusy}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setExpModalOpen(false)} disabled={expBusy}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-expense-form" variant="primary" loading={expBusy}>
                            {expBusy ? 'Saving…' : 'Save Expense'}
                        </Button>
                    </>
                }
            >
                <form id="mgr-expense-form" onSubmit={handleSaveExpense} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <FormField label="Category" required>
                        <SelectInput value={expForm.category} onChange={(e) => setExpForm((p) => ({ ...p, category: e.target.value }))}>
                            {STORE_EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                        </SelectInput>
                    </FormField>
                    <FormField label="Payment Method" required>
                        <SelectInput value={expForm.payment_method} onChange={(e) => setExpForm((p) => ({ ...p, payment_method: e.target.value }))}>
                            {STORE_EXPENSE_PAYMENT_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                        </SelectInput>
                    </FormField>
                    <FormField label="Amount (₹)" required error={expFieldErrors.amount}>
                        <TextInput type="number" step="0.01" min="0.01" required value={expForm.amount} onChange={(e) => setExpForm((p) => ({ ...p, amount: e.target.value }))} placeholder="Amount (₹) *" />
                    </FormField>
                    <FormField label="Expense Date" required>
                        <DateInput required value={expForm.expense_date} onChange={(e) => setExpForm((p) => ({ ...p, expense_date: e.target.value }))} />
                    </FormField>
                    <FormField label="Description">
                        <TextInput type="text" value={expForm.description} onChange={(e) => setExpForm((p) => ({ ...p, description: e.target.value }))} placeholder="Description" />
                    </FormField>
                    <FormField label="Voucher / Reference #">
                        <TextInput type="text" value={expForm.reference_number} onChange={(e) => setExpForm((p) => ({ ...p, reference_number: e.target.value }))} placeholder="Voucher / Reference #" />
                    </FormField>
                    <InlineAlert variant="error" message={expErr} />
                </form>
            </Modal>

            {/* Create Target Modal */}
            <Modal
                open={targetModalOpen}
                onClose={() => !targetBusy && setTargetModalOpen(false)}
                title="Create Branch Target"
                size="sm"
                disableBackdropClose={targetBusy}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setTargetModalOpen(false)} disabled={targetBusy}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-target-form" variant="primary" loading={targetBusy}>
                            {targetBusy ? 'Saving…' : 'Create Target'}
                        </Button>
                    </>
                }
            >
                <form id="mgr-target-form" onSubmit={handleCreateTarget} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <FormField label="Target Type" required>
                        <TextInput type="text" required value={targetForm.target_type} onChange={(e) => setTargetForm((p) => ({ ...p, target_type: e.target.value }))} placeholder="e.g. Sales Target" />
                    </FormField>
                    <FormField label="Target Value (₹)" required>
                        <TextInput type="number" min="1" required value={targetForm.target_value} onChange={(e) => setTargetForm((p) => ({ ...p, target_value: e.target.value }))} placeholder="Target Value (₹) *" />
                    </FormField>
                    <FormField label="Period" required>
                        <SelectInput value={targetForm.period} onChange={(e) => setTargetForm((p) => ({ ...p, period: e.target.value }))}>
                            <option value="daily">Daily</option>
                            <option value="weekly">Weekly</option>
                            <option value="monthly">Monthly</option>
                        </SelectInput>
                    </FormField>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <FormField label="Start Date" required>
                            <DateInput required value={targetForm.start_date} onChange={(e) => setTargetForm((p) => ({ ...p, start_date: e.target.value }))} />
                        </FormField>
                        <FormField label="End Date" required>
                            <DateInput required value={targetForm.end_date} onChange={(e) => setTargetForm((p) => ({ ...p, end_date: e.target.value }))} />
                        </FormField>
                    </div>
                    <InlineAlert variant="error" message={targetErr} />
                </form>
            </Modal>

            {/* EOD Close Modal */}
            <Modal
                open={eodModalOpen}
                onClose={() => !eodBusy && setEodModalOpen(false)}
                title="Store End-of-Day Financial Close"
                size="md"
                disableBackdropClose={eodBusy}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setEodModalOpen(false)} disabled={eodBusy}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-eod-form" variant="success" loading={eodBusy}>
                            {eodBusy ? 'Closing EOD…' : 'Complete EOD Close'}
                        </Button>
                    </>
                }
            >
                <form id="mgr-eod-form" onSubmit={handlePerformEod} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <FormField label="Business Date" required>
                        <DateInput required value={eodForm.business_date} onChange={(e) => setEodForm((p) => ({ ...p, business_date: e.target.value }))} />
                    </FormField>
                    <FormField label="Total Counted Cash (₹)">
                        <TextInput type="number" step="0.01" min="0" value={eodForm.counted_cash} onChange={(e) => setEodForm((p) => ({ ...p, counted_cash: e.target.value }))} placeholder="Total Counted Cash (₹)" />
                    </FormField>
                    <FormField label="Safe / Bank Deposit Amount (₹)">
                        <TextInput type="number" step="0.01" min="0" value={eodForm.safe_deposit_amount} onChange={(e) => setEodForm((p) => ({ ...p, safe_deposit_amount: e.target.value }))} placeholder="Safe / Bank Deposit Amount (₹)" />
                    </FormField>
                    <FormField label="Bank Deposit Ref / Slip #">
                        <TextInput type="text" value={eodForm.bank_deposit_ref} onChange={(e) => setEodForm((p) => ({ ...p, bank_deposit_ref: e.target.value }))} placeholder="Bank Deposit Ref / Slip #" />
                    </FormField>
                    <FormField label="Notes">
                        <TextareaInput rows={2} value={eodForm.notes} onChange={(e) => setEodForm((p) => ({ ...p, notes: e.target.value }))} placeholder="EOD reconciliation notes…" />
                    </FormField>
                    <InlineAlert variant="error" message={eodErr} />
                </form>
            </Modal>
        </PageContainer>
    );
};

export default ManagerFinancePage;
