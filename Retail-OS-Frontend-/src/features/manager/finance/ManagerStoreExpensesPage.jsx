import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import {
    BsArrowRepeat,
    BsCalendarCheck,
    BsCashStack,
    BsEyeFill,
    BsPencilFill,
    BsPlus,
    BsTrashFill,
} from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import {
    createStoreExpense,
    deleteStoreExpense,
    getStoreExpenseDailyReport,
    getStoreExpenses,
    getStoreExpenseSummary,
    STORE_EXPENSE_CATEGORIES,
    STORE_EXPENSE_PAYMENT_METHODS,
    updateStoreExpense,
} from '../../../services/storeExpenseService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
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

const ManagerStoreExpensesPage = () => {
    const { storeId } = useAuth();
    const todayIso = new Date().toISOString().slice(0, 10);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [expenses, setExpenses] = useState([]);
    const [expenseSummary, setExpenseSummary] = useState(null);
    const [dailyReport, setDailyReport] = useState(null);

    const [categoryFilter, setCategoryFilter] = useState('');
    const [paymentFilter, setPaymentFilter] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);

    const [expModalOpen, setExpModalOpen] = useState(false);
    const [editingExpense, setEditingExpense] = useState(null);
    const [expForm, setExpForm] = useState({
        amount: '',
        category: STORE_EXPENSE_CATEGORIES[0],
        payment_method: 'cash',
        expense_date: todayIso,
        description: '',
        reference_number: '',
    });
    const [expBusy, setExpBusy] = useState(false);
    const [expErr, setExpErr] = useState('');
    const [expFieldErrors, setExpFieldErrors] = useState({});

    const [viewingExpense, setViewingExpense] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleteBusy, setDeleteBusy] = useState(false);

    const loadExpenses = useCallback(async () => {
        if (!storeId) {
            setExpenses([]);
            setExpenseSummary(null);
            setDailyReport(null);
            setLoading(false);
            return;
        }
        setLoading(true);
        setError('');
        try {
            const [listRes, sumRes, dailyRes] = await Promise.all([
                getStoreExpenses({
                    store_id: storeId,
                    category: categoryFilter || undefined,
                    payment_method: paymentFilter || undefined,
                    start_date: startDate || undefined,
                    end_date: endDate || undefined,
                    skip: 0,
                    limit: 500,
                }),
                getStoreExpenseSummary({
                    store_id: storeId,
                    category: categoryFilter || undefined,
                    start_date: startDate || undefined,
                    end_date: endDate || undefined,
                }).catch(() => null),
                getStoreExpenseDailyReport({
                    store_id: storeId,
                    report_date: endDate || todayIso,
                }).catch(() => null),
            ]);
            setExpenses(normalizeListResponse(listRes, 500).items);
            setExpenseSummary(sumRes);
            setDailyReport(dailyRes);
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load branch store expenses.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, categoryFilter, paymentFilter, startDate, endDate, todayIso]);

    useEffect(() => {
        loadExpenses();
    }, [loadExpenses]);

    const hasActiveFilters = Boolean(categoryFilter || paymentFilter || startDate || endDate);

    const handleResetFilters = () => {
        setCategoryFilter('');
        setPaymentFilter('');
        setStartDate('');
        setEndDate('');
        setPage(1);
    };

    const pagedExpenses = useMemo(() => {
        const start = (page - 1) * pageSize;
        return expenses.slice(start, start + pageSize);
    }, [expenses, page, pageSize]);

    const totalPages = Math.max(1, Math.ceil(expenses.length / pageSize));

    const openExpenseModal = (exp = null) => {
        setEditingExpense(exp);
        setExpForm({
            amount: exp ? String(exp.amount ?? '') : '',
            category: exp?.category || STORE_EXPENSE_CATEGORIES[0],
            payment_method: exp?.payment_method || 'cash',
            expense_date: exp?.expense_date ? String(exp.expense_date).slice(0, 10) : todayIso,
            description: exp?.description || '',
            reference_number: exp?.reference_number || '',
        });
        setExpErr('');
        setExpFieldErrors({});
        setExpModalOpen(true);
    };

    const handleSaveExpense = async (e) => {
        e.preventDefault();
        if (expBusy || !storeId) return;
        const amt = Number(expForm.amount);
        if (!Number.isFinite(amt) || amt <= 0) {
            setExpFieldErrors({ amount: 'Amount must be greater than 0.' });
            return;
        }
        const trimmedDesc = expForm.description.trim();
        if (trimmedDesc && trimmedDesc.length < 3) {
            setExpFieldErrors({ description: 'Description must be at least 3 characters if entered.' });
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
                ...(trimmedDesc ? { description: trimmedDesc } : {}),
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
            loadExpenses();
        } catch (err) {
            const parsed = extractManagerError(err, 'Failed to save store expense.');
            setExpErr(parsed.message);
            setExpFieldErrors(parsed.fieldErrors);
        } finally {
            setExpBusy(false);
        }
    };

    const handleConfirmDelete = async () => {
        if (!deleteTarget || deleteBusy) return;
        setDeleteBusy(true);
        try {
            await deleteStoreExpense(deleteTarget.id);
            toast.success('Expense removed.');
            setDeleteTarget(null);
            loadExpenses();
        } catch (err) {
            toast.error(extractManagerError(err, 'Could not delete expense.').message);
        } finally {
            setDeleteBusy(false);
        }
    };

    const categoryBreakdown = Array.isArray(expenseSummary?.categories_breakdown)
        ? expenseSummary.categories_breakdown
        : [];

    const expenseCols = [
        { key: 'expense_date', label: 'Date', render: (r) => r.expense_date || '—' },
        { key: 'category', label: 'Category', render: (r) => <strong>{r.category}</strong> },
        {
            key: 'payment_method',
            label: 'Method',
            render: (r) => (
                <StatusBadge
                    variant={r.payment_method === 'cash' ? 'warning' : 'indigo'}
                    label={String(r.payment_method || '').replace(/_/g, ' ').toUpperCase() || '—'}
                />
            ),
        },
        { key: 'reference_number', label: 'Ref #', render: (r) => r.reference_number || '—' },
        { key: 'description', label: 'Description', render: (r) => r.description || '—' },
        { key: 'created_by_name', label: 'Logged By', render: (r) => r.created_by_name || '—' },
        { key: 'amount', label: 'Amount', align: 'right', render: (r) => <strong>{formatExactCurrency(r.amount)}</strong> },
        {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (r) => (
                <ActionButtonGroup align="end">
                    <ActionButton
                        intent="view"
                        iconOnly
                        tooltip="View Expense Details"
                        onClick={() => setViewingExpense(r)}
                        icon={<BsEyeFill size={12} />}
                    />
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
                            onClick={() => setDeleteTarget(r)}
                            icon={<BsTrashFill size={12} />}
                        />
                    </PermissionGate>
                </ActionButtonGroup>
            ),
        },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsCashStack />}
                title="Store Expenses"
                subtitle="Record and audit branch operating expenses across cash and digital payout modes"
                actions={
                    <>
                        <Button variant="secondary" onClick={loadExpenses} loading={loading} icon={<BsArrowRepeat size={14} />}>
                            Refresh
                        </Button>
                        <PermissionGate permission="store_expenses:create">
                            <Button variant="primary" onClick={() => openExpenseModal()} disabled={!storeId} icon={<BsPlus size={16} />}>
                                Record Expense
                            </Button>
                        </PermissionGate>
                    </>
                }
            />

            {!storeId && (
                <InlineAlert
                    variant="warning"
                    message="No assigned store found for your account. Store Expenses require an active store assignment."
                    style={{ marginBottom: 16 }}
                />
            )}

            {expenseSummary && (
                <KpiGrid columns={4}>
                    <KpiCard variant="cost" icon={<BsCashStack />} title="TOTAL EXPENSES" value={formatExactCurrency(expenseSummary.total_expenses ?? 0)} />
                    <KpiCard variant="warning" icon={<BsCashStack />} title="CASH PAYOUTS" value={formatExactCurrency(expenseSummary.cash_expenses ?? 0)} />
                    <KpiCard variant="info" icon={<BsCashStack />} title="DIGITAL / BANK" value={formatExactCurrency(expenseSummary.digital_expenses ?? 0)} />
                    <KpiCard
                        variant="indigo"
                        icon={<BsCalendarCheck />}
                        title="ENTRIES COUNT"
                        value={expenseSummary.total_count ?? expenses.length}
                        subtitle={
                            dailyReport
                                ? `On ${dailyReport.report_date}: ${formatExactCurrency(dailyReport.cash_expense_total ?? 0)} drawer cash (${dailyReport.cash_drawer_payout_count ?? 0} payouts)`
                                : undefined
                        }
                    />
                </KpiGrid>
            )}

            {categoryBreakdown.length > 0 && (
                <SectionCard title="Category Breakdown" style={{ marginBottom: 18 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 10 }}>
                        {categoryBreakdown.map((cat) => (
                            <div
                                key={cat.category}
                                style={{
                                    padding: '10px 12px',
                                    borderRadius: 10,
                                    background: '#f8fafc',
                                    border: '1px solid #e2e8f0',
                                }}
                            >
                                <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>
                                    {cat.category}
                                </div>
                                <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>
                                    {formatExactCurrency(cat.total_amount ?? 0)}
                                </div>
                                <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                                    {Number(cat.percentage ?? 0).toFixed(1)}% · {cat.count ?? 0} entries
                                </div>
                            </div>
                        ))}
                    </div>
                </SectionCard>
            )}

            <ManagerDataTable
                columns={expenseCols}
                rows={pagedExpenses}
                loading={loading}
                error={error}
                onRetry={loadExpenses}
                page={page}
                pageSize={pageSize}
                total={expenses.length}
                totalPages={totalPages}
                onPageChange={setPage}
                onPageSizeChange={(s) => { setPageSize(s); setPage(1); }}
                emptyText="No store expenses recorded for the selected filters."
                toolbar={
                    <FilterBar hasActiveFilters={hasActiveFilters} onReset={handleResetFilters}>
                        <FilterSelect
                            label="Category"
                            value={categoryFilter}
                            allLabel="All Categories"
                            options={STORE_EXPENSE_CATEGORIES}
                            onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
                        />
                        <FilterSelect
                            label="Method"
                            value={paymentFilter}
                            allLabel="All Methods"
                            options={STORE_EXPENSE_PAYMENT_METHODS}
                            onChange={(e) => { setPaymentFilter(e.target.value); setPage(1); }}
                        />
                        <div className="ros-filter-select-wrap ros-filter-select-wrap--inline">
                            <label className="ros-filter-select-label">From</label>
                            <DateInput
                                value={startDate}
                                onChange={(e) => { setStartDate(e.target.value); setPage(1); }}
                                style={{ width: 'auto' }}
                            />
                        </div>
                        <div className="ros-filter-select-wrap ros-filter-select-wrap--inline">
                            <label className="ros-filter-select-label">To</label>
                            <DateInput
                                value={endDate}
                                onChange={(e) => { setEndDate(e.target.value); setPage(1); }}
                                style={{ width: 'auto' }}
                            />
                        </div>
                    </FilterBar>
                }
            />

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
                    <FormGrid columns={2}>
                        <FormField label="Category" required error={expFieldErrors.category}>
                            <SelectInput value={expForm.category} onChange={(e) => setExpForm((p) => ({ ...p, category: e.target.value }))}>
                                {STORE_EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                            </SelectInput>
                        </FormField>
                        <FormField label="Payment Method" required error={expFieldErrors.payment_method}>
                            <SelectInput value={expForm.payment_method} onChange={(e) => setExpForm((p) => ({ ...p, payment_method: e.target.value }))}>
                                {STORE_EXPENSE_PAYMENT_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                            </SelectInput>
                        </FormField>
                        <FormField label="Amount (₹)" required error={expFieldErrors.amount}>
                            <TextInput type="number" step="0.01" min="0.01" required value={expForm.amount} onChange={(e) => setExpForm((p) => ({ ...p, amount: e.target.value }))} placeholder="0.00" />
                        </FormField>
                        <FormField label="Expense Date" required error={expFieldErrors.expense_date}>
                            <DateInput required value={expForm.expense_date} onChange={(e) => setExpForm((p) => ({ ...p, expense_date: e.target.value }))} />
                        </FormField>
                    </FormGrid>
                    <FormField label="Description" error={expFieldErrors.description} hint="Optional (minimum 3 characters if entered)">
                        <TextInput type="text" value={expForm.description} onChange={(e) => setExpForm((p) => ({ ...p, description: e.target.value }))} placeholder="Expense description" />
                    </FormField>
                    <FormField label="Voucher / Reference #" error={expFieldErrors.reference_number}>
                        <TextInput type="text" value={expForm.reference_number} onChange={(e) => setExpForm((p) => ({ ...p, reference_number: e.target.value }))} placeholder="Voucher / Reference #" />
                    </FormField>
                    <InlineAlert variant="error" message={expErr} />
                </form>
            </Modal>

            <Modal
                open={Boolean(viewingExpense)}
                onClose={() => setViewingExpense(null)}
                title="Expense Record Details"
                size="sm"
                footer={
                    <Button variant="secondary" onClick={() => setViewingExpense(null)}>
                        Close
                    </Button>
                }
            >
                {viewingExpense && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
                        <div><strong>Expense ID:</strong> #{viewingExpense.id}</div>
                        <div><strong>Store:</strong> {viewingExpense.store_name || `Store #${viewingExpense.store_id}`}</div>
                        <div><strong>Date:</strong> {viewingExpense.expense_date || '—'}</div>
                        <div><strong>Category:</strong> {viewingExpense.category}</div>
                        <div><strong>Payment Method:</strong> {String(viewingExpense.payment_method || '').toUpperCase()}</div>
                        <div><strong>Amount:</strong> {formatExactCurrency(viewingExpense.amount)}</div>
                        <div><strong>Reference #:</strong> {viewingExpense.reference_number || '—'}</div>
                        <div><strong>Description:</strong> {viewingExpense.description || '—'}</div>
                        <div><strong>Status:</strong> {viewingExpense.status || 'active'}</div>
                        <div><strong>Created By:</strong> {viewingExpense.created_by_name || (viewingExpense.created_by ? `User #${viewingExpense.created_by}` : '—')}</div>
                    </div>
                )}
            </Modal>

            <ConfirmDialog
                open={Boolean(deleteTarget)}
                onClose={() => !deleteBusy && setDeleteTarget(null)}
                onConfirm={handleConfirmDelete}
                title="Delete Store Expense"
                message={deleteTarget ? `Delete ${deleteTarget.category} expense of ${formatExactCurrency(deleteTarget.amount)} dated ${deleteTarget.expense_date}?` : ''}
                confirmText="Delete Expense"
                variant="danger"
                loading={deleteBusy}
            />
        </PageContainer>
    );
};

export default ManagerStoreExpensesPage;
