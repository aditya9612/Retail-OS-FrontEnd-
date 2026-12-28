import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { BsArrowRepeat, BsFileEarmarkPdf, BsPlus } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { createCreditNote, getCreditNotes } from '../../../services/creditNoteService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import {
    Button,
    FormField,
    InlineAlert,
    Modal,
    PageContainer,
    PageHeader,
    StatusBadge,
    TextareaInput,
    TextInput,
} from '../../../components/ui';

const ManagerCreditNotesPage = () => {
    const { storeId } = useAuth();

    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [cnOpen, setCnOpen] = useState(false);
    const [cnInvoiceId, setCnInvoiceId] = useState('');
    const [cnAmount, setCnAmount] = useState('');
    const [cnReason, setCnReason] = useState('');
    const [cnBusy, setCnBusy] = useState(false);
    const [cnErr, setCnErr] = useState('');

    const loadCreditNotes = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const res = await getCreditNotes({ store_id: storeId, page, page_size: pageSize });
            const norm = normalizeListResponse(res, pageSize);
            setRows(norm.items);
            setTotal(norm.total);
            setTotalPages(norm.totalPages);
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load branch credit notes.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, page, pageSize]);

    useEffect(() => {
        loadCreditNotes();
    }, [loadCreditNotes]);

    const handleCreateCreditNote = async (e) => {
        e.preventDefault();
        if (cnBusy) return;
        if (!cnInvoiceId || Number(cnAmount) <= 0 || cnReason.trim().length < 3) {
            setCnErr('Invoice ID, positive refund amount, and reason (min 3 chars) are required.');
            return;
        }
        setCnBusy(true);
        setCnErr('');
        try {
            await createCreditNote({
                invoice_id: Number(cnInvoiceId),
                refund_amount: Number(cnAmount),
                reason: cnReason.trim(),
            });
            toast.success('Credit note issued.');
            setCnOpen(false);
            setCnInvoiceId('');
            setCnAmount('');
            setCnReason('');
            loadCreditNotes();
        } catch (err) {
            setCnErr(extractManagerError(err, 'Failed to issue credit note.').message);
        } finally {
            setCnBusy(false);
        }
    };

    const columns = [
        { key: 'credit_note_number', label: 'Credit Note', render: (r) => <strong>{r.credit_note_number || r.id}</strong> },
        { key: 'invoice_number', label: 'Ref Invoice', render: (r) => r.invoice_number || '—' },
        { key: 'refund_amount', label: 'Amount', align: 'right', render: (r) => <strong>{formatExactCurrency(r.refund_amount ?? 0)}</strong> },
        { key: 'status', label: 'Status', render: (r) => <StatusBadge variant={String(r.status).toLowerCase() === 'redeemed' ? 'info' : 'success'} label={String(r.status || 'issued').toUpperCase()} /> },
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsFileEarmarkPdf />}
                title="Credit Notes"
                subtitle="View and issue branch store credit vouchers against settled invoices"
                actions={
                    <>
                        <Button variant="secondary" onClick={loadCreditNotes} loading={loading} icon={<BsArrowRepeat size={14} />}>
                            Refresh
                        </Button>
                        <PermissionGate permission="billing:refund">
                            <Button variant="primary" onClick={() => setCnOpen(true)} icon={<BsPlus size={16} />}>
                                Issue Credit Note
                            </Button>
                        </PermissionGate>
                    </>
                }
            />

            <ManagerDataTable
                columns={columns}
                rows={rows}
                loading={loading}
                error={error}
                onRetry={loadCreditNotes}
                page={page}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
                onPageChange={setPage}
                onPageSizeChange={(s) => {
                    setPageSize(s);
                    setPage(1);
                }}
                emptyText="No credit notes found for this branch."
            />

            <Modal
                open={cnOpen}
                onClose={() => !cnBusy && setCnOpen(false)}
                title="Issue Credit Note"
                size="sm"
                disableBackdropClose={cnBusy}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setCnOpen(false)} disabled={cnBusy}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-cn-form" variant="primary" loading={cnBusy}>
                            {cnBusy ? 'Issuing…' : 'Create Credit Note'}
                        </Button>
                    </>
                }
            >
                <form id="mgr-cn-form" onSubmit={handleCreateCreditNote} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                    <FormField label="Invoice ID" required>
                        <TextInput type="number" min="1" value={cnInvoiceId} onChange={(e) => setCnInvoiceId(e.target.value)} placeholder="Invoice ID *" />
                    </FormField>
                    <FormField label="Credit / Refund Amount (₹)" required>
                        <TextInput type="number" min="1" step="0.01" value={cnAmount} onChange={(e) => setCnAmount(e.target.value)} placeholder="Amount (₹) *" />
                    </FormField>
                    <FormField label="Credit Reason (min 3 chars)" required>
                        <TextareaInput rows={2} value={cnReason} onChange={(e) => setCnReason(e.target.value)} placeholder="Credit reason (min 3 chars) *" />
                    </FormField>
                    <InlineAlert variant="error" message={cnErr} />
                </form>
            </Modal>
        </PageContainer>
    );
};

export default ManagerCreditNotesPage;
