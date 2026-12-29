import React, { useState, useEffect, useCallback } from 'react';
import {
    BsPrinter, BsSearch, BsPlus, BsCheckCircleFill, BsTrash,
    BsPencil, BsStarFill, BsArrowRepeat, BsExclamationTriangleFill,
    BsClockHistory, BsChevronLeft, BsChevronRight,
} from 'react-icons/bs';
import printerService from '../../services/printerService';
import storeService from '../../services/storeService';
import { getStoredTokenPayload } from '../../utils/tokenStorage';
import { useStore } from '../../context/StoreContext';

const INITIAL_FORM = {
    name: '',
    connection_type: 'USB',
    usb_vendor_id: '',
    usb_product_id: '',
    bluetooth_address: '',
    network_ip: '',
    network_port: '9100',
    paper_width: '80mm',
    characters_per_line: 48,
    auto_cut: true,
    print_density: 5,
    print_speed: 3,
    store_id: '',
};

const hasPermission = (perm) => {
    try {
        const payload = getStoredTokenPayload();
        const user = JSON.parse(localStorage.getItem('user') || '{}');
        const perms = payload?.permissions || user?.permissions || [];
        const role = (payload?.role || user?.role || '').toLowerCase();
        if (role === 'admin' || role === 'superadmin' || perms.includes('admin:all')) return true;
        return Array.isArray(perms) && perms.includes(perm);
    } catch {
        return true;
    }
};

const PrinterSettings = () => {
    const { selectedStore, stores: contextStores } = useStore();
    const selectedStoreId = selectedStore && typeof selectedStore === 'object'
        ? (selectedStore.id ?? selectedStore.store_id ?? '')
        : (selectedStore ?? '');
    const selectedStoreName = (() => {
        if (selectedStore && typeof selectedStore === 'object') {
            return selectedStore.name || selectedStore.store_name || selectedStore.business_name || (selectedStoreId ? `Store #${selectedStoreId}` : 'No store selected');
        }
        const allStores = (contextStores && contextStores.length > 0) ? contextStores : stores;
        const matched = allStores.find((s) => String(s.id ?? s.store_id) === String(selectedStoreId));
        return matched?.name || matched?.store_name || matched?.business_name || (selectedStoreId ? `Store #${selectedStoreId}` : 'No store selected');
    })();
    const [activeView, setActiveView] = useState('printers'); // 'printers' | 'history'
    const [printers, setPrinters] = useState([]);
    const [discovered, setDiscovered] = useState([]);
    const [stores, setStores] = useState([]);
    const [loading, setLoading] = useState(true);
    const [discovering, setDiscovering] = useState(false);
    const [saving, setSaving] = useState(false);
    const [testingId, setTestingId] = useState(null);
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState(INITIAL_FORM);
    const [feedback, setFeedback] = useState({ type: '', text: '' });

    // Print Job History
    const [jobs, setJobs] = useState([]);
    const [jobsLoading, setJobsLoading] = useState(false);
    const [jobsError, setJobsError] = useState('');
    const [page, setPage] = useState(1);
    const [hasNext, setHasNext] = useState(false);

    const canCreate = hasPermission('printer:create');
    const canPrint = hasPermission('printer:print');

    const loadPrinters = useCallback(async () => {
        setLoading(true);
        try {
            const res = await printerService.listPrinters();
            const list = Array.isArray(res) ? res : (res?.items || res?.printers || []);
            setPrinters(Array.isArray(list) ? list : []);
        } catch (err) {
            setFeedback({ type: 'error', text: err.message });
        } finally {
            setLoading(false);
        }
    }, []);

    const loadHistory = useCallback(async (targetPage = 1) => {
        setJobsLoading(true);
        setJobsError('');
        try {
            const res = await printerService.getPrintJobHistory({ page: targetPage, page_size: 20 });
            const items = Array.isArray(res) ? res : (res?.items || res?.jobs || []);
            setJobs(Array.isArray(items) ? items : []);
            const totalPages = res?.total_pages ?? res?.pages;
            setHasNext(totalPages ? targetPage < totalPages : items.length === 20);
        } catch (err) {
            setJobsError(err.message);
        } finally {
            setJobsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadPrinters();
        storeService.listStores({ include_inactive: false })
            .then((res) => {
                const list = Array.isArray(res) ? res : (res?.items || res?.stores || []);
                setStores(Array.isArray(list) ? list : []);
            })
            .catch(() => setStores([]));
    }, [loadPrinters]);

    useEffect(() => {
        if (activeView === 'history') {
            loadHistory(page);
        }
    }, [activeView, page, loadHistory]);

    const handleDiscover = async () => {
        setDiscovering(true);
        setFeedback({ type: '', text: '' });
        try {
            const res = await printerService.discoverPrinters();
            const list = Array.isArray(res) ? res : (res?.printers || res?.items || []);
            setDiscovered(Array.isArray(list) ? list : []);
            setFeedback({ type: 'success', text: `Discovered ${list.length} printer(s).` });
        } catch (err) {
            setFeedback({ type: 'error', text: err.message });
        } finally {
            setDiscovering(false);
        }
    };

    const handleSelectDiscovered = (p) => {
        setEditingId(null);
        setForm({
            ...INITIAL_FORM,
            name: p.name || p.printer_name || '',
            connection_type: (p.connection_type || 'USB').toUpperCase(),
            usb_vendor_id: p.vendor_id || p.usb_vendor_id || '',
            usb_product_id: p.product_id || p.usb_product_id || '',
            bluetooth_address: p.bluetooth_address || p.mac_address || '',
            network_ip: p.ip_address || p.network_ip || '',
            network_port: String(p.port || p.network_port || '9100'),
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!form.name.trim()) {
            setFeedback({ type: 'error', text: 'Printer name is required.' });
            return;
        }
        setSaving(true);
        setFeedback({ type: '', text: '' });
        try {
            const payload = {
                ...form,
                characters_per_line: Number(form.characters_per_line) || 48,
                print_density: Number(form.print_density) || 5,
                print_speed: Number(form.print_speed) || 3,
                network_port: form.connection_type === 'NETWORK' ? Number(form.network_port) || 9100 : undefined,
                store_id: selectedStoreId ? Number(selectedStoreId) : (form.store_id ? Number(form.store_id) : undefined),
            };
            if (editingId) {
                await printerService.updatePrinter(editingId, payload);
                setFeedback({ type: 'success', text: 'Printer updated successfully.' });
            } else {
                await printerService.createPrinter(payload);
                setFeedback({ type: 'success', text: 'Printer saved successfully.' });
            }
            setForm(INITIAL_FORM);
            setEditingId(null);
            await loadPrinters();
        } catch (err) {
            setFeedback({ type: 'error', text: err.message });
        } finally {
            setSaving(false);
        }
    };

    const handleTestPrint = async (id, testType = undefined) => {
        setTestingId(id);
        setFeedback({ type: '', text: '' });
        try {
            const payload = testType ? { test_type: testType } : {};
            const res = await printerService.testPrinter(id, payload);
            const status = res?.status || res?.job_status || 'submitted';
            setFeedback({ type: 'success', text: `${testType === 'barcode' ? 'Barcode test' : 'Test print'} ${status}.` });
        } catch (err) {
            setFeedback({ type: 'error', text: err.message });
        } finally {
            setTestingId(null);
        }
    };

    const handleSetDefault = async (id) => {
        setFeedback({ type: '', text: '' });
        try {
            await printerService.setDefaultPrinter(id);
            setFeedback({ type: 'success', text: 'Default printer updated.' });
            await loadPrinters();
        } catch (err) {
            setFeedback({ type: 'error', text: err.message });
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Delete this printer configuration?')) return;
        setFeedback({ type: '', text: '' });
        try {
            await printerService.deletePrinter(id);
            setFeedback({ type: 'success', text: 'Printer deleted.' });
            await loadPrinters();
        } catch (err) {
            setFeedback({ type: 'error', text: err.message });
        }
    };

    return (
        <div style={{ width: '100%' }}>
            <div className="adm-page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 12 }}>
                <div>
                    <h1 className="adm-page-title" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
                        <BsPrinter size={20} color="#6366f1" /> Printer Settings &amp; Devices
                    </h1>
                    <p className="adm-page-sub" style={{ margin: '4px 0 0 0' }}>
                        Discover, configure, test thermal/receipt printers and inspect print job history.
                    </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'nowrap' }}>
                    <button
                        type="button"
                        className={activeView === 'printers' ? 'adm-btn-primary' : 'ec-btn-secondary'}
                        onClick={() => setActiveView('printers')}
                        style={{ minWidth: 140, height: 38, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                    >
                        <BsPrinter size={14} /> Printers
                    </button>
                    <button
                        type="button"
                        className={activeView === 'history' ? 'adm-btn-primary' : 'ec-btn-secondary'}
                        onClick={() => setActiveView('history')}
                        style={{ minWidth: 170, height: 38, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                    >
                        <BsClockHistory size={14} /> Print Job History
                    </button>
                </div>
            </div>

            {feedback.text && (
                <div style={{
                    padding: '10px 14px',
                    borderRadius: 8,
                    marginBottom: 16,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 13,
                    fontWeight: 600,
                    background: feedback.type === 'error' ? '#fef2f2' : '#ecfdf5',
                    color: feedback.type === 'error' ? '#991b1b' : '#065f46',
                    border: `1px solid ${feedback.type === 'error' ? '#fecaca' : '#a7f3d0'}`,
                }}>
                    {feedback.type === 'error' ? <BsExclamationTriangleFill /> : <BsCheckCircleFill />}
                    <span>{feedback.text}</span>
                </div>
            )}

            {activeView === 'printers' ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.15fr) minmax(320px, 1fr)', gap: 16, alignItems: 'start' }}>
                    {/* Left: Discovery + Configured Printers */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                        <div className="ec-form-card">
                            <div className="section-card-title" style={{ justifyContent: 'space-between' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <BsSearch size={16} />
                                    <h3>Discover Printers</h3>
                                </div>
                                <button type="button" className="adm-btn-primary" onClick={handleDiscover} disabled={discovering}>
                                    <BsArrowRepeat size={14} /> {discovering ? 'Scanning...' : 'Discover Printers'}
                                </button>
                            </div>
                            {discovered.length === 0 ? (
                                <p style={{ fontSize: 12, color: '#6b7280', margin: 0 }}>
                                    Click &ldquo;Discover Printers&rdquo; to scan for USB, Bluetooth, or Network printers.
                                </p>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    {discovered.map((d, i) => (
                                        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', border: '1px solid #e5e7eb', borderRadius: 8 }}>
                                            <div>
                                                <div style={{ fontSize: 13, fontWeight: 600 }}>{d.name || d.printer_name || `Device #${i + 1}`}</div>
                                                <div style={{ fontSize: 11, color: '#6b7280' }}>{d.connection_type || 'USB'} · {d.is_configured ? 'Configured' : 'Not configured'}</div>
                                            </div>
                                            <button type="button" className="ec-btn-secondary" onClick={() => handleSelectDiscovered(d)}>
                                                Use Details
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="ec-form-card">
                            <div className="section-card-title">
                                <BsPrinter size={16} />
                                <h3>Configured Printers ({printers.length})</h3>
                            </div>
                            {loading ? (
                                <p style={{ fontSize: 13, color: '#6b7280' }}>Loading printers...</p>
                            ) : printers.length === 0 ? (
                                <p style={{ fontSize: 13, color: '#6b7280' }}>No printers configured yet.</p>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                    {printers.map((p) => (
                                        <div key={p.id} style={{ border: '1px solid #e5e7eb', borderRadius: 10, padding: 12 }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                                <div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                        <strong style={{ fontSize: 14 }}>{p.name}</strong>
                                                        {p.is_default && (
                                                            <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 12, background: '#ecfdf5', color: '#059669' }}>
                                                                Default
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>
                                                        {p.connection_type} · {p.paper_width || '80mm'} · {p.characters_per_line || 48} chars
                                                        {p.last_connected_at ? ` · Last connected: ${new Date(p.last_connected_at).toLocaleString()}` : ''}
                                                    </div>
                                                    {p.last_error && (
                                                        <div style={{ fontSize: 11, color: '#dc2626', marginTop: 4 }}>{p.last_error}</div>
                                                    )}
                                                </div>
                                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                                    {canPrint && (
                                                        <>
                                                            <button type="button" className="ec-btn-secondary" onClick={() => handleTestPrint(p.id)} disabled={testingId === p.id}>
                                                                {testingId === p.id ? 'Testing...' : 'Test Print'}
                                                            </button>
                                                            <button type="button" className="ec-btn-secondary" onClick={() => handleTestPrint(p.id, 'barcode')} disabled={testingId === p.id}>
                                                                Test Barcode
                                                            </button>
                                                        </>
                                                    )}
                                                    {!p.is_default && (
                                                        <button type="button" className="ec-btn-secondary" onClick={() => handleSetDefault(p.id)}>
                                                            <BsStarFill size={11} /> Set Default
                                                        </button>
                                                    )}
                                                    {canCreate && (
                                                        <>
                                                            <button type="button" className="ec-btn-secondary" onClick={() => { setEditingId(p.id); setForm({ ...INITIAL_FORM, ...p, store_id: p.store_id ? String(p.store_id) : '' }); }}>
                                                                <BsPencil size={12} />
                                                            </button>
                                                            <button type="button" className="ec-btn-secondary" style={{ color: '#dc2626' }} onClick={() => handleDelete(p.id)}>
                                                                <BsTrash size={12} />
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Right: Manual / Edit Configuration Form */}
                    {canCreate && (
                        <form className="ec-form-card" onSubmit={handleSubmit}>
                            <div className="section-card-title">
                                <BsPlus size={18} />
                                <h3>{editingId ? 'Edit Printer Configuration' : 'Add / Configure Printer'}</h3>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                <div className="ec-field">
                                    <label>PRINTER NAME *</label>
                                    <input className="ec-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Front Counter Thermal" />
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                                    <div className="ec-field">
                                        <label>CONNECTION TYPE</label>
                                        <select className="ec-input" value={form.connection_type} onChange={(e) => setForm({ ...form, connection_type: e.target.value })}>
                                            <option value="USB">USB</option>
                                            <option value="BLUETOOTH">Bluetooth</option>
                                            <option value="NETWORK">Network</option>
                                        </select>
                                    </div>
                                    <div className="ec-field">
                                        <label>STORE NAME</label>
                                        <input
                                            className="ec-input"
                                            type="text"
                                            value={selectedStoreName}
                                            readOnly
                                            disabled
                                            style={{ background: '#f3f4f6', cursor: 'not-allowed', color: '#374151', fontWeight: 600 }}
                                        />
                                    </div>
                                </div>

                                {form.connection_type === 'USB' && (
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                                        <div className="ec-field">
                                            <label>USB VENDOR ID</label>
                                            <input className="ec-input" value={form.usb_vendor_id} onChange={(e) => setForm({ ...form, usb_vendor_id: e.target.value })} placeholder="0x04b8" />
                                        </div>
                                        <div className="ec-field">
                                            <label>USB PRODUCT ID</label>
                                            <input className="ec-input" value={form.usb_product_id} onChange={(e) => setForm({ ...form, usb_product_id: e.target.value })} placeholder="0x0202" />
                                        </div>
                                    </div>
                                )}

                                {form.connection_type === 'BLUETOOTH' && (
                                    <div className="ec-field">
                                        <label>BLUETOOTH ADDRESS</label>
                                        <input className="ec-input" value={form.bluetooth_address} onChange={(e) => setForm({ ...form, bluetooth_address: e.target.value })} placeholder="00:11:22:33:44:55" />
                                    </div>
                                )}

                                {form.connection_type === 'NETWORK' && (
                                    <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10 }}>
                                        <div className="ec-field">
                                            <label>IP ADDRESS</label>
                                            <input className="ec-input" value={form.network_ip} onChange={(e) => setForm({ ...form, network_ip: e.target.value })} placeholder="192.168.1.100" />
                                        </div>
                                        <div className="ec-field">
                                            <label>PORT</label>
                                            <input className="ec-input" type="number" value={form.network_port} onChange={(e) => setForm({ ...form, network_port: e.target.value })} />
                                        </div>
                                    </div>
                                )}

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                                    <div className="ec-field">
                                        <label>PAPER WIDTH</label>
                                        <select className="ec-input" value={form.paper_width} onChange={(e) => setForm({ ...form, paper_width: e.target.value })}>
                                            <option value="58mm">58mm</option>
                                            <option value="80mm">80mm</option>
                                        </select>
                                    </div>
                                    <div className="ec-field">
                                        <label>CHARS PER LINE</label>
                                        <input className="ec-input" type="number" value={form.characters_per_line} onChange={(e) => setForm({ ...form, characters_per_line: e.target.value })} />
                                    </div>
                                    <div className="ec-field">
                                        <label>PRINT DENSITY (1-10)</label>
                                        <input className="ec-input" type="number" min={1} max={10} value={form.print_density} onChange={(e) => setForm({ ...form, print_density: e.target.value })} />
                                    </div>
                                    <div className="ec-field">
                                        <label>PRINT SPEED (1-5)</label>
                                        <input className="ec-input" type="number" min={1} max={5} value={form.print_speed} onChange={(e) => setForm({ ...form, print_speed: e.target.value })} />
                                    </div>
                                </div>

                                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                                    <input type="checkbox" checked={Boolean(form.auto_cut)} onChange={(e) => setForm({ ...form, auto_cut: e.target.checked })} />
                                    <span>Enable Auto-Cut</span>
                                </label>

                                <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                                    <button type="submit" className="adm-btn-primary" disabled={saving}>
                                        {saving ? 'Saving...' : (editingId ? 'Update Printer' : 'Save Printer')}
                                    </button>
                                    {editingId && (
                                        <button type="button" className="ec-btn-secondary" onClick={() => { setEditingId(null); setForm(INITIAL_FORM); }}>
                                            Cancel
                                        </button>
                                    )}
                                </div>
                            </div>
                        </form>
                    )}
                </div>
            ) : (
                <div className="ec-form-card">
                    <div className="section-card-title" style={{ justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <BsClockHistory size={16} />
                            <h3>Print Job History</h3>
                        </div>
                        <button type="button" className="ec-btn-secondary" onClick={() => loadHistory(page)} disabled={jobsLoading}>
                            <BsArrowRepeat size={13} /> Refresh
                        </button>
                    </div>

                    {jobsError && <p style={{ color: '#dc2626', fontSize: 13 }}>{jobsError}</p>}
                    {jobsLoading ? (
                        <p style={{ color: '#6b7280', fontSize: 13 }}>Loading print jobs...</p>
                    ) : jobs.length === 0 ? (
                        <p style={{ color: '#6b7280', fontSize: 13 }}>No print jobs found.</p>
                    ) : (
                        <div style={{ overflowX: 'auto' }}>
                            <table className="dash-table ec-table">
                                <thead>
                                    <tr>
                                        <th>Job ID</th>
                                        <th>Document Type</th>
                                        <th>Document ID</th>
                                        <th>Print Status</th>
                                        <th>Printer ID</th>
                                        <th>Sent At</th>
                                        <th>Error Message</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {jobs.map((j, idx) => (
                                        <tr key={j.id || j.job_id || idx}>
                                            <td>{j.job_id || j.id}</td>
                                            <td>{j.document_type || '—'}</td>
                                            <td>{j.document_id || '—'}</td>
                                            <td>{j.status || j.print_status || '—'}</td>
                                            <td>{j.printer_id || '—'}</td>
                                            <td>{j.sent_at || j.created_at ? new Date(j.sent_at || j.created_at).toLocaleString() : '—'}</td>
                                            <td style={{ color: '#dc2626' }}>{j.error_message || '—'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
                        <span style={{ fontSize: 12, color: '#6b7280' }}>Page {page}</span>
                        <div style={{ display: 'flex', gap: 8 }}>
                            <button type="button" className="ec-btn-secondary" disabled={page <= 1 || jobsLoading} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                                <BsChevronLeft size={12} /> Previous
                            </button>
                            <button type="button" className="ec-btn-secondary" disabled={!hasNext || jobsLoading} onClick={() => setPage((p) => p + 1)}>
                                Next <BsChevronRight size={12} />
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PrinterSettings;
