import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import {
    BsCalendarCheck,
    BsCashCoin,
    BsCashStack,
    BsCheckCircleFill,
    BsCreditCard2Front,
    BsExclamationTriangleFill,
    BsEyeFill,
    BsPencilFill,
    BsPlus,
    BsSearch,
    BsTrashFill,
    BsWallet2,
    BsX,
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
import { formatCompactCurrency, formatExactCurrency } from '../../../utils/currencyFormat';
import PermissionGate from '../../../components/manager/PermissionGate';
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
    ConfirmDialog,
    DateInput,
    FormField,
    FormGrid,
    InlineAlert,
    Modal,
    SectionCard,
    SelectInput,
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

    const [searchQuery, setSearchQuery] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('');
    const [paymentFilter, setPaymentFilter] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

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

    const filteredExpenses = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return expenses;
        return expenses.filter((r) =>
            [r.category, r.payment_method, r.description, r.reference_number, r.created_by_name]
                .filter(Boolean)
                .join(' ')
                .toLowerCase()
                .includes(q)
        );
    }, [expenses, searchQuery]);

    const totalPages = Math.max(1, Math.ceil(filteredExpenses.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const pagedExpenses = useMemo(() => {
        const start = (safePage - 1) * pageSize;
        return filteredExpenses.slice(start, start + pageSize);
    }, [filteredExpenses, safePage, pageSize]);

    const hasActiveFilters = Boolean(searchQuery.trim() || categoryFilter || paymentFilter || startDate || endDate);

    const handleResetFilters = () => {
        setSearchQuery('');
        setCategoryFilter('');
        setPaymentFilter('');
        setStartDate('');
        setEndDate('');
        setPage(1);
    };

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

    return (
        <BillingPageShell>
            <BillingPageHeader
                icon={<BsCashStack />}
                title="Store Expenses"
                subtitle="Record and audit branch operating expenses across cash and digital payout modes"
                actions={
                    <PermissionGate permission="store_expenses:create">
                        <button
                            type="button"
                            className="bgst-btn-primary"
                            onClick={() => openExpenseModal()}
                            disabled={!storeId}
                        >
                            <BsPlus size={18} />
                            <span>Record Expense</span>
                        </button>
                    </PermissionGate>
                }
            />

            {!storeId && (
                <InlineAlert
                    variant="warning"
                    message="No assigned store found for your account. Store Expenses require an active store assignment."
                    style={{ marginBottom: 16 }}
                />
            )}

            <BillingKpiGrid columns={4}>
                <BillingKpiCard
                    title="TOTAL EXPENSES"
                    value={loading ? '—' : formatCompactCurrency(expenseSummary?.total_expenses ?? 0)}
                    tooltip={formatExactCurrency(expenseSummary?.total_expenses ?? 0)}
                    icon={<BsCashStack />}
                    iconBg="#fef2f2"
                    iconColor="#dc2626"
                />
                <BillingKpiCard
                    title="CASH PAYOUTS"
                    value={loading ? '—' : formatCompactCurrency(expenseSummary?.cash_expenses ?? 0)}
                    tooltip={formatExactCurrency(expenseSummary?.cash_expenses ?? 0)}
                    icon={<BsCashCoin />}
                    iconBg="#fffbeb"
                    iconColor="#d97706"
                />
                <BillingKpiCard
                    title="DIGITAL / BANK"
                    value={loading ? '—' : formatCompactCurrency(expenseSummary?.digital_expenses ?? 0)}
                    tooltip={formatExactCurrency(expenseSummary?.digital_expenses ?? 0)}
                    icon={<BsCreditCard2Front />}
                    iconBg="#f0f9ff"
                    iconColor="#0284c7"
                />
                <BillingKpiCard
                    title="ENTRIES COUNT"
                    value={loading ? '—' : (expenseSummary?.total_count ?? expenses.length)}
                    icon={<BsCalendarCheck />}
                    iconBg="#eef2ff"
                    iconColor="#4f46e5"
                />
            </BillingKpiGrid>

            {dailyReport && (
                <div
                    style={{
                        marginBottom: 18,
                        padding: '10px 16px',
                        borderRadius: 12,
                        background: '#ffffff',
                        border: '1px solid #e5e7eb',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 10,
                        fontSize: 12.5,
                        color: '#334155',
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <BsWallet2 color="#4f46e5" />
                        <span>
                            Daily Drawer Expense Reconciliation ({dailyReport.report_date}):{' '}
                            <strong>{formatExactCurrency(dailyReport.cash_expense_total ?? 0)}</strong> cash across{' '}
                            <strong>{dailyReport.cash_drawer_payout_count ?? 0}</strong> drawer payout(s)
                        </span>
                    </div>
                    <span>
                        Non-cash: <strong>{formatExactCurrency(dailyReport.non_cash_expense_total ?? 0)}</strong>
                    </span>
                </div>
            )}

            {categoryBreakdown.length > 0 && (
                <SectionCard title="Category Breakdown" style={{ marginBottom: 18 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))', gap: 10 }}>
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

            {/* Invoice-Style Search, Filters & Table */}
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
                                    placeholder="Search category, description, voucher #, or staff…"
                                    value={searchQuery}
                                    onChange={(e) => {
                                        setSearchQuery(e.target.value);
                                        setPage(1);
                                    }}
                                    style={{
                                        width: '100%',
                                        height: 40,
                                        padding: searchQuery ? '0 36px 0 38px' : '0 14px 0 38px',
                                        borderRadius: 10,
                                        border: '1px solid #cbd5e1',
                                        fontSize: 13.5,
                                        outline: 'none',
                                        background: '#ffffff',
                                        color: '#0f172a',
                                        boxSizing: 'border-box',
                                    }}
                                />
                                {Boolean(searchQuery) && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSearchQuery('');
                                            setPage(1);
                                        }}
                                        style={{
                                            position: 'absolute',
                                            right: 10,
                                            background: 'none',
                                            border: 'none',
                                            color: '#94a3b8',
                                            cursor: 'pointer',
                                            padding: 2,
                                            display: 'flex',
                                            alignItems: 'center',
                                        }}
                                    >
                                        <BsX size={16} />
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="bgst-filter-group">
                            <select
                                aria-label="Filter by category"
                                className="bgst-filter-select"
                                value={categoryFilter}
                                onChange={(e) => {
                                    setCategoryFilter(e.target.value);
                                    setPage(1);
                                }}
                                style={{ minWidth: 150 }}
                            >
                                <option value="">All Categories</option>
                                {STORE_EXPENSE_CATEGORIES.map((c) => (
                                    <option key={c} value={c}>
                                        {c}
                                    </option>
                                ))}
                            </select>

                            <select
                                aria-label="Filter by payment method"
                                className="bgst-filter-select"
                                value={paymentFilter}
                                onChange={(e) => {
                                    setPaymentFilter(e.target.value);
                                    setPage(1);
                                }}
                                style={{ minWidth: 145 }}
                            >
                                <option value="">All Methods</option>
                                {STORE_EXPENSE_PAYMENT_METHODS.map((m) => (
                                    <option key={m.value} value={m.value}>
                                        {m.label}
                                    </option>
                                ))}
                            </select>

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
                        <button type="button" onClick={loadExpenses} className="bgst-btn-secondary" style={{ height: 30, padding: '0 10px', fontSize: 11.5 }}>
                            Retry
                        </button>
                    </div>
                )}

                <div style={{ overflowX: 'auto', width: '100%' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                        <thead>
                            <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                <th style={{ padding: '11px 8px', width: 55, textAlign: 'center', whiteSpace: 'nowrap' }}>Sr. No.</th>
                                <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Expense Date</th>
                                <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Category</th>
                                <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Method</th>
                                <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Voucher / Ref</th>
                                <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Description</th>
                                <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Logged By</th>
                                <th style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Amount</th>
                                <th style={{ padding: '11px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr>
                                    <td colSpan={9} style={{ textAlign: 'center', padding: '44px 0', color: '#64748b', fontWeight: 600 }}>
                                        Loading branch expenses…
                                    </td>
                                </tr>
                            ) : pagedExpenses.length === 0 ? (
                                <tr>
                                    <td colSpan={9} style={{ textAlign: 'center', padding: '44px 16px', color: '#94a3b8' }}>
                                        No store expenses recorded for the selected filters.
                                    </td>
                                </tr>
                            ) : (
                                pagedExpenses.map((r, idx) => {
                                    const srNo = (safePage - 1) * pageSize + idx + 1;
                                    const isCash = String(r.payment_method || '').toLowerCase() === 'cash';
                                    return (
                                        <tr
                                            key={r.id || idx}
                                            style={{ borderBottom: '1px solid #f3f4f6', transition: 'background-color 0.15s ease' }}
                                            onMouseEnter={(e) => { e.currentTarget.style.background = '#f9fafb'; }}
                                            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                                        >
                                            <td style={{ padding: '11px 8px', textAlign: 'center', color: '#6b7280', fontWeight: 600, fontSize: 12 }}>
                                                {srNo}
                                            </td>
                                            <td style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>
                                                {r.expense_date || '—'}
                                            </td>
                                            <td style={{ padding: '11px 14px', fontWeight: 700, color: '#0f172a' }}>
                                                {r.category}
                                            </td>
                                            <td style={{ padding: '11px 14px' }}>
                                                <span
                                                    className="dash-badge"
                                                    style={{
                                                        background: isCash ? '#fffbeb' : '#eef2ff',
                                                        color: isCash ? '#d97706' : '#4f46e5',
                                                        fontWeight: 600,
                                                        fontSize: 11,
                                                        padding: '3px 8px',
                                                        borderRadius: 6,
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 4,
                                                    }}
                                                >
                                                    <BsCheckCircleFill size={10} />
                                                    {String(r.payment_method || '').replace(/_/g, ' ').toUpperCase() || '—'}
                                                </span>
                                            </td>
                                            <td style={{ padding: '11px 14px', color: '#475569' }}>
                                                {r.reference_number || '—'}
                                            </td>
                                            <td style={{ padding: '11px 14px', color: '#334155', maxWidth: 240 }}>
                                                {r.description || '—'}
                                            </td>
                                            <td style={{ padding: '11px 14px', color: '#475569' }}>
                                                {r.created_by_name || '—'}
                                            </td>
                                            <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                                                {formatExactCurrency(r.amount)}
                                            </td>
                                            <td style={{ padding: '11px 14px', textAlign: 'center' }}>
                                                <ActionButtonGroup align="center">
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
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                <BillingPagination
                    page={safePage}
                    pageSize={pageSize}
                    totalCount={filteredExpenses.length}
                    onPageChange={setPage}
                    onPageSizeChange={(sz) => {
                        setPageSize(sz);
                        setPage(1);
                    }}
                    pageSizeOptions={[10, 20, 50, 100]}
                    recordLabel="expenses"
                />
            </div>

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
                    <FormField label="Voucher / Reference" error={expFieldErrors.reference_number}>
                        <TextInput type="text" value={expForm.reference_number} onChange={(e) => setExpForm((p) => ({ ...p, reference_number: e.target.value }))} placeholder="Voucher / Reference" />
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
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 13 }}>
                        {[
                            ['Store', viewingExpense.store_name || 'Assigned Branch'],
                            ['Date', viewingExpense.expense_date || '—'],
                            ['Category', viewingExpense.category],
                            ['Method', String(viewingExpense.payment_method || '').replace(/_/g, ' ').toUpperCase()],
                            ['Amount', formatExactCurrency(viewingExpense.amount)],
                            ['Voucher / Ref', viewingExpense.reference_number || '—'],
                            ['Status', viewingExpense.status || 'active'],
                            ['Logged By', viewingExpense.created_by_name || '—'],
                        ].map(([k, v]) => (
                            <div key={k} style={{ padding: '8px 10px', borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b' }}>{k}</div>
                                <div style={{ fontWeight: 700, color: '#0f172a', marginTop: 2 }}>{v}</div>
                            </div>
                        ))}
                        <div style={{ gridColumn: '1 / -1', padding: '8px 10px', borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                            <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b' }}>Description</div>
                            <div style={{ color: '#0f172a', marginTop: 2 }}>{viewingExpense.description || '—'}</div>
                        </div>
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
        </BillingPageShell>
    );
};

export default ManagerStoreExpensesPage;
