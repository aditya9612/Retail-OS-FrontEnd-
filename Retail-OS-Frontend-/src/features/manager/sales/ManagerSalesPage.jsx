import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import {
    BsBagCheck,
    BsCartDash,
    BsFileEarmarkPdf,
    BsPlus,
    BsPrinter,
    BsReceiptCutoff,
    BsSlashCircle,
    BsX,
} from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import {
    downloadInvoicePdf,
    getInvoices,
    getInvoiceThermal,
    previewInvoicePdf,
} from '../../../services/invoiceService';
import { getOrders } from '../../../services/orderService';
import { cancelHeldCart, getHeldCarts } from '../../../services/billingService';
import { createCreditNote, getCreditNotes } from '../../../services/creditNoteService';
import { getSales, voidSale } from '../../../services/managerService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import DocumentPreviewModal from '../../../components/manager/DocumentPreviewModal';
import SupervisorPinModal from '../../../components/manager/SupervisorPinModal';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import useManagerTabParam from '../../../components/manager/useManagerTabParam';
import {
    ActionButton,
    ActionButtonGroup,
    Button,
    FormField,
    InlineAlert,
    Modal,
    PageContainer,
    PageHeader,
    SearchInput,
    SelectInput,
    StatusBadge,
    TabGroup,
    TextareaInput,
    TextInput,
} from '../../../components/ui';

const ManagerSalesPage = () => {
    const { storeId, hasAnyPermission } = useAuth();

    const visibleSalesTabs = useMemo(() => {
        const all = [
            { id: 'invoices', label: 'Invoices', icon: <BsReceiptCutoff size={14} />, perms: ['invoices:read', 'sales:read'] },
            { id: 'orders', label: 'Orders', icon: <BsBagCheck size={14} />, perms: ['orders:read', 'sales:read'] },
            { id: 'sales', label: 'POS Sales & Void', icon: <BsSlashCircle size={14} />, perms: ['sales:read'] },
            { id: 'held', label: 'Held POS Carts', icon: <BsCartDash size={14} />, perms: ['sales:read', 'billing:read', 'billing:write'] },
            { id: 'credit_notes', label: 'Credit Notes', icon: <BsFileEarmarkPdf size={14} />, perms: ['credit_notes:read', 'billing:refund', 'invoices:read', 'sales:read'] },
        ];
        const filtered = all.filter((t) => hasAnyPermission(t.perms));
        return filtered.length > 0 ? filtered : all;
    }, [hasAnyPermission]);

    const allowedTabIds = useMemo(() => visibleSalesTabs.map((t) => t.id), [visibleSalesTabs]);
    const [activeTab, setActiveTab] = useManagerTabParam(allowedTabIds, 'invoices'); // 'invoices' | 'orders' | 'sales' | 'held' | 'credit_notes'
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // Document preview modal
    const [docPreview, setDocPreview] = useState({
        open: false,
        title: '',
        subtitle: '',
        loading: false,
        error: '',
        previewType: 'pdf',
        url: null,
        filename: 'document.pdf',
        invoiceId: null,
        paperWidth: '80mm',
    });

    // Void Sale workflow (Reason + Supervisor PIN override)
    const [voidTarget, setVoidTarget] = useState(null);
    const [voidReason, setVoidReason] = useState('');
    const [pinModalOpen, setPinModalOpen] = useState(false);

    // Issue Credit Note Modal
    const [cnOpen, setCnOpen] = useState(false);
    const [cnInvoiceId, setCnInvoiceId] = useState('');
    const [cnAmount, setCnAmount] = useState('');
    const [cnReason, setCnReason] = useState('');
    const [cnBusy, setCnBusy] = useState(false);
    const [cnErr, setCnErr] = useState('');

    const loadData = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            if (activeTab === 'invoices') {
                const res = await getInvoices({ store_id: storeId, search, page, page_size: pageSize });
                const norm = normalizeListResponse(res, pageSize);
                setRows(norm.items);
                setTotal(norm.total);
                setTotalPages(norm.totalPages);
            } else if (activeTab === 'orders') {
                const res = await getOrders({ store_id: storeId, search, page, page_size: pageSize });
                const norm = normalizeListResponse(res, pageSize);
                setRows(norm.items);
                setTotal(norm.total);
                setTotalPages(norm.totalPages);
            } else if (activeTab === 'sales') {
                const res = await getSales({ store_id: storeId, search, page, page_size: pageSize });
                const norm = normalizeListResponse(res, pageSize);
                setRows(norm.items);
                setTotal(norm.total);
                setTotalPages(norm.totalPages);
            } else if (activeTab === 'held') {
                const res = await getHeldCarts({ store_id: storeId });
                const list = Array.isArray(res) ? res : (res?.items || res?.held_carts || res?.data || []);
                setRows(list);
                setTotal(list.length);
                setTotalPages(1);
            } else if (activeTab === 'credit_notes') {
                const res = await getCreditNotes({ store_id: storeId, page, page_size: pageSize });
                const norm = normalizeListResponse(res, pageSize);
                setRows(norm.items);
                setTotal(norm.total);
                setTotalPages(norm.totalPages);
            }
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load branch sales records.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, activeTab, search, page, pageSize]);

    useEffect(() => {
        setPage(1);
    }, [activeTab]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const closeDoc = () => {
        if (docPreview.url) {
            try { window.URL.revokeObjectURL(docPreview.url); } catch {}
        }
        setDocPreview((p) => ({ ...p, open: false, url: null }));
    };

    const openTaxInvoice = async (inv) => {
        setDocPreview({
            open: true,
            title: `Tax Invoice ${inv.invoice_number || inv.id}`,
            subtitle: inv.customer_name || 'Walk-in Customer',
            loading: true,
            error: '',
            previewType: 'pdf',
            url: null,
            filename: `Tax_Invoice_${inv.invoice_number || inv.id}.pdf`,
            invoiceId: inv.id,
            paperWidth: '80mm',
        });
        try {
            const res = await previewInvoicePdf(inv.id, { document_type: 'invoice', invoiceNumber: inv.invoice_number });
            setDocPreview((p) => ({ ...p, loading: false, url: res.url }));
        } catch (err) {
            setDocPreview((p) => ({ ...p, loading: false, error: extractManagerError(err, 'Failed to load Tax Invoice PDF.').message }));
        }
    };

    const openThermalSlip = async (inv, width = '80mm') => {
        setDocPreview({
            open: true,
            title: `Thermal Bill (${width}) · ${inv.invoice_number || inv.id}`,
            subtitle: inv.customer_name || 'Walk-in Customer',
            loading: true,
            error: '',
            previewType: 'pdf',
            url: null,
            filename: `Thermal_Bill_${width}_${inv.invoice_number || inv.id}.pdf`,
            invoiceId: inv.id,
            paperWidth: width,
        });
        try {
            const res = await getInvoiceThermal(inv.id, { mode: 'pdf', paper_width: width, is_reprint: false });
            setDocPreview((p) => ({ ...p, loading: false, url: res.url }));
        } catch (err) {
            setDocPreview((p) => ({ ...p, loading: false, error: extractManagerError(err, 'Failed to load Thermal Bill PDF.').message }));
        }
    };

    const handleCancelHeld = async (holdId) => {
        try {
            await cancelHeldCart(holdId);
            toast.success('Held cart cancelled.');
            loadData();
        } catch (err) {
            toast.error(extractManagerError(err, 'Failed to cancel held cart.').message);
        }
    };

    const handlePinVerifiedForVoid = async ({ override_token }) => {
        if (!voidTarget) return;
        try {
            await voidSale(voidTarget.id, {
                reason: voidReason.trim() || 'Voided by Store Manager',
                supervisor_override_token: override_token,
            });
            toast.success('Sale voided.');
            setPinModalOpen(false);
            setVoidTarget(null);
            setVoidReason('');
            loadData();
        } catch (err) {
            toast.error(extractManagerError(err, 'Failed to void sale.').message);
        }
    };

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
            setActiveTab('credit_notes');
            loadData();
        } catch (err) {
            setCnErr(extractManagerError(err, 'Failed to issue credit note.').message);
        } finally {
            setCnBusy(false);
        }
    };

    const columnsByTab = {
        invoices: [
            { key: 'invoice_number', label: 'Invoice Number', render: (r) => <strong>{r.invoice_number || r.id}</strong> },
            { key: 'customer_name', label: 'Customer', render: (r) => r.customer_name || 'Walk-in Customer' },
            { key: 'total_amount', label: 'Total', align: 'right', render: (r) => <strong>{formatExactCurrency(r.total_amount ?? r.grand_total ?? 0)}</strong> },
            { key: 'payment_status', label: 'Status', render: (r) => <span style={{ fontWeight: 700, fontSize: 11.5 }}>{String(r.payment_status || r.status || 'paid').toUpperCase()}</span> },
            {
                key: 'actions',
                label: 'Print / Actions',
                align: 'right',
                render: (r) => (
                    <ActionButtonGroup align="end">
                        <ActionButton intent="pdf" onClick={() => openTaxInvoice(r)} icon={<BsFileEarmarkPdf size={12} />} title="Preview Tax Invoice PDF">
                            PDF
                        </ActionButton>
                        <ActionButton intent="view" onClick={() => openThermalSlip(r, '80mm')} icon={<BsPrinter size={12} />} title="Preview 80mm Thermal Slip">
                            80mm
                        </ActionButton>
                        <ActionButton intent="approve" onClick={() => downloadInvoicePdf(r.id, { invoiceNumber: r.invoice_number })} title="Download Invoice PDF">
                            Save
                        </ActionButton>
                    </ActionButtonGroup>
                ),
            },
        ],
        orders: [
            { key: 'order_number', label: 'Order Number', render: (r) => <strong>{r.order_number || r.id}</strong> },
            { key: 'customer_name', label: 'Customer', render: (r) => r.customer_name || 'Customer' },
            { key: 'channel', label: 'Source', render: (r) => r.order_source || r.channel || 'POS / Online' },
            { key: 'total_amount', label: 'Amount', align: 'right', render: (r) => <strong>{formatExactCurrency(r.total_amount ?? 0)}</strong> },
            { key: 'status', label: 'Status', render: (r) => String(r.status || 'pending').toUpperCase() },
        ],
        sales: [
            { key: 'id', label: 'Sale Reference', render: (r) => <strong>{r.invoice_number || r.sale_number || r.id}</strong> },
            { key: 'payment_method', label: 'Method', render: (r) => String(r.payment_method || 'cash').toUpperCase() },
            { key: 'total_amount', label: 'Total', align: 'right', render: (r) => <strong>{formatExactCurrency(r.total_amount ?? r.final_amount ?? 0)}</strong> },
            { key: 'status', label: 'Status', render: (r) => String(r.payment_status || r.status || 'completed').toUpperCase() },
            {
                key: 'actions',
                label: 'Void',
                align: 'right',
                render: (r) => (
                    <PermissionGate anyOf={['sales:void', 'billing:refund', 'sales:delete']}>
                        <ActionButton
                            intent="delete"
                            onClick={() => {
                                setVoidTarget(r);
                                setVoidReason('');
                            }}
                            icon={<BsSlashCircle size={12} />}
                        >
                            Void Sale
                        </ActionButton>
                    </PermissionGate>
                ),
            },
        ],
        held: [
            { key: 'id', label: 'Hold Reference', render: (r) => <strong>{r.hold_number || r.id}</strong> },
            { key: 'customer_name', label: 'Customer', render: (r) => r.customer_name || 'Walk-in' },
            { key: 'notes', label: 'Notes', render: (r) => r.notes || '—' },
            {
                key: 'actions',
                label: 'Action',
                align: 'right',
                render: (r) => (
                    <ActionButton intent="delete" size="xs" onClick={() => handleCancelHeld(r.id)}>
                        Cancel Hold
                    </ActionButton>
                ),
            },
        ],
        credit_notes: [
            { key: 'credit_note_number', label: 'Credit Note', render: (r) => <strong>{r.credit_note_number || r.id}</strong> },
            { key: 'invoice_number', label: 'Ref Invoice', render: (r) => r.invoice_number || '—' },
            { key: 'refund_amount', label: 'Amount', align: 'right', render: (r) => <strong>{formatExactCurrency(r.refund_amount ?? 0)}</strong> },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge variant={String(r.status).toLowerCase() === 'redeemed' ? 'info' : 'success'} label={String(r.status || 'issued').toUpperCase()} /> },
        ],
    };

    return (
        <PageContainer>
            <PageHeader
                icon={<BsReceiptCutoff />}
                title="Sales & Invoices"
                subtitle="Branch invoices, POS/Online orders, sale void authorization, held bills, and credit notes"
                actions={
                    <PermissionGate permission="billing:refund">
                        <Button variant="primary" onClick={() => setCnOpen(true)} icon={<BsPlus size={16} />}>
                            Issue Credit Note
                        </Button>
                    </PermissionGate>
                }
            />

            <TabGroup
                activeTab={activeTab}
                onChange={(id) => {
                    setActiveTab(id);
                    setPage(1);
                }}
                tabs={visibleSalesTabs}
            />

            <ManagerDataTable
                columns={columnsByTab[activeTab] || []}
                rows={rows}
                loading={loading}
                error={error}
                onRetry={loadData}
                page={page}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
                onPageChange={setPage}
                onPageSizeChange={(s) => {
                    setPageSize(s);
                    setPage(1);
                }}
                toolbar={
                    ['invoices', 'orders', 'sales'].includes(activeTab) && (
                        <SearchInput
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                setPage(1);
                            }}
                            onClear={() => {
                                setSearch('');
                                setPage(1);
                            }}
                            placeholder="Search invoice #, order #, customer…"
                        />
                    )
                }
            />

            {/* Void Sale Reason Modal -> opens Supervisor PIN Modal */}
            <Modal
                open={Boolean(voidTarget && !pinModalOpen)}
                onClose={() => setVoidTarget(null)}
                title={voidTarget ? `Void Sale ${voidTarget.invoice_number || voidTarget.sale_number || ''}`.trim() : ''}
                size="sm"
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setVoidTarget(null)}>
                            Cancel
                        </Button>
                        <Button variant="danger" disabled={voidReason.trim().length < 3} onClick={() => setPinModalOpen(true)}>
                            Continue to PIN Verify
                        </Button>
                    </>
                }
            >
                <FormField label="Void Reason" required>
                    <TextInput
                        type="text"
                        value={voidReason}
                        onChange={(e) => setVoidReason(e.target.value)}
                        placeholder="e.g., Duplicate entry or customer cancelled"
                    />
                </FormField>
            </Modal>

            <SupervisorPinModal
                open={pinModalOpen}
                onClose={() => setPinModalOpen(false)}
                action="sale_void"
                resourceId={voidTarget?.id}
                title={`Authorize Void Sale ${voidTarget?.invoice_number || voidTarget?.sale_number || ''}`.trim()}
                onVerified={handlePinVerifiedForVoid}
            />

            {/* Issue Credit Note Modal */}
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

            <DocumentPreviewModal
                open={docPreview.open}
                onClose={closeDoc}
                title={docPreview.title}
                subtitle={docPreview.subtitle}
                loading={docPreview.loading}
                error={docPreview.error}
                previewType={docPreview.previewType}
                url={docPreview.url}
                filename={docPreview.filename}
                headerExtras={
                    docPreview.title.startsWith('Thermal') && docPreview.invoiceId ? (
                        <SelectInput
                            value={docPreview.paperWidth}
                            onChange={(e) => openThermalSlip({ id: docPreview.invoiceId, invoice_number: docPreview.subtitle }, e.target.value)}
                            style={{ width: 'auto', height: 30, fontSize: 12 }}
                        >
                            <option value="80mm">80mm Roll</option>
                            <option value="58mm">58mm Compact</option>
                        </SelectInput>
                    ) : null
                }
            />
        </PageContainer>
    );
};

export default ManagerSalesPage;
