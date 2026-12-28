import React, { useCallback, useEffect, useState } from 'react';
import { BsArrowRepeat, BsFileEarmarkPdf, BsPrinter, BsReceiptCutoff } from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import {
    downloadInvoicePdf,
    getInvoices,
    getInvoiceThermal,
    previewInvoicePdf,
} from '../../../services/invoiceService';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import DocumentPreviewModal from '../../../components/manager/DocumentPreviewModal';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import {
    ActionButton,
    ActionButtonGroup,
    Button,
    PageContainer,
    PageHeader,
    SearchInput,
    SelectInput,
} from '../../../components/ui';

const ManagerInvoicesPage = () => {
    const { storeId } = useAuth();

    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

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

    const loadInvoices = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const res = await getInvoices({ store_id: storeId, search, page, page_size: pageSize });
            const norm = normalizeListResponse(res, pageSize);
            setRows(norm.items);
            setTotal(norm.total);
            setTotalPages(norm.totalPages);
        } catch (err) {
            setError(extractManagerError(err, 'Failed to load branch invoices.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, search, page, pageSize]);

    useEffect(() => {
        loadInvoices();
    }, [loadInvoices]);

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

    const columns = [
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
    ];

    return (
        <PageContainer>
            <PageHeader
                icon={<BsReceiptCutoff />}
                title="Invoices"
                subtitle="Browse, preview, and print official branch tax invoices and thermal slips"
                actions={
                    <Button variant="secondary" onClick={loadInvoices} loading={loading} icon={<BsArrowRepeat size={14} />}>
                        Refresh
                    </Button>
                }
            />

            <ManagerDataTable
                columns={columns}
                rows={rows}
                loading={loading}
                error={error}
                onRetry={loadInvoices}
                page={page}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
                onPageChange={setPage}
                onPageSizeChange={(s) => {
                    setPageSize(s);
                    setPage(1);
                }}
                emptyText="No invoices found for this branch."
                toolbar={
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
                        placeholder="Search invoice #, customer…"
                    />
                }
            />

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

export default ManagerInvoicesPage;
