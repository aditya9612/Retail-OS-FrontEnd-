import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    BsPercent,
    BsPlus,
    BsSearch,
    BsArrowClockwise,
    BsPencilFill,
    BsTrash,
    BsCheckCircleFill,
    BsXCircleFill,
    BsExclamationTriangleFill,
    BsX,
    BsLightningChargeFill,
    BsUpload,
    BsEye,
    BsBoxSeam,
    BsGearFill,
    BsTag,
    BsLayers,
    BsChevronLeft,
    BsChevronRight,
    BsInfoCircleFill,
    BsFileText,
} from 'react-icons/bs';

import {
    getGstRates,
    createGstRate,
    seedDefaultGstRates,
    bulkImportGstRates,
    getGstRateByHsn,
    getGstRateById,
    patchGstRate,
    updateGstRate,
    deleteGstRate,
    DEFAULT_RETAIL_GST_SLABS,
} from '../../services/gstService';

/* ── Standard Indian Statutory Retail GST Slabs (OpenAPI Schema Valid Slabs) ── */
const STATUTORY_GST_SLABS = [
    { rate: '0.00', num: 0, label: '0% (Nil)', color: '#64748b', bg: '#f1f5f9', desc: 'Fresh milk, food grains, vegetables' },
    { rate: '0.25', num: 0.25, label: '0.25% (Special)', color: '#0284c7', bg: '#e0f2fe', desc: 'Rough diamonds & precious stones' },
    { rate: '1.50', num: 1.5, label: '1.5% (Special)', color: '#0891b2', bg: '#ecfeff', desc: 'Cut & polished diamonds' },
    { rate: '3.00', num: 3, label: '3% (Gold)', color: '#d97706', bg: '#fef3c7', desc: 'Gold, silver & precious jewellery' },
    { rate: '5.00', num: 5, label: '5% (Low)', color: '#059669', bg: '#ecfdf5', desc: 'Apparel under ₹1k, tea, spices' },
    { rate: '12.00', num: 12, label: '12% (Standard 1)', color: '#d97706', bg: '#fffbeb', desc: 'Processed food, leather items, apparel' },
    { rate: '18.00', num: 18, label: '18% (Standard 2)', color: '#4f46e5', bg: '#eef2ff', desc: 'Electronics, IT services, FMCG goods' },
    { rate: '28.00', num: 28, label: '28% (High/Luxury)', color: '#dc2626', bg: '#fef2f2', desc: 'Air conditioners, luxury autos, cement' },
];

const GSTManagement = () => {
    // ── Data States ──
    const [rates, setRates] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [loading, setLoading] = useState(false);
    const [actionLoading, setActionLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    // ── Query Parameters (1:1 with GET /api/v1/gst-rates) ──
    const [searchQuery, setSearchQuery] = useState('');
    const [codeTypeFilter, setCodeTypeFilter] = useState('ALL'); // 'ALL' | 'HSN' | 'SAC'
    const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'true' | 'false'
    const [supplyTypeFilter, setSupplyTypeFilter] = useState(''); // '' | 'intra_state' | 'inter_state'
    const [selectedSlab, setSelectedSlab] = useState('ALL'); // 'ALL' | '0.00' | '5.00' etc.
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    // ── Modals & Drawers ──
    const [showRateModal, setShowRateModal] = useState(false); // Add or Edit Rate
    const [editingRate, setEditingRate] = useState(null);
    const [rateForm, setRateForm] = useState({
        hsn_code: '',
        code_type: 'HSN',
        gst_rate: '18.00',
        description: '',
        status: true,
    });

    const [showBulkModal, setShowBulkModal] = useState(false); // Bulk Import (POST /api/v1/gst-rates/bulk-import)
    const [bulkRows, setBulkRows] = useState([
        { code_type: 'HSN', hsn_code: '', gst_rate: '18.00', description: '' }
    ]);
    const [bulkResult, setBulkResult] = useState(null);

    const [showLookupModal, setShowLookupModal] = useState(false); // Live HSN Lookup (GET /api/v1/gst-rates/hsn/{hsn_code})
    const [lookupHsn, setLookupHsn] = useState('');
    const [lookupSupplyType, setLookupSupplyType] = useState('intra_state');
    const [lookupResult, setLookupResult] = useState(null);
    const [lookupLoading, setLookupLoading] = useState(false);

    const [showDetailModal, setShowDetailModal] = useState(false); // Detail View (GET /api/v1/gst-rates/{rate_id})
    const [detailRate, setDetailRate] = useState(null);
    const [detailSupplyType, setDetailSupplyType] = useState('');
    const [detailLoading, setDetailLoading] = useState(false);

    const [deletingRate, setDeletingRate] = useState(null); // Delete Confirmation (DELETE /api/v1/gst-rates/{rate_id})

    // ── 1. Fetch GST Rates (GET /api/v1/gst-rates) ──
    const fetchRates = useCallback(async () => {
        setLoading(true);
        setErrorMsg('');
        try {
            const params = {
                page,
                page_size: pageSize,
            };
            if (searchQuery.trim()) params.search = searchQuery.trim();
            if (codeTypeFilter !== 'ALL') params.code_type = codeTypeFilter;
            if (statusFilter !== 'ALL') params.status = statusFilter === 'true';
            if (supplyTypeFilter) params.supply_type = supplyTypeFilter;

            const res = await getGstRates(params);
            if (res && typeof res === 'object') {
                if (Array.isArray(res)) {
                    setRates(res);
                    setTotalCount(res.length);
                } else if (Array.isArray(res.items)) {
                    setRates(res.items);
                    setTotalCount(res.total ?? res.items.length);
                } else {
                    setRates([]);
                    setTotalCount(0);
                }
            } else {
                setRates(DEFAULT_RETAIL_GST_SLABS);
                setTotalCount(DEFAULT_RETAIL_GST_SLABS.length);
            }
        } catch (err) {
            setErrorMsg(err.message || 'Failed to load GST Rates.');
            setRates(DEFAULT_RETAIL_GST_SLABS);
            setTotalCount(DEFAULT_RETAIL_GST_SLABS.length);
        } finally {
            setLoading(false);
        }
    }, [page, pageSize, searchQuery, codeTypeFilter, statusFilter, supplyTypeFilter]);

    useEffect(() => {
        fetchRates();
    }, [fetchRates]);

    // Auto-dismiss alert banners
    useEffect(() => {
        if (successMsg) {
            const timer = setTimeout(() => setSuccessMsg(''), 5000);
            return () => clearTimeout(timer);
        }
    }, [successMsg]);

    useEffect(() => {
        if (errorMsg) {
            const timer = setTimeout(() => setErrorMsg(''), 6000);
            return () => clearTimeout(timer);
        }
    }, [errorMsg]);

    // ── KPI Summary Cards Computations ──
    const kpiSummary = useMemo(() => {
        const total = totalCount || rates.length;
        const activeCount = rates.filter(r => r.status !== false).length;
        const hsnCount = rates.filter(r => (r.code_type || 'HSN').toUpperCase() === 'HSN').length;
        const sacCount = rates.filter(r => (r.code_type || '').toUpperCase() === 'SAC').length;
        return { total, activeCount, hsnCount, sacCount };
    }, [rates, totalCount]);

    // ── Client-side Filter by Specific Slab Pill ──
    const displayedRates = useMemo(() => {
        if (selectedSlab === 'ALL') return rates;
        return rates.filter(r => parseFloat(r.gst_rate || 0) === parseFloat(selectedSlab));
    }, [rates, selectedSlab]);

    // ── 2. Add / Edit GST Rate (POST / PUT / PATCH) ──
    const handleOpenAdd = () => {
        setEditingRate(null);
        setRateForm({
            hsn_code: '',
            code_type: 'HSN',
            gst_rate: '18.00',
            description: '',
            status: true,
        });
        setShowRateModal(true);
    };

    const handleOpenEdit = (rate) => {
        setEditingRate(rate);
        setRateForm({
            hsn_code: rate.hsn_code || '',
            code_type: rate.code_type === 'SAC' ? 'SAC' : 'HSN',
            gst_rate: parseFloat(rate.gst_rate || 18).toFixed(2),
            description: rate.description || '',
            status: rate.status !== false,
        });
        setShowRateModal(true);
    };

    const handleSaveRate = async (e) => {
        e.preventDefault();
        setErrorMsg('');
        const cleanHsn = String(rateForm.hsn_code || '').trim();

        if (!cleanHsn || cleanHsn.length < 4 || cleanHsn.length > 8) {
            setErrorMsg('HSN/SAC Code must be between 4 and 8 digits (e.g. 6109, 8471, or 9983).');
            return;
        }

        setActionLoading(true);
        try {
            if (editingRate) {
                // PUT /api/v1/gst-rates/{rate_id}
                const updated = await updateGstRate(editingRate.id, {
                    hsn_code: cleanHsn,
                    code_type: rateForm.code_type,
                    gst_rate: rateForm.gst_rate,
                    description: rateForm.description ? rateForm.description.trim() : null,
                    status: rateForm.status,
                });
                setSuccessMsg(`GST Rate for ${rateForm.code_type} ${cleanHsn} updated successfully.`);
                setShowRateModal(false);
                fetchRates();
            } else {
                // POST /api/v1/gst-rates
                await createGstRate({
                    hsn_code: cleanHsn,
                    code_type: rateForm.code_type,
                    gst_rate: rateForm.gst_rate,
                    description: rateForm.description ? rateForm.description.trim() : null,
                });
                setSuccessMsg(`GST Rate for ${rateForm.code_type} ${cleanHsn} (${rateForm.gst_rate}%) created successfully.`);
                setShowRateModal(false);
                fetchRates();
            }
        } catch (err) {
            setErrorMsg(err.message || 'Failed to save GST Rate.');
        } finally {
            setActionLoading(false);
        }
    };

    // ── 3. Toggle Status (PATCH /api/v1/gst-rates/{rate_id}) ──
    const handleToggleStatus = async (rate) => {
        const newStatus = !rate.status;
        setActionLoading(true);
        try {
            await patchGstRate(rate.id, { status: newStatus });
            setRates(prev => prev.map(r => r.id === rate.id ? { ...r, status: newStatus } : r));
            setSuccessMsg(`Status for HSN ${rate.hsn_code} changed to ${newStatus ? 'Active' : 'Inactive'}.`);
        } catch (err) {
            setErrorMsg(err.message || 'Failed to update status.');
        } finally {
            setActionLoading(false);
        }
    };

    // ── 4. Seed Standard Defaults (POST /api/v1/gst-rates/seed-defaults) ──
    const handleSeedDefaults = async () => {
        if (!window.confirm('Populate standard statutory retail GST slabs (0%, 5%, 12%, 18%, 28%) via POST /api/v1/gst-rates/seed-defaults?')) {
            return;
        }
        setActionLoading(true);
        setErrorMsg('');
        try {
            const res = await seedDefaultGstRates();
            setSuccessMsg(res?.message || 'Standard retail GST slabs seeded successfully!');
            fetchRates();
        } catch (err) {
            setErrorMsg(err.message || 'Failed to seed default GST rates.');
        } finally {
            setActionLoading(false);
        }
    };

    // ── 5. Delete GST Rate (DELETE /api/v1/gst-rates/{rate_id}) ──
    const handleConfirmDelete = async () => {
        if (!deletingRate) return;
        setActionLoading(true);
        setErrorMsg('');
        try {
            const res = await deleteGstRate(deletingRate.id);
            setSuccessMsg(res?.message || `GST Rate for ${deletingRate.hsn_code} deleted successfully.`);
            setDeletingRate(null);
            fetchRates();
        } catch (err) {
            setErrorMsg(err.message || 'Failed to delete GST Rate.');
        } finally {
            setActionLoading(false);
        }
    };

    // ── 6. HSN/SAC Live Lookup (GET /api/v1/gst-rates/hsn/{hsn_code}) ──
    const handleLookup = async (e) => {
        e?.preventDefault();
        const code = lookupHsn.trim();
        if (!code) return;
        setLookupLoading(true);
        setLookupResult(null);
        setErrorMsg('');
        try {
            const res = await getGstRateByHsn(code, lookupSupplyType || null);
            setLookupResult(res);
        } catch (err) {
            setErrorMsg(err.message || `No GST Rate found for code ${code}.`);
        } finally {
            setLookupLoading(false);
        }
    };

    // ── 7. View Details by ID (GET /api/v1/gst-rates/{rate_id}) ──
    const handleViewDetail = async (rate) => {
        setDetailRate(rate);
        setShowDetailModal(true);
        setDetailLoading(true);
        try {
            const fresh = await getGstRateById(rate.id, detailSupplyType || null);
            if (fresh) setDetailRate(fresh);
        } catch (_) {
            // Keep existing
        } finally {
            setDetailLoading(false);
        }
    };

    const handleDetailSupplyTypeChange = async (st) => {
        setDetailSupplyType(st);
        if (!detailRate?.id) return;
        setDetailLoading(true);
        try {
            const updated = await getGstRateById(detailRate.id, st || null);
            if (updated) setDetailRate(updated);
        } catch (_) {}
        finally {
            setDetailLoading(false);
        }
    };

    // ── 8. Bulk Import (POST /api/v1/gst-rates/bulk-import) ──
    const handleAddBulkRow = () => {
        if (bulkRows.length >= 500) return;
        setBulkRows(prev => [...prev, { code_type: 'HSN', hsn_code: '', gst_rate: '18.00', description: '' }]);
    };

    const handleRemoveBulkRow = (index) => {
        if (bulkRows.length <= 1) return;
        setBulkRows(prev => prev.filter((_, i) => i !== index));
    };

    const handleBulkRowChange = (index, field, value) => {
        setBulkRows(prev => {
            const next = [...prev];
            next[index] = { ...next[index], [field]: value };
            return next;
        });
    };

    const handleLoadSampleBulkData = () => {
        setBulkRows([
            { code_type: 'HSN', hsn_code: '0401', gst_rate: '0.00', description: 'Fresh milk and non-flavored dairy' },
            { code_type: 'HSN', hsn_code: '1006', gst_rate: '5.00', description: 'Rice and food grains' },
            { code_type: 'HSN', hsn_code: '6109', gst_rate: '12.00', description: 'T-shirts and knitted apparel' },
            { code_type: 'HSN', hsn_code: '8471', gst_rate: '18.00', description: 'Computers, laptops and accessories' },
            { code_type: 'SAC', hsn_code: '9983', gst_rate: '18.00', description: 'IT and technical consulting services' },
            { code_type: 'HSN', hsn_code: '7113', gst_rate: '3.00', description: 'Gold and precious jewellery' },
        ]);
        setBulkResult(null);
    };

    const handleSubmitBulkImport = async () => {
        const validItems = bulkRows.filter(r => r.hsn_code && r.hsn_code.trim().length >= 4);
        if (validItems.length === 0) {
            setErrorMsg('Please enter at least one valid HSN/SAC code (4 to 8 digits).');
            return;
        }

        setActionLoading(true);
        setBulkResult(null);
        setErrorMsg('');
        try {
            const res = await bulkImportGstRates(validItems);
            setBulkResult(res);
            setSuccessMsg(res?.message || `Successfully imported ${validItems.length} HSN/SAC rates!`);
            fetchRates();
        } catch (err) {
            setErrorMsg(err.message || 'Failed to bulk import GST Rates.');
        } finally {
            setActionLoading(false);
        }
    };

    // Calculate live breakdown for modal
    const calculatedModalTax = useMemo(() => {
        const rate = parseFloat(rateForm.gst_rate || 0);
        return {
            total: rate.toFixed(2),
            cgst: (rate / 2).toFixed(2),
            sgst: (rate / 2).toFixed(2),
            igst: rate.toFixed(2),
        };
    }, [rateForm.gst_rate]);

    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

    return (
        <div style={{ padding: '24px 28px', minHeight: '100vh', background: '#f8fafc', color: '#0f172a' }}>
            {/* ── Page Header ── */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24, flexWrap: 'wrap', gap: 16 }}>
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div
                            style={{
                                width: 40,
                                height: 40,
                                borderRadius: 12,
                                background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
                                color: '#ffffff',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: 20,
                                boxShadow: '0 4px 10px rgba(79, 70, 229, 0.25)',
                            }}
                        >
                            <BsPercent />
                        </div>
                        <div>
                            <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0, color: '#0f172a', letterSpacing: '-0.02em' }}>
                                GST Rates & Slabs
                            </h1>
                            <p style={{ fontSize: 13, color: '#64748b', margin: '2px 0 0 0' }}>
                                GST tax slab definitions and HSN/SAC rate configurations (/api/v1/gst-rates)
                            </p>
                        </div>
                    </div>
                </div>

                {/* Primary Action Buttons */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <button
                        type="button"
                        onClick={() => {
                            setLookupHsn('');
                            setLookupResult(null);
                            setShowLookupModal(true);
                        }}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '9px 15px',
                            background: '#ffffff',
                            border: '1px solid #cbd5e1',
                            borderRadius: 10,
                            color: '#334155',
                            fontSize: 13,
                            fontWeight: 600,
                            cursor: 'pointer',
                            boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                        }}
                        title="Lookup GST rate by HSN/SAC code"
                    >
                        <BsSearch size={13} style={{ color: '#4f46e5' }} />
                        HSN Lookup
                    </button>

                    <button
                        type="button"
                        onClick={handleSeedDefaults}
                        disabled={actionLoading}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '9px 15px',
                            background: '#ffffff',
                            border: '1px solid #cbd5e1',
                            borderRadius: 10,
                            color: '#334155',
                            fontSize: 13,
                            fontWeight: 600,
                            cursor: actionLoading ? 'not-allowed' : 'pointer',
                            boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                        }}
                        title="Seed statutory standard retail slabs (0%, 5%, 12%, 18%, 28%)"
                    >
                        <BsLightningChargeFill size={13} style={{ color: '#f59e0b' }} />
                        Seed Defaults
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            setBulkResult(null);
                            setShowBulkModal(true);
                        }}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '9px 15px',
                            background: '#ffffff',
                            border: '1px solid #cbd5e1',
                            borderRadius: 10,
                            color: '#334155',
                            fontSize: 13,
                            fontWeight: 600,
                            cursor: 'pointer',
                            boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                        }}
                        title="Bulk Import HSN/SAC rates"
                    >
                        <BsUpload size={13} style={{ color: '#059669' }} />
                        Bulk Import
                    </button>

                    <button
                        type="button"
                        onClick={handleOpenAdd}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '9px 18px',
                            background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
                            border: 'none',
                            borderRadius: 10,
                            color: '#ffffff',
                            fontSize: 13.5,
                            fontWeight: 700,
                            cursor: 'pointer',
                            boxShadow: '0 3px 8px rgba(79, 70, 229, 0.3)',
                        }}
                    >
                        <BsPlus size={18} />
                        Add GST Rate
                    </button>
                </div>
            </div>

            {/* ── Banners: Success / Error ── */}
            {successMsg && (
                <div
                    style={{
                        padding: '12px 16px',
                        background: '#ecfdf5',
                        border: '1px solid #a7f3d0',
                        borderRadius: 10,
                        color: '#065f46',
                        fontSize: 13,
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: 20,
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <BsCheckCircleFill style={{ color: '#10b981' }} />
                        <span>{successMsg}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setSuccessMsg('')}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#065f46' }}
                    >
                        <BsX size={18} />
                    </button>
                </div>
            )}

            {errorMsg && (
                <div
                    style={{
                        padding: '12px 16px',
                        background: '#fef2f2',
                        border: '1px solid #fecaca',
                        borderRadius: 10,
                        color: '#991b1b',
                        fontSize: 13,
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: 20,
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <BsExclamationTriangleFill style={{ color: '#ef4444' }} />
                        <span>{errorMsg}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setErrorMsg('')}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#991b1b' }}
                    >
                        <BsX size={18} />
                    </button>
                </div>
            )}

            {/* ── KPI Summary Cards ── */}
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                    gap: 16,
                    marginBottom: 22,
                }}
            >
                <div
                    style={{
                        background: '#ffffff',
                        borderRadius: 14,
                        padding: '18px 20px',
                        border: '1px solid #f1f5f9',
                        boxShadow: '0 2px 8px -2px rgba(15, 23, 42, 0.04)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                    }}
                >
                    <div>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            Total Configured
                        </div>
                        <div style={{ fontSize: 26, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
                            {kpiSummary.total}
                        </div>
                        <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                            HSN/SAC rate definitions
                        </div>
                    </div>
                    <div style={{ width: 44, height: 44, borderRadius: 12, background: '#eef2ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>
                        <BsLayers />
                    </div>
                </div>

                <div
                    style={{
                        background: '#ffffff',
                        borderRadius: 14,
                        padding: '18px 20px',
                        border: '1px solid #f1f5f9',
                        boxShadow: '0 2px 8px -2px rgba(15, 23, 42, 0.04)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                    }}
                >
                    <div>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            Active Slabs
                        </div>
                        <div style={{ fontSize: 26, fontWeight: 800, color: '#059669', marginTop: 4 }}>
                            {kpiSummary.activeCount}
                        </div>
                        <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                            Currently enabled
                        </div>
                    </div>
                    <div style={{ width: 44, height: 44, borderRadius: 12, background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>
                        <BsCheckCircleFill />
                    </div>
                </div>

                <div
                    style={{
                        background: '#ffffff',
                        borderRadius: 14,
                        padding: '18px 20px',
                        border: '1px solid #f1f5f9',
                        boxShadow: '0 2px 8px -2px rgba(15, 23, 42, 0.04)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                    }}
                >
                    <div>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            Goods (HSN)
                        </div>
                        <div style={{ fontSize: 26, fontWeight: 800, color: '#0284c7', marginTop: 4 }}>
                            {kpiSummary.hsnCount}
                        </div>
                        <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                            Retail & physical items
                        </div>
                    </div>
                    <div style={{ width: 44, height: 44, borderRadius: 12, background: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>
                        <BsBoxSeam />
                    </div>
                </div>

                <div
                    style={{
                        background: '#ffffff',
                        borderRadius: 14,
                        padding: '18px 20px',
                        border: '1px solid #f1f5f9',
                        boxShadow: '0 2px 8px -2px rgba(15, 23, 42, 0.04)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                    }}
                >
                    <div>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            Services (SAC)
                        </div>
                        <div style={{ fontSize: 26, fontWeight: 800, color: '#7c3aed', marginTop: 4 }}>
                            {kpiSummary.sacCount}
                        </div>
                        <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                            Consulting & service codes
                        </div>
                    </div>
                    <div style={{ width: 44, height: 44, borderRadius: 12, background: '#f3e8ff', color: '#7c3aed', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>
                        <BsGearFill />
                    </div>
                </div>
            </div>

            {/* ── Main Data Card ── */}
            <div
                style={{
                    background: '#ffffff',
                    borderRadius: 16,
                    border: '1px solid #f1f5f9',
                    boxShadow: '0 4px 16px -2px rgba(15, 23, 42, 0.05)',
                    overflow: 'hidden',
                }}
            >
                {/* Filter Bar (1:1 with GET /api/v1/gst-rates query parameters) */}
                <div
                    style={{
                        padding: '16px 20px',
                        borderBottom: '1px solid #f1f5f9',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 12,
                    }}
                >
                    {/* Top Row: Search & Dropdown Filters */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                        {/* Search Input */}
                        <div style={{ position: 'relative', flex: '1 1 260px', minWidth: 200 }}>
                            <BsSearch
                                size={14}
                                style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
                            />
                            <input
                                type="text"
                                placeholder="Search by HSN/SAC code or description..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                style={{
                                    width: '100%',
                                    padding: '9px 12px 9px 34px',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: 10,
                                    fontSize: 13,
                                    color: '#0f172a',
                                    background: '#f8fafc',
                                    outline: 'none',
                                    boxSizing: 'border-box',
                                }}
                            />
                        </div>

                        {/* Code Type Filter: code_type */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <label style={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>Type:</label>
                            <select
                                value={codeTypeFilter}
                                onChange={(e) => {
                                    setCodeTypeFilter(e.target.value);
                                    setPage(1);
                                }}
                                style={{
                                    padding: '8px 12px',
                                    borderRadius: 8,
                                    border: '1px solid #e2e8f0',
                                    fontSize: 12.5,
                                    color: '#334155',
                                    background: '#ffffff',
                                    outline: 'none',
                                    fontWeight: 500,
                                    cursor: 'pointer',
                                }}
                            >
                                <option value="ALL">All Types</option>
                                <option value="HSN">HSN (Goods)</option>
                                <option value="SAC">SAC (Services)</option>
                            </select>
                        </div>

                        {/* Status Filter: status */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <label style={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>Status:</label>
                            <select
                                value={statusFilter}
                                onChange={(e) => {
                                    setStatusFilter(e.target.value);
                                    setPage(1);
                                }}
                                style={{
                                    padding: '8px 12px',
                                    borderRadius: 8,
                                    border: '1px solid #e2e8f0',
                                    fontSize: 12.5,
                                    color: '#334155',
                                    background: '#ffffff',
                                    outline: 'none',
                                    fontWeight: 500,
                                    cursor: 'pointer',
                                }}
                            >
                                <option value="ALL">All Status</option>
                                <option value="true">Active Only</option>
                                <option value="false">Inactive Only</option>
                            </select>
                        </div>

                        {/* Supply Type Filter: supply_type */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <label style={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>Supply Mode:</label>
                            <select
                                value={supplyTypeFilter}
                                onChange={(e) => {
                                    setSupplyTypeFilter(e.target.value);
                                    setPage(1);
                                }}
                                style={{
                                    padding: '8px 12px',
                                    borderRadius: 8,
                                    border: '1px solid #e2e8f0',
                                    fontSize: 12.5,
                                    color: '#334155',
                                    background: '#ffffff',
                                    outline: 'none',
                                    fontWeight: 500,
                                    cursor: 'pointer',
                                }}
                                title="intra_state returns CGST+SGST only; inter_state returns IGST only"
                            >
                                <option value="">Standard (All Tax Heads)</option>
                                <option value="intra_state">Intra-State (CGST + SGST)</option>
                                <option value="inter_state">Inter-State (IGST)</option>
                            </select>
                        </div>

                        {/* Refresh Button */}
                        <button
                            type="button"
                            onClick={fetchRates}
                            disabled={loading}
                            style={{
                                padding: '8px 12px',
                                borderRadius: 8,
                                border: '1px solid #e2e8f0',
                                background: '#ffffff',
                                color: '#475569',
                                cursor: loading ? 'not-allowed' : 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                fontSize: 12.5,
                                fontWeight: 600,
                            }}
                            title="Refresh GST rates from backend"
                        >
                            <BsArrowClockwise className={loading ? 'spin' : ''} />
                            Refresh
                        </button>
                    </div>

                    {/* Bottom Row: Quick Slab Filter Pills */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', paddingTop: 2 }}>
                        <span style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginRight: 4 }}>
                            Slabs:
                        </span>
                        <button
                            type="button"
                            onClick={() => setSelectedSlab('ALL')}
                            style={{
                                padding: '4px 10px',
                                borderRadius: 20,
                                border: '1px solid',
                                borderColor: selectedSlab === 'ALL' ? '#4f46e5' : '#e2e8f0',
                                background: selectedSlab === 'ALL' ? '#4f46e5' : '#ffffff',
                                color: selectedSlab === 'ALL' ? '#ffffff' : '#475569',
                                fontSize: 11.5,
                                fontWeight: 600,
                                cursor: 'pointer',
                            }}
                        >
                            All Slabs
                        </button>
                        {STATUTORY_GST_SLABS.map(slab => {
                            const isSelected = selectedSlab === slab.rate;
                            return (
                                <button
                                    key={slab.rate}
                                    type="button"
                                    onClick={() => setSelectedSlab(slab.rate)}
                                    style={{
                                        padding: '4px 10px',
                                        borderRadius: 20,
                                        border: '1px solid',
                                        borderColor: isSelected ? slab.color : '#e2e8f0',
                                        background: isSelected ? slab.color : slab.bg,
                                        color: isSelected ? '#ffffff' : slab.color,
                                        fontSize: 11.5,
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                    }}
                                >
                                    {slab.label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* ── GST Rates Data Table ── */}
                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                        <thead>
                            <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 700, fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                <th style={{ padding: '12px 18px' }}>HSN / SAC Code</th>
                                <th style={{ padding: '12px 16px' }}>Description</th>
                                <th style={{ padding: '12px 14px', textAlign: 'center' }}>Total GST</th>
                                <th style={{ padding: '12px 14px', textAlign: 'center' }}>CGST</th>
                                <th style={{ padding: '12px 14px', textAlign: 'center' }}>SGST</th>
                                <th style={{ padding: '12px 14px', textAlign: 'center' }}>IGST</th>
                                <th style={{ padding: '12px 16px', textAlign: 'center' }}>Status</th>
                                <th style={{ padding: '12px 18px', textAlign: 'right' }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr>
                                    <td colSpan={8} style={{ padding: 48, textAlign: 'center', color: '#64748b' }}>
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                                            <BsArrowClockwise size={24} className="spin" style={{ color: '#4f46e5' }} />
                                            <span>Loading GST Rates from backend...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : displayedRates.length === 0 ? (
                                <tr>
                                    <td colSpan={8} style={{ padding: 48, textAlign: 'center', color: '#64748b' }}>
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                                            <BsPercent size={32} style={{ color: '#cbd5e1' }} />
                                            <div style={{ fontSize: 15, fontWeight: 700, color: '#334155' }}>No GST Rates Found</div>
                                            <div style={{ fontSize: 12.5, color: '#64748b' }}>
                                                Try adjusting search keywords or click "Seed Defaults" to populate standard retail slabs.
                                            </div>
                                            <button
                                                type="button"
                                                onClick={handleSeedDefaults}
                                                style={{
                                                    marginTop: 8,
                                                    padding: '7px 14px',
                                                    background: '#4f46e5',
                                                    color: '#ffffff',
                                                    border: 'none',
                                                    borderRadius: 8,
                                                    fontSize: 12,
                                                    fontWeight: 600,
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                Seed Standard Slabs
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                displayedRates.map((rate) => {
                                    const rateNum = parseFloat(rate.gst_rate || 0);
                                    const isSac = (rate.code_type || '').toUpperCase() === 'SAC';
                                    const cgstVal = rate.cgst !== undefined ? parseFloat(rate.cgst) : (rateNum / 2);
                                    const sgstVal = rate.sgst !== undefined ? parseFloat(rate.sgst) : (rateNum / 2);
                                    const igstVal = rate.igst !== undefined ? parseFloat(rate.igst) : rateNum;

                                    return (
                                        <tr
                                            key={rate.id || rate.hsn_code}
                                            style={{
                                                borderBottom: '1px solid #f1f5f9',
                                                transition: 'background-color 0.15s ease',
                                            }}
                                            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#fafafa')}
                                            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                                        >
                                            {/* HSN / SAC Code & Badge */}
                                            <td style={{ padding: '14px 18px', fontWeight: 700, color: '#0f172a' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                    <span
                                                        style={{
                                                            fontSize: 10,
                                                            fontWeight: 800,
                                                            padding: '2px 6px',
                                                            borderRadius: 5,
                                                            background: isSac ? '#f3e8ff' : '#e0f2fe',
                                                            color: isSac ? '#7c3aed' : '#0284c7',
                                                            letterSpacing: '0.04em',
                                                        }}
                                                    >
                                                        {isSac ? 'SAC' : 'HSN'}
                                                    </span>
                                                    <span style={{ fontSize: 13.5, fontFamily: 'monospace' }}>
                                                        {rate.hsn_code}
                                                    </span>
                                                </div>
                                            </td>

                                            {/* Description */}
                                            <td style={{ padding: '14px 16px', color: '#475569', maxWidth: 280 }}>
                                                <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={rate.description || 'No description provided'}>
                                                    {rate.description || <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>—</span>}
                                                </div>
                                            </td>

                                            {/* Total GST Rate */}
                                            <td style={{ padding: '14px 14px', textAlign: 'center' }}>
                                                <span
                                                    style={{
                                                        padding: '4px 10px',
                                                        borderRadius: 8,
                                                        fontWeight: 800,
                                                        fontSize: 12.5,
                                                        background: rateNum === 0 ? '#f1f5f9' : rateNum <= 5 ? '#ecfdf5' : rateNum <= 18 ? '#eef2ff' : '#fef2f2',
                                                        color: rateNum === 0 ? '#64748b' : rateNum <= 5 ? '#059669' : rateNum <= 18 ? '#4f46e5' : '#dc2626',
                                                    }}
                                                >
                                                    {rateNum.toFixed(2)}%
                                                </span>
                                            </td>

                                            {/* CGST */}
                                            <td style={{ padding: '14px 14px', textAlign: 'center', color: '#334155', fontWeight: 600 }}>
                                                {cgstVal.toFixed(2)}%
                                            </td>

                                            {/* SGST */}
                                            <td style={{ padding: '14px 14px', textAlign: 'center', color: '#334155', fontWeight: 600 }}>
                                                {sgstVal.toFixed(2)}%
                                            </td>

                                            {/* IGST */}
                                            <td style={{ padding: '14px 14px', textAlign: 'center', color: '#4f46e5', fontWeight: 700 }}>
                                                {igstVal.toFixed(2)}%
                                            </td>

                                            {/* Status: Active / Inactive Toggle Switch */}
                                            <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                                                <button
                                                    type="button"
                                                    onClick={() => handleToggleStatus(rate)}
                                                    disabled={actionLoading}
                                                    style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 5,
                                                        padding: '4px 9px',
                                                        borderRadius: 20,
                                                        border: 'none',
                                                        background: rate.status !== false ? '#ecfdf5' : '#fef2f2',
                                                        color: rate.status !== false ? '#059669' : '#dc2626',
                                                        fontSize: 11,
                                                        fontWeight: 700,
                                                        cursor: 'pointer',
                                                    }}
                                                    title="Click to toggle active status via PATCH /api/v1/gst-rates/{rate_id}"
                                                >
                                                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: rate.status !== false ? '#10b981' : '#ef4444' }} />
                                                    {rate.status !== false ? 'Active' : 'Inactive'}
                                                </button>
                                            </td>

                                            {/* Actions */}
                                            <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                                    {/* View Detail Button */}
                                                    <button
                                                        type="button"
                                                        onClick={() => handleViewDetail(rate)}
                                                        style={{
                                                            width: 30,
                                                            height: 30,
                                                            borderRadius: 8,
                                                            border: '1px solid #e2e8f0',
                                                            background: '#ffffff',
                                                            color: '#475569',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            cursor: 'pointer',
                                                        }}
                                                        title="View full details (GET /api/v1/gst-rates/{rate_id})"
                                                    >
                                                        <BsEye size={13} />
                                                    </button>

                                                    {/* Edit Button */}
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenEdit(rate)}
                                                        style={{
                                                            width: 30,
                                                            height: 30,
                                                            borderRadius: 8,
                                                            border: '1px solid #e2e8f0',
                                                            background: '#ffffff',
                                                            color: '#2563eb',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            cursor: 'pointer',
                                                        }}
                                                        title="Edit rate (PUT / PATCH /api/v1/gst-rates/{rate_id})"
                                                    >
                                                        <BsPencilFill size={11} />
                                                    </button>

                                                    {/* Delete Button */}
                                                    <button
                                                        type="button"
                                                        onClick={() => setDeletingRate(rate)}
                                                        style={{
                                                            width: 30,
                                                            height: 30,
                                                            borderRadius: 8,
                                                            border: '1px solid #fee2e2',
                                                            background: '#fff5f5',
                                                            color: '#dc2626',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            cursor: 'pointer',
                                                        }}
                                                        title="Delete rate (DELETE /api/v1/gst-rates/{rate_id})"
                                                    >
                                                        <BsTrash size={12} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* ── Pagination Footer ── */}
                <div
                    style={{
                        padding: '14px 20px',
                        borderTop: '1px solid #f1f5f9',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 12,
                        fontSize: 12.5,
                        color: '#64748b',
                    }}
                >
                    <div>
                        Showing <strong>{displayedRates.length}</strong> of <strong>{totalCount || rates.length}</strong> rate entries
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span>Page size:</span>
                            <select
                                value={pageSize}
                                onChange={(e) => {
                                    setPageSize(Number(e.target.value));
                                    setPage(1);
                                }}
                                style={{
                                    padding: '4px 8px',
                                    borderRadius: 6,
                                    border: '1px solid #cbd5e1',
                                    fontSize: 12,
                                    outline: 'none',
                                    background: '#ffffff',
                                }}
                            >
                                <option value={10}>10</option>
                                <option value={25}>25</option>
                                <option value={50}>50</option>
                                <option value={100}>100</option>
                            </select>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <button
                                type="button"
                                onClick={() => setPage(p => Math.max(1, p - 1))}
                                disabled={page <= 1}
                                style={{
                                    width: 28,
                                    height: 28,
                                    borderRadius: 6,
                                    border: '1px solid #cbd5e1',
                                    background: page <= 1 ? '#f8fafc' : '#ffffff',
                                    color: page <= 1 ? '#cbd5e1' : '#334155',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: page <= 1 ? 'not-allowed' : 'pointer',
                                }}
                            >
                                <BsChevronLeft size={10} />
                            </button>
                            <span style={{ fontWeight: 600 }}>Page {page} of {totalPages}</span>
                            <button
                                type="button"
                                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                                disabled={page >= totalPages}
                                style={{
                                    width: 28,
                                    height: 28,
                                    borderRadius: 6,
                                    border: '1px solid #cbd5e1',
                                    background: page >= totalPages ? '#f8fafc' : '#ffffff',
                                    color: page >= totalPages ? '#cbd5e1' : '#334155',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: page >= totalPages ? 'not-allowed' : 'pointer',
                                }}
                            >
                                <BsChevronRight size={10} />
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* ========================================================================= */}
            {/* MODAL 1: ADD / EDIT GST RATE (POST / PUT /api/v1/gst-rates)                */}
            {/* Fields strictly matching GstRateCreate / GstRateUpdate                     */}
            {/* ========================================================================= */}
            {showRateModal && (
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
                        padding: 16,
                    }}
                    onClick={() => setShowRateModal(false)}
                >
                    <div
                        style={{
                            background: '#ffffff',
                            borderRadius: 20,
                            width: '100%',
                            maxWidth: 480,
                            boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)',
                            overflow: 'hidden',
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div
                            style={{
                                padding: '18px 24px',
                                borderBottom: '1px solid #f1f5f9',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ width: 34, height: 34, borderRadius: 10, background: '#eef2ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <BsPercent size={16} />
                                </div>
                                <div>
                                    <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>
                                        {editingRate ? 'Edit GST Rate' : 'Create New GST Rate'}
                                    </h3>
                                    <p style={{ fontSize: 11.5, color: '#64748b', margin: '2px 0 0 0' }}>
                                        {editingRate ? 'PUT /api/v1/gst-rates/{rate_id}' : 'POST /api/v1/gst-rates'}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowRateModal(false)}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
                            >
                                <BsX size={22} />
                            </button>
                        </div>

                        {/* Modal Form */}
                        <form onSubmit={handleSaveRate} style={{ padding: '20px 24px' }}>
                            {/* Code Type & HSN Code Row */}
                            <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: 12, marginBottom: 16 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                                        Type
                                    </label>
                                    <select
                                        value={rateForm.code_type}
                                        onChange={(e) => setRateForm(prev => ({ ...prev, code_type: e.target.value }))}
                                        style={{
                                            width: '100%',
                                            padding: '9px 10px',
                                            borderRadius: 8,
                                            border: '1.5px solid #cbd5e1',
                                            fontSize: 13,
                                            fontWeight: 600,
                                            outline: 'none',
                                            background: '#ffffff',
                                        }}
                                    >
                                        <option value="HSN">HSN (Goods)</option>
                                        <option value="SAC">SAC (Services)</option>
                                    </select>
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                                        {rateForm.code_type} Code <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                    <input
                                        type="text"
                                        maxLength={8}
                                        placeholder="e.g. 6109 or 8471 (4-8 digits)"
                                        value={rateForm.hsn_code}
                                        onChange={(e) => setRateForm(prev => ({ ...prev, hsn_code: e.target.value.replace(/[^0-9]/g, '') }))}
                                        required
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            borderRadius: 8,
                                            border: '1.5px solid #cbd5e1',
                                            fontSize: 13.5,
                                            fontWeight: 700,
                                            outline: 'none',
                                            boxSizing: 'border-box',
                                        }}
                                    />
                                    <span style={{ fontSize: 11, color: '#64748b' }}>Must be 4 to 8 digits</span>
                                </div>
                            </div>

                            {/* GST Rate Slab */}
                            <div style={{ marginBottom: 16 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                                    GST Tax Slab <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <select
                                    value={rateForm.gst_rate}
                                    onChange={(e) => setRateForm(prev => ({ ...prev, gst_rate: e.target.value }))}
                                    style={{
                                        width: '100%',
                                        padding: '9px 12px',
                                        borderRadius: 8,
                                        border: '1.5px solid #cbd5e1',
                                        fontSize: 13.5,
                                        fontWeight: 700,
                                        outline: 'none',
                                        background: '#ffffff',
                                    }}
                                >
                                    {STATUTORY_GST_SLABS.map(s => (
                                        <option key={s.rate} value={s.rate}>
                                            {s.label} — {s.desc}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Live Tax Breakdown Card */}
                            <div
                                style={{
                                    background: '#f8fafc',
                                    borderRadius: 10,
                                    padding: '12px 14px',
                                    border: '1px solid #e2e8f0',
                                    marginBottom: 16,
                                }}
                            >
                                <div style={{ fontSize: 11.5, fontWeight: 700, color: '#475569', marginBottom: 8 }}>
                                    Statutory Tax Breakdown Preview:
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, textAlign: 'center' }}>
                                    <div style={{ background: '#ffffff', padding: '6px', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                                        <div style={{ fontSize: 10, color: '#64748b', fontWeight: 600 }}>CGST (Intra)</div>
                                        <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>{calculatedModalTax.cgst}%</div>
                                    </div>
                                    <div style={{ background: '#ffffff', padding: '6px', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                                        <div style={{ fontSize: 10, color: '#64748b', fontWeight: 600 }}>SGST (Intra)</div>
                                        <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>{calculatedModalTax.sgst}%</div>
                                    </div>
                                    <div style={{ background: '#ffffff', padding: '6px', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                                        <div style={{ fontSize: 10, color: '#64748b', fontWeight: 600 }}>IGST (Inter)</div>
                                        <div style={{ fontSize: 13, fontWeight: 800, color: '#4f46e5' }}>{calculatedModalTax.igst}%</div>
                                    </div>
                                </div>
                            </div>

                            {/* Description */}
                            <div style={{ marginBottom: 16 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                                    Description (Optional, max 255 chars)
                                </label>
                                <textarea
                                    maxLength={255}
                                    rows={2}
                                    placeholder="e.g. Cotton t-shirts, knitted apparel, electronic components..."
                                    value={rateForm.description}
                                    onChange={(e) => setRateForm(prev => ({ ...prev, description: e.target.value }))}
                                    style={{
                                        width: '100%',
                                        padding: '9px 12px',
                                        borderRadius: 8,
                                        border: '1.5px solid #cbd5e1',
                                        fontSize: 13,
                                        outline: 'none',
                                        resize: 'none',
                                        boxSizing: 'border-box',
                                    }}
                                />
                            </div>

                            {/* Status Toggle (For Edit) */}
                            {editingRate && (
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
                                    <div>
                                        <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>Active Status</div>
                                        <div style={{ fontSize: 11.5, color: '#64748b' }}>Disable rate to prevent usage in POS billing</div>
                                    </div>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                                        <input
                                            type="checkbox"
                                            checked={rateForm.status}
                                            onChange={(e) => setRateForm(prev => ({ ...prev, status: e.target.checked }))}
                                            style={{ width: 18, height: 18, accentColor: '#4f46e5', cursor: 'pointer' }}
                                        />
                                        <span style={{ fontSize: 12.5, fontWeight: 600, color: rateForm.status ? '#059669' : '#dc2626' }}>
                                            {rateForm.status ? 'Active' : 'Inactive'}
                                        </span>
                                    </label>
                                </div>
                            )}

                            {/* Form Actions */}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button
                                    type="button"
                                    onClick={() => setShowRateModal(false)}
                                    style={{
                                        padding: '9px 16px',
                                        borderRadius: 8,
                                        border: '1px solid #cbd5e1',
                                        background: '#ffffff',
                                        color: '#475569',
                                        fontSize: 13,
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                    }}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={actionLoading}
                                    style={{
                                        padding: '9px 20px',
                                        borderRadius: 8,
                                        border: 'none',
                                        background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
                                        color: '#ffffff',
                                        fontSize: 13,
                                        fontWeight: 700,
                                        cursor: actionLoading ? 'not-allowed' : 'pointer',
                                    }}
                                >
                                    {actionLoading ? 'Saving...' : (editingRate ? 'Update Rate' : 'Create Rate')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* MODAL 2: BULK IMPORT HSN/SAC RATES (POST /api/v1/gst-rates/bulk-import)    */}
            {/* ========================================================================= */}
            {showBulkModal && (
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
                        padding: 16,
                    }}
                    onClick={() => setShowBulkModal(false)}
                >
                    <div
                        style={{
                            background: '#ffffff',
                            borderRadius: 20,
                            width: '100%',
                            maxWidth: 720,
                            boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)',
                            overflow: 'hidden',
                            maxHeight: '90vh',
                            display: 'flex',
                            flexDirection: 'column',
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div
                            style={{
                                padding: '18px 24px',
                                borderBottom: '1px solid #f1f5f9',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ width: 34, height: 34, borderRadius: 10, background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <BsUpload size={16} />
                                </div>
                                <div>
                                    <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>
                                        Bulk Import HSN/SAC Rates
                                    </h3>
                                    <p style={{ fontSize: 11.5, color: '#64748b', margin: '2px 0 0 0' }}>
                                        POST /api/v1/gst-rates/bulk-import (Import up to 500 items at once)
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowBulkModal(false)}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
                            >
                                <BsX size={22} />
                            </button>
                        </div>

                        {/* Body */}
                        <div style={{ padding: '18px 24px', overflowY: 'auto', flex: 1 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                                <span style={{ fontSize: 12.5, fontWeight: 700, color: '#334155' }}>
                                    Rate Items ({bulkRows.length}/500)
                                </span>
                                <div style={{ display: 'flex', gap: 8 }}>
                                    <button
                                        type="button"
                                        onClick={handleLoadSampleBulkData}
                                        style={{
                                            padding: '5px 10px',
                                            borderRadius: 6,
                                            border: '1px solid #cbd5e1',
                                            background: '#f8fafc',
                                            color: '#475569',
                                            fontSize: 11.5,
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        Load Sample Slabs
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleAddBulkRow}
                                        style={{
                                            padding: '5px 12px',
                                            borderRadius: 6,
                                            border: 'none',
                                            background: '#4f46e5',
                                            color: '#ffffff',
                                            fontSize: 11.5,
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        + Add Row
                                    </button>
                                </div>
                            </div>

                            {/* Table of bulk rows */}
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                                <thead>
                                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                                        <th style={{ padding: '8px 10px', width: 90 }}>Type</th>
                                        <th style={{ padding: '8px 10px', width: 120 }}>HSN/SAC Code</th>
                                        <th style={{ padding: '8px 10px', width: 120 }}>GST Rate</th>
                                        <th style={{ padding: '8px 10px' }}>Description</th>
                                        <th style={{ padding: '8px 6px', width: 40, textAlign: 'center' }}></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {bulkRows.map((row, idx) => (
                                        <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                            <td style={{ padding: '6px' }}>
                                                <select
                                                    value={row.code_type}
                                                    onChange={(e) => handleBulkRowChange(idx, 'code_type', e.target.value)}
                                                    style={{ width: '100%', padding: '6px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 12 }}
                                                >
                                                    <option value="HSN">HSN</option>
                                                    <option value="SAC">SAC</option>
                                                </select>
                                            </td>
                                            <td style={{ padding: '6px' }}>
                                                <input
                                                    type="text"
                                                    maxLength={8}
                                                    placeholder="4-8 digits"
                                                    value={row.hsn_code}
                                                    onChange={(e) => handleBulkRowChange(idx, 'hsn_code', e.target.value.replace(/\D/g, ''))}
                                                    style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 12, fontWeight: 700, boxSizing: 'border-box' }}
                                                />
                                            </td>
                                            <td style={{ padding: '6px' }}>
                                                <select
                                                    value={row.gst_rate}
                                                    onChange={(e) => handleBulkRowChange(idx, 'gst_rate', e.target.value)}
                                                    style={{ width: '100%', padding: '6px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 12, fontWeight: 700 }}
                                                >
                                                    {STATUTORY_GST_SLABS.map(s => (
                                                        <option key={s.rate} value={s.rate}>{s.rate}%</option>
                                                    ))}
                                                </select>
                                            </td>
                                            <td style={{ padding: '6px' }}>
                                                <input
                                                    type="text"
                                                    placeholder="Item description..."
                                                    value={row.description}
                                                    onChange={(e) => handleBulkRowChange(idx, 'description', e.target.value)}
                                                    style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 12, boxSizing: 'border-box' }}
                                                />
                                            </td>
                                            <td style={{ padding: '6px', textAlign: 'center' }}>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveBulkRow(idx)}
                                                    disabled={bulkRows.length <= 1}
                                                    style={{ background: 'none', border: 'none', color: bulkRows.length <= 1 ? '#cbd5e1' : '#dc2626', cursor: bulkRows.length <= 1 ? 'not-allowed' : 'pointer' }}
                                                >
                                                    <BsTrash size={12} />
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            {/* Result banner if returned */}
                            {bulkResult && (
                                <div style={{ marginTop: 14, padding: '10px 14px', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 8, fontSize: 12, color: '#065f46' }}>
                                    <div style={{ fontWeight: 700 }}>{bulkResult.message}</div>
                                    <div>Created: {bulkResult.created_count} | Updated: {bulkResult.updated_count}</div>
                                </div>
                            )}
                        </div>

                        {/* Footer */}
                        <div style={{ padding: '14px 24px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                            <button
                                type="button"
                                onClick={() => setShowBulkModal(false)}
                                style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}
                            >
                                Close
                            </button>
                            <button
                                type="button"
                                onClick={handleSubmitBulkImport}
                                disabled={actionLoading}
                                style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: '#059669', color: '#ffffff', fontSize: 12.5, fontWeight: 700, cursor: actionLoading ? 'not-allowed' : 'pointer' }}
                            >
                                {actionLoading ? 'Importing...' : `Import ${bulkRows.length} Items`}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* MODAL 3: HSN/SAC LIVE LOOKUP (GET /api/v1/gst-rates/hsn/{hsn_code})        */}
            {/* ========================================================================= */}
            {showLookupModal && (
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
                        padding: 16,
                    }}
                    onClick={() => setShowLookupModal(false)}
                >
                    <div
                        style={{
                            background: '#ffffff',
                            borderRadius: 20,
                            width: '100%',
                            maxWidth: 500,
                            boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)',
                            overflow: 'hidden',
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div style={{ padding: '18px 24px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ width: 34, height: 34, borderRadius: 10, background: '#eef2ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <BsSearch size={14} />
                                </div>
                                <div>
                                    <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>
                                        HSN / SAC Code Lookup
                                    </h3>
                                    <p style={{ fontSize: 11.5, color: '#64748b', margin: '2px 0 0 0' }}>
                                        GET /api/v1/gst-rates/hsn/{'{hsn_code}'}
                                    </p>
                                </div>
                            </div>
                            <button type="button" onClick={() => setShowLookupModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}>
                                <BsX size={22} />
                            </button>
                        </div>

                        {/* Lookup Form */}
                        <form onSubmit={handleLookup} style={{ padding: '20px 24px' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 150px', gap: 10, marginBottom: 14 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                                        HSN/SAC Code
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="e.g. 8471, 6109, 9983"
                                        value={lookupHsn}
                                        onChange={(e) => setLookupHsn(e.target.value.trim())}
                                        required
                                        style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13.5, fontWeight: 700, outline: 'none', boxSizing: 'border-box' }}
                                    />
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                                        Supply Type
                                    </label>
                                    <select
                                        value={lookupSupplyType}
                                        onChange={(e) => setLookupSupplyType(e.target.value)}
                                        style={{ width: '100%', padding: '9px 10px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 12.5, outline: 'none', background: '#ffffff' }}
                                    >
                                        <option value="intra_state">Intra-State</option>
                                        <option value="inter_state">Inter-State</option>
                                    </select>
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={lookupLoading}
                                style={{
                                    width: '100%',
                                    padding: '10px',
                                    borderRadius: 8,
                                    border: 'none',
                                    background: '#4f46e5',
                                    color: '#ffffff',
                                    fontSize: 13,
                                    fontWeight: 700,
                                    cursor: lookupLoading ? 'not-allowed' : 'pointer',
                                    marginBottom: 16,
                                }}
                            >
                                {lookupLoading ? 'Searching...' : 'Lookup Rate'}
                            </button>

                            {/* Lookup Result Box */}
                            {lookupResult && (
                                <div style={{ background: '#f8fafc', borderRadius: 12, padding: '16px', border: '1px solid #e2e8f0' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                            <span style={{ fontSize: 10, fontWeight: 800, padding: '2px 6px', borderRadius: 4, background: lookupResult.code_type === 'SAC' ? '#f3e8ff' : '#e0f2fe', color: lookupResult.code_type === 'SAC' ? '#7c3aed' : '#0284c7' }}>
                                                {lookupResult.code_type || 'HSN'}
                                            </span>
                                            <span style={{ fontSize: 16, fontWeight: 800, color: '#0f172a' }}>
                                                {lookupResult.hsn_code}
                                            </span>
                                        </div>
                                        <span style={{ fontSize: 18, fontWeight: 800, color: '#4f46e5' }}>
                                            {parseFloat(lookupResult.gst_rate || 0).toFixed(2)}%
                                        </span>
                                    </div>

                                    <div style={{ fontSize: 12.5, color: '#475569', marginBottom: 12 }}>
                                        {lookupResult.description || 'No description provided'}
                                    </div>

                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, textAlign: 'center' }}>
                                        <div style={{ background: '#ffffff', padding: '6px', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                                            <div style={{ fontSize: 10, color: '#64748b' }}>CGST</div>
                                            <div style={{ fontSize: 13, fontWeight: 700 }}>{parseFloat(lookupResult.cgst || 0).toFixed(2)}%</div>
                                        </div>
                                        <div style={{ background: '#ffffff', padding: '6px', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                                            <div style={{ fontSize: 10, color: '#64748b' }}>SGST</div>
                                            <div style={{ fontSize: 13, fontWeight: 700 }}>{parseFloat(lookupResult.sgst || 0).toFixed(2)}%</div>
                                        </div>
                                        <div style={{ background: '#ffffff', padding: '6px', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                                            <div style={{ fontSize: 10, color: '#64748b' }}>IGST</div>
                                            <div style={{ fontSize: 13, fontWeight: 700 }}>{parseFloat(lookupResult.igst || 0).toFixed(2)}%</div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </form>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* MODAL 4: VIEW DETAILS (GET /api/v1/gst-rates/{rate_id})                   */}
            {/* ========================================================================= */}
            {showDetailModal && detailRate && (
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
                        padding: 16,
                    }}
                    onClick={() => setShowDetailModal(false)}
                >
                    <div
                        style={{
                            background: '#ffffff',
                            borderRadius: 20,
                            width: '100%',
                            maxWidth: 520,
                            boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)',
                            overflow: 'hidden',
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div style={{ padding: '18px 24px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ width: 34, height: 34, borderRadius: 10, background: '#eef2ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <BsFileText size={16} />
                                </div>
                                <div>
                                    <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>
                                        GST Rate Record
                                    </h3>
                                    <p style={{ fontSize: 11.5, color: '#64748b', margin: '2px 0 0 0' }}>
                                        GET /api/v1/gst-rates/{detailRate.id}
                                    </p>
                                </div>
                            </div>
                            <button type="button" onClick={() => setShowDetailModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}>
                                <BsX size={22} />
                            </button>
                        </div>

                        {/* Content */}
                        <div style={{ padding: '20px 24px' }}>
                            {/* Supply Type Query Parameter Selector */}
                            <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                <span style={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>
                                    Supply Type Mode:
                                </span>
                                <select
                                    value={detailSupplyType}
                                    onChange={(e) => handleDetailSupplyTypeChange(e.target.value)}
                                    style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 12 }}
                                >
                                    <option value="">Default (All Heads)</option>
                                    <option value="intra_state">intra_state (CGST + SGST only)</option>
                                    <option value="inter_state">inter_state (IGST only)</option>
                                </select>
                            </div>

                            {/* Key Fields Grid */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12, marginBottom: 16 }}>
                                <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 10.5, color: '#64748b', fontWeight: 600 }}>HSN/SAC CODE</div>
                                    <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>
                                        {detailRate.hsn_code} ({detailRate.code_type || 'HSN'})
                                    </div>
                                </div>

                                <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 10.5, color: '#64748b', fontWeight: 600 }}>TOTAL GST RATE</div>
                                    <div style={{ fontSize: 15, fontWeight: 800, color: '#4f46e5', marginTop: 2 }}>
                                        {parseFloat(detailRate.gst_rate || 0).toFixed(2)}%
                                    </div>
                                </div>

                                <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 10.5, color: '#64748b', fontWeight: 600 }}>CGST / SGST SLICES</div>
                                    <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>
                                        {parseFloat(detailRate.cgst || 0).toFixed(2)}% / {parseFloat(detailRate.sgst || 0).toFixed(2)}%
                                    </div>
                                </div>

                                <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 10.5, color: '#64748b', fontWeight: 600 }}>STATUS</div>
                                    <div style={{ fontSize: 13, fontWeight: 700, color: detailRate.status !== false ? '#059669' : '#dc2626', marginTop: 2 }}>
                                        {detailRate.status !== false ? 'Active' : 'Inactive'}
                                    </div>
                                </div>
                            </div>

                            {/* Description */}
                            <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: 8, border: '1px solid #e2e8f0', marginBottom: 16 }}>
                                <div style={{ fontSize: 10.5, color: '#64748b', fontWeight: 600 }}>DESCRIPTION</div>
                                <div style={{ fontSize: 12.5, color: '#334155', marginTop: 2 }}>
                                    {detailRate.description || 'No description provided.'}
                                </div>
                            </div>

                            {/* System Metadata */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10, fontSize: 11, color: '#64748b' }}>
                                <div>Rate ID: <strong>{detailRate.id}</strong></div>
                                <div>Tenant ID: <strong>{detailRate.tenant_id ?? '1'}</strong></div>
                                <div>Created: <strong>{detailRate.created_at ? new Date(detailRate.created_at).toLocaleDateString() : '—'}</strong></div>
                                <div>Updated: <strong>{detailRate.updated_at ? new Date(detailRate.updated_at).toLocaleDateString() : '—'}</strong></div>
                            </div>
                        </div>

                        {/* Footer */}
                        <div style={{ padding: '14px 24px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowDetailModal(false);
                                    handleOpenEdit(detailRate);
                                }}
                                style={{
                                    padding: '8px 16px',
                                    borderRadius: 8,
                                    border: 'none',
                                    background: '#4f46e5',
                                    color: '#ffffff',
                                    fontSize: 12.5,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                }}
                            >
                                Edit Rate
                            </button>
                            <button
                                type="button"
                                onClick={() => setShowDetailModal(false)}
                                style={{
                                    padding: '8px 16px',
                                    borderRadius: 8,
                                    border: '1px solid #cbd5e1',
                                    background: '#ffffff',
                                    color: '#475569',
                                    fontSize: 12.5,
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                }}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* MODAL 5: DELETE CONFIRMATION (DELETE /api/v1/gst-rates/{rate_id})         */}
            {/* ========================================================================= */}
            {deletingRate && (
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
                        padding: 16,
                    }}
                    onClick={() => setDeletingRate(null)}
                >
                    <div
                        style={{
                            background: '#ffffff',
                            borderRadius: 18,
                            width: '100%',
                            maxWidth: 420,
                            padding: '24px',
                            boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)',
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                            <div style={{ width: 40, height: 40, borderRadius: 12, background: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>
                                <BsTrash />
                            </div>
                            <div>
                                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>
                                    Delete GST Rate?
                                </h3>
                                <p style={{ fontSize: 11.5, color: '#64748b', margin: '2px 0 0 0' }}>
                                    DELETE /api/v1/gst-rates/{deletingRate.id}
                                </p>
                            </div>
                        </div>

                        <p style={{ fontSize: 13, color: '#475569', lineHeight: 1.5, margin: '0 0 18px 0' }}>
                            Are you sure you want to delete the GST Rate for <strong>{deletingRate.code_type || 'HSN'} {deletingRate.hsn_code}</strong> ({parseFloat(deletingRate.gst_rate || 0).toFixed(2)}%)?
                            This action removes this statutory rate from the database.
                        </p>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                            <button
                                type="button"
                                onClick={() => setDeletingRate(null)}
                                style={{
                                    padding: '8px 16px',
                                    borderRadius: 8,
                                    border: '1px solid #cbd5e1',
                                    background: '#ffffff',
                                    color: '#475569',
                                    fontSize: 12.5,
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmDelete}
                                disabled={actionLoading}
                                style={{
                                    padding: '8px 18px',
                                    borderRadius: 8,
                                    border: 'none',
                                    background: '#dc2626',
                                    color: '#ffffff',
                                    fontSize: 12.5,
                                    fontWeight: 700,
                                    cursor: actionLoading ? 'not-allowed' : 'pointer',
                                }}
                            >
                                {actionLoading ? 'Deleting...' : 'Delete Rate'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default GSTManagement;
