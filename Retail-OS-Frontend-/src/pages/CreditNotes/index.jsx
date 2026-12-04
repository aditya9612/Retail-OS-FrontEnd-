import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    BsReceiptCutoff,
    BsPlus,
    BsSearch,
    BsDownload,
    BsEye,
    BsArrowClockwise,
    BsX,
    BsCheckCircleFill,
    BsXCircleFill,
    BsExclamationCircleFill,
    BsFileEarmarkPdf,
    BsCashStack,
    BsCurrencyRupee,
    BsCalendar3,
    BsInfoCircle,
    BsFilter,
    BsBoxArrowUpRight,
    BsShieldCheck,
    BsPercent,
    BsPrinter,
    BsCheck2Circle,
    BsChevronLeft,
    BsChevronRight,
    BsThreeDotsVertical,
    BsSliders,
    BsFileEarmarkMinus,
} from 'react-icons/bs';
import {
    BillingPageShell,
    BillingPageHeader,
    BillingKpiGrid,
    BillingKpiCard,
    BillingPagination,
    BillingActionMenu,
} from '../../components/BillingGst/BillingGstCommon';
import {
    formatCompactCurrency,
    formatExactCurrency,
    COMPACT_AMOUNT_CELL_STYLE,
} from '../../utils/currencyFormat';
import {
    getCreditNotes,
    createCreditNote,
    getCreditNoteById,
    getCreditNoteByNumber,
    getCreditNotePdf,
    downloadCreditNotePdf,
    previewCreditNotePdf,
    validateCreditNote,
    redeemCreditNote,
    getCreditNoteThermal,
} from '../../services/creditNoteService.js';
import { searchInvoices, getInvoiceById, downloadInvoicePdf } from '../../services/invoiceService.js';
import { useStore } from '../../context/StoreContext';
import { getRefundById, getRefundReceiptPdf } from '../../services/returnRefundService.js';
import { createPayment } from '../../services/paymentService.js';

export const CreditNotesPage = () => {
    const [searchParams] = useSearchParams();
    const { selectedStoreId: globalStoreId } = useStore();

    // ── State: Data & Loading ────────────────────────────────────────────────
    const [creditNotes, setCreditNotes] = useState([]);
    const [kpiCreditNotes, setKpiCreditNotes] = useState([]);
    const [kpiServerMeta, setKpiServerMeta] = useState(null);
    const [loading, setLoading] = useState(true);
    const [fetchError, setFetchError] = useState(null);

    // ── State: Invoices mapping (to show Invoice # instead of just raw ID) ────
    const [invoicesMap, setInvoicesMap] = useState({});
    const [availableInvoices, setAvailableInvoices] = useState([]);
    const [loadingInvoices, setLoadingInvoices] = useState(false);

    // ── State: Filters & Search ──────────────────────────────────────────────
    const searchInputRef = useRef(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [invoiceFilter, setInvoiceFilter] = useState('');
    const [appliedInvoiceFilter, setAppliedInvoiceFilter] = useState('');
    const [sortBy, setSortBy] = useState('newest'); // newest, oldest, amount_high, amount_low
    const [lookupLoading, setLookupLoading] = useState(false);
    const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
    const [dateFromFilter, setDateFromFilter] = useState('');
    const [dateToFilter, setDateToFilter] = useState('');
    const [minAmountFilter, setMinAmountFilter] = useState('');
    const [maxAmountFilter, setMaxAmountFilter] = useState('');

    // ── State: Row Action & Invoice Filter Dropdown Menus ────────────────────
    const [openActionMenuId, setOpenActionMenuId] = useState(null);
    const [actionMenuAnchor, setActionMenuAnchor] = useState(null);
    const closeActionMenu = useCallback(() => {
        setOpenActionMenuId(null);
        setActionMenuAnchor(null);
    }, []);
    const [invoiceDropdownOpen, setInvoiceDropdownOpen] = useState(false);

    // ── State: Pagination (Customer Table Reference) ──────────────────────────
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    // ── State: Validate at POS Modal (POST /api/v1/credit-notes/validate) ──────
    const [showValidateModal, setShowValidateModal] = useState(false);
    const [validateForm, setValidateForm] = useState({
        credit_note_no: '',
        bill_amount: '',
    });
    const [validating, setValidating] = useState(false);
    const [validateResult, setValidateResult] = useState(null);
    const [validateError, setValidateError] = useState('');

    // ── State: Redeem towards Bill Modal (POST /api/v1/credit-notes/redeem) ────
    const [showRedeemModal, setShowRedeemModal] = useState(false);
    const [redeemForm, setRedeemForm] = useState({
        credit_note_no: '',
        amount_to_redeem: '',
        invoice_id: '',
        notes: '',
    });
    const [redeemTargetNote, setRedeemTargetNote] = useState(null);
    const [submittingRedeem, setSubmittingRedeem] = useState(false);
    const [redeemError, setRedeemError] = useState('');

    // ── State: Refund / Cash Payout Modal (POST /api/v1/payments) ───────────
    const [showPayoutModal, setShowPayoutModal] = useState(false);
    const [payoutTargetNote, setPayoutTargetNote] = useState(null);
    const [payoutForm, setPayoutForm] = useState({
        payout_method: 'cash',
        amount: '',
        reference: '',
        notes: '',
    });
    const [submittingPayout, setSubmittingPayout] = useState(false);
    const [payoutError, setPayoutError] = useState('');

    // ── State: Alerts & Toasts ───────────────────────────────────────────────
    const [alertMsg, setAlertMsg] = useState(null);
    const showAlert = (text, type = 'success') => {
        setAlertMsg({ text, type });
        setTimeout(() => setAlertMsg(null), 5000);
    };

    // ── State: Modals ────────────────────────────────────────────────────────
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [selectedCreditNote, setSelectedCreditNote] = useState(null);
    const [showDetailModal, setShowDetailModal] = useState(false);
    const [loadingDetail, setLoadingDetail] = useState(false);

    // ── State: PDF & Thermal Print Preview Modal ─────────────────────────────
    const previewIframeRef = useRef(null);
    const [pdfPreview, setPdfPreview] = useState({
        open: false,
        url: null,
        contentType: '',
        textContent: '',
        docType: 'pdf',
        title: '',
        creditNoteId: null,
        loading: false,
        error: null,
    });

    // ── State: Create Form ───────────────────────────────────────────────────
    const [createForm, setCreateForm] = useState({
        invoice_id: '',
        refund_amount: '',
        reason: '',
        refund_method: 'store_credit',
        valid_days: '90',
        notes: '',
    });
    const [selectedInvoiceObj, setSelectedInvoiceObj] = useState(null);
    const [loadingInvoiceTax, setLoadingInvoiceTax] = useState(false);
    const fetchedInvoiceTaxIdRef = useRef(null);
    const [submittingCreate, setSubmittingCreate] = useState(false);
    const [createFormError, setCreateFormError] = useState('');

    // ── State: Lazy On-Click Refund & Invoice Inspector Modals ───────────────
    const [showRefundModal, setShowRefundModal] = useState(false);
    const [refundDetail, setRefundDetail] = useState(null);
    const [refundLoading, setRefundLoading] = useState(false);
    const [refundError, setRefundError] = useState('');
    const [refundPdfLoading, setRefundPdfLoading] = useState(false);

    const [showInvoiceModal, setShowInvoiceModal] = useState(false);
    const [invoiceDetail, setInvoiceDetail] = useState(null);
    const [invoiceDetailLoading, setInvoiceDetailLoading] = useState(false);
    const [invoiceDetailError, setInvoiceDetailError] = useState('');
    const [invoicePdfLoading, setInvoicePdfLoading] = useState(false);

    // ── Load available Invoices for selected store only ───────────────────────
    const loadInvoicesMetadata = useCallback(async () => {
        setLoadingInvoices(true);
        try {
            const unwrapInvoices = (res) => {
                if (Array.isArray(res)) return res;
                if (Array.isArray(res?.items)) return res.items;
                if (Array.isArray(res?.data)) return res.data;
                if (Array.isArray(res?.invoices)) return res.invoices;
                return [];
            };

            const storeId = Number(globalStoreId);
            let invList = [];
            if (Number.isInteger(storeId) && storeId > 0) {
                const data = await searchInvoices({ store_id: storeId });
                invList = unwrapInvoices(data);
            } else {
                invList = [];
            }

            setAvailableInvoices(invList);

            const map = {};
            invList.forEach((inv) => {
                map[inv.id] = inv;
                if (inv.invoice_number) map[inv.invoice_number] = inv;
            });
            setInvoicesMap(map);
            return { invList, map, storeId };
        } catch (err) {
            console.warn('Could not load invoices metadata:', err);
            setAvailableInvoices([]);
            setInvoicesMap({});
            return { invList: [], map: {}, storeId: Number(globalStoreId) };
        } finally {
            setLoadingInvoices(false);
        }
    }, [globalStoreId]);

    // ── Load Credit Notes from Backend API (store-scoped via invoice ownership) ─
    const fetchCreditNotesData = useCallback(async (invoiceIdFilter = null, { silent = false, invoiceLookup = null, storeIdOverride = null } = {}) => {
        if (!silent) {
            setLoading(true);
            setFetchError(null);
        }
        try {
            const storeId = Number(storeIdOverride ?? globalStoreId);
            const invMap = invoiceLookup || invoicesMap;
            const storeInvoiceKeys = new Set(
                Object.keys(invMap || {}).map((k) => String(k))
            );

            const params = {};
            if (invoiceIdFilter && String(invoiceIdFilter).trim().length > 0) {
                // Only allow invoice filter for invoices belonging to selected store
                if (storeInvoiceKeys.size > 0 && !storeInvoiceKeys.has(String(invoiceIdFilter))) {
                    setCreditNotes([]);
                    if (!silent) setLoading(false);
                    return;
                }
                params.invoice_id = invoiceIdFilter;
            }

            const hasInvoiceScope = Boolean(params.invoice_id);
            const [filteredRes, overviewRes] = await Promise.allSettled([
                getCreditNotes(params),
                hasInvoiceScope ? getCreditNotes({}) : Promise.resolve(null),
            ]);

            if (filteredRes.status === 'rejected') {
                throw filteredRes.reason;
            }

            const unwrapNotes = (payload) => (
                Array.isArray(payload) ? payload : (payload?.items || payload?.data || payload?.credit_notes || [])
            );

            const filterByStore = (notes) => {
                if (!Number.isInteger(storeId) || storeId <= 0) return [];
                return notes.filter((cn) => {
                    const sid = cn?.store_id ?? cn?.storeId;
                    if (sid != null) return Number(sid) === storeId;
                    const invId = cn?.invoice_id;
                    const invNo = cn?.invoice_number;
                    if (invId != null && storeInvoiceKeys.has(String(invId))) return true;
                    if (invNo != null && storeInvoiceKeys.has(String(invNo))) return true;
                    return false;
                });
            };

            const data = filteredRes.value;
            const notes = filterByStore(unwrapNotes(data));
            setCreditNotes(notes);

            if (!hasInvoiceScope) {
                setKpiCreditNotes(notes);
                setKpiServerMeta({
                    total: notes.length,
                    counts: data?.counts || null,
                });
            } else if (overviewRes.status === 'fulfilled' && overviewRes.value) {
                const ov = overviewRes.value;
                const ovNotes = filterByStore(unwrapNotes(ov));
                setKpiCreditNotes(ovNotes);
                setKpiServerMeta({
                    total: ovNotes.length,
                    counts: ov?.counts || null,
                });
            }

            if (silent) setFetchError(null);
        } catch (err) {
            console.error('[CreditNotes] Error loading notes:', err);
            if (!silent) {
                setFetchError(err.message || 'Failed to load credit notes from server.');
                setCreditNotes([]);
            }
        } finally {
            if (!silent) {
                setLoading(false);
            }
        }
    }, [globalStoreId, invoicesMap]);

    // ── Auto Pre-fill from URL Query Params ──────────────────────────────────
    useEffect(() => {
        const invId = searchParams.get('invoice_id');
        const invNum = searchParams.get('invoice_number');
        const amt = searchParams.get('amount');
        const reason = searchParams.get('reason');

        if (invId) {
            setCreateForm({
                invoice_id: invId,
                refund_amount: amt || '',
                reason: reason || `Statutory Credit Note issued for Invoice ${invNum || invId}`,
                refund_method: 'store_credit',
                valid_days: '90',
                notes: '',
            });
            setShowCreateModal(true);
            showAlert(`Pre-filled Credit Note against Invoice ${invNum || invId}`, 'info');
        }
    }, [searchParams]);

    // Store switch: clear stale data, load store invoices, then credit notes
    useEffect(() => {
        let cancelled = false;
        setCreditNotes([]);
        setKpiCreditNotes([]);
        setAvailableInvoices([]);
        setInvoicesMap({});
        (async () => {
            const meta = await loadInvoicesMetadata();
            if (cancelled) return;
            await fetchCreditNotesData(appliedInvoiceFilter, {
                invoiceLookup: meta?.map || {},
                storeIdOverride: meta?.storeId,
            });
        })();
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [globalStoreId, appliedInvoiceFilter, loadInvoicesMetadata]);

    // Calculate total already-credited amount and remaining refundable balance for an invoice
    const getInvoiceCreditSummary = useCallback((inv) => {
        if (!inv) return null;
        const invoiceTotal = Number(inv.total_amount ?? inv.grand_total ?? inv.total ?? 0) || 0;
        const targetIds = new Set(
            [inv.id, inv.invoice_number]
                .filter(v => v !== undefined && v !== null && String(v).trim() !== '')
                .map(v => String(v).trim().toLowerCase())
        );
        const sourceForCreditCheck = kpiCreditNotes.length > 0 ? kpiCreditNotes : creditNotes;
        const alreadyCredited = sourceForCreditCheck
            .filter(cn => {
                const status = String(cn?.status || '').toLowerCase();
                if (status === 'cancelled' || status === 'void' || status === 'rejected') return false;
                const cnInvId = String(cn?.invoice_id || '').trim().toLowerCase();
                const cnInvNo = String(cn?.invoice_number || '').trim().toLowerCase();
                return (cnInvId && targetIds.has(cnInvId)) || (cnInvNo && targetIds.has(cnInvNo));
            })
            .reduce((sum, cn) => sum + (Number(cn?.refund_amount ?? cn?.amount ?? 0) || 0), 0);

        const roundedCredited = Math.round(alreadyCredited * 100) / 100;
        const remaining = Math.max(0, Math.round((invoiceTotal - roundedCredited) * 100) / 100);
        return {
            invoiceTotal: Math.round(invoiceTotal * 100) / 100,
            alreadyCredited: roundedCredited,
            remaining,
        };
    }, [kpiCreditNotes, creditNotes]);

    const invoiceCreditSummary = useMemo(
        () => getInvoiceCreditSummary(selectedInvoiceObj),
        [getInvoiceCreditSummary, selectedInvoiceObj]
    );

    // Sync selectedInvoiceObj when createForm.invoice_id is pre-filled or typed manually,
    // and ensure full backend GST fields (cgst_amount, sgst_amount, igst_amount) are fetched
    useEffect(() => {
        if (!showCreateModal) {
            fetchedInvoiceTaxIdRef.current = null;
            return;
        }
        const rawInv = String(createForm.invoice_id || '').trim();
        if (!rawInv) {
            if (selectedInvoiceObj) setSelectedInvoiceObj(null);
            fetchedInvoiceTaxIdRef.current = null;
            return;
        }
        const matched = invoicesMap[rawInv] || availableInvoices.find(
            i => String(i.id) === rawInv || String(i.invoice_number) === rawInv
        ) || null;
        if (matched && (!selectedInvoiceObj || String(selectedInvoiceObj.id) !== String(matched.id))) {
            setSelectedInvoiceObj(matched);
        }

        const targetId = matched?.id ?? (/^\d+$/.test(rawInv) && Number(rawInv) > 0 ? Number(rawInv) : null);
        if (!targetId) return;

        const hasTaxFields = matched && (
            matched.cgst_amount != null ||
            matched.sgst_amount != null ||
            matched.igst_amount != null
        );
        if (hasTaxFields || fetchedInvoiceTaxIdRef.current === String(targetId)) return;

        let cancelled = false;
        fetchedInvoiceTaxIdRef.current = String(targetId);
        setLoadingInvoiceTax(true);
        getInvoiceById(targetId)
            .then((fullInv) => {
                if (cancelled || !fullInv) return;
                setSelectedInvoiceObj((prev) => ({ ...(prev || {}), ...fullInv }));
                setInvoicesMap((prev) => ({
                    ...prev,
                    [fullInv.id]: { ...(prev[fullInv.id] || {}), ...fullInv },
                    ...(fullInv.invoice_number ? { [fullInv.invoice_number]: { ...(prev[fullInv.invoice_number] || {}), ...fullInv } } : {}),
                }));
            })
            .catch(() => { })
            .finally(() => {
                if (!cancelled) setLoadingInvoiceTax(false);
            });
        return () => { cancelled = true; };
    }, [showCreateModal, createForm.invoice_id, availableInvoices, invoicesMap, selectedInvoiceObj]);

    // Calculate live proportional CGST / SGST / IGST for the entered refund amount
    const proportionalGstPreview = useMemo(() => {
        if (!selectedInvoiceObj) return null;
        const invoiceTotal = Number(selectedInvoiceObj.total_amount ?? selectedInvoiceObj.grand_total ?? selectedInvoiceObj.total ?? 0) || 0;
        const itemsList = Array.isArray(selectedInvoiceObj.items)
            ? selectedInvoiceObj.items
            : (Array.isArray(selectedInvoiceObj.order_items) ? selectedInvoiceObj.order_items : []);

        let invCgst = Number(selectedInvoiceObj.cgst_amount ?? selectedInvoiceObj.cgst ?? 0) || 0;
        let invSgst = Number(selectedInvoiceObj.sgst_amount ?? selectedInvoiceObj.sgst ?? 0) || 0;
        let invIgst = Number(selectedInvoiceObj.igst_amount ?? selectedInvoiceObj.igst ?? 0) || 0;

        if (invCgst === 0 && invSgst === 0 && invIgst === 0 && itemsList.length > 0) {
            invCgst = itemsList.reduce((sum, it) => sum + (Number(it.cgst_amount ?? it.cgst ?? 0) || 0), 0);
            invSgst = itemsList.reduce((sum, it) => sum + (Number(it.sgst_amount ?? it.sgst ?? 0) || 0), 0);
            invIgst = itemsList.reduce((sum, it) => sum + (Number(it.igst_amount ?? it.igst ?? 0) || 0), 0);
        }

        const headerTotalTax = Number(selectedInvoiceObj.gst_amount ?? selectedInvoiceObj.tax_amount ?? selectedInvoiceObj.total_tax ?? 0) || 0;
        const enteredAmt = parseFloat(createForm.refund_amount);
        const validAmt = !isNaN(enteredAmt) && enteredAmt > 0 ? enteredAmt : 0;
        const boundedAmt = invoiceTotal > 0 ? Math.min(validAmt, invoiceTotal) : validAmt;
        const ratio = invoiceTotal > 0 ? boundedAmt / invoiceTotal : 0;

        let cgst = Math.round(invCgst * ratio * 100) / 100;
        let sgst = Math.round(invSgst * ratio * 100) / 100;
        let igst = Math.round(invIgst * ratio * 100) / 100;

        if (invCgst === 0 && invSgst === 0 && invIgst === 0 && headerTotalTax > 0) {
            const totalProp = Math.round(headerTotalTax * ratio * 100) / 100;
            if (selectedInvoiceObj.same_state === false) {
                igst = totalProp;
            } else {
                cgst = Math.round((totalProp / 2) * 100) / 100;
                sgst = Math.round((totalProp - cgst) * 100) / 100;
            }
        }

        const totalTax = Math.round((cgst + sgst + igst) * 100) / 100;
        return {
            cgst,
            sgst,
            igst,
            totalTax,
            ratio,
            invoiceTaxTotal: Math.round(((invCgst + invSgst + invIgst) || headerTotalTax) * 100) / 100,
        };
    }, [selectedInvoiceObj, createForm.refund_amount]);

    // ── Handle Filter by Invoice ID ──────────────────────────────────────────
    const handleApplyInvoiceFilter = (e) => {
        e.preventDefault();
        const trimmed = invoiceFilter.trim();
        setAppliedInvoiceFilter(trimmed);
    };

    const handleClearInvoiceFilter = () => {
        setInvoiceFilter('');
        setAppliedInvoiceFilter('');
    };

    // ── Outside Click & Keydown to close invoice filter dropdown ───────────────
    useEffect(() => {
        const handleOutsideClick = (e) => {
            if (!e.target.closest('.invoice-filter-dropdown-wrap')) {
                setInvoiceDropdownOpen(false);
            }
        };
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                setInvoiceDropdownOpen(false);
            }
        };
        document.addEventListener('click', handleOutsideClick);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('click', handleOutsideClick);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, []);

    // ── Lazy On-Click Refund Inspector (GET /api/v1/refunds/{refund_id}) ─────
    const handleOpenRefundModal = async (refundId) => {
        if (!refundId) {
            showAlert('No linked Refund ID on this Credit Note.', 'info');
            return;
        }
        setShowRefundModal(true);
        setRefundLoading(true);
        setRefundError('');
        setRefundDetail(null);
        try {
            const data = await getRefundById(refundId);
            setRefundDetail(data || null);
        } catch (err) {
            setRefundError(err?.message || `Unable to load details for Refund ${refundId}.`);
        } finally {
            setRefundLoading(false);
        }
    };

    const handleDownloadRefundPdf = async (refundId) => {
        if (!refundId) return;
        setRefundPdfLoading(true);
        try {
            await getRefundReceiptPdf(refundId, 'download');
            showAlert(`Refund Receipt ${refundId} PDF downloaded.`, 'success');
        } catch (err) {
            showAlert(err?.message || 'Unable to download refund receipt PDF.', 'error');
        } finally {
            setRefundPdfLoading(false);
        }
    };

    // ── Lazy On-Click Invoice Inspector (GET /api/v1/invoices/{invoice_id}) ──
    const handleOpenInvoiceModal = async (invoiceId) => {
        if (!invoiceId) return;
        setShowInvoiceModal(true);
        setInvoiceDetailLoading(true);
        setInvoiceDetailError('');
        setInvoiceDetail(invoicesMap[invoiceId] || null);
        try {
            const data = await getInvoiceById(invoiceId);
            if (data) {
                setInvoiceDetail(data);
            }
        } catch (err) {
            if (!invoicesMap[invoiceId]) {
                setInvoiceDetailError(err?.message || `Unable to load Invoice ${invoiceId}.`);
            }
        } finally {
            setInvoiceDetailLoading(false);
        }
    };

    const handleDownloadLinkedInvoicePdf = async (inv) => {
        if (!inv?.id) return;
        setInvoicePdfLoading(true);
        try {
            await downloadInvoicePdf(inv.id, { invoiceNumber: inv.invoice_number });
            showAlert(`Invoice ${inv.invoice_number || inv.id} PDF downloaded.`, 'success');
        } catch (err) {
            showAlert(err?.message || 'Unable to download invoice PDF.', 'error');
        } finally {
            setInvoicePdfLoading(false);
        }
    };

    // ── Filtered and Sorted Credit Notes ─────────────────────────────────────
    const filteredCreditNotes = useMemo(() => {
        let result = [...creditNotes];

        // Search term filter (matches credit_note_no, invoice_id, refund_id, or linked invoice_number)
        if (searchTerm.trim()) {
            const term = searchTerm.trim().toLowerCase();
            result = result.filter((cn) => {
                const cnNo = String(cn.credit_note_no || '').toLowerCase();
                const invId = String(cn.invoice_id || '');
                const refId = String(cn.refund_id || '');
                const invNo = invoicesMap[cn.invoice_id]?.invoice_number
                    ? String(invoicesMap[cn.invoice_id].invoice_number).toLowerCase()
                    : '';
                return cnNo.includes(term) || invId.includes(term) || refId.includes(term) || invNo.includes(term);
            });
        }

        // Advanced Date Filters
        if (dateFromFilter) {
            result = result.filter((cn) => new Date(cn.created_at || 0) >= new Date(dateFromFilter));
        }
        if (dateToFilter) {
            const end = new Date(dateToFilter);
            end.setHours(23, 59, 59, 999);
            result = result.filter((cn) => new Date(cn.created_at || 0) <= end);
        }

        // Advanced Amount Filters
        if (minAmountFilter && !isNaN(Number(minAmountFilter))) {
            result = result.filter((cn) => Number(cn.refund_amount || 0) >= Number(minAmountFilter));
        }
        if (maxAmountFilter && !isNaN(Number(maxAmountFilter))) {
            result = result.filter((cn) => Number(cn.refund_amount || 0) <= Number(maxAmountFilter));
        }

        // Sorting
        result.sort((a, b) => {
            if (sortBy === 'newest') {
                return new Date(b.created_at || 0) - new Date(a.created_at || 0);
            }
            if (sortBy === 'oldest') {
                return new Date(a.created_at || 0) - new Date(b.created_at || 0);
            }
            if (sortBy === 'amount_high') {
                return parseFloat(b.refund_amount || 0) - parseFloat(a.refund_amount || 0);
            }
            if (sortBy === 'amount_low') {
                return parseFloat(a.refund_amount || 0) - parseFloat(b.refund_amount || 0);
            }
            return 0;
        });

        return result;
    }, [creditNotes, searchTerm, sortBy, invoicesMap, dateFromFilter, dateToFilter, minAmountFilter, maxAmountFilter]);

    useEffect(() => {
        setPage(1);
    }, [searchTerm, appliedInvoiceFilter, sortBy, dateFromFilter, dateToFilter, minAmountFilter, maxAmountFilter]);

    const totalPages = Math.max(1, Math.ceil(filteredCreditNotes.length / pageSize));
    const paginatedCreditNotes = filteredCreditNotes.slice((page - 1) * pageSize, page * pageSize);

    // ── Real Dynamic KPIs from Complete Live Backend Data ────────────────────
    const kpiStats = useMemo(() => {
        const sourceNotes = kpiCreditNotes.length > 0 ? kpiCreditNotes : creditNotes;
        const totalCredited = sourceNotes.reduce((acc, curr) => acc + (parseFloat(curr.refund_amount) || 0), 0);
        const totalCgst = sourceNotes.reduce((acc, curr) => acc + (parseFloat(curr.cgst_amount) || 0), 0);
        const totalSgst = sourceNotes.reduce((acc, curr) => acc + (parseFloat(curr.sgst_amount) || 0), 0);
        const totalIgst = sourceNotes.reduce((acc, curr) => acc + (parseFloat(curr.igst_amount) || 0), 0);
        const totalGstAdjusted = totalCgst + totalSgst + totalIgst;
        const serverTotal = Number(kpiServerMeta?.counts?.total ?? kpiServerMeta?.total ?? 0);
        const totalNotes = serverTotal > 0 ? Math.max(serverTotal, sourceNotes.length) : sourceNotes.length;
        const avgNoteValue = sourceNotes.length > 0 ? totalCredited / sourceNotes.length : 0;

        return {
            totalCredited,
            totalNotes,
            totalGstAdjusted,
            avgNoteValue,
        };
    }, [kpiCreditNotes, creditNotes, kpiServerMeta]);

    // ── View Credit Note Details Action ──────────────────────────────────────
    const handleViewDetails = async (creditNoteId) => {
        setLoadingDetail(true);
        setShowDetailModal(true);
        setSelectedCreditNote(null);
        try {
            const data = await getCreditNoteById(creditNoteId);
            setSelectedCreditNote(data);
        } catch (err) {
            showAlert(`Failed to load details: ${err.message}`, 'error');
            setShowDetailModal(false);
        } finally {
            setLoadingDetail(false);
        }
    };

    // ── Unified In-App Preview & Print Loader (Thermal 80mm / A4 PDF) ────────
    const loadPrintPreview = async (creditNoteId, creditNoteNo = '', docType = 'pdf') => {
        if (pdfPreview.url) {
            window.URL.revokeObjectURL(pdfPreview.url);
        }

        const resolvedTitle = creditNoteNo || `Credit Note ${creditNoteId}`;
        setPdfPreview({
            open: true,
            url: null,
            contentType: '',
            textContent: '',
            docType,
            title: resolvedTitle,
            creditNoteId,
            loading: true,
            error: null,
        });

        try {
            if (docType === 'thermal') {
                const res = await getCreditNoteThermal(creditNoteId, { mode: 'preview' });
                if (res?.url) {
                    setPdfPreview((prev) => ({
                        ...prev,
                        url: res.url,
                        contentType: res.contentType || 'image/png',
                        textContent: '',
                        loading: false,
                    }));
                    return;
                }
                const rawText = typeof res === 'string'
                    ? res
                    : (res?.receipt_text || res?.text || res?.content || (res ? JSON.stringify(res, null, 2) : ''));
                if (rawText) {
                    setPdfPreview((prev) => ({
                        ...prev,
                        url: null,
                        contentType: 'text/plain',
                        textContent: rawText,
                        loading: false,
                    }));
                    return;
                }
                throw new Error('No thermal slip content returned from server.');
            }

            const res = await previewCreditNotePdf(creditNoteId);
            if (res?.url) {
                setPdfPreview((prev) => ({
                    ...prev,
                    url: res.url,
                    contentType: 'application/pdf',
                    textContent: '',
                    loading: false,
                }));
            } else {
                throw new Error('Failed to create PDF preview stream.');
            }
        } catch (err) {
            setPdfPreview((prev) => ({
                ...prev,
                loading: false,
                error: err.message || 'Unable to load preview.',
            }));
            showAlert(`Preview error: ${err.message}`, 'error');
        }
    };

    // ── Preview PDF Action ───────────────────────────────────────────────────
    const handlePreviewPdf = (creditNoteId, creditNoteNo = '') => {
        loadPrintPreview(creditNoteId, creditNoteNo, 'pdf');
    };

    const handleClosePdfPreview = () => {
        if (pdfPreview.url) {
            window.URL.revokeObjectURL(pdfPreview.url);
        }
        setPdfPreview({
            open: false,
            url: null,
            contentType: '',
            textContent: '',
            docType: 'pdf',
            title: '',
            creditNoteId: null,
            loading: false,
            error: null,
        });
    };

    // ── In-Page Print Handler (No new tab) ───────────────────────────────────
    const handlePrintCurrentDocument = () => {
        if (pdfPreview.url && !pdfPreview.contentType?.startsWith('image/') && previewIframeRef.current?.contentWindow) {
            try {
                previewIframeRef.current.contentWindow.focus();
                previewIframeRef.current.contentWindow.print();
                return;
            } catch (_) {
                // Fallback below
            }
        }

        if (!pdfPreview.url && !pdfPreview.textContent) return;

        const printFrame = document.createElement('iframe');
        printFrame.style.position = 'fixed';
        printFrame.style.right = '0';
        printFrame.style.bottom = '0';
        printFrame.style.width = '0';
        printFrame.style.height = '0';
        printFrame.style.border = '0';
        printFrame.setAttribute('aria-hidden', 'true');
        document.body.appendChild(printFrame);

        const cleanup = () => {
            setTimeout(() => {
                if (printFrame.parentNode) printFrame.parentNode.removeChild(printFrame);
            }, 1000);
        };

        const frameDoc = printFrame.contentWindow?.document;
        if (!frameDoc) {
            cleanup();
            return;
        }

        if (pdfPreview.contentType?.startsWith('image/') && pdfPreview.url) {
            frameDoc.open();
            frameDoc.write(`<!DOCTYPE html><html><head><title>${pdfPreview.title}</title><style>@page{margin:8mm;}body{margin:0;display:flex;justify-content:center;align-items:flex-start;background:#fff;}img{max-width:100%;height:auto;display:block;}</style></head><body><img id="slip-img" src="${pdfPreview.url}" /></body></html>`);
            frameDoc.close();
            const imgEl = frameDoc.getElementById('slip-img');
            const triggerPrint = () => {
                printFrame.contentWindow?.focus();
                printFrame.contentWindow?.print();
                cleanup();
            };
            if (imgEl && !imgEl.complete) {
                imgEl.onload = triggerPrint;
                imgEl.onerror = cleanup;
            } else {
                triggerPrint();
            }
            return;
        }

        if (pdfPreview.textContent) {
            const escaped = pdfPreview.textContent.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
            frameDoc.open();
            frameDoc.write(`<!DOCTYPE html><html><head><title>${pdfPreview.title}</title><style>@page{margin:6mm;}body{margin:0;font-family:monospace;font-size:12px;white-space:pre-wrap;padding:8px;}</style></head><body>${escaped}</body></html>`);
            frameDoc.close();
            printFrame.contentWindow?.focus();
            printFrame.contentWindow?.print();
            cleanup();
            return;
        }

        printFrame.onload = () => {
            printFrame.contentWindow?.focus();
            printFrame.contentWindow?.print();
            cleanup();
        };
        printFrame.src = pdfPreview.url;
    };

    // ── Download PDF Action ──────────────────────────────────────────────────
    const handleDownloadPdf = async (creditNoteId) => {
        try {
            showAlert('Initiating Credit Note PDF download...', 'info');
            await downloadCreditNotePdf(creditNoteId);
            showAlert('Credit Note PDF downloaded successfully!', 'success');
        } catch (err) {
            showAlert(`Download failed: ${err.message}`, 'error');
        }
    };

    const handleDownloadCurrentPreview = async () => {
        if (!pdfPreview.creditNoteId) return;
        if (pdfPreview.docType === 'pdf') {
            await handleDownloadPdf(pdfPreview.creditNoteId);
            return;
        }
        if (pdfPreview.url) {
            const ext = pdfPreview.contentType?.includes('pdf') ? 'pdf' : 'png';
            const link = document.createElement('a');
            link.href = pdfPreview.url;
            link.download = `${pdfPreview.title || `credit-note-${pdfPreview.creditNoteId}`}-thermal.${ext}`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            showAlert('Thermal receipt slip downloaded.', 'success');
            return;
        }
        if (pdfPreview.textContent) {
            const textBlob = new Blob([pdfPreview.textContent], { type: 'text/plain;charset=utf-8' });
            const url = window.URL.createObjectURL(textBlob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `${pdfPreview.title || `credit-note-${pdfPreview.creditNoteId}`}-thermal.txt`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => window.URL.revokeObjectURL(url), 1000);
            showAlert('Thermal receipt slip downloaded.', 'success');
        }
    };

    // ── Thermal Slip Action (In-app Preview & Print Modal) ───────────────────
    const handleThermalSlip = (creditNoteId, creditNoteNo = '') => {
        loadPrintPreview(creditNoteId, creditNoteNo, 'thermal');
    };

    // ── Create Modal Handlers ────────────────────────────────────────────────
    const handleOpenCreateModal = () => {
        setCreateForm({
            invoice_id: '',
            refund_amount: '',
            reason: '',
            refund_method: 'store_credit',
            valid_days: '90',
            notes: '',
        });
        setSelectedInvoiceObj(null);
        setCreateFormError('');
        setShowCreateModal(true);
        // Refresh invoices list and active credit notes silently so table stays visible
        loadInvoicesMetadata();
        fetchCreditNotesData(appliedInvoiceFilter, { silent: true });
    };

    const handleSelectInvoice = (invoiceId) => {
        const inv = availableInvoices.find((i) => String(i.id) === String(invoiceId) || String(i.invoice_number) === String(invoiceId)) || null;
        setSelectedInvoiceObj(inv);
        setCreateFormError('');
        const summary = getInvoiceCreditSummary(inv);
        setCreateForm((prev) => ({
            ...prev,
            invoice_id: invoiceId,
            // Pre-fill remaining refundable balance (respecting prior credit notes)
            refund_amount: summary ? (summary.remaining > 0 ? String(summary.remaining) : '') : (inv ? String(inv.total_amount || '') : prev.refund_amount),
        }));
    };

    const handleCreateSubmit = async (e) => {
        e.preventDefault();
        setCreateFormError('');

        const rawInvId = String(createForm.invoice_id || '').trim();
        const amt = parseFloat(createForm.refund_amount);

        if (!rawInvId) {
            setCreateFormError('Please select or specify a valid Invoice ID or Number.');
            return;
        }

        if (isNaN(amt) || amt <= 0) {
            setCreateFormError('Refund amount must be a positive number greater than 0.');
            return;
        }

        const matchedInv = selectedInvoiceObj || invoicesMap[rawInvId] || availableInvoices.find(
            (i) => String(i.id) === rawInvId || String(i.invoice_number) === rawInvId
        ) || null;

        if (!matchedInv) {
            setCreateFormError('Selected invoice was not found for the current store. Choose an invoice from this store only.');
            return;
        }
        const invStoreId = matchedInv.store_id ?? matchedInv.storeId;
        if (invStoreId != null && Number(invStoreId) !== Number(globalStoreId)) {
            setCreateFormError('Cross-store credit notes are not allowed. Select an invoice belonging to the current store.');
            return;
        }

        const creditSummary = getInvoiceCreditSummary(matchedInv);
        if (creditSummary) {
            if (creditSummary.remaining <= 0) {
                setCreateFormError(
                    `This invoice (${matchedInv?.invoice_number || rawInvId}) has already been fully credited (${formatCurrency(creditSummary.invoiceTotal)} total, ₹0.00 remaining).`
                );
                return;
            }
            if (amt > creditSummary.invoiceTotal + 0.009) {
                setCreateFormError(
                    `Credit amount (${formatCurrency(amt)}) cannot exceed the Invoice Total (${formatCurrency(creditSummary.invoiceTotal)}).`
                );
                return;
            }
            if (creditSummary.alreadyCredited > 0 && amt > creditSummary.remaining + 0.009) {
                setCreateFormError(
                    `Credit amount (${formatCurrency(amt)}) exceeds the remaining balance of ${formatCurrency(creditSummary.remaining)} (Invoice Total: ${formatCurrency(creditSummary.invoiceTotal)}, Already Credited: ${formatCurrency(creditSummary.alreadyCredited)}).`
                );
                return;
            }
        }

        if (amt > 999999.99) {
            setCreateFormError('Refund amount cannot exceed ₹9,99,999.99.');
            return;
        }

        if (createForm.reason && createForm.reason.trim().length > 0 && createForm.reason.trim().length < 3) {
            setCreateFormError('If provided, reason must be at least 3 characters.');
            return;
        }

        const rawValidDays = String(createForm.valid_days ?? '').trim();
        let parsedValidDays;
        if (rawValidDays !== '') {
            parsedValidDays = Number(rawValidDays);
            if (!Number.isInteger(parsedValidDays) || parsedValidDays < 1 || parsedValidDays > 365) {
                setCreateFormError('Validity period must be a whole number between 1 and 365 days.');
                return;
            }
        }

        if (createForm.notes && createForm.notes.trim().length > 0 && createForm.notes.trim().length < 3) {
            setCreateFormError('If provided, notes must be at least 3 characters.');
            return;
        }

        setSubmittingCreate(true);
        try {
            const payload = {
                invoice_id: !isNaN(Number(rawInvId)) && Number(rawInvId) > 0 ? Number(rawInvId) : rawInvId,
                refund_amount: amt,
            };
            if (createForm.reason && createForm.reason.trim()) {
                payload.reason = createForm.reason.trim();
            }
            if (createForm.refund_method) {
                payload.refund_method = createForm.refund_method;
            }
            if (parsedValidDays !== undefined) {
                payload.valid_days = parsedValidDays;
            }
            if (createForm.notes && createForm.notes.trim()) {
                payload.notes = createForm.notes.trim();
            }

            const newNote = await createCreditNote(payload);
            const cnNumber = newNote?.credit_note_no || newNote?.credit_note_number || `CN-${newNote?.id || ''}`;

            if (newNote && (newNote.id || newNote.credit_note_no || newNote.credit_note_number)) {
                setCreditNotes((prev) => {
                    const exists = prev.some((n) => n.id && n.id === newNote.id);
                    return exists ? prev : [newNote, ...prev];
                });
                setKpiCreditNotes((prev) => {
                    const exists = prev.some((n) => n.id && n.id === newNote.id);
                    return exists ? prev : [newNote, ...prev];
                });
            }

            showAlert(`Credit Note ${cnNumber} generated successfully!`, 'success');
            setShowCreateModal(false);
            fetchCreditNotesData(appliedInvoiceFilter, { silent: true });
            loadInvoicesMetadata();
        } catch (err) {
            const msg = err?.message || 'Failed to generate credit note.';
            if (/exceed|invoice total|balance/i.test(msg)) {
                fetchCreditNotesData(appliedInvoiceFilter, { silent: true });
                loadInvoicesMetadata();
            }
            setCreateFormError(msg);
        } finally {
            setSubmittingCreate(false);
        }
    };

    // ── Lookup by Number (GET /api/v1/credit-notes/by-number/{credit_note_no}) ──
    const handleLookupByNumber = async (numberToLookup) => {
        const cleanNo = (numberToLookup || searchTerm).trim();
        if (!cleanNo) {
            showAlert('Please enter a Credit Note number to lookup.', 'info');
            return;
        }
        setLookupLoading(true);
        try {
            const note = await getCreditNoteByNumber(cleanNo);
            if (note) {
                showAlert(`Found Credit Note: ${note.credit_note_no || note.credit_note_number || cleanNo}`, 'success');
                setSelectedCreditNote(note);
                setShowDetailModal(true);
                setCreditNotes((prev) => {
                    const exists = prev.some((n) => n.id === note.id || n.credit_note_no === note.credit_note_no);
                    return exists ? prev : [note, ...prev];
                });
            } else {
                showAlert(`Credit Note "${cleanNo}" was not found on server.`, 'error');
            }
        } catch (err) {
            showAlert(err.message || 'Error looking up credit note by number.', 'error');
        } finally {
            setLookupLoading(false);
        }
    };

    // ── Validate at POS Checkout (POST /api/v1/credit-notes/validate) ───────
    const handleOpenValidateModal = (prefillNo = '') => {
        setValidateForm({
            credit_note_no: prefillNo || '',
            bill_amount: '',
        });
        setValidateResult(null);
        setValidateError('');
        setShowValidateModal(true);
    };

    const handleValidateSubmit = async (e) => {
        e.preventDefault();
        const cleanNo = validateForm.credit_note_no.trim();
        const billAmt = Number(validateForm.bill_amount);

        if (!cleanNo) {
            setValidateError('Credit Note number is required.');
            return;
        }
        if (isNaN(billAmt) || billAmt <= 0) {
            setValidateError('Please enter a valid bill amount greater than 0.');
            return;
        }

        setValidating(true);
        setValidateError('');
        setValidateResult(null);
        try {
            const res = await validateCreditNote(cleanNo, billAmt);
            setValidateResult(res);
            showAlert(`Validation response received for ${cleanNo}`, 'success');
        } catch (err) {
            setValidateError(err.message || 'Validation failed.');
        } finally {
            setValidating(false);
        }
    };

    // ── Redeem Credit Note towards Bill (POST /api/v1/credit-notes/redeem) ───
    const handleOpenRedeemModal = (cn) => {
        if (availableInvoices.length === 0) {
            loadInvoicesMetadata();
        }
        const rawNo = cn?.credit_note_no || cn?.credit_note_number || '';
        const rawAmt = cn?.refund_amount || cn?.amount || '';
        setRedeemTargetNote(cn || null);
        setRedeemForm({
            credit_note_no: rawNo,
            amount_to_redeem: rawAmt,
            invoice_id: '',
            notes: `Redeemed towards counter checkout`,
        });
        setRedeemError('');
        setShowRedeemModal(true);
    };

    const handleRedeemSubmit = async (e) => {
        e.preventDefault();
        const cleanNo = redeemForm.credit_note_no.trim();
        const amt = Number(redeemForm.amount_to_redeem);

        if (!cleanNo) {
            setRedeemError('Credit Note number is required.');
            return;
        }
        if (isNaN(amt) || amt <= 0) {
            setRedeemError('Please enter a positive amount to redeem.');
            return;
        }

        const rawTargetInv = String(redeemForm.invoice_id || '').trim();
        const matchedTargetInv = rawTargetInv ? invoicesMap[rawTargetInv] : null;
        const resolvedTargetInvoiceId = matchedTargetInv?.id
            || (rawTargetInv && /^\d+$/.test(rawTargetInv) ? Number(rawTargetInv) : undefined);

        setSubmittingRedeem(true);
        setRedeemError('');
        try {
            const redeemRes = await redeemCreditNote({
                credit_note_no: cleanNo,
                amount_to_redeem: amt,
                invoice_id: resolvedTargetInvoiceId,
                notes: redeemForm.notes || undefined,
            });

            const nextStatus = redeemRes?.status || redeemRes?.credit_note_status || 'adjusted';
            setCreditNotes((prev) =>
                prev.map((n) => {
                    const noteNo = n.credit_note_no || n.credit_note_number;
                    if (noteNo !== cleanNo) return n;
                    const updatedBalance = redeemRes?.remaining_balance ?? redeemRes?.balance_amount;
                    return {
                        ...n,
                        status: nextStatus,
                        ...(updatedBalance !== undefined ? { balance_amount: updatedBalance } : {}),
                    };
                })
            );

            showAlert(`Credit Note ${cleanNo} redeemed successfully!`, 'success');
            setShowRedeemModal(false);
            fetchCreditNotesData(appliedInvoiceFilter, { silent: true });
        } catch (err) {
            setRedeemError(err.message || 'Failed to redeem credit note.');
        } finally {
            setSubmittingRedeem(false);
        }
    };

    // ── Refund / Cash Payout Handlers (POST /api/v1/payments) ────────────────
    const handleOpenPayoutModal = (cn) => {
        setPayoutTargetNote(cn || null);
        const rawAmt = cn?.refund_amount || cn?.amount || '';
        setPayoutForm({
            payout_method: 'cash',
            amount: rawAmt ? String(rawAmt) : '',
            reference: `REFUND-${cn?.credit_note_no || Date.now()}`,
            notes: `Cash/bank refund payout for Credit Note ${cn?.credit_note_no}`,
        });
        setPayoutError('');
        setShowPayoutModal(true);
    };

    const handlePayoutSubmit = async (e) => {
        e.preventDefault();
        if (!payoutTargetNote) return;
        const amt = Number(payoutForm.amount);
        if (isNaN(amt) || amt <= 0) {
            setPayoutError('Please enter a positive payout amount.');
            return;
        }
        setSubmittingPayout(true);
        setPayoutError('');
        try {
            let linkedInv = invoicesMap[payoutTargetNote.invoice_id];
            if (!linkedInv?.order_id && payoutTargetNote.invoice_id) {
                linkedInv = await getInvoiceById(payoutTargetNote.invoice_id).catch(() => linkedInv);
            }
            const orderId = Number(payoutTargetNote.order_id || linkedInv?.order_id || payoutTargetNote.invoice_id || payoutTargetNote.id || 1);
            // 1. Record refund payout in backend payments ledger
            await createPayment({
                order_id: orderId,
                payment_method: payoutForm.payout_method.toLowerCase(),
                amount: amt,
                transaction_id: payoutForm.reference.trim() || undefined,
            });

            // 2. Mark credit note as redeemed/adjusted on backend
            const cleanNo = payoutTargetNote.credit_note_no;
            const redeemRes = await redeemCreditNote({
                credit_note_no: cleanNo,
                amount_to_redeem: amt,
                invoice_id: payoutTargetNote.invoice_id || undefined,
                notes: payoutForm.notes || 'Refund payout disbursed to customer',
            });

            const nextStatus = redeemRes?.status || redeemRes?.credit_note_status || 'adjusted';
            setCreditNotes((prev) =>
                prev.map((n) => {
                    const noteNo = n.credit_note_no || n.credit_note_number;
                    return noteNo === cleanNo ? { ...n, status: nextStatus } : n;
                })
            );

            showAlert(`Refund payout of ₹${amt.toLocaleString('en-IN', { minimumFractionDigits: 2 })} recorded successfully via ${payoutForm.payout_method.toUpperCase()}!`, 'success');
            setShowPayoutModal(false);
            fetchCreditNotesData(appliedInvoiceFilter, { silent: true });
        } catch (err) {
            setPayoutError(err?.message || 'Failed to record refund payout on server.');
        } finally {
            setSubmittingPayout(false);
        }
    };

    // ── Currency and Date formatters ─────────────────────────────────────────
    const formatCurrency = (val) => formatExactCurrency(val);

    const formatDateOnly = (isoString) => {
        if (!isoString) return '—';
        try {
            const date = new Date(isoString);
            if (isNaN(date.getTime())) return String(isoString);
            return date.toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
            });
        } catch (_) {
            return isoString;
        }
    };

    const formatDate = (isoString) => {
        if (!isoString) return '—';
        try {
            const date = new Date(isoString);
            return date.toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
            });
        } catch (_) {
            return isoString;
        }
    };

    return (
        <BillingPageShell>
            {/* Top Toast Alert Banner */}
            {alertMsg && (
                <div
                    style={{
                        position: 'fixed',
                        top: 24,
                        right: 28,
                        zIndex: 9999,
                        background: alertMsg.type === 'error' ? '#ef4444' : alertMsg.type === 'info' ? '#3b82f6' : '#10b981',
                        color: '#fff',
                        padding: '12px 20px',
                        borderRadius: 10,
                        boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        fontWeight: 600,
                        fontSize: 13,
                        animation: 'fadeIn 0.2s ease',
                    }}
                >
                    {alertMsg.type === 'error' ? <BsXCircleFill size={16} /> : <BsCheckCircleFill size={16} />}
                    <span>{alertMsg.text}</span>
                    <button
                        onClick={() => setAlertMsg(null)}
                        style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: 0, marginLeft: 8 }}
                    >
                        <BsX size={18} />
                    </button>
                </div>
            )}

            {/* ── Standardized Page Header ── */}
            <BillingPageHeader
                icon={<BsFileEarmarkMinus />}
                iconBg="linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)"
                title="Credit Notes"
                subtitle="Credit Note management, refund allocations, and Credit Note PDF exports"
                actions={
                    <>
                        <button
                            type="button"
                            onClick={() => handleOpenValidateModal()}
                            className="bgst-btn-secondary"
                            style={{
                                color: '#4f46e5',
                                borderColor: '#c7d2fe',
                                background: '#eef2ff',
                            }}
                            title="Validate Credit Note at POS Checkout"
                        >
                            <BsShieldCheck size={14} /> Validate at POS
                        </button>
                        <button
                            type="button"
                            onClick={handleOpenCreateModal}
                            className="bgst-btn-primary"
                        >
                            <BsPlus size={16} /> Create Credit Note
                        </button>
                    </>
                }
            />

            {/* ── Standardized KPI Summary Cards (Minimal, No subtitles) ── */}
            <BillingKpiGrid columns={4}>
                <BillingKpiCard
                    title="Total Credit Issued"
                    value={formatCompactCurrency(kpiStats.totalCredited)}
                    tooltip={formatCurrency(kpiStats.totalCredited)}
                    icon={<BsReceiptCutoff />}
                    iconBg="#eef2ff"
                    iconColor="#4f46e5"
                />
                <BillingKpiCard
                    title="Total Notes Count"
                    value={kpiStats.totalNotes}
                    valueColor="#059669"
                    icon={<BsCheck2Circle />}
                    iconBg="#ecfdf5"
                    iconColor="#059669"
                />
                <BillingKpiCard
                    title="Total GST Adjusted"
                    value={formatCompactCurrency(kpiStats.totalGstAdjusted)}
                    tooltip={formatCurrency(kpiStats.totalGstAdjusted)}
                    valueColor="#0ea5e9"
                    icon={<BsPercent />}
                    iconBg="#f0f9ff"
                    iconColor="#0ea5e9"
                />
                <BillingKpiCard
                    title="Average Note Value"
                    value={formatCompactCurrency(kpiStats.avgNoteValue)}
                    tooltip={formatCurrency(kpiStats.avgNoteValue)}
                    valueColor="#a855f7"
                    icon={<BsCurrencyRupee />}
                    iconBg="#fdf4ff"
                    iconColor="#a855f7"
                />
            </BillingKpiGrid>

            {/* =================================================================
               SEARCH & FILTERS + CREDIT NOTES TABLE (Matching Invoice Page)
               ================================================================= */}
            <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, overflow: 'visible', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                {/* Search & Filters Toolbar */}
                <div style={{ padding: '10px 16px', borderBottom: '1px solid #f3f4f6' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div className="bgst-toolbar-row">
                            {/* Unified Smart Search: table filtering + direct ID lookup */}
                            <div className="bgst-search-box">
                                <div style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'center' }}>
                                    <BsSearch size={14} style={{ position: 'absolute', left: 14, color: '#94a3b8', pointerEvents: 'none' }} />
                                    <input
                                        ref={searchInputRef}
                                        id="credit-note-search-input"
                                        placeholder="Search by credit note #, invoice #, refund ref…"
                                        value={searchTerm}
                                        onChange={(e) => {
                                            setSearchTerm(e.target.value);
                                            setPage(1);
                                        }}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' && searchTerm.trim()) {
                                                handleLookupByNumber(searchTerm.trim());
                                            }
                                        }}
                                        style={{
                                            width: '100%',
                                            height: 40,
                                            padding: '0 110px 0 38px',
                                            borderRadius: 10,
                                            border: '1px solid #cbd5e1',
                                            fontSize: 13.5,
                                            outline: 'none',
                                            background: '#ffffff',
                                            color: '#0f172a',
                                            boxSizing: 'border-box',
                                        }}
                                    />
                                    {Boolean(searchTerm) && (
                                        <div style={{ position: 'absolute', right: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                                            <button
                                                type="button"
                                                id="quick-lookup-btn"
                                                onClick={() => handleLookupByNumber(searchTerm.trim())}
                                                disabled={lookupLoading}
                                                className="bgst-btn-primary"
                                                style={{ height: 28, padding: '0 8px', fontSize: 11 }}
                                                title="Direct Lookup & Open Details (Enter)"
                                            >
                                                <BsBoxArrowUpRight size={10} />
                                                {lookupLoading ? 'Finding…' : 'Quick View'}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => { setSearchTerm(''); setPage(1); }}
                                                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '0 4px', display: 'flex', alignItems: 'center' }}
                                                title="Clear search"
                                            >
                                                <BsX size={16} />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Dropdown Filters & Controls */}
                            <div className="bgst-filter-group">
                                {/* Invoice Filter Dropdown (bounded downward menu) */}
                                <div className="invoice-filter-dropdown-wrap" style={{ position: 'relative' }}>
                                    <button
                                        id="invoice-filter-select"
                                        type="button"
                                        className="bgst-filter-select"
                                        aria-haspopup="listbox"
                                        aria-expanded={invoiceDropdownOpen}
                                        onClick={() => setInvoiceDropdownOpen((prev) => !prev)}
                                        style={{
                                            minWidth: 165,
                                            maxWidth: 220,
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: 8,
                                            textAlign: 'left',
                                            borderColor: invoiceDropdownOpen ? '#4f46e5' : undefined,
                                        }}
                                    >
                                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                            {appliedInvoiceFilter
                                                ? (invoicesMap[appliedInvoiceFilter]?.invoice_number ||
                                                    availableInvoices.find((i) => String(i.id) === String(appliedInvoiceFilter))?.invoice_number ||
                                                    appliedInvoiceFilter)
                                                : 'All Invoices'}
                                        </span>
                                        <svg
                                            width="12"
                                            height="12"
                                            viewBox="0 0 12 12"
                                            fill="none"
                                            style={{
                                                flexShrink: 0,
                                                transform: invoiceDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                                                transition: 'transform 0.15s ease',
                                                color: '#64748b',
                                            }}
                                        >
                                            <path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                                        </svg>
                                    </button>
                                    {invoiceDropdownOpen && (
                                        <div
                                            role="listbox"
                                            className="custom-scrollbar"
                                            style={{
                                                position: 'absolute',
                                                top: 'calc(100% + 6px)',
                                                left: 0,
                                                minWidth: 210,
                                                maxWidth: 260,
                                                maxHeight: 240,
                                                overflowY: 'auto',
                                                background: '#ffffff',
                                                border: '1px solid #cbd5e1',
                                                borderRadius: 10,
                                                boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.14), 0 4px 10px -2px rgba(15, 23, 42, 0.06)',
                                                padding: 4,
                                                zIndex: 60,
                                            }}
                                        >
                                            <button
                                                type="button"
                                                role="option"
                                                aria-selected={!appliedInvoiceFilter}
                                                onClick={() => {
                                                    setInvoiceFilter('');
                                                    setAppliedInvoiceFilter('');
                                                    setPage(1);
                                                    setInvoiceDropdownOpen(false);
                                                    fetchCreditNotesData('');
                                                }}
                                                style={{
                                                    width: '100%',
                                                    textAlign: 'left',
                                                    padding: '7px 10px',
                                                    borderRadius: 7,
                                                    border: 'none',
                                                    background: !appliedInvoiceFilter ? '#eef2ff' : 'transparent',
                                                    color: !appliedInvoiceFilter ? '#4338ca' : '#334155',
                                                    fontSize: 13,
                                                    fontWeight: !appliedInvoiceFilter ? 700 : 500,
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                All Invoices
                                            </button>
                                            {availableInvoices.map((inv) => {
                                                const label = inv.invoice_number || `Invoice ${inv.id}`;
                                                const isSelected = String(appliedInvoiceFilter) === String(inv.id);
                                                return (
                                                    <button
                                                        key={inv.id}
                                                        type="button"
                                                        role="option"
                                                        aria-selected={isSelected}
                                                        title={label}
                                                        onClick={() => {
                                                            const val = String(inv.id);
                                                            setInvoiceFilter(val);
                                                            setAppliedInvoiceFilter(val);
                                                            setPage(1);
                                                            setInvoiceDropdownOpen(false);
                                                            fetchCreditNotesData(val);
                                                        }}
                                                        style={{
                                                            width: '100%',
                                                            textAlign: 'left',
                                                            padding: '7px 10px',
                                                            borderRadius: 7,
                                                            border: 'none',
                                                            background: isSelected ? '#eef2ff' : 'transparent',
                                                            color: isSelected ? '#4338ca' : '#334155',
                                                            fontSize: 13,
                                                            fontWeight: isSelected ? 700 : 500,
                                                            cursor: 'pointer',
                                                            overflow: 'hidden',
                                                            textOverflow: 'ellipsis',
                                                            whiteSpace: 'nowrap',
                                                        }}
                                                        onMouseEnter={(e) => { if (!isSelected) e.currentTarget.style.background = '#f8fafc'; }}
                                                        onMouseLeave={(e) => { if (!isSelected) e.currentTarget.style.background = 'transparent'; }}
                                                    >
                                                        {label}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                {/* Sort Selector */}
                                <select
                                    id="sort-select"
                                    className="bgst-filter-select"
                                    value={sortBy}
                                    onChange={(e) => { setSortBy(e.target.value); setPage(1); }}
                                    style={{ minWidth: 140 }}
                                >
                                    <option value="newest">Newest First</option>
                                    <option value="oldest">Oldest First</option>
                                    <option value="amount_high">Highest Amount</option>
                                    <option value="amount_low">Lowest Amount</option>
                                </select>

                                {/* Expandable Advanced Filters Toggle */}
                                <button
                                    id="toggle-advanced-filters-btn"
                                    type="button"
                                    onClick={() => setShowAdvancedFilters((prev) => !prev)}
                                    className="bgst-btn-secondary"
                                    style={{
                                        height: 40,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        borderColor: showAdvancedFilters ? '#4f46e5' : undefined,
                                        color: showAdvancedFilters ? '#4f46e5' : undefined,
                                    }}
                                >
                                    <BsSliders size={13} />
                                    {showAdvancedFilters ? 'Hide Filters' : 'More Filters'}
                                </button>

                                {/* Clear Filters Button */}
                                {(searchTerm || appliedInvoiceFilter || invoiceFilter || dateFromFilter || dateToFilter || minAmountFilter || maxAmountFilter) && (
                                    <button
                                        id="reset-filters-btn"
                                        type="button"
                                        onClick={() => {
                                            setSearchTerm('');
                                            setInvoiceFilter('');
                                            setAppliedInvoiceFilter('');
                                            setDateFromFilter('');
                                            setDateToFilter('');
                                            setMinAmountFilter('');
                                            setMaxAmountFilter('');
                                            setPage(1);
                                            fetchCreditNotesData('');
                                        }}
                                        className="bgst-btn-secondary"
                                        style={{ color: '#ef4444', borderColor: '#fca5a5', height: 40 }}
                                    >
                                        <BsX size={14} /> Clear Filters
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Expandable Advanced Filters */}
                        {showAdvancedFilters && (
                            <div
                                style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                                    gap: 12,
                                    background: '#f8fafc',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: 10,
                                    padding: '14px 16px',
                                    animation: 'slideDown 0.2s ease',
                                }}
                            >
                                <div>
                                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>
                                        Direct Invoice ID / Number
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="e.g. 1001 or INV-2026-001"
                                        value={invoiceFilter}
                                        onChange={(e) => setInvoiceFilter(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                handleApplyInvoiceFilter(e);
                                            }
                                        }}
                                        style={{ width: '100%', padding: '7px 10px', fontSize: 12, borderRadius: 6, border: '1px solid #cbd5e1' }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>
                                        Date From
                                    </label>
                                    <input
                                        type="date"
                                        value={dateFromFilter}
                                        onChange={(e) => { setDateFromFilter(e.target.value); setPage(1); }}
                                        style={{ width: '100%', padding: '7px 10px', fontSize: 12, borderRadius: 6, border: '1px solid #cbd5e1' }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>
                                        Date To
                                    </label>
                                    <input
                                        type="date"
                                        value={dateToFilter}
                                        onChange={(e) => { setDateToFilter(e.target.value); setPage(1); }}
                                        style={{ width: '100%', padding: '7px 10px', fontSize: 12, borderRadius: 6, border: '1px solid #cbd5e1' }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>
                                        Min Amount (₹)
                                    </label>
                                    <input
                                        type="number"
                                        placeholder="e.g. 500"
                                        value={minAmountFilter}
                                        onChange={(e) => { setMinAmountFilter(e.target.value); setPage(1); }}
                                        style={{ width: '100%', padding: '7px 10px', fontSize: 12, borderRadius: 6, border: '1px solid #cbd5e1' }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>
                                        Max Amount (₹)
                                    </label>
                                    <input
                                        type="number"
                                        placeholder="e.g. 5000"
                                        value={maxAmountFilter}
                                        onChange={(e) => { setMaxAmountFilter(e.target.value); setPage(1); }}
                                        style={{ width: '100%', padding: '7px 10px', fontSize: 12, borderRadius: 6, border: '1px solid #cbd5e1' }}
                                    />
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Fetch Error Banner with Retry */}
                {fetchError && (
                    <div
                        style={{
                            margin: '10px 16px 0',
                            background: '#fef2f2',
                            border: '1px solid #fecaca',
                            borderRadius: 8,
                            padding: '10px 14px',
                            color: '#b91c1c',
                            fontSize: 12,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <BsExclamationCircleFill size={14} />
                            <span>{fetchError}</span>
                        </div>
                        <button
                            onClick={() => fetchCreditNotesData(appliedInvoiceFilter)}
                            className="adm-btn-secondary"
                            style={{ padding: '4px 10px', fontSize: 11, borderColor: '#fca5a5', color: '#b91c1c' }}
                        >
                            Retry Fetch
                        </button>
                    </div>
                )}

                {/* Credit Notes Table (Matching Invoice Page) */}
                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                        <thead>
                            <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                <th style={{ padding: '9px 8px', width: 55, textAlign: 'center' }}>Sr. No.</th>
                                <th style={{ padding: '9px 14px' }}>Credit Note #</th>
                                <th style={{ padding: '9px 14px' }}>Original Invoice</th>
                                <th style={{ padding: '9px 14px' }}>Refund Ref</th>
                                <th style={{ padding: '9px 14px', width: 125, minWidth: 125, maxWidth: 125, textAlign: 'right', whiteSpace: 'nowrap' }}>Refund Amount</th>
                                <th style={{ padding: '9px 12px', width: 85, minWidth: 85, maxWidth: 85, textAlign: 'right', whiteSpace: 'nowrap' }}>CGST</th>
                                <th style={{ padding: '9px 12px', width: 85, minWidth: 85, maxWidth: 85, textAlign: 'right', whiteSpace: 'nowrap' }}>SGST</th>
                                <th style={{ padding: '9px 12px', width: 85, minWidth: 85, maxWidth: 85, textAlign: 'right', whiteSpace: 'nowrap' }}>IGST</th>
                                <th style={{ padding: '9px 12px', width: 95, minWidth: 95, maxWidth: 95, textAlign: 'right', whiteSpace: 'nowrap' }}>Total GST</th>
                                <th style={{ padding: '9px 14px' }}>Date Issued</th>
                                <th style={{ padding: '9px 14px' }}>Status</th>
                                <th style={{ padding: '9px 14px', textAlign: 'center' }}>Available Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr>
                                    <td colSpan="12" style={{ padding: '36px 20px', textAlign: 'center', color: '#6b7280' }}>
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                                            <BsArrowClockwise size={24} className="spin" style={{ color: '#6366f1' }} />
                                            <span>Loading backend credit notes...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : paginatedCreditNotes.length === 0 ? (
                                <tr>
                                    <td colSpan="12" style={{ padding: '48px 20px', textAlign: 'center' }}>
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                                            <div
                                                style={{
                                                    width: 50,
                                                    height: 50,
                                                    borderRadius: '50%',
                                                    background: '#f3f4f6',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    color: '#9ca3af',
                                                    fontSize: 22,
                                                }}
                                            >
                                                <BsReceiptCutoff />
                                            </div>
                                            <p style={{ fontWeight: 700, color: '#374151', margin: 0, fontSize: 14 }}>
                                                No Credit Notes Found
                                            </p>
                                            <p style={{ color: '#6b7280', fontSize: 12.5, margin: 0, maxWidth: 380 }}>
                                                {searchTerm || appliedInvoiceFilter
                                                    ? 'No credit notes match the specified search or filter criteria.'
                                                    : 'No credit notes have been generated for this store/tenant yet.'}
                                            </p>
                                            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 }}>
                                                {appliedInvoiceFilter ? (
                                                    <button
                                                        onClick={handleClearInvoiceFilter}
                                                        style={{
                                                            padding: '6px 14px',
                                                            background: '#6366f1',
                                                            color: '#fff',
                                                            border: 'none',
                                                            borderRadius: 6,
                                                            fontSize: 12,
                                                            fontWeight: 600,
                                                            cursor: 'pointer',
                                                        }}
                                                    >
                                                        Clear Filter
                                                    </button>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={handleOpenCreateModal}
                                                        style={{
                                                            padding: '7px 16px',
                                                            background: '#6366f1',
                                                            color: '#fff',
                                                            border: 'none',
                                                            borderRadius: 6,
                                                            fontSize: 12.5,
                                                            fontWeight: 600,
                                                            cursor: 'pointer',
                                                        }}
                                                    >
                                                        <BsPlus size={16} /> Create First Credit Note
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                paginatedCreditNotes.map((cn, idx) => {
                                    const serialNumber = (page - 1) * pageSize + idx + 1;
                                    const linkedInvoice = invoicesMap[cn.invoice_id];
                                    const cgstNum = parseFloat(cn.cgst_amount) || 0;
                                    const sgstNum = parseFloat(cn.sgst_amount) || 0;
                                    const igstNum = parseFloat(cn.igst_amount) || 0;
                                    const totalGst = Number(cn.gst_amount ?? cn.tax_amount ?? (cgstNum + sgstNum + igstNum));
                                    const isAdjusted = ['adjusted', 'redeemed', 'cancelled', 'void'].includes(String(cn.status || '').toLowerCase());

                                    return (
                                        <tr
                                            key={cn.id}
                                            style={{
                                                borderBottom: '1px solid #f3f4f6',
                                                transition: 'background 0.15s ease',
                                            }}
                                            onMouseEnter={(e) => (e.currentTarget.style.background = '#f9fafb')}
                                            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                                        >
                                            {/* Sr. No. */}
                                            <td style={{ padding: '9px 8px', textAlign: 'center', color: '#6b7280', fontWeight: 600, fontSize: 12, width: 55 }}>
                                                {serialNumber}
                                            </td>

                                            {/* Credit Note Number */}
                                            <td style={{ padding: '9px 14px' }}>
                                                <button
                                                    type="button"
                                                    onClick={() => handleViewDetails(cn.id)}
                                                    title="View Credit Note details"
                                                    style={{
                                                        background: 'none',
                                                        border: 'none',
                                                        padding: 0,
                                                        fontWeight: 700,
                                                        color: '#4f46e5',
                                                        letterSpacing: '-0.01em',
                                                        fontSize: 13,
                                                        cursor: 'pointer',
                                                        textAlign: 'left',
                                                    }}
                                                    onMouseEnter={e => { e.currentTarget.style.color = '#3730a3'; }}
                                                    onMouseLeave={e => { e.currentTarget.style.color = '#4f46e5'; }}
                                                >
                                                    {cn.credit_note_no}
                                                </button>
                                            </td>

                                            {/* Original Invoice */}
                                            <td style={{ padding: '9px 14px' }}>
                                                {cn.invoice_id ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenInvoiceModal(cn.invoice_id)}
                                                        title="View Original Invoice details & line items"
                                                        style={{
                                                            background: 'none',
                                                            border: 'none',
                                                            padding: 0,
                                                            fontWeight: 600,
                                                            color: '#1e293b',
                                                            fontSize: 13,
                                                            cursor: 'pointer',
                                                            textAlign: 'left',
                                                            transition: 'color 0.15s ease',
                                                        }}
                                                        onMouseEnter={e => { e.currentTarget.style.color = '#4f46e5'; }}
                                                        onMouseLeave={e => { e.currentTarget.style.color = '#1e293b'; }}
                                                    >
                                                        {linkedInvoice?.invoice_number ? linkedInvoice.invoice_number : cn.invoice_id}
                                                    </button>
                                                ) : (
                                                    <span style={{ fontWeight: 600, color: '#64748b', fontSize: 13 }}>—</span>
                                                )}
                                            </td>

                                            {/* Refund Ref */}
                                            <td style={{ padding: '9px 14px' }}>
                                                {cn.refund_id ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenRefundModal(cn.refund_id)}
                                                        title={`Inspect Refund ${cn.refund_id} status & receipt`}
                                                        style={{
                                                            background: '#f1f5f9',
                                                            color: '#475569',
                                                            border: '1px solid #e2e8f0',
                                                            padding: '3px 9px',
                                                            borderRadius: 6,
                                                            fontSize: 11,
                                                            fontWeight: 600,
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            transition: 'all 0.15s ease',
                                                        }}
                                                        onMouseEnter={e => {
                                                            e.currentTarget.style.background = '#eef2ff';
                                                            e.currentTarget.style.color = '#4338ca';
                                                            e.currentTarget.style.borderColor = '#c7d2fe';
                                                        }}
                                                        onMouseLeave={e => {
                                                            e.currentTarget.style.background = '#f1f5f9';
                                                            e.currentTarget.style.color = '#475569';
                                                            e.currentTarget.style.borderColor = '#e2e8f0';
                                                        }}
                                                    >
                                                        {cn.refund_id}
                                                    </button>
                                                ) : (
                                                    <span style={{ fontSize: 11, color: '#94a3b8' }}>—</span>
                                                )}
                                            </td>

                                            {/* Refund Amount */}
                                            <td
                                                title={formatCurrency(cn.refund_amount)}
                                                style={{ padding: '9px 14px', width: 125, minWidth: 125, maxWidth: 125, ...COMPACT_AMOUNT_CELL_STYLE }}
                                            >
                                                <span style={{ fontWeight: 700, color: '#0f172a', fontSize: 13 }}>
                                                    {formatCompactCurrency(cn.refund_amount)}
                                                </span>
                                            </td>

                                            {/* CGST */}
                                            <td
                                                title={formatCurrency(cgstNum)}
                                                style={{ padding: '9px 12px', width: 85, minWidth: 85, maxWidth: 85, ...COMPACT_AMOUNT_CELL_STYLE }}
                                            >
                                                <span style={{ fontWeight: 500, color: '#475569', fontSize: 12 }}>
                                                    {formatCompactCurrency(cgstNum)}
                                                </span>
                                            </td>

                                            {/* SGST */}
                                            <td
                                                title={formatCurrency(sgstNum)}
                                                style={{ padding: '9px 12px', width: 85, minWidth: 85, maxWidth: 85, ...COMPACT_AMOUNT_CELL_STYLE }}
                                            >
                                                <span style={{ fontWeight: 500, color: '#475569', fontSize: 12 }}>
                                                    {formatCompactCurrency(sgstNum)}
                                                </span>
                                            </td>

                                            {/* IGST */}
                                            <td
                                                title={formatCurrency(igstNum)}
                                                style={{ padding: '9px 12px', width: 85, minWidth: 85, maxWidth: 85, ...COMPACT_AMOUNT_CELL_STYLE }}
                                            >
                                                <span style={{ fontWeight: 500, color: '#475569', fontSize: 12 }}>
                                                    {formatCompactCurrency(igstNum)}
                                                </span>
                                            </td>

                                            {/* Total GST */}
                                            <td
                                                title={formatCurrency(totalGst)}
                                                style={{ padding: '9px 12px', width: 95, minWidth: 95, maxWidth: 95, ...COMPACT_AMOUNT_CELL_STYLE }}
                                            >
                                                <span style={{ fontWeight: 600, color: '#0ea5e9', fontSize: 12 }}>
                                                    {formatCompactCurrency(totalGst)}
                                                </span>
                                            </td>

                                            {/* Date Issued */}
                                            <td style={{ padding: '9px 14px', color: '#475569', fontSize: 12, whiteSpace: 'nowrap' }}>
                                                {formatDateOnly(cn.created_at)}
                                            </td>

                                            {/* Status */}
                                            <td style={{ padding: '9px 14px', whiteSpace: 'nowrap' }}>
                                                {(() => {
                                                    const rawStatus = String(cn.status || 'ISSUED').trim();
                                                    const normalized = rawStatus.toLowerCase();
                                                    const isVoid = ['cancelled', 'void', 'expired'].includes(normalized);
                                                    const badgeStyle = isVoid
                                                        ? { bg: '#fef2f2', border: '#fecaca', color: '#dc2626' }
                                                        : isAdjusted
                                                            ? { bg: '#eef2ff', border: '#c7d2fe', color: '#4338ca' }
                                                            : { bg: '#ecfdf5', border: '#a7f3d0', color: '#059669' };
                                                    return (
                                                        <span
                                                            style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                padding: '3px 8px',
                                                                borderRadius: 999,
                                                                fontSize: 11,
                                                                fontWeight: 700,
                                                                textTransform: 'uppercase',
                                                                letterSpacing: '0.03em',
                                                                background: badgeStyle.bg,
                                                                border: `1px solid ${badgeStyle.border}`,
                                                                color: badgeStyle.color,
                                                            }}
                                                        >
                                                            {rawStatus}
                                                        </span>
                                                    );
                                                })()}
                                            </td>

                                            {/* Available Actions (Matching Invoice Page) */}
                                            <td style={{ padding: '9px 14px', textAlign: 'center', position: 'relative' }}>
                                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, justifyContent: 'center' }}>
                                                    {/* 1. View Details */}
                                                    <button
                                                        id={`btn-view-${cn.id}`}
                                                        type="button"
                                                        onClick={() => handleViewDetails(cn.id)}
                                                        title="View Credit Note Details"
                                                        style={{
                                                            width: 28,
                                                            height: 28,
                                                            borderRadius: 6,
                                                            border: '1px solid #e5e7eb',
                                                            background: '#ffffff',
                                                            color: '#4f46e5',
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            transition: 'all 0.15s ease',
                                                        }}
                                                        onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
                                                        onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#e5e7eb'; }}
                                                    >
                                                        <BsEye size={13} />
                                                    </button>

                                                    {/* 2. Print / Preview Thermal Slip & PDF */}
                                                    <button
                                                        id={`btn-thermal-${cn.id}`}
                                                        type="button"
                                                        onClick={() => handleThermalSlip(cn.id, cn.credit_note_no || cn.credit_note_number)}
                                                        title="Preview & Print Credit Note"
                                                        style={{
                                                            width: 28,
                                                            height: 28,
                                                            borderRadius: 6,
                                                            border: '1px solid #e5e7eb',
                                                            background: '#ffffff',
                                                            color: '#2563eb',
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            transition: 'all 0.15s ease',
                                                        }}
                                                        onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
                                                        onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#e5e7eb'; }}
                                                    >
                                                        <BsPrinter size={13} />
                                                    </button>

                                                    {/* 3. More Actions Dropdown Menu */}
                                                    <div className="action-dropdown-wrap" style={{ position: 'relative', display: 'inline-block' }}>
                                                        <button
                                                            id={`btn-more-${cn.id}`}
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                if (openActionMenuId === cn.id) {
                                                                    closeActionMenu();
                                                                } else {
                                                                    setOpenActionMenuId(cn.id);
                                                                    setActionMenuAnchor(e.currentTarget);
                                                                }
                                                            }}
                                                            title="More Actions"
                                                            style={{
                                                                width: 28,
                                                                height: 28,
                                                                borderRadius: 6,
                                                                border: '1px solid #e5e7eb',
                                                                background: openActionMenuId === cn.id ? '#f1f5f9' : '#ffffff',
                                                                color: '#475569',
                                                                cursor: 'pointer',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                transition: 'all 0.15s ease',
                                                            }}
                                                            onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
                                                            onMouseLeave={e => { e.currentTarget.style.background = openActionMenuId === cn.id ? '#f1f5f9' : '#ffffff'; e.currentTarget.style.borderColor = '#e5e7eb'; }}
                                                        >
                                                            <BsThreeDotsVertical size={13} />
                                                        </button>

                                                        <BillingActionMenu
                                                            isOpen={openActionMenuId === cn.id}
                                                            anchorEl={actionMenuAnchor}
                                                            onClose={closeActionMenu}
                                                            minWidth={230}
                                                        >
                                                                <div style={{ padding: '6px 14px', fontSize: 10, fontWeight: 700, color: '#94a3b8', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                                                                    Credit Note Actions
                                                                </div>

                                                                {/* Validate at POS */}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        closeActionMenu();
                                                                        handleOpenValidateModal(cn.credit_note_no);
                                                                    }}
                                                                    style={{
                                                                        width: '100%',
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        gap: 10,
                                                                        padding: '8px 14px',
                                                                        background: 'none',
                                                                        border: 'none',
                                                                        fontSize: 12,
                                                                        color: '#334155',
                                                                        cursor: 'pointer',
                                                                        textAlign: 'left',
                                                                    }}
                                                                    onMouseEnter={(e) => e.currentTarget.style.background = '#f8fafc'}
                                                                    onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                                                                >
                                                                    <BsShieldCheck size={14} color="#6366f1" />
                                                                    <span>Validate at POS Checkout</span>
                                                                </button>

                                                                {/* Redeem Note */}
                                                                <button
                                                                    type="button"
                                                                    disabled={isAdjusted}
                                                                    onClick={() => {
                                                                        closeActionMenu();
                                                                        if (!isAdjusted) handleOpenRedeemModal(cn);
                                                                    }}
                                                                    style={{
                                                                        width: '100%',
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        gap: 10,
                                                                        padding: '8px 14px',
                                                                        background: 'none',
                                                                        border: 'none',
                                                                        fontSize: 12,
                                                                        color: isAdjusted ? '#94a3b8' : '#334155',
                                                                        cursor: isAdjusted ? 'not-allowed' : 'pointer',
                                                                        textAlign: 'left',
                                                                    }}
                                                                    onMouseEnter={(e) => { if (!isAdjusted) e.currentTarget.style.background = '#f8fafc'; }}
                                                                    onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                                                                >
                                                                    <BsCheck2Circle size={14} color={isAdjusted ? '#94a3b8' : '#059669'} />
                                                                    <span>{isAdjusted ? 'Already Adjusted' : 'Redeem towards Bill'}</span>
                                                                </button>

                                                                {/* Process Refund / Cash Payout (POST /api/v1/payments) */}
                                                                <button
                                                                    type="button"
                                                                    disabled={isAdjusted}
                                                                    onClick={() => {
                                                                        closeActionMenu();
                                                                        if (!isAdjusted) handleOpenPayoutModal(cn);
                                                                    }}
                                                                    style={{
                                                                        width: '100%',
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        gap: 10,
                                                                        padding: '8px 14px',
                                                                        background: 'none',
                                                                        border: 'none',
                                                                        fontSize: 12,
                                                                        color: isAdjusted ? '#94a3b8' : '#059669',
                                                                        cursor: isAdjusted ? 'not-allowed' : 'pointer',
                                                                        textAlign: 'left',
                                                                    }}
                                                                    onMouseEnter={(e) => { if (!isAdjusted) e.currentTarget.style.background = '#f0fdf4'; }}
                                                                    onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                                                                >
                                                                    <BsCashStack size={14} color={isAdjusted ? '#94a3b8' : '#059669'} />
                                                                    <span>{isAdjusted ? 'Disbursed / Adjusted' : 'Process Refund Payout'}</span>
                                                                </button>

                                                                <div style={{ height: 1, background: '#f1f5f9', margin: '4px 0' }} />

                                                                {/* Download PDF */}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        closeActionMenu();
                                                                        handleDownloadPdf(cn.id);
                                                                    }}
                                                                    style={{
                                                                        width: '100%',
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        gap: 10,
                                                                        padding: '8px 14px',
                                                                        background: 'none',
                                                                        border: 'none',
                                                                        fontSize: 12,
                                                                        color: '#334155',
                                                                        cursor: 'pointer',
                                                                        textAlign: 'left',
                                                                    }}
                                                                    onMouseEnter={(e) => e.currentTarget.style.background = '#f8fafc'}
                                                                    onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                                                                >
                                                                    <BsDownload size={14} color="#2563eb" />
                                                                    <span>Download PDF</span>
                                                                </button>

                                                                {/* Preview PDF */}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        closeActionMenu();
                                                                        handlePreviewPdf(cn.id, cn.credit_note_no);
                                                                    }}
                                                                    style={{
                                                                        width: '100%',
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        gap: 10,
                                                                        padding: '8px 14px',
                                                                        background: 'none',
                                                                        border: 'none',
                                                                        fontSize: 12,
                                                                        color: '#334155',
                                                                        cursor: 'pointer',
                                                                        textAlign: 'left',
                                                                    }}
                                                                    onMouseEnter={(e) => e.currentTarget.style.background = '#f8fafc'}
                                                                    onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                                                                >
                                                                    <BsFileEarmarkPdf size={14} color="#059669" />
                                                                    <span>Preview Branded PDF</span>
                                                                </button>
                                                        </BillingActionMenu>
                                                    </div>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Standardized Billing Pagination */}
                <BillingPagination
                    page={page}
                    pageSize={pageSize}
                    totalCount={filteredCreditNotes.length}
                    onPageChange={setPage}
                    onPageSizeChange={(sz) => { setPageSize(sz); setPage(1); }}
                    pageSizeOptions={[10, 20, 50, 100]}
                />
            </div>

            {/* ── CREATE CREDIT NOTE MODAL ─────────────────────────────────────── */}
            {showCreateModal && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(17, 24, 39, 0.6)',
                        backdropFilter: 'blur(3px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 1000,
                        padding: 16,
                    }}
                >
                    <div
                        style={{
                            background: '#fff',
                            borderRadius: 14,
                            width: '100%',
                            maxWidth: 540,
                            maxHeight: 'calc(100vh - 40px)',
                            display: 'flex',
                            flexDirection: 'column',
                            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                            overflow: 'hidden',
                        }}
                    >
                        {/* Modal Header */}
                        <div
                            style={{
                                padding: '16px 20px',
                                borderBottom: '1px solid #e5e7eb',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                background: '#fafafa',
                                flexShrink: 0,
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div
                                    style={{
                                        width: 34,
                                        height: 34,
                                        borderRadius: 8,
                                        background: '#eef2ff',
                                        color: '#6366f1',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontSize: 16,
                                    }}
                                >
                                    <BsReceiptCutoff />
                                </div>
                                <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0, color: '#111827' }}>
                                    Create Credit Note
                                </h2>
                            </div>
                            <button
                                onClick={() => setShowCreateModal(false)}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#9ca3af', padding: 4 }}
                            >
                                <BsX size={22} />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <form onSubmit={handleCreateSubmit} style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}>
                            {createFormError && (
                                <div
                                    style={{
                                        background: '#fef2f2',
                                        border: '1px solid #fecaca',
                                        borderRadius: 8,
                                        padding: '10px 14px',
                                        marginBottom: 16,
                                        fontSize: 13,
                                        color: '#991b1b',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                    }}
                                >
                                    <BsExclamationCircleFill size={15} />
                                    <span>{createFormError}</span>
                                </div>
                            )}

                            {/* Select Invoice */}
                            <div style={{ marginBottom: 16 }}>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                    Original Invoice <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                {availableInvoices.length > 0 ? (
                                    <select
                                        value={createForm.invoice_id}
                                        onChange={(e) => handleSelectInvoice(e.target.value)}
                                        required
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            borderRadius: 8,
                                            border: '1px solid #d1d5db',
                                            fontSize: 13,
                                            background: '#fff',
                                            color: '#111827',
                                            outline: 'none',
                                        }}
                                    >
                                        <option value="">-- Select an Invoice from Store --</option>
                                        {availableInvoices.map((inv) => (
                                            <option key={inv.id} value={inv.id}>
                                                {inv.invoice_number || `Invoice ${inv.id}`} — {formatCurrency(inv.total_amount)} ({inv.status || 'paid'})
                                            </option>
                                        ))}
                                    </select>
                                ) : (
                                    <div>
                                        <input
                                            type="text"
                                            placeholder="Enter real backend Invoice ID (e.g. 12)"
                                            value={createForm.invoice_id}
                                            onChange={(e) => setCreateForm({ ...createForm, invoice_id: e.target.value })}
                                            required
                                            style={{
                                                width: '100%',
                                                padding: '9px 12px',
                                                borderRadius: 8,
                                                border: '1px solid #d1d5db',
                                                fontSize: 13,
                                                outline: 'none',
                                            }}
                                        />
                                        <div style={{ marginTop: 6, fontSize: 11.5, color: '#b45309', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 6, padding: '6px 10px' }}>
                                            {loadingInvoices
                                                ? 'Loading invoices from server…'
                                                : 'No backend invoices found yet. Complete a sale in POS Billing first to generate a real invoice, or enter a valid Invoice ID.'}
                                        </div>
                                    </div>
                                )}
                                {selectedInvoiceObj && invoiceCreditSummary && (
                                    <div
                                        style={{
                                            marginTop: 8,
                                            padding: '10px 12px',
                                            background: invoiceCreditSummary.remaining <= 0 ? '#fef2f2' : '#f8fafc',
                                            border: `1px solid ${invoiceCreditSummary.remaining <= 0 ? '#fecaca' : '#e2e8f0'}`,
                                            borderRadius: 8,
                                            fontSize: 12,
                                            color: '#4b5563',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: 4,
                                        }}
                                    >
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                                            <span>Invoice Total: <strong style={{ color: '#0f172a' }}>{formatCurrency(invoiceCreditSummary.invoiceTotal)}</strong></span>
                                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                                                <span>Status: <strong style={{ textTransform: 'capitalize' }}>{selectedInvoiceObj.status}</strong></span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenInvoiceModal(selectedInvoiceObj.id)}
                                                    style={{
                                                        background: 'none',
                                                        border: 'none',
                                                        color: '#4f46e5',
                                                        fontSize: 11.5,
                                                        fontWeight: 700,
                                                        cursor: 'pointer',
                                                        padding: 0,
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 4,
                                                    }}
                                                    title="Inspect invoice line items & GST breakup"
                                                >
                                                    <BsEye size={11} /> Inspect Items
                                                </button>
                                            </div>
                                        </div>
                                        {invoiceCreditSummary.alreadyCredited > 0 && (
                                            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, paddingTop: 4, borderTop: '1px dashed #e2e8f0' }}>
                                                <span>Already Credited: <strong style={{ color: '#d97706' }}>{formatCurrency(invoiceCreditSummary.alreadyCredited)}</strong></span>
                                                <span>
                                                    Remaining Creditable:{' '}
                                                    <strong style={{ color: invoiceCreditSummary.remaining > 0 ? '#059669' : '#dc2626' }}>
                                                        {formatCurrency(invoiceCreditSummary.remaining)}
                                                    </strong>
                                                </span>
                                            </div>
                                        )}
                                        {invoiceCreditSummary.remaining <= 0 && (
                                            <div style={{ fontSize: 11.5, color: '#b91c1c', fontWeight: 600, marginTop: 2 }}>
                                                This invoice is already 100% credited (₹0.00 remaining).
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Refund Amount */}
                            {(() => {
                                const enteredAmt = parseFloat(createForm.refund_amount);
                                const hasLimit = Boolean(invoiceCreditSummary);
                                const isExhausted = hasLimit && invoiceCreditSummary.remaining <= 0;
                                const exceedsRemaining = hasLimit && !isNaN(enteredAmt) && enteredAmt > invoiceCreditSummary.remaining + 0.009;
                                const exceedsInvoiceTotal = hasLimit && !isNaN(enteredAmt) && enteredAmt > invoiceCreditSummary.invoiceTotal + 0.009;
                                const fillTarget = hasLimit ? invoiceCreditSummary.remaining : Number(selectedInvoiceObj?.total_amount || 0);
                                return (
                                    <div style={{ marginBottom: 16 }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 8, flexWrap: 'wrap' }}>
                                            <label style={{ fontSize: 12.5, fontWeight: 600, color: '#374151' }}>
                                                Refund / Credit Amount (₹) <span style={{ color: '#ef4444' }}>*</span>
                                            </label>
                                            {selectedInvoiceObj && fillTarget > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setCreateFormError('');
                                                        setCreateForm({ ...createForm, refund_amount: String(fillTarget) });
                                                    }}
                                                    style={{
                                                        background: 'none',
                                                        border: 'none',
                                                        color: '#6366f1',
                                                        fontSize: 11.5,
                                                        fontWeight: 600,
                                                        cursor: 'pointer',
                                                        padding: 0,
                                                    }}
                                                >
                                                    {invoiceCreditSummary?.alreadyCredited > 0
                                                        ? `Fill Remaining (${formatCurrency(fillTarget)})`
                                                        : `Fill Full Total (${formatCurrency(fillTarget)})`}
                                                </button>
                                            )}
                                        </div>
                                        <div style={{ position: 'relative' }}>
                                            <span style={{ position: 'absolute', left: 12, top: 9, color: '#6b7280', fontWeight: 600 }}>₹</span>
                                            <input
                                                type="number"
                                                step="0.01"
                                                placeholder="0.00"
                                                value={createForm.refund_amount}
                                                onChange={(e) => {
                                                    if (createFormError) setCreateFormError('');
                                                    setCreateForm({ ...createForm, refund_amount: e.target.value });
                                                }}
                                                required
                                                min="0.01"
                                                disabled={isExhausted}
                                                style={{
                                                    width: '100%',
                                                    padding: '9px 12px 9px 30px',
                                                    borderRadius: 8,
                                                    border: `1px solid ${exceedsRemaining ? '#ef4444' : '#d1d5db'}`,
                                                    fontSize: 13,
                                                    outline: 'none',
                                                    background: isExhausted ? '#f3f4f6' : '#fff',
                                                }}
                                            />
                                        </div>
                                        {exceedsRemaining ? (
                                            <span style={{ fontSize: 11.5, color: '#dc2626', fontWeight: 600, marginTop: 4, display: 'block' }}>
                                                {exceedsInvoiceTotal
                                                    ? `Credit amount exceeds Invoice Total (${formatCurrency(invoiceCreditSummary.invoiceTotal)}).`
                                                    : `Credit amount exceeds remaining balance (${formatCurrency(invoiceCreditSummary.remaining)} left of ${formatCurrency(invoiceCreditSummary.invoiceTotal)}).`}
                                            </span>
                                        ) : (
                                            <>
                                                <span style={{ fontSize: 11.5, color: '#6b7280', marginTop: 4, display: 'block' }}>
                                                    GST components (CGST, SGST, IGST) will be proportionately calculated and credited.
                                                </span>
                                                {selectedInvoiceObj && proportionalGstPreview && (
                                                    <div
                                                        style={{
                                                            marginTop: 8,
                                                            padding: '10px 12px',
                                                            background: '#f8fafc',
                                                            border: '1px solid #e2e8f0',
                                                            borderRadius: 8,
                                                        }}
                                                    >
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 6, flexWrap: 'wrap' }}>
                                                            <span style={{ fontSize: 11.5, fontWeight: 700, color: '#334155' }}>
                                                                Proportional GST Credit Breakup
                                                            </span>
                                                            <span style={{ fontSize: 11, fontWeight: 600, color: '#6366f1' }}>
                                                                {loadingInvoiceTax
                                                                    ? 'Loading invoice tax…'
                                                                    : proportionalGstPreview.ratio > 0
                                                                        ? `${(proportionalGstPreview.ratio * 100).toFixed(1)}% of invoice tax`
                                                                        : 'Enter amount to preview'}
                                                            </span>
                                                        </div>
                                                        <div className="bgst-grid-4">
                                                            <div style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 6, padding: '6px 8px' }}>
                                                                <div style={{ fontSize: 10.5, color: '#6b7280', fontWeight: 600 }}>CGST</div>
                                                                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a', marginTop: 2, whiteSpace: 'nowrap' }}>
                                                                    {formatCurrency(proportionalGstPreview.cgst)}
                                                                </div>
                                                            </div>
                                                            <div style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 6, padding: '6px 8px' }}>
                                                                <div style={{ fontSize: 10.5, color: '#6b7280', fontWeight: 600 }}>SGST</div>
                                                                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a', marginTop: 2, whiteSpace: 'nowrap' }}>
                                                                    {formatCurrency(proportionalGstPreview.sgst)}
                                                                </div>
                                                            </div>
                                                            <div style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 6, padding: '6px 8px' }}>
                                                                <div style={{ fontSize: 10.5, color: '#6b7280', fontWeight: 600 }}>IGST</div>
                                                                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a', marginTop: 2, whiteSpace: 'nowrap' }}>
                                                                    {formatCurrency(proportionalGstPreview.igst)}
                                                                </div>
                                                            </div>
                                                            <div style={{ background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: 6, padding: '6px 8px' }}>
                                                                <div style={{ fontSize: 10.5, color: '#4338ca', fontWeight: 600 }}>Total GST</div>
                                                                <div style={{ fontSize: 12.5, fontWeight: 800, color: '#4338ca', marginTop: 2, whiteSpace: 'nowrap' }}>
                                                                    {formatCurrency(proportionalGstPreview.totalTax)}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                            </>
                                        )}
                                    </div>
                                );
                            })()}

                            {/* Reason Field */}
                            <div style={{ marginBottom: 16 }}>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                    Reason for Credit Note <span style={{ fontSize: 11.5, color: '#9ca3af', fontWeight: 400 }}>(optional, min 3 chars)</span>
                                </label>
                                <textarea
                                    rows="2"
                                    placeholder="e.g. Defective item returned by customer; price difference adjusted."
                                    value={createForm.reason}
                                    onChange={(e) => setCreateForm({ ...createForm, reason: e.target.value })}
                                    maxLength="500"
                                    style={{
                                        width: '100%',
                                        padding: '9px 12px',
                                        borderRadius: 8,
                                        border: '1px solid #d1d5db',
                                        fontSize: 13,
                                        resize: 'vertical',
                                        outline: 'none',
                                    }}
                                />
                                {/* Quick reason suggestion chips */}
                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                                    {[
                                        'Goods Return / Defective',
                                        'Post-Sale Discount',
                                        'Invoice Amount Error',
                                        'Order Cancelled',
                                    ].map((chip) => (
                                        <button
                                            key={chip}
                                            type="button"
                                            onClick={() => setCreateForm({ ...createForm, reason: chip })}
                                            style={{
                                                background: '#f3f4f6',
                                                border: '1px solid #e5e7eb',
                                                borderRadius: 12,
                                                padding: '2px 8px',
                                                fontSize: 11,
                                                color: '#4b5563',
                                                cursor: 'pointer',
                                            }}
                                        >
                                            + {chip}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Refund Method & Validity Period */}
                            <div className="bgst-grid-2" style={{ marginBottom: 16 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                        Refund Method
                                    </label>
                                    <select
                                        value={createForm.refund_method}
                                        onChange={(e) => setCreateForm({ ...createForm, refund_method: e.target.value })}
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            borderRadius: 8,
                                            border: '1px solid #d1d5db',
                                            fontSize: 13,
                                            background: '#fff',
                                            color: '#111827',
                                            outline: 'none',
                                        }}
                                    >
                                        <option value="store_credit">Store Credit</option>
                                        <option value="cash">Cash</option>
                                        <option value="upi">UPI</option>
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                        Validity Period (Days)
                                    </label>
                                    <input
                                        type="number"
                                        min="1"
                                        max="365"
                                        step="1"
                                        placeholder="90"
                                        value={createForm.valid_days}
                                        onChange={(e) => setCreateForm({ ...createForm, valid_days: e.target.value })}
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            borderRadius: 8,
                                            border: '1px solid #d1d5db',
                                            fontSize: 13,
                                            outline: 'none',
                                        }}
                                    />
                                    <span style={{ fontSize: 11, color: '#6b7280', marginTop: 3, display: 'block' }}>
                                        1–365 days (default: 90)
                                    </span>
                                </div>
                            </div>

                            {/* Notes Field */}
                            <div style={{ marginBottom: 16 }}>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                    Internal Notes <span style={{ fontSize: 11.5, color: '#9ca3af', fontWeight: 400 }}>(optional, 3–500 chars)</span>
                                </label>
                                <textarea
                                    rows="2"
                                    placeholder="e.g. Approved by store manager; valid on next purchase."
                                    value={createForm.notes}
                                    onChange={(e) => setCreateForm({ ...createForm, notes: e.target.value })}
                                    maxLength="500"
                                    style={{
                                        width: '100%',
                                        padding: '9px 12px',
                                        borderRadius: 8,
                                        border: '1px solid #d1d5db',
                                        fontSize: 13,
                                        resize: 'vertical',
                                        outline: 'none',
                                    }}
                                />
                            </div>

                            {/* Informational Alert */}
                            <div
                                style={{
                                    background: '#f0fdf4',
                                    border: '1px solid #bbf7d0',
                                    borderRadius: 8,
                                    padding: '10px 14px',
                                    marginBottom: 20,
                                    fontSize: 12,
                                    color: '#166534',
                                    display: 'flex',
                                    alignItems: 'flex-start',
                                    gap: 8,
                                }}
                            >
                                <BsShieldCheck size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                                <span>
                                    Generating this Credit Note creates an official GST credit document and auto-generates an authorized refund record in the ledger.
                                </span>
                            </div>

                            {/* Modal Actions */}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button
                                    type="button"
                                    onClick={() => setShowCreateModal(false)}
                                    disabled={submittingCreate}
                                    style={{
                                        padding: '9px 16px',
                                        background: '#fff',
                                        border: '1px solid #d1d5db',
                                        borderRadius: 8,
                                        fontSize: 13,
                                        fontWeight: 600,
                                        color: '#374151',
                                        cursor: 'pointer',
                                    }}
                                >
                                    Cancel
                                </button>
                                {(() => {
                                    const enteredAmt = parseFloat(createForm.refund_amount);
                                    const isOverLimit = Boolean(
                                        invoiceCreditSummary && (
                                            invoiceCreditSummary.remaining <= 0 ||
                                            (!isNaN(enteredAmt) && enteredAmt > invoiceCreditSummary.remaining + 0.009)
                                        )
                                    );
                                    const isDisabled = submittingCreate || isOverLimit;
                                    return (
                                        <button
                                            type="submit"
                                            disabled={isDisabled}
                                            style={{
                                                padding: '9px 20px',
                                                background: '#6366f1',
                                                border: 'none',
                                                borderRadius: 8,
                                                fontSize: 13,
                                                fontWeight: 600,
                                                color: '#fff',
                                                cursor: isDisabled ? 'not-allowed' : 'pointer',
                                                opacity: isDisabled ? 0.55 : 1,
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 6,
                                            }}
                                        >
                                            {submittingCreate ? (
                                                <>
                                                    <BsArrowClockwise size={14} className="spin" /> Creating...
                                                </>
                                            ) : (
                                                'Create Credit Note'
                                            )}
                                        </button>
                                    );
                                })()}
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ── VALIDATE CREDIT NOTE MODAL (POST /api/v1/credit-notes/validate) ── */}
            {showValidateModal && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(17, 24, 39, 0.6)',
                        backdropFilter: 'blur(3px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 1000,
                        padding: 16,
                    }}
                >
                    <div
                        style={{
                            background: '#fff',
                            borderRadius: 14,
                            width: '100%',
                            maxWidth: 520,
                            maxHeight: 'calc(100vh - 40px)',
                            display: 'flex',
                            flexDirection: 'column',
                            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                            overflow: 'hidden',
                        }}
                    >
                        {/* Header */}
                        <div
                            style={{
                                padding: '16px 20px',
                                borderBottom: '1px solid #e5e7eb',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                background: '#fafafa',
                                flexShrink: 0,
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div
                                    style={{
                                        width: 36,
                                        height: 36,
                                        borderRadius: 8,
                                        background: '#e0e7ff',
                                        color: '#4f46e5',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                    }}
                                >
                                    <BsShieldCheck size={20} />
                                </div>
                                <div>
                                    <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#111827' }}>
                                        Validate Credit Note at POS
                                    </h2>
                                    <span style={{ fontSize: 12, color: '#6b7280' }}>
                                        Check real-time validity, active balance, and checkout applicability
                                    </span>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowValidateModal(false)}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#9ca3af', padding: 4 }}
                            >
                                <BsX size={22} />
                            </button>
                        </div>

                        {/* Form */}
                        <form onSubmit={handleValidateSubmit} style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}>
                            {validateError && (
                                <div
                                    style={{
                                        background: '#fef2f2',
                                        border: '1px solid #fecaca',
                                        borderRadius: 8,
                                        padding: '10px 14px',
                                        marginBottom: 16,
                                        color: '#dc2626',
                                        fontSize: 12.5,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                    }}
                                >
                                    <BsExclamationCircleFill size={15} style={{ flexShrink: 0 }} />
                                    <span>{validateError}</span>
                                </div>
                            )}

                            <div style={{ marginBottom: 16 }}>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                    Credit Note Number <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                {creditNotes.some((n) => !['adjusted', 'redeemed', 'cancelled', 'void', 'expired'].includes(String(n.status || '').toLowerCase())) && (
                                    <select
                                        value={
                                            creditNotes.find((n) => (n.credit_note_no || n.credit_note_number) === validateForm.credit_note_no)
                                                ? validateForm.credit_note_no
                                                : ''
                                        }
                                        onChange={(e) => {
                                            const pickedNo = e.target.value;
                                            const pickedNote = creditNotes.find(
                                                (n) => (n.credit_note_no || n.credit_note_number) === pickedNo
                                            );
                                            const defaultAmt = pickedNote ? Number(pickedNote.refund_amount || pickedNote.amount || 0) : '';
                                            setValidateForm({
                                                credit_note_no: pickedNo,
                                                bill_amount: validateForm.bill_amount || (defaultAmt ? String(defaultAmt) : ''),
                                            });
                                            setValidateResult(null);
                                            setValidateError('');
                                        }}
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            borderRadius: 8,
                                            border: '1px solid #d1d5db',
                                            fontSize: 13,
                                            background: '#f9fafb',
                                            color: '#111827',
                                            outline: 'none',
                                            marginBottom: 8,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        <option value="">-- Pick an Active Credit Note (or type below) --</option>
                                        {creditNotes
                                            .filter((n) => !['adjusted', 'redeemed', 'cancelled', 'void', 'expired'].includes(String(n.status || '').toLowerCase()))
                                            .map((n) => {
                                                const cnNo = n.credit_note_no || n.credit_note_number;
                                                return (
                                                    <option key={n.id || cnNo} value={cnNo}>
                                                        {cnNo} — {formatCurrency(n.refund_amount || n.amount || 0)}
                                                    </option>
                                                );
                                            })}
                                    </select>
                                )}
                                <input
                                    type="text"
                                    placeholder="e.g. CN-2026-00041"
                                    value={validateForm.credit_note_no}
                                    onChange={(e) => {
                                        setValidateForm({ ...validateForm, credit_note_no: e.target.value });
                                        setValidateResult(null);
                                    }}
                                    required
                                    style={{
                                        width: '100%',
                                        padding: '9px 12px',
                                        borderRadius: 8,
                                        border: '1px solid #d1d5db',
                                        fontSize: 13,
                                        outline: 'none',
                                    }}
                                />
                            </div>

                            <div style={{ marginBottom: 20 }}>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                    Current Bill Amount (₹) <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <div style={{ position: 'relative' }}>
                                    <span style={{ position: 'absolute', left: 12, top: 9, color: '#6b7280', fontWeight: 600 }}>₹</span>
                                    <input
                                        type="number"
                                        step="0.01"
                                        placeholder="0.00"
                                        value={validateForm.bill_amount}
                                        onChange={(e) => setValidateForm({ ...validateForm, bill_amount: e.target.value })}
                                        required
                                        min="0.01"
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px 9px 30px',
                                            borderRadius: 8,
                                            border: '1px solid #d1d5db',
                                            fontSize: 13,
                                            outline: 'none',
                                        }}
                                    />
                                </div>
                                <span style={{ fontSize: 11.5, color: '#6b7280', marginTop: 4, display: 'block' }}>
                                    Validates if this credit note can cover part or all of the POS cart total.
                                </span>
                            </div>

                            {/* Validation Result Box */}
                            {validateResult && (() => {
                                const isValidNote = validateResult.is_valid !== false && validateResult.valid !== false;
                                const matchedNote = creditNotes.find(
                                    (n) => (n.credit_note_no || n.credit_note_number) === validateForm.credit_note_no.trim()
                                );
                                const resolvedAvailable = Number(
                                    validateResult.available_balance
                                    ?? validateResult.available_amount
                                    ?? validateResult.credit_note_amount
                                    ?? validateResult.refund_amount
                                    ?? validateResult.balance
                                    ?? validateResult.amount
                                    ?? matchedNote?.refund_amount
                                    ?? validateResult.applicable_amount
                                    ?? 0
                                );
                                const resolvedApplicable = Number(
                                    validateResult.applicable_amount
                                    ?? Math.min(Number(validateForm.bill_amount) || 0, resolvedAvailable)
                                );
                                const resolvedRemaining = Number(
                                    validateResult.remaining_balance
                                    ?? Math.max(0, resolvedAvailable - resolvedApplicable)
                                );

                                return (
                                    <div
                                        style={{
                                            background: isValidNote ? '#f0fdf4' : '#fff1f2',
                                            border: `1px solid ${isValidNote ? '#bbf7d0' : '#fecdd3'}`,
                                            borderRadius: 10,
                                            padding: 16,
                                            marginBottom: 20,
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                                {isValidNote ? (
                                                    <BsCheckCircleFill size={16} color="#16a34a" />
                                                ) : (
                                                    <BsXCircleFill size={16} color="#e11d48" />
                                                )}
                                                <strong style={{ fontSize: 13, color: isValidNote ? '#15803d' : '#be123c' }}>
                                                    {isValidNote ? 'Valid for POS Redemption' : 'Not Valid for Redemption'}
                                                </strong>
                                            </div>
                                            <span
                                                style={{
                                                    fontSize: 11,
                                                    fontWeight: 700,
                                                    textTransform: 'uppercase',
                                                    padding: '2px 8px',
                                                    borderRadius: 10,
                                                    background: isValidNote ? '#dcfce7' : '#ffe4e6',
                                                    color: isValidNote ? '#166534' : '#9f1239',
                                                }}
                                            >
                                                {validateResult.status || (isValidNote ? 'ACTIVE' : 'INVALID')}
                                            </span>
                                        </div>

                                        <div className="bgst-grid-3" style={{ background: '#ffffff', borderRadius: 8, padding: '10px 12px', border: '1px solid #e5e7eb' }}>
                                            <div>
                                                <div style={{ fontSize: 11, color: '#6b7280', fontWeight: 500 }}>Available Balance</div>
                                                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#111827', marginTop: 2 }}>
                                                    {formatCurrency(resolvedAvailable)}
                                                </div>
                                            </div>
                                            <div>
                                                <div style={{ fontSize: 11, color: '#6b7280', fontWeight: 500 }}>Applicable to Bill</div>
                                                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#16a34a', marginTop: 2 }}>
                                                    {formatCurrency(resolvedApplicable)}
                                                </div>
                                            </div>
                                            <div>
                                                <div style={{ fontSize: 11, color: '#6b7280', fontWeight: 500 }}>Remaining Balance</div>
                                                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#6366f1', marginTop: 2 }}>
                                                    {formatCurrency(resolvedRemaining)}
                                                </div>
                                            </div>
                                        </div>

                                        {validateResult.message && (
                                            <p style={{ margin: '10px 0 0 0', fontSize: 12, color: '#4b5563' }}>
                                                {validateResult.message}
                                            </p>
                                        )}

                                        {isValidNote && (
                                            <div style={{ marginTop: 14, textAlign: 'right' }}>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const noteToRedeem = {
                                                            credit_note_no: validateForm.credit_note_no.trim(),
                                                            refund_amount: resolvedApplicable || resolvedAvailable || validateForm.bill_amount,
                                                        };
                                                        setShowValidateModal(false);
                                                        handleOpenRedeemModal(noteToRedeem);
                                                    }}
                                                    style={{
                                                        padding: '7px 14px',
                                                        background: '#16a34a',
                                                        color: '#fff',
                                                        border: 'none',
                                                        borderRadius: 6,
                                                        fontSize: 12,
                                                        fontWeight: 600,
                                                        cursor: 'pointer',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 6,
                                                    }}
                                                >
                                                    <BsCheck2Circle size={14} /> Proceed to Redeem
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                );
                            })()}

                            {/* Actions */}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button
                                    type="button"
                                    onClick={() => setShowValidateModal(false)}
                                    style={{
                                        padding: '9px 16px',
                                        background: '#fff',
                                        border: '1px solid #d1d5db',
                                        borderRadius: 8,
                                        fontSize: 13,
                                        fontWeight: 600,
                                        color: '#374151',
                                        cursor: 'pointer',
                                    }}
                                >
                                    Close
                                </button>
                                <button
                                    type="submit"
                                    disabled={validating}
                                    style={{
                                        padding: '9px 20px',
                                        background: '#4f46e5',
                                        border: 'none',
                                        borderRadius: 8,
                                        fontSize: 13,
                                        fontWeight: 600,
                                        color: '#fff',
                                        cursor: validating ? 'not-allowed' : 'pointer',
                                        opacity: validating ? 0.7 : 1,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 6,
                                    }}
                                >
                                    {validating ? (
                                        <>
                                            <BsArrowClockwise size={14} className="spin" /> Validating...
                                        </>
                                    ) : (
                                        'Validate Note'
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ── REDEEM CREDIT NOTE MODAL (POST /api/v1/credit-notes/redeem) ──── */}
            {showRedeemModal && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(17, 24, 39, 0.6)',
                        backdropFilter: 'blur(3px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 1000,
                        padding: 16,
                    }}
                >
                    <div
                        style={{
                            background: '#fff',
                            borderRadius: 14,
                            width: '100%',
                            maxWidth: 520,
                            maxHeight: 'calc(100vh - 40px)',
                            display: 'flex',
                            flexDirection: 'column',
                            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                            overflow: 'hidden',
                        }}
                    >
                        {/* Header */}
                        <div
                            style={{
                                padding: '16px 20px',
                                borderBottom: '1px solid #e5e7eb',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                background: '#fafafa',
                                flexShrink: 0,
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div
                                    style={{
                                        width: 36,
                                        height: 36,
                                        borderRadius: 8,
                                        background: '#dcfce7',
                                        color: '#16a34a',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                    }}
                                >
                                    <BsCheck2Circle size={20} />
                                </div>
                                <div>
                                    <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#111827' }}>
                                        Redeem Credit Note Towards Bill
                                    </h2>
                                    <span style={{ fontSize: 12, color: '#6b7280' }}>
                                        Offset customer purchase invoice or counter bill balance
                                    </span>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowRedeemModal(false)}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#9ca3af', padding: 4 }}
                            >
                                <BsX size={22} />
                            </button>
                        </div>

                        {/* Form */}
                        <form onSubmit={handleRedeemSubmit} style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}>
                            {redeemError && (
                                <div
                                    style={{
                                        background: '#fef2f2',
                                        border: '1px solid #fecaca',
                                        borderRadius: 8,
                                        padding: '10px 14px',
                                        marginBottom: 16,
                                        color: '#dc2626',
                                        fontSize: 12.5,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                    }}
                                >
                                    <BsExclamationCircleFill size={15} style={{ flexShrink: 0 }} />
                                    <span>{redeemError}</span>
                                </div>
                            )}

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                    Credit Note Number <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                {!redeemTargetNote && creditNotes.some((n) => !['adjusted', 'redeemed', 'cancelled', 'void', 'expired'].includes(String(n.status || '').toLowerCase())) && (
                                    <select
                                        value={
                                            creditNotes.find((n) => (n.credit_note_no || n.credit_note_number) === redeemForm.credit_note_no)
                                                ? redeemForm.credit_note_no
                                                : ''
                                        }
                                        onChange={(e) => {
                                            const pickedNo = e.target.value;
                                            const pickedNote = creditNotes.find(
                                                (n) => (n.credit_note_no || n.credit_note_number) === pickedNo
                                            );
                                            setRedeemForm({
                                                ...redeemForm,
                                                credit_note_no: pickedNo,
                                                amount_to_redeem: pickedNote ? String(pickedNote.refund_amount || pickedNote.amount || '') : '',
                                            });
                                        }}
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            borderRadius: 8,
                                            border: '1px solid #d1d5db',
                                            fontSize: 13,
                                            background: '#f9fafb',
                                            color: '#111827',
                                            outline: 'none',
                                            marginBottom: 8,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        <option value="">-- Select Active Credit Note --</option>
                                        {creditNotes
                                            .filter((n) => !['adjusted', 'redeemed', 'cancelled', 'void', 'expired'].includes(String(n.status || '').toLowerCase()))
                                            .map((n) => {
                                                const cnNo = n.credit_note_no || n.credit_note_number;
                                                return (
                                                    <option key={n.id || cnNo} value={cnNo}>
                                                        {cnNo} — {formatCurrency(n.refund_amount || n.amount || 0)}
                                                    </option>
                                                );
                                            })}
                                    </select>
                                )}
                                <input
                                    type="text"
                                    value={redeemForm.credit_note_no}
                                    onChange={(e) => setRedeemForm({ ...redeemForm, credit_note_no: e.target.value })}
                                    required
                                    placeholder="e.g. CN-2026-00041"
                                    style={{
                                        width: '100%',
                                        padding: '9px 12px',
                                        borderRadius: 8,
                                        border: '1px solid #d1d5db',
                                        fontSize: 13,
                                        outline: 'none',
                                    }}
                                />
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                    Amount to Redeem (₹) <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <div style={{ position: 'relative' }}>
                                    <span style={{ position: 'absolute', left: 12, top: 9, color: '#6b7280', fontWeight: 600 }}>₹</span>
                                    <input
                                        type="number"
                                        step="0.01"
                                        placeholder="0.00"
                                        value={redeemForm.amount_to_redeem}
                                        onChange={(e) => setRedeemForm({ ...redeemForm, amount_to_redeem: e.target.value })}
                                        required
                                        min="0.01"
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px 9px 30px',
                                            borderRadius: 8,
                                            border: '1px solid #d1d5db',
                                            fontSize: 13,
                                            outline: 'none',
                                        }}
                                    />
                                </div>
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                    Apply Against Invoice <span style={{ fontSize: 11.5, color: '#9ca3af', fontWeight: 400 }}>(optional)</span>
                                </label>
                                <select
                                    value={redeemForm.invoice_id}
                                    onChange={(e) => setRedeemForm({ ...redeemForm, invoice_id: e.target.value })}
                                    style={{
                                        width: '100%',
                                        padding: '9px 12px',
                                        borderRadius: 8,
                                        border: '1px solid #d1d5db',
                                        fontSize: 13,
                                        background: '#ffffff',
                                        color: '#111827',
                                        outline: 'none',
                                        cursor: 'pointer',
                                    }}
                                >
                                    <option value="">-- Counter Adjustment / No Specific Invoice --</option>
                                    {availableInvoices.map((inv) => {
                                        const invLabel = inv.invoice_number || inv.invoice_no || `Invoice ${inv.id}`;
                                        const amtLabel = formatCurrency(inv.total_amount ?? inv.grand_total ?? 0);
                                        const stLabel = inv.status ? ` (${inv.status})` : '';
                                        return (
                                            <option key={inv.id} value={String(inv.id)}>
                                                {invLabel} — {amtLabel}{stLabel}
                                            </option>
                                        );
                                    })}
                                </select>
                            </div>

                            <div style={{ marginBottom: 20 }}>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                    Redemption Notes / Remarks <span style={{ fontSize: 11.5, color: '#9ca3af', fontWeight: 400 }}>(optional)</span>
                                </label>
                                <textarea
                                    rows="2"
                                    placeholder="e.g. Redeemed at Counter 1 against today's purchase"
                                    value={redeemForm.notes}
                                    onChange={(e) => setRedeemForm({ ...redeemForm, notes: e.target.value })}
                                    style={{
                                        width: '100%',
                                        padding: '9px 12px',
                                        borderRadius: 8,
                                        border: '1px solid #d1d5db',
                                        fontSize: 13,
                                        resize: 'vertical',
                                        outline: 'none',
                                    }}
                                />
                            </div>

                            {/* Informational Alert */}
                            <div
                                style={{
                                    background: '#f0fdf4',
                                    border: '1px solid #bbf7d0',
                                    borderRadius: 8,
                                    padding: '10px 14px',
                                    marginBottom: 20,
                                    fontSize: 12,
                                    color: '#166534',
                                    display: 'flex',
                                    alignItems: 'flex-start',
                                    gap: 8,
                                }}
                            >
                                <BsCheck2Circle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                                <span>
                                    Redeeming this credit note will mark it adjusted, update customer accounting ledger, and decrease the pending bill balance.
                                </span>
                            </div>

                            {/* Actions */}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button
                                    type="button"
                                    onClick={() => setShowRedeemModal(false)}
                                    disabled={submittingRedeem}
                                    style={{
                                        padding: '9px 16px',
                                        background: '#fff',
                                        border: '1px solid #d1d5db',
                                        borderRadius: 8,
                                        fontSize: 13,
                                        fontWeight: 600,
                                        color: '#374151',
                                        cursor: 'pointer',
                                    }}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={submittingRedeem}
                                    style={{
                                        padding: '9px 20px',
                                        background: '#16a34a',
                                        border: 'none',
                                        borderRadius: 8,
                                        fontSize: 13,
                                        fontWeight: 600,
                                        color: '#fff',
                                        cursor: submittingRedeem ? 'not-allowed' : 'pointer',
                                        opacity: submittingRedeem ? 0.7 : 1,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 6,
                                    }}
                                >
                                    {submittingRedeem ? (
                                        <>
                                            <BsArrowClockwise size={14} className="spin" /> Redeeming...
                                        </>
                                    ) : (
                                        'Confirm Redemption'
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ── CREDIT NOTE DETAILS MODAL ────────────────────────────────────── */}
            {showDetailModal && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(17, 24, 39, 0.6)',
                        backdropFilter: 'blur(3px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 1000,
                        padding: 16,
                    }}
                >
                    <div
                        style={{
                            background: '#fff',
                            borderRadius: 14,
                            width: '100%',
                            maxWidth: 640,
                            maxHeight: 'calc(100vh - 40px)',
                            display: 'flex',
                            flexDirection: 'column',
                            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.15), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                            overflow: 'hidden',
                        }}
                    >
                        {/* Detail Header */}
                        <div
                            style={{
                                padding: '14px 20px',
                                borderBottom: '1px solid #e5e7eb',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                background: '#fafafa',
                                flexShrink: 0,
                            }}
                        >
                            <div>
                                <h2 style={{ fontSize: 16, fontWeight: 800, margin: 0, color: '#111827' }}>
                                    Credit Note Details
                                </h2>
                                <span style={{ fontSize: 11.5, color: '#6b7280' }}>
                                    Credit Note {selectedCreditNote?.credit_note_number || selectedCreditNote?.credit_note_no || selectedCreditNote?.id || ''}
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowDetailModal(false)}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#9ca3af', padding: 4 }}
                            >
                                <BsX size={22} />
                            </button>
                        </div>

                        {/* Detail Body (Scrollable if height exceeds screen) */}
                        <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1 }}>
                            {loadingDetail ? (
                                <div style={{ textAlign: 'center', padding: '40px 0', color: '#6b7280' }}>
                                    <BsArrowClockwise size={26} className="spin" style={{ color: '#6366f1', marginBottom: 10 }} />
                                    <p style={{ margin: 0 }}>Fetching credit note details from backend...</p>
                                </div>
                            ) : selectedCreditNote ? (
                                <div>
                                    {/* Number and Status Badge */}
                                    <div
                                        style={{
                                            background: '#f8fafc',
                                            borderRadius: 10,
                                            padding: '10px 14px',
                                            marginBottom: 12,
                                            border: '1px solid #e2e8f0',
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                        }}
                                    >
                                        <div>
                                            <span style={{ fontSize: 10.5, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                                                Credit Note Number
                                            </span>
                                            <p style={{ fontSize: 16, fontWeight: 800, color: '#4f46e5', margin: '2px 0 0 0' }}>
                                                {selectedCreditNote.credit_note_no}
                                            </p>
                                        </div>
                                        {(() => {
                                            const rawStatus = String(selectedCreditNote.status || 'active').toLowerCase();
                                            const isAdj = rawStatus === 'adjusted' || rawStatus === 'redeemed';
                                            const isCancelled = rawStatus === 'cancelled' || rawStatus === 'void' || rawStatus === 'rejected';
                                            const bg = isCancelled ? '#fef2f2' : isAdj ? '#eef2ff' : '#ecfdf5';
                                            const fg = isCancelled ? '#dc2626' : isAdj ? '#4338ca' : '#059669';
                                            const label = isAdj ? 'Adjusted / Redeemed' : (selectedCreditNote.status || 'Active');
                                            return (
                                                <span
                                                    style={{
                                                        padding: '3px 10px',
                                                        borderRadius: 12,
                                                        fontSize: 11.5,
                                                        fontWeight: 700,
                                                        textTransform: 'capitalize',
                                                        background: bg,
                                                        color: fg,
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: 4,
                                                    }}
                                                >
                                                    <BsCheckCircleFill size={10} /> {label}
                                                </span>
                                            );
                                        })()}
                                    </div>

                                    {/* Core Fields Grid */}
                                    <div
                                        className="bgst-grid-2"
                                        style={{
                                            gap: 10,
                                            marginBottom: 12,
                                        }}
                                    >
                                        <div style={{ padding: '8px 12px', background: '#f9fafb', borderRadius: 8, border: '1px solid #f3f4f6' }}>
                                            <span style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>Refund Amount</span>
                                            <p style={{ fontSize: 16, fontWeight: 800, color: '#111827', margin: '2px 0 0 0' }}>
                                                {formatCurrency(selectedCreditNote.refund_amount)}
                                            </p>
                                        </div>

                                        <div style={{ padding: '8px 12px', background: '#f9fafb', borderRadius: 8, border: '1px solid #f3f4f6' }}>
                                            <span style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>Original Invoice</span>
                                            <p style={{ fontSize: 14, fontWeight: 700, color: '#111827', margin: '2px 0 0 0' }}>
                                                {selectedCreditNote.invoice_id ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenInvoiceModal(selectedCreditNote.invoice_id)}
                                                        title="View Original Invoice details"
                                                        style={{
                                                            background: 'none',
                                                            border: 'none',
                                                            padding: 0,
                                                            color: '#4f46e5',
                                                            fontSize: 14,
                                                            fontWeight: 700,
                                                            cursor: 'pointer',
                                                            textAlign: 'left',
                                                        }}
                                                    >
                                                        {invoicesMap[selectedCreditNote.invoice_id]?.invoice_number || selectedCreditNote.invoice_id}
                                                    </button>
                                                ) : '—'}
                                            </p>
                                        </div>

                                        <div style={{ padding: '8px 12px', background: '#f9fafb', borderRadius: 8, border: '1px solid #f3f4f6' }}>
                                            <span style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>Linked Refund ID</span>
                                            <p style={{ fontSize: 14, fontWeight: 700, color: '#111827', margin: '2px 0 0 0' }}>
                                                {selectedCreditNote.refund_id ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenRefundModal(selectedCreditNote.refund_id)}
                                                        title={`Inspect Refund ${selectedCreditNote.refund_id}`}
                                                        style={{
                                                            background: 'none',
                                                            border: 'none',
                                                            padding: 0,
                                                            color: '#4f46e5',
                                                            fontSize: 14,
                                                            fontWeight: 700,
                                                            cursor: 'pointer',
                                                            textAlign: 'left',
                                                        }}
                                                    >
                                                        {selectedCreditNote.refund_id}
                                                    </button>
                                                ) : '—'}
                                            </p>
                                        </div>

                                        <div style={{ padding: '8px 12px', background: '#f9fafb', borderRadius: 8, border: '1px solid #f3f4f6' }}>
                                            <span style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>Date Created</span>
                                            <p style={{ fontSize: 12.5, fontWeight: 600, color: '#111827', margin: '2px 0 0 0' }}>
                                                {formatDate(selectedCreditNote.created_at)}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Statutory Tax Breakdown */}
                                    <div>
                                        <h4 style={{ fontSize: 12.5, fontWeight: 700, color: '#374151', margin: '0 0 8px 0' }}>
                                            Statutory Tax Adjustments
                                        </h4>
                                        <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, overflow: 'hidden' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 12px', borderBottom: '1px solid #f3f4f6', fontSize: 12.5 }}>
                                                <span style={{ color: '#4b5563' }}>CGST Amount</span>
                                                <strong style={{ color: '#111827' }}>{formatCurrency(selectedCreditNote.cgst_amount)}</strong>
                                            </div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 12px', borderBottom: '1px solid #f3f4f6', fontSize: 12.5 }}>
                                                <span style={{ color: '#4b5563' }}>SGST Amount</span>
                                                <strong style={{ color: '#111827' }}>{formatCurrency(selectedCreditNote.sgst_amount)}</strong>
                                            </div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 12px', borderBottom: '1px solid #f3f4f6', fontSize: 12.5 }}>
                                                <span style={{ color: '#4b5563' }}>IGST Amount</span>
                                                <strong style={{ color: '#111827' }}>{formatCurrency(selectedCreditNote.igst_amount)}</strong>
                                            </div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', background: '#f8fafc', fontWeight: 700, fontSize: 13 }}>
                                                <span>Total Tax Offset</span>
                                                <span style={{ color: '#4f46e5' }}>
                                                    {formatCurrency(
                                                        (parseFloat(selectedCreditNote.cgst_amount) || 0) +
                                                        (parseFloat(selectedCreditNote.sgst_amount) || 0) +
                                                        (parseFloat(selectedCreditNote.igst_amount) || 0)
                                                    )}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ) : null}
                        </div>

                        {/* Modal Sticky Footer Actions (Always visible inside screen) */}
                        {selectedCreditNote && !loadingDetail && (
                            <div
                                style={{
                                    padding: '12px 20px',
                                    borderTop: '1px solid #e5e7eb',
                                    background: '#fafafa',
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    gap: 8,
                                    flexShrink: 0,
                                }}
                            >
                                <button
                                    type="button"
                                    onClick={() => setShowDetailModal(false)}
                                    style={{
                                        padding: '7px 14px',
                                        background: '#ffffff',
                                        border: '1px solid #d1d5db',
                                        borderRadius: 6,
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: '#475569',
                                        cursor: 'pointer',
                                    }}
                                >
                                    Close
                                </button>

                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                    <button
                                        type="button"
                                        onClick={() => handleThermalSlip(selectedCreditNote.id, selectedCreditNote.credit_note_no || selectedCreditNote.credit_note_number)}
                                        style={{
                                            padding: '7px 11px',
                                            background: '#ffffff',
                                            border: '1px solid #d1d5db',
                                            borderRadius: 6,
                                            fontSize: 12,
                                            fontWeight: 600,
                                            color: '#475569',
                                            cursor: 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 5,
                                        }}
                                    >
                                        <BsPrinter size={13} /> Thermal Slip
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handlePreviewPdf(selectedCreditNote.id, selectedCreditNote.credit_note_no)}
                                        style={{
                                            padding: '7px 11px',
                                            background: '#eff6ff',
                                            border: '1px solid #bfdbfe',
                                            borderRadius: 6,
                                            fontSize: 12,
                                            fontWeight: 600,
                                            color: '#2563eb',
                                            cursor: 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 5,
                                        }}
                                    >
                                        <BsFileEarmarkPdf size={13} /> Preview PDF
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleDownloadPdf(selectedCreditNote.id)}
                                        style={{
                                            padding: '7px 13px',
                                            background: '#4f46e5',
                                            border: 'none',
                                            borderRadius: 6,
                                            fontSize: 12,
                                            fontWeight: 600,
                                            color: '#fff',
                                            cursor: 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 5,
                                        }}
                                    >
                                        <BsDownload size={13} /> Download PDF
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ── PDF PREVIEW MODAL ────────────────────────────────────────────── */}
            {pdfPreview.open && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(17, 24, 39, 0.75)',
                        backdropFilter: 'blur(4px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 1100,
                        padding: 16,
                    }}
                >
                    <div
                        style={{
                            background: '#fff',
                            borderRadius: 14,
                            width: '100%',
                            maxWidth: 900,
                            height: '88vh',
                            display: 'flex',
                            flexDirection: 'column',
                            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                            overflow: 'hidden',
                        }}
                    >
                        {/* PDF Modal Header */}
                        <div
                            style={{
                                padding: '14px 20px',
                                borderBottom: '1px solid #e5e7eb',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                background: '#fafafa',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div
                                    style={{
                                        width: 34,
                                        height: 34,
                                        borderRadius: 8,
                                        background: '#fee2e2',
                                        color: '#dc2626',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontSize: 16,
                                    }}
                                >
                                    <BsFileEarmarkPdf />
                                </div>
                                <div>
                                    <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: '#111827' }}>
                                        {pdfPreview.title}
                                    </h3>
                                    <span style={{ fontSize: 11.5, color: '#6b7280' }}>
                                        {pdfPreview.docType === 'thermal'
                                            ? '80mm ESC/POS Thermal Slip'
                                            : 'Branded GST Credit Note PDF'}
                                    </span>
                                </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                {/* Document Format Toggle (Thermal vs A4 PDF, matching Invoices modal) */}
                                <div style={{ display: 'flex', background: '#e2e8f0', padding: 3, borderRadius: 8 }}>
                                    <button
                                        type="button"
                                        onClick={() => loadPrintPreview(pdfPreview.creditNoteId, pdfPreview.title, 'thermal')}
                                        style={{
                                            padding: '4px 10px',
                                            border: 'none',
                                            borderRadius: 6,
                                            background: pdfPreview.docType === 'thermal' ? '#fff' : 'transparent',
                                            color: pdfPreview.docType === 'thermal' ? '#0f172a' : '#64748b',
                                            fontWeight: pdfPreview.docType === 'thermal' ? 700 : 500,
                                            fontSize: 11,
                                            cursor: 'pointer',
                                            boxShadow: pdfPreview.docType === 'thermal' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                                        }}
                                    >
                                        Thermal Slip (80mm)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => loadPrintPreview(pdfPreview.creditNoteId, pdfPreview.title, 'pdf')}
                                        style={{
                                            padding: '4px 10px',
                                            border: 'none',
                                            borderRadius: 6,
                                            background: pdfPreview.docType === 'pdf' ? '#fff' : 'transparent',
                                            color: pdfPreview.docType === 'pdf' ? '#0f172a' : '#64748b',
                                            fontWeight: pdfPreview.docType === 'pdf' ? 700 : 500,
                                            fontSize: 11,
                                            cursor: 'pointer',
                                            boxShadow: pdfPreview.docType === 'pdf' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                                        }}
                                    >
                                        Credit Note PDF (A4)
                                    </button>
                                </div>

                                {(pdfPreview.url || pdfPreview.textContent) && (
                                    <>
                                        <button
                                            type="button"
                                            onClick={handlePrintCurrentDocument}
                                            style={{
                                                padding: '7px 14px',
                                                background: '#2563eb',
                                                color: '#fff',
                                                border: 'none',
                                                borderRadius: 7,
                                                fontSize: 12,
                                                fontWeight: 600,
                                                cursor: 'pointer',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 5,
                                            }}
                                        >
                                            <BsPrinter size={13} /> Print
                                        </button>

                                        <button
                                            type="button"
                                            onClick={handleDownloadCurrentPreview}
                                            style={{
                                                padding: '7px 14px',
                                                background: '#4f46e5',
                                                color: '#fff',
                                                border: 'none',
                                                borderRadius: 7,
                                                fontSize: 12,
                                                fontWeight: 600,
                                                cursor: 'pointer',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 5,
                                            }}
                                        >
                                            <BsDownload size={13} /> Download
                                        </button>
                                    </>
                                )}

                                <button
                                    type="button"
                                    onClick={handleClosePdfPreview}
                                    style={{
                                        background: 'none',
                                        border: 'none',
                                        color: '#9ca3af',
                                        cursor: 'pointer',
                                        padding: 4,
                                        marginLeft: 6,
                                    }}
                                >
                                    <BsX size={24} />
                                </button>
                            </div>
                        </div>

                        {/* Preview Content Stage */}
                        <div style={{ flex: 1, position: 'relative', background: '#525659', overflow: 'auto' }}>
                            {pdfPreview.loading ? (
                                <div
                                    style={{
                                        position: 'absolute',
                                        inset: 0,
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        background: '#fff',
                                        color: '#4b5563',
                                    }}
                                >
                                    <BsArrowClockwise size={32} className="spin" style={{ color: '#6366f1', marginBottom: 12 }} />
                                    <p style={{ fontWeight: 600, margin: 0 }}>
                                        {pdfPreview.docType === 'thermal' ? 'Rendering 80mm Thermal Slip...' : 'Rendering Credit Note PDF...'}
                                    </p>
                                    <span style={{ fontSize: 12, color: '#9ca3af', marginTop: 4 }}>
                                        Loading preview document...
                                    </span>
                                </div>
                            ) : pdfPreview.error ? (
                                <div
                                    style={{
                                        position: 'absolute',
                                        inset: 0,
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        background: '#fff',
                                        padding: 20,
                                        textAlign: 'center',
                                    }}
                                >
                                    <BsXCircleFill size={36} color="#ef4444" style={{ marginBottom: 12 }} />
                                    <h4 style={{ margin: '0 0 6px 0', color: '#111827' }}>Failed to Load Preview</h4>
                                    <p style={{ color: '#ef4444', fontSize: 13, maxWidth: 440, margin: '0 0 16px 0' }}>
                                        {pdfPreview.error}
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => loadPrintPreview(pdfPreview.creditNoteId, pdfPreview.title, pdfPreview.docType)}
                                        style={{
                                            padding: '8px 18px',
                                            background: '#4f46e5',
                                            color: '#fff',
                                            border: 'none',
                                            borderRadius: 8,
                                            fontSize: 13,
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        Try Again
                                    </button>
                                </div>
                            ) : pdfPreview.url && pdfPreview.contentType?.startsWith('image/') ? (
                                <div style={{ minHeight: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, boxSizing: 'border-box' }}>
                                    <img
                                        src={pdfPreview.url}
                                        alt={`80mm Thermal Slip - ${pdfPreview.title}`}
                                        style={{
                                            maxWidth: '100%',
                                            maxHeight: '100%',
                                            background: '#ffffff',
                                            borderRadius: 8,
                                            boxShadow: '0 10px 30px rgba(0,0,0,0.3)',
                                            objectFit: 'contain',
                                        }}
                                    />
                                </div>
                            ) : pdfPreview.textContent ? (
                                <div style={{ minHeight: '100%', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: 20, boxSizing: 'border-box' }}>
                                    <pre
                                        style={{
                                            background: '#ffffff',
                                            color: '#0f172a',
                                            padding: 20,
                                            borderRadius: 8,
                                            fontFamily: 'monospace',
                                            fontSize: 12,
                                            lineHeight: 1.5,
                                            maxWidth: 420,
                                            width: '100%',
                                            whiteSpace: 'pre-wrap',
                                            boxShadow: '0 10px 30px rgba(0,0,0,0.3)',
                                            margin: 0,
                                        }}
                                    >
                                        {pdfPreview.textContent}
                                    </pre>
                                </div>
                            ) : pdfPreview.url ? (
                                <iframe
                                    ref={previewIframeRef}
                                    src={pdfPreview.url}
                                    title={`Credit Note Preview - ${pdfPreview.title}`}
                                    style={{
                                        width: '100%',
                                        height: '100%',
                                        border: 'none',
                                    }}
                                />
                            ) : null}
                        </div>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* MODAL: PROCESS REFUND / CASH PAYOUT (POST /api/v1/payments)               */}
            {/* ========================================================================= */}
            {showPayoutModal && payoutTargetNote && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(15, 23, 42, 0.55)',
                        backdropFilter: 'blur(3px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 9999,
                        padding: 16
                    }}
                    onClick={() => setShowPayoutModal(false)}
                >
                    <div
                        style={{
                            background: '#ffffff',
                            borderRadius: 16,
                            width: '100%',
                            maxWidth: 480,
                            overflow: 'hidden',
                            boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)'
                        }}
                        onClick={e => e.stopPropagation()}
                    >
                        <div style={{ padding: '16px 22px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f8fafc' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <BsCashStack style={{ color: '#059669' }} size={18} />
                                <div>
                                    <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>
                                        Process Refund Payout — {payoutTargetNote.credit_note_no}
                                    </h3>
                                    <p style={{ fontSize: 11, color: '#64748b', margin: '2px 0 0 0' }}>Disburse credit refund to customer</p>
                                </div>
                            </div>
                            <button type="button" onClick={() => setShowPayoutModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}>
                                <BsX size={22} />
                            </button>
                        </div>

                        <form onSubmit={handlePayoutSubmit} style={{ padding: '20px 22px' }}>
                            {payoutError && (
                                <div style={{ padding: '8px 12px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, color: '#991b1b', fontSize: 12, marginBottom: 14 }}>
                                    {payoutError}
                                </div>
                            )}

                            <div className="bgst-grid-2" style={{ background: '#f8fafc', padding: '12px 14px', borderRadius: 10, border: '1px solid #e2e8f0', marginBottom: 16, gap: 10, fontSize: 12 }}>
                                <div>
                                    <span style={{ color: '#64748b', fontSize: 11 }}>Customer:</span>
                                    <div style={{ fontWeight: 700, color: '#0f172a', marginTop: 1 }}>{payoutTargetNote.customer_name || payoutTargetNote.customer || 'Walk-in Customer'}</div>
                                </div>
                                <div>
                                    <span style={{ color: '#64748b', fontSize: 11 }}>Linked Invoice:</span>
                                    <div style={{ fontWeight: 700, color: '#2563eb', marginTop: 1 }}>{payoutTargetNote.invoice_id}</div>
                                </div>
                                <div>
                                    <span style={{ color: '#64748b', fontSize: 11 }}>Refund Balance:</span>
                                    <div style={{ fontWeight: 800, color: '#059669', marginTop: 1, fontSize: 13 }}>{formatCurrency(payoutTargetNote.refund_amount)}</div>
                                </div>
                                <div>
                                    <span style={{ color: '#64748b', fontSize: 11 }}>Current Status:</span>
                                    <div style={{ fontWeight: 700, color: payoutTargetNote.status === 'adjusted' ? '#6b7280' : '#10b981', marginTop: 1, textTransform: 'capitalize' }}>{payoutTargetNote.status || 'Active'}</div>
                                </div>
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Disbursement / Payout Mode</label>
                                <select
                                    value={payoutForm.payout_method}
                                    onChange={e => setPayoutForm({ ...payoutForm, payout_method: e.target.value })}
                                    style={{ width: '100%', height: 38, padding: '0 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, fontWeight: 600, outline: 'none' }}
                                >
                                    <option value="cash">Cash Payout (Register Drawer)</option>
                                    <option value="upi">Instant UPI Refund Transfer</option>
                                    <option value="wallet">Customer Account / Store Credit Wallet</option>
                                    <option value="card">Card Reversal / Bank Refund</option>
                                </select>
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Amount to Disburse (₹)</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="1"
                                    required
                                    value={payoutForm.amount}
                                    onChange={e => setPayoutForm({ ...payoutForm, amount: e.target.value })}
                                    placeholder="Enter amount..."
                                    style={{ width: '100%', height: 38, padding: '0 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, fontWeight: 700, outline: 'none' }}
                                />
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Transaction Ref / Voucher No. (Optional)</label>
                                <input
                                    type="text"
                                    value={payoutForm.reference}
                                    onChange={e => setPayoutForm({ ...payoutForm, reference: e.target.value })}
                                    placeholder="e.g. UTR-982410 or Counter Cash Voucher #"
                                    style={{ width: '100%', height: 38, padding: '0 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12.5, outline: 'none' }}
                                />
                            </div>

                            <div style={{ marginBottom: 16 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Notes (Optional)</label>
                                <input
                                    type="text"
                                    value={payoutForm.notes}
                                    onChange={e => setPayoutForm({ ...payoutForm, notes: e.target.value })}
                                    placeholder="e.g. Full refund payout paid to customer in cash"
                                    style={{ width: '100%', height: 38, padding: '0 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12.5, outline: 'none' }}
                                />
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 10, borderTop: '1px solid #f1f5f9' }}>
                                <button
                                    type="button"
                                    onClick={() => setShowPayoutModal(false)}
                                    style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={submittingPayout}
                                    className="adm-btn-primary"
                                    style={{ height: 36, padding: '0 18px', fontSize: 12.5, background: '#059669', border: 'none', color: '#ffffff', borderRadius: 8, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
                                >
                                    {submittingPayout ? <BsArrowClockwise size={13} className="spin" /> : <BsCashStack size={13} />}
                                    {submittingPayout ? 'Disbursing…' : 'Record Payout'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ── LINKED REFUND DETAILS MODAL (GET /api/v1/refunds/{refund_id}) ── */}
            {showRefundModal && (
                <div
                    onClick={() => setShowRefundModal(false)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(17, 24, 39, 0.6)',
                        backdropFilter: 'blur(3px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 1100,
                        padding: 16,
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            background: '#fff',
                            borderRadius: 14,
                            width: '100%',
                            maxWidth: 480,
                            maxHeight: 'calc(100vh - 40px)',
                            display: 'flex',
                            flexDirection: 'column',
                            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.15)',
                            overflow: 'hidden',
                        }}
                    >
                        <div style={{ padding: '14px 20px', borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fafafa' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ width: 34, height: 34, borderRadius: 8, background: '#eef2ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <BsCashStack size={17} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 700, color: '#0f172a' }}>
                                        Refund Allocation {refundDetail?.id || 'Details'}
                                    </h3>
                                    <span style={{ fontSize: 11.5, color: '#64748b' }}>Linked Refund & Payout Status</span>
                                </div>
                            </div>
                            <button type="button" onClick={() => setShowRefundModal(false)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}>
                                <BsX size={20} />
                            </button>
                        </div>

                        <div style={{ padding: '18px 20px', overflowY: 'auto', flex: 1 }}>
                            {refundLoading ? (
                                <div style={{ textAlign: 'center', padding: '28px 0', color: '#64748b' }}>
                                    <BsArrowClockwise size={22} className="spin" style={{ color: '#4f46e5', marginBottom: 8 }} />
                                    <p style={{ margin: 0, fontSize: 13 }}>Loading refund record…</p>
                                </div>
                            ) : (
                                <>
                                    {refundError && (
                                        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 12px', marginBottom: 12, fontSize: 12, color: '#991b1b' }}>
                                            {refundError}
                                        </div>
                                    )}
                                    {refundDetail && (
                                        <div className="bgst-grid-2" style={{ gap: 10 }}>
                                            <div style={{ padding: '10px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Refund Amount</div>
                                                <div style={{ fontSize: 16, fontWeight: 800, color: '#059669', marginTop: 2 }}>
                                                    {formatCurrency(refundDetail.refund_amount ?? refundDetail.amount ?? 0)}
                                                </div>
                                            </div>
                                            <div style={{ padding: '10px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Status</div>
                                                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginTop: 4, textTransform: 'capitalize' }}>
                                                    {refundDetail.status || 'Active'}
                                                </div>
                                            </div>
                                            <div style={{ padding: '10px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Refund Method</div>
                                                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginTop: 4, textTransform: 'uppercase' }}>
                                                    {String(refundDetail.refund_method || refundDetail.method || 'store_credit').replace(/_/g, ' ')}
                                                </div>
                                            </div>
                                            <div style={{ padding: '10px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Created Date</div>
                                                <div style={{ fontSize: 12.5, fontWeight: 600, color: '#0f172a', marginTop: 4 }}>
                                                    {formatDate(refundDetail.created_at)}
                                                </div>
                                            </div>
                                            {refundDetail.reason && (
                                                <div style={{ gridColumn: '1 / -1', padding: '10px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Reason / Notes</div>
                                                    <div style={{ fontSize: 12.5, color: '#334155', marginTop: 3 }}>
                                                        {refundDetail.reason}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        <div style={{ padding: '12px 20px', borderTop: '1px solid #e5e7eb', background: '#fafafa', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                            <button
                                type="button"
                                onClick={() => setShowRefundModal(false)}
                                style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', color: '#334155', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}
                            >
                                Close
                            </button>
                            {refundDetail?.id && !refundDetail?._fallback && (
                                <button
                                    type="button"
                                    onClick={() => handleDownloadRefundPdf(refundDetail.id)}
                                    disabled={refundPdfLoading}
                                    className="bgst-btn-primary"
                                    style={{ height: 34, padding: '0 14px', fontSize: 12.5 }}
                                >
                                    <BsDownload size={12} /> {refundPdfLoading ? 'Downloading…' : 'Refund Receipt PDF'}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* ── LINKED INVOICE INSPECTOR MODAL (GET /api/v1/invoices/{invoice_id}) ── */}
            {showInvoiceModal && (
                <div
                    onClick={() => setShowInvoiceModal(false)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(17, 24, 39, 0.6)',
                        backdropFilter: 'blur(3px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 1100,
                        padding: 16,
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            background: '#fff',
                            borderRadius: 14,
                            width: '100%',
                            maxWidth: 620,
                            maxHeight: 'calc(100vh - 40px)',
                            display: 'flex',
                            flexDirection: 'column',
                            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.15)',
                            overflow: 'hidden',
                        }}
                    >
                        <div style={{ padding: '14px 20px', borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fafafa' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ width: 34, height: 34, borderRadius: 8, background: '#eef2ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <BsReceiptCutoff size={17} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 700, color: '#0f172a' }}>
                                        {invoiceDetail?.invoice_number || invoiceDetail?.id || ''}
                                    </h3>
                                    <span style={{ fontSize: 11.5, color: '#64748b' }}>
                                        {invoiceDetail?.customer_name || 'Walk-in Customer'}
                                        {invoiceDetail?.customer_phone ? ` • ${invoiceDetail.customer_phone}` : ''}
                                    </span>
                                </div>
                            </div>
                            <button type="button" onClick={() => setShowInvoiceModal(false)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}>
                                <BsX size={20} />
                            </button>
                        </div>

                        <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1 }}>
                            {invoiceDetailLoading && !invoiceDetail ? (
                                <div style={{ textAlign: 'center', padding: '28px 0', color: '#64748b' }}>
                                    <BsArrowClockwise size={22} className="spin" style={{ color: '#4f46e5', marginBottom: 8 }} />
                                    <p style={{ margin: 0, fontSize: 13 }}>Loading invoice details…</p>
                                </div>
                            ) : invoiceDetailError && !invoiceDetail ? (
                                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '10px 14px', fontSize: 12.5, color: '#991b1b' }}>
                                    {invoiceDetailError}
                                </div>
                            ) : invoiceDetail ? (() => {
                                const summary = getInvoiceCreditSummary(invoiceDetail);
                                const items = Array.isArray(invoiceDetail.items) ? invoiceDetail.items : (Array.isArray(invoiceDetail.order_items) ? invoiceDetail.order_items : []);
                                return (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
                                            <div style={{ padding: '9px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Invoice Total</div>
                                                <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>
                                                    {formatCurrency(summary?.invoiceTotal ?? invoiceDetail.total_amount ?? 0)}
                                                </div>
                                            </div>
                                            <div style={{ padding: '9px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Already Credited</div>
                                                <div style={{ fontSize: 15, fontWeight: 800, color: '#d97706', marginTop: 2 }}>
                                                    {formatCurrency(summary?.alreadyCredited ?? 0)}
                                                </div>
                                            </div>
                                            <div style={{ padding: '9px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Remaining Creditable</div>
                                                <div style={{ fontSize: 15, fontWeight: 800, color: (summary?.remaining ?? 0) > 0 ? '#059669' : '#dc2626', marginTop: 2 }}>
                                                    {formatCurrency(summary?.remaining ?? 0)}
                                                </div>
                                            </div>
                                        </div>

                                        {items.length > 0 && (
                                            <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, overflowX: 'auto' }}>
                                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                                                    <thead>
                                                        <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                                                            <th style={{ padding: '8px 10px' }}>Item</th>
                                                            <th style={{ padding: '8px 10px', textAlign: 'center' }}>Qty</th>
                                                            <th style={{ padding: '8px 10px', textAlign: 'right' }}>Unit Price</th>
                                                            <th style={{ padding: '8px 10px', textAlign: 'right' }}>Total</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {items.map((it, i) => (
                                                            <tr key={it.id || i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                                <td style={{ padding: '8px 10px', fontWeight: 600, color: '#0f172a' }}>
                                                                    {it.product_name || it.name || `Item ${it.product_id || i + 1}`}
                                                                </td>
                                                                <td style={{ padding: '8px 10px', textAlign: 'center', color: '#475569' }}>
                                                                    {it.quantity ?? it.qty ?? 1}
                                                                </td>
                                                                <td style={{ padding: '8px 10px', textAlign: 'right', color: '#475569' }}>
                                                                    {formatCurrency(it.unit_price ?? it.price ?? 0)}
                                                                </td>
                                                                <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>
                                                                    {formatCurrency(it.line_total ?? it.total_amount ?? it.total ?? ((Number(it.unit_price ?? it.price ?? 0)) * (Number(it.quantity ?? it.qty ?? 1))))}
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </div>
                                );
                            })() : null}
                        </div>

                        <div style={{ padding: '12px 20px', borderTop: '1px solid #e5e7eb', background: '#fafafa', display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
                            <button
                                type="button"
                                onClick={() => setShowInvoiceModal(false)}
                                style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', color: '#334155', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}
                            >
                                Close
                            </button>
                            {invoiceDetail?.id && (
                                <button
                                    type="button"
                                    onClick={() => handleDownloadLinkedInvoicePdf(invoiceDetail)}
                                    disabled={invoicePdfLoading}
                                    className="bgst-btn-primary"
                                    style={{ height: 34, padding: '0 14px', fontSize: 12.5 }}
                                >
                                    <BsDownload size={12} /> {invoicePdfLoading ? 'Downloading…' : 'Tax Invoice PDF'}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            <style>{`
                @keyframes spin {
                    from { transform: rotate(0deg); }
                    to { transform: rotate(360deg); }
                }
                .spin {
                    animation: spin 1s linear infinite;
                }
                @keyframes fadeIn {
                    from { opacity: 0; transform: translateY(-8px); }
                    to { opacity: 1; transform: translateY(0); }
                }
            `}</style>
        </BillingPageShell>
    );
};

export default CreditNotesPage;
