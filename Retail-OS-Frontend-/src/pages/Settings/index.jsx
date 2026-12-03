import React, { useEffect, useState } from 'react';
import { BsGearFill, BsCheckCircleFill, BsSave, BsExclamationTriangleFill } from 'react-icons/bs';
import storeService from '../../services/storeService';
import {
    getDocumentSetting,
    getEffectiveBranding,
    updateDocumentSetting,
} from '../../services/documentSettingsService';

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

const Settings = () => {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [stores, setStores] = useState([]);
    const [selectedStoreId, setSelectedStoreId] = useState('');
    const [form, setForm] = useState({
        businessName: '',
        isGstRegistered: false,
        gstin: '',
        storePhone: '',
        supportEmail: '',
        address: '',
        invoicePrefix: 'INV',
        thermalFooter: '',
        termsAndConditions: '',
    });

    useEffect(() => {
        let mounted = true;
        const loadInitial = async () => {
            setLoading(true);
            try {
                const storeRes = await storeService.listStores({ include_inactive: true });
                const storeList = Array.isArray(storeRes) ? storeRes : (storeRes?.items || []);
                if (!mounted) return;
                setStores(storeList);
                const defaultStore = storeList.find((s) => s.is_main) || storeList[0] || null;
                if (defaultStore) {
                    setSelectedStoreId(String(defaultStore.id));
                }
            } catch (err) {
                if (mounted) {
                    setErrorMsg(err?.message || 'Failed to load stores.');
                }
            } finally {
                if (mounted) setLoading(false);
            }
        };
        loadInitial();
        return () => { mounted = false; };
    }, []);

    useEffect(() => {
        let mounted = true;
        const loadStoreSettings = async () => {
            if (loading) return;
            const sid = selectedStoreId ? Number(selectedStoreId) : null;
            const currentStore = stores.find((s) => Number(s.id) === sid) || null;
            try {
                const [docSetting, branding] = await Promise.all([
                    getDocumentSetting(sid),
                    getEffectiveBranding(sid),
                ]);
                if (!mounted) return;

                const resolvedGstin = (
                    docSetting?.gstin ||
                    branding?.gstin ||
                    currentStore?.gstin ||
                    ''
                ).trim().toUpperCase();

                const resolvedGstReg =
                    currentStore?.is_gst_registered !== undefined && currentStore?.is_gst_registered !== null
                        ? Boolean(currentStore.is_gst_registered)
                        : (docSetting?.show_gstin !== false &&
                            docSetting?.gst_invoice_enabled !== false &&
                            Boolean(resolvedGstin));

                setForm({
                    businessName: docSetting?.business_name || branding?.business_name || currentStore?.name || '',
                    isGstRegistered: resolvedGstReg,
                    gstin: resolvedGstReg ? resolvedGstin : '',
                    storePhone: docSetting?.phone || branding?.phone || currentStore?.phone || '',
                    supportEmail: docSetting?.email || branding?.email || currentStore?.email || '',
                    address: docSetting?.address || branding?.address || currentStore?.address || '',
                    invoicePrefix: docSetting?.invoice_prefix || branding?.invoice_prefix || 'INV',
                    thermalFooter: docSetting?.footer_text || branding?.footer_text || '',
                    termsAndConditions: docSetting?.terms_and_conditions || branding?.terms_and_conditions || '',
                });
            } catch (err) {
                if (mounted) {
                    setErrorMsg(err?.message || 'Failed to load store settings.');
                }
            }
        };
        loadStoreSettings();
    }, [selectedStoreId, stores, loading]);

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        setErrorMsg('');
        if (type === 'checkbox') {
            setForm((prev) => ({
                ...prev,
                [name]: checked,
                gstin: name === 'isGstRegistered' && !checked ? '' : prev.gstin,
            }));
            return;
        }
        setForm((prev) => ({
            ...prev,
            [name]: name === 'gstin' ? value.toUpperCase().slice(0, 15) : value,
        }));
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setErrorMsg('');
        setSaved(false);

        const cleanGstin = form.isGstRegistered ? form.gstin.trim().toUpperCase() : '';
        if (form.isGstRegistered) {
            if (!cleanGstin) {
                setErrorMsg('Please enter a valid 15-character GSTIN when GST Registration is enabled.');
                return;
            }
            if (!GSTIN_REGEX.test(cleanGstin)) {
                setErrorMsg('Invalid GSTIN format. Expected 15 characters (e.g. 27AAPFU0939F1ZV).');
                return;
            }
        }

        const sid = selectedStoreId ? Number(selectedStoreId) : null;
        setSaving(true);
        try {
            const docPayload = {
                business_name: form.businessName.trim() || null,
                gstin: form.isGstRegistered ? cleanGstin : null,
                show_gstin: Boolean(form.isGstRegistered),
                gst_invoice_enabled: Boolean(form.isGstRegistered),
                phone: form.storePhone.trim() || null,
                email: form.supportEmail.trim() || null,
                address: form.address.trim() || null,
                invoice_prefix: form.invoicePrefix.trim().toUpperCase() || 'INV',
                footer_text: form.thermalFooter.trim() || null,
                terms_and_conditions: form.termsAndConditions.trim() || null,
            };

            await updateDocumentSetting(docPayload, sid);

            if (sid) {
                const updatedStore = await storeService.updateStore(sid, {
                    is_gst_registered: Boolean(form.isGstRegistered),
                    gstin: form.isGstRegistered ? cleanGstin : null,
                });
                setStores((prev) => prev.map((s) => (Number(s.id) === sid ? updatedStore : s)));
            }

            setSaved(true);
            setTimeout(() => setSaved(false), 3000);
        } catch (err) {
            const detail = err?.response?.data?.detail || err?.response?.data?.message || err?.message || 'Failed to save settings.';
            setErrorMsg(typeof detail === 'string' ? detail : JSON.stringify(detail));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div style={{ padding: '24px 28px', maxWidth: '1000px', margin: '0 auto' }}>
            <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                paddingBottom: 20, marginBottom: 24, borderBottom: '1px solid #e5e7eb',
                flexWrap: 'wrap', gap: 12
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div style={{
                        width: 44, height: 44, borderRadius: 12, background: '#eef2ff', color: '#6366f1',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22
                    }}>
                        <BsGearFill />
                    </div>
                    <div>
                        <h1 style={{ fontSize: 22, fontWeight: 800, color: '#111827', margin: 0 }}>Business &amp; Store Settings</h1>
                        <p style={{ fontSize: 13, color: '#6b7280', margin: '3px 0 0 0' }}>
                            Configure store profile, GST registration status, GSTIN, and invoice printing defaults
                        </p>
                    </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {stores.length > 0 && (
                        <select
                            value={selectedStoreId}
                            onChange={(e) => setSelectedStoreId(e.target.value)}
                            aria-label="Select store for settings"
                            style={{
                                height: 38, padding: '0 12px', borderRadius: 8,
                                border: '1px solid #d1d5db', fontSize: 13, background: '#fff'
                            }}
                        >
                            {stores.map((s) => (
                                <option key={s.id} value={String(s.id)}>
                                    {s.name} {s.is_main ? '(Main)' : ''}
                                </option>
                            ))}
                        </select>
                    )}

                    <button
                        onClick={handleSave}
                        disabled={saving || loading}
                        style={{
                            background: '#6366f1', color: '#fff', border: 'none', padding: '10px 20px',
                            borderRadius: 8, fontWeight: 600, fontSize: 13.5, cursor: saving ? 'wait' : 'pointer',
                            display: 'flex', alignItems: 'center', gap: 8, opacity: saving ? 0.7 : 1
                        }}
                    >
                        <BsSave size={16} /> {saving ? 'Saving...' : 'Save Changes'}
                    </button>
                </div>
            </div>

            {saved && (
                <div style={{
                    background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0',
                    padding: '12px 16px', borderRadius: 8, marginBottom: 20, display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 600
                }}>
                    <BsCheckCircleFill size={18} /> Store GST &amp; document settings updated successfully!
                </div>
            )}

            {errorMsg && (
                <div style={{
                    background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca',
                    padding: '12px 16px', borderRadius: 8, marginBottom: 20, display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 600
                }}>
                    <BsExclamationTriangleFill size={18} /> {errorMsg}
                </div>
            )}

            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb', padding: 24 }}>
                    <h3 style={{ fontSize: 16, fontWeight: 700, color: '#111827', marginBottom: 16 }}>
                        Store Identity &amp; GST Registration
                    </h3>

                    <div style={{
                        background: form.isGstRegistered ? '#f0fdf4' : '#fffbeb',
                        border: `1px solid ${form.isGstRegistered ? '#bbf7d0' : '#fde68a'}`,
                        borderRadius: 10, padding: '12px 16px', marginBottom: 18,
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10
                    }}>
                        <div>
                            <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>
                                Store GST Registration Status: {form.isGstRegistered ? 'GST Registered Store' : 'Non-GST Registered Store'}
                            </div>
                            <div style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                                {form.isGstRegistered
                                    ? 'Invoices will include GST breakdown (CGST/SGST or IGST) and display your valid GSTIN.'
                                    : 'Invoices will render as Retail Bill / Bill of Supply and no GST will be collected.'}
                            </div>
                        </div>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                            <input
                                type="checkbox"
                                name="isGstRegistered"
                                checked={form.isGstRegistered}
                                onChange={handleChange}
                            />
                            GST Registered
                        </label>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                        <div>
                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                Registered Business / Store Name
                            </label>
                            <input
                                type="text"
                                name="businessName"
                                value={form.businessName}
                                onChange={handleChange}
                                style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 }}
                            />
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                GSTIN (15-Character Goods &amp; Service Tax Number)
                            </label>
                            <input
                                type="text"
                                name="gstin"
                                maxLength={15}
                                disabled={!form.isGstRegistered}
                                value={form.isGstRegistered ? form.gstin : ''}
                                onChange={handleChange}
                                placeholder={form.isGstRegistered ? '27AAPFU0939F1ZV' : 'Disabled for Non-GST Store'}
                                style={{
                                    width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8,
                                    fontSize: 13, textTransform: 'uppercase', fontWeight: 600,
                                    background: form.isGstRegistered ? '#fff' : '#f3f4f6'
                                }}
                            />
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>Support Contact Phone</label>
                            <input type="text" name="storePhone" value={form.storePhone} onChange={handleChange} style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>Official Support Email</label>
                            <input type="email" name="supportEmail" value={form.supportEmail} onChange={handleChange} style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 }} />
                        </div>
                        <div style={{ gridColumn: 'span 2' }}>
                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>Store Physical Address</label>
                            <input type="text" name="address" value={form.address} onChange={handleChange} style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>Invoice Numbering Prefix</label>
                            <input type="text" name="invoicePrefix" value={form.invoicePrefix} onChange={handleChange} style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, fontWeight: 600 }} />
                        </div>
                    </div>
                </div>

                <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb', padding: 24 }}>
                    <h3 style={{ fontSize: 16, fontWeight: 700, color: '#111827', marginBottom: 16 }}>Invoice Footer &amp; Terms</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                        <div>
                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>Receipt Footer Note</label>
                            <input type="text" name="thermalFooter" value={form.thermalFooter} onChange={handleChange} style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>Terms &amp; Conditions</label>
                            <textarea rows="2" name="termsAndConditions" value={form.termsAndConditions} onChange={handleChange} style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 }} />
                        </div>
                    </div>
                </div>
            </form>
        </div>
    );
};

export default Settings;
