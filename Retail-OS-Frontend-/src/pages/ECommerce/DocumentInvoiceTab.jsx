import React, { useState, useEffect, useCallback } from 'react';
import {
    BsReceipt, BsCreditCard, BsHash, BsGlobe, BsEye,
    BsDownload, BsArrowRepeat, BsSave, BsExclamationTriangleFill,
    BsCheckCircleFill
} from 'react-icons/bs';
import {
    getDocumentSetting,
    updateDocumentSetting,
    getEffectiveBranding,
    getDocumentSequences,
    getDocumentPreviewBlob,
    resetDocumentSettings,
} from '../../services/documentSettingsService';

const DEFAULT_DOC_FORM = {
    gstin: '',
    pan_number: '',
    cin_number: '',
    fssai_license: '',
    upi_id: '',
    upi_payee_name: '',
    bank_account_details: '',
    invoice_prefix: 'INV',
    bill_prefix: 'BILL',
    padding_length: 6,
    invoice_start_number: 1,
    sequence_reset_frequency: 'yearly',
    document_template: 'modern',
    show_gstin: true,
    show_qr: true,
    show_signature: false,
    show_payment_details: true,
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    date_format: 'DD/MM/YYYY',
    time_format: '12h',
    footer_text: 'Thank you for shopping with us!',
    terms_and_conditions: '',
};

const DocumentInvoiceTab = ({ storeId = null, onSaveReady }) => {
    const [form, setForm] = useState(DEFAULT_DOC_FORM);
    const [effectiveBranding, setEffectiveBranding] = useState(null);
    const [sequences, setSequences] = useState(null);
    const [docType, setDocType] = useState('invoice');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewUrl, setPreviewUrl] = useState('');
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    const loadAll = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [docRes, effRes, seqRes] = await Promise.allSettled([
                getDocumentSetting(storeId),
                getEffectiveBranding(storeId),
                getDocumentSequences(storeId),
            ]);
            if (docRes.status === 'fulfilled' && docRes.value) {
                const d = docRes.value?.data ?? docRes.value;
                setForm({
                    ...DEFAULT_DOC_FORM,
                    ...d,
                    padding_length: Number(d.padding_length ?? 6),
                    invoice_start_number: Number(d.invoice_start_number ?? 1),
                });
            }
            if (effRes.status === 'fulfilled' && effRes.value) {
                setEffectiveBranding(effRes.value?.data ?? effRes.value);
            }
            if (seqRes.status === 'fulfilled' && seqRes.value) {
                setSequences(seqRes.value?.data ?? seqRes.value);
            }
        } catch (err) {
            setError(err?.message || 'Failed to load Document & Invoice settings.');
        } finally {
            setLoading(false);
        }
    }, [storeId]);

    useEffect(() => {
        loadAll();
        return () => {
            if (previewUrl) URL.revokeObjectURL(previewUrl);
        };
    }, [loadAll]);

    const handleChange = (key, value) => {
        setForm((prev) => ({ ...prev, [key]: value }));
        setSuccessMsg('');
    };

    const handleSave = async () => {
        setSaving(true);
        setError('');
        setSuccessMsg('');
        try {
            const payload = {
                gstin: form.gstin || null,
                pan_number: form.pan_number || null,
                cin_number: form.cin_number || null,
                fssai_license: form.fssai_license || null,
                upi_id: form.upi_id || null,
                upi_payee_name: form.upi_payee_name || null,
                bank_account_details: form.bank_account_details || null,
                invoice_prefix: form.invoice_prefix || 'INV',
                bill_prefix: form.bill_prefix || 'BILL',
                padding_length: Number(form.padding_length) || 6,
                invoice_start_number: Number(form.invoice_start_number) || 1,
                sequence_reset_frequency: form.sequence_reset_frequency || 'yearly',
                document_template: form.document_template || 'modern',
                show_gstin: Boolean(form.show_gstin),
                show_qr: Boolean(form.show_qr),
                show_signature: Boolean(form.show_signature),
                show_payment_details: Boolean(form.show_payment_details),
                currency: form.currency || 'INR',
                timezone: form.timezone || 'Asia/Kolkata',
                date_format: form.date_format || 'DD/MM/YYYY',
                time_format: form.time_format || '12h',
                footer_text: form.footer_text || '',
                terms_and_conditions: form.terms_and_conditions || '',
            };
            await updateDocumentSetting(payload, storeId);
            setSuccessMsg('Document & Invoice settings saved.');
            const seqRes = await getDocumentSequences(storeId).catch(() => null);
            if (seqRes) setSequences(seqRes?.data ?? seqRes);
        } catch (err) {
            setError(err?.response?.data?.detail || err?.message || 'Failed to save Document & Invoice settings.');
        } finally {
            setSaving(false);
        }
    };

    useEffect(() => {
        if (!onSaveReady) return undefined;
        onSaveReady.current = handleSave;
        return () => { onSaveReady.current = null; };
    }, [handleSave, onSaveReady]);

    const handlePreview = async (format) => {
        setPreviewLoading(true);
        setError('');
        try {
            const blob = await getDocumentPreviewBlob({ doc_type: docType, format, storeId });
            const url = URL.createObjectURL(blob);
            if (format === 'pdf') {
                const a = document.createElement('a');
                a.href = url;
                a.download = `${docType}_preview.pdf`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            } else {
                if (previewUrl) URL.revokeObjectURL(previewUrl);
                setPreviewUrl(url);
            }
        } catch (err) {
            setError(err?.message || `Failed to load ${format.toUpperCase()} preview.`);
        } finally {
            setPreviewLoading(false);
        }
    };

    const handleReset = async () => {
        if (!window.confirm('Reset Document & Invoice settings to defaults?')) return;
        setSaving(true);
        setError('');
        try {
            await resetDocumentSettings('document', storeId);
            await loadAll();
            setSuccessMsg('Document & Invoice settings reset to defaults.');
        } catch (err) {
            setError(err?.message || 'Failed to reset Document & Invoice settings.');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return <div className="ec-form-card" style={{ padding: 24 }}>Loading Document &amp; Invoice settings...</div>;
    }

    return (
        <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: 16, width: '100%' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {error && (
                    <div className="ec-alert ec-alert--error" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <BsExclamationTriangleFill />
                        <span>{error}</span>
                    </div>
                )}
                {successMsg && (
                    <div className="ec-alert ec-alert--success" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <BsCheckCircleFill />
                        <span>{successMsg}</span>
                    </div>
                )}

                <div className="ec-form-card">
                    <div className="section-card-title">
                        <h3><BsReceipt size={15} /> Tax &amp; Business Details</h3>
                    </div>
                    <div className="ec-form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        <div>
                            <label>GSTIN</label>
                            <input className="ec-input" value={form.gstin || ''} onChange={(e) => handleChange('gstin', e.target.value)} />
                        </div>
                        <div>
                            <label>PAN NUMBER</label>
                            <input className="ec-input" value={form.pan_number || ''} onChange={(e) => handleChange('pan_number', e.target.value)} />
                        </div>
                        <div>
                            <label>CIN NUMBER</label>
                            <input className="ec-input" value={form.cin_number || ''} onChange={(e) => handleChange('cin_number', e.target.value)} />
                        </div>
                        <div>
                            <label>FSSAI LICENSE</label>
                            <input className="ec-input" value={form.fssai_license || ''} onChange={(e) => handleChange('fssai_license', e.target.value)} />
                        </div>
                    </div>
                </div>

                <div className="ec-form-card">
                    <div className="section-card-title">
                        <h3><BsCreditCard size={15} /> Payment Information</h3>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        <div>
                            <label>UPI ID</label>
                            <input className="ec-input" value={form.upi_id || ''} onChange={(e) => handleChange('upi_id', e.target.value)} />
                        </div>
                        <div>
                            <label>UPI PAYEE NAME</label>
                            <input className="ec-input" value={form.upi_payee_name || ''} onChange={(e) => handleChange('upi_payee_name', e.target.value)} />
                        </div>
                    </div>
                    <div style={{ marginTop: 12 }}>
                        <label>BANK ACCOUNT DETAILS</label>
                        <textarea className="ec-input" rows={2} value={form.bank_account_details || ''} onChange={(e) => handleChange('bank_account_details', e.target.value)} />
                    </div>
                </div>

                <div className="ec-form-card">
                    <div className="section-card-title">
                        <h3><BsHash size={15} /> Document Numbering &amp; Format</h3>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        <div>
                            <label>INVOICE PREFIX</label>
                            <input className="ec-input" value={form.invoice_prefix || ''} onChange={(e) => handleChange('invoice_prefix', e.target.value)} />
                        </div>
                        <div>
                            <label>BILL PREFIX</label>
                            <input className="ec-input" value={form.bill_prefix || ''} onChange={(e) => handleChange('bill_prefix', e.target.value)} />
                        </div>
                        <div>
                            <label>PADDING LENGTH</label>
                            <input className="ec-input" type="number" min={4} max={10} value={form.padding_length} onChange={(e) => handleChange('padding_length', e.target.value)} />
                        </div>
                        <div>
                            <label>INVOICE START NUMBER</label>
                            <input className="ec-input" type="number" min={1} value={form.invoice_start_number} onChange={(e) => handleChange('invoice_start_number', e.target.value)} />
                        </div>
                        <div>
                            <label>RESET FREQUENCY</label>
                            <select className="ec-input" value={form.sequence_reset_frequency || 'yearly'} onChange={(e) => handleChange('sequence_reset_frequency', e.target.value)}>
                                <option value="never">Never</option>
                                <option value="yearly">Yearly</option>
                                <option value="monthly">Monthly</option>
                            </select>
                        </div>
                        <div>
                            <label>DOCUMENT TEMPLATE</label>
                            <select className="ec-input" value={form.document_template || 'modern'} onChange={(e) => handleChange('document_template', e.target.value)}>
                                <option value="modern">Modern</option>
                                <option value="classic">Classic</option>
                                <option value="minimal">Minimal</option>
                            </select>
                        </div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 14 }}>
                        {[
                            ['show_gstin', 'Show GSTIN'],
                            ['show_qr', 'Show QR'],
                            ['show_signature', 'Show Signature'],
                            ['show_payment_details', 'Show Payment Details'],
                        ].map(([key, label]) => (
                            <label key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                                <span>{label}</span>
                                <input type="checkbox" checked={Boolean(form[key])} onChange={(e) => handleChange(key, e.target.checked)} />
                            </label>
                        ))}
                    </div>
                </div>

                <div className="ec-form-card">
                    <div className="section-card-title">
                        <h3><BsGlobe size={15} /> Locale, Footer &amp; Terms</h3>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        <div>
                            <label>CURRENCY</label>
                            <input className="ec-input" value={form.currency || ''} onChange={(e) => handleChange('currency', e.target.value)} />
                        </div>
                        <div>
                            <label>TIMEZONE</label>
                            <input className="ec-input" value={form.timezone || ''} onChange={(e) => handleChange('timezone', e.target.value)} />
                        </div>
                        <div>
                            <label>DATE FORMAT</label>
                            <input className="ec-input" value={form.date_format || ''} onChange={(e) => handleChange('date_format', e.target.value)} />
                        </div>
                        <div>
                            <label>TIME FORMAT</label>
                            <input className="ec-input" value={form.time_format || ''} onChange={(e) => handleChange('time_format', e.target.value)} />
                        </div>
                    </div>
                    <div style={{ marginTop: 12 }}>
                        <label>FOOTER TEXT</label>
                        <textarea className="ec-input" rows={2} value={form.footer_text || ''} onChange={(e) => handleChange('footer_text', e.target.value)} />
                    </div>
                    <div style={{ marginTop: 12 }}>
                        <label>TERMS &amp; CONDITIONS</label>
                        <textarea className="ec-input" rows={2} value={form.terms_and_conditions || ''} onChange={(e) => handleChange('terms_and_conditions', e.target.value)} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
                        <button type="button" className="adm-btn-primary" onClick={handleSave} disabled={saving} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <BsSave size={13} />
                            {saving ? 'Saving...' : 'Save Document & Invoice'}
                        </button>
                    </div>
                </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="ec-form-card">
                    <div className="section-card-title">
                        <h3><BsEye size={15} /> Document Preview</h3>
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                        <button type="button" className={docType === 'invoice' ? 'adm-btn-primary' : 'adm-btn-secondary'} onClick={() => setDocType('invoice')}>Invoice</button>
                        <button type="button" className={docType === 'bill' ? 'adm-btn-primary' : 'adm-btn-secondary'} onClick={() => setDocType('bill')}>Bill</button>
                    </div>
                    {previewUrl ? (
                        <img src={previewUrl} alt="Document preview" style={{ width: '100%', borderRadius: 8, border: '1px solid #e5e7eb', marginBottom: 12 }} />
                    ) : (
                        <div className="document-sample-preview" aria-label={`${docType} sample preview`}>
                            <div className="document-sample-brand"><BsReceipt size={17} /><strong>{effectiveBranding?.business_name || 'SmartBasket Retail Private Limited'}</strong></div>
                            <h4>{docType === 'invoice' ? 'TAX INVOICE' : 'BILL'}</h4>
                            <small>{form.invoice_prefix || 'INV'}-000001</small>
                            <p>GSTIN: {form.gstin || 'Not set'}</p>
                            <hr />
                            <div className="document-sample-line"><strong>Item</strong><strong>Amount</strong></div>
                            <div className="document-sample-line"><span>Sample product</span><span>₹100.00</span></div>
                            <hr />
                            <div className="document-sample-line"><strong>Total</strong><strong>₹100.00</strong></div>
                            <p>{form.footer_text || 'Thank you for shopping with us!'}</p>
                            <small>Sample layout. Preview uses your live API connection.</small>
                        </div>
                    )}
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button type="button" className="adm-btn-secondary" disabled={previewLoading} onClick={() => handlePreview('png')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <BsEye size={13} /> Preview PNG
                        </button>
                        <button type="button" className="adm-btn-secondary" disabled={previewLoading} onClick={() => handlePreview('pdf')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <BsDownload size={13} /> Download PDF
                        </button>
                    </div>
                </div>

                <div className="ec-form-card">
                    <div className="section-card-title">
                        <h3>Sequence Status</h3>
                    </div>
                    <div style={{ fontSize: 13, color: '#475569', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <div><strong>Invoice Prefix:</strong> {form.invoice_prefix}</div>
                        <div><strong>Bill Prefix:</strong> {form.bill_prefix}</div>
                        <div><strong>Padding:</strong> {form.padding_length}</div>
                        <div><strong>Start Number:</strong> {form.invoice_start_number}</div>
                    </div>
                    {Array.isArray(sequences?.sequences) && sequences.sequences.length > 0 && (
                        <div style={{ marginTop: 10, fontSize: 12, color: '#334155' }}>
                            {sequences.sequences.map((seq, idx) => (
                                <div key={idx}>{seq.prefix || seq.doc_type}: {seq.next_number ?? seq.current_number}</div>
                            ))}
                        </div>
                    )}
                    <button type="button" className="adm-btn-secondary" style={{ marginTop: 10, display: 'inline-flex', alignItems: 'center', gap: 6 }} onClick={loadAll}>
                        <BsArrowRepeat size={13} /> Refresh
                    </button>
                </div>

                <div className="ec-form-card">
                    <div className="section-card-title">
                        <h3>Effective Branding</h3>
                    </div>
                    <div style={{ fontSize: 13, color: '#475569', display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div><strong>Business Name:</strong> {effectiveBranding?.business_name || '—'}</div>
                        <div><strong>Primary Color:</strong> {effectiveBranding?.primary_color || '—'}</div>
                        <div><strong>Document Template:</strong> {effectiveBranding?.document_template || form.document_template}</div>
                    </div>
                </div>

                <div className="ec-form-card">
                    <div className="section-card-title">
                        <h3>Reset Settings</h3>
                    </div>
                    <p style={{ fontSize: 12, color: '#64748b', margin: '0 0 10px' }}>Reset document numbering and invoice settings to defaults.</p>
                    <button type="button" className="adm-btn-secondary" style={{ color: '#dc2626', borderColor: '#fecaca' }} onClick={handleReset} disabled={saving}>
                        Reset to defaults
                    </button>
                </div>
            </div>
        </div>
    );
};

export default DocumentInvoiceTab;
