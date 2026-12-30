import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { useStore } from '../../context/StoreContext';
import { extractApiError } from '../../services/api';
import { getWhatsAppSettings, simulateConversationalOrder } from '../../services/whatsappService';
import {
    saveWhatsAppSettings, listKhataFollowups, processKhataReply,
    scanGroceryImage, submitCustomerReturn,
} from '../../services/whatsappToolsService';
import './WhatsAppTools.css';

const tabs = [
    ['settings', 'Settings'], ['followups', 'Khata follow-ups'], ['reply', 'Process reply'],
    ['order', 'Conversational order'], ['scan', 'Grocery scan'], ['returns', 'Support return'],
];
const flags = [
    ['is_enabled', 'Enable WhatsApp'], ['auto_send_invoice', 'Auto-send invoice'],
    ['auto_send_order_confirm', 'Order confirmation'], ['ai_ordering_enabled', 'AI ordering'],
    ['ai_ocr_grocery_enabled', 'Grocery scan'], ['ai_khata_reminders_enabled', 'Khata reminders'],
];

function Field({ label, name, ...props }) {
    return <label className="wa-tool-field">{label}<input name={name} {...props} /></label>;
}
function Result({ value }) {
    if (!value) return null;
    return <div className="wa-tool-result" role="status">
        <strong>API response</strong>
        <pre>{typeof value === 'string' ? value : JSON.stringify(value, null, 2)}</pre>
    </div>;
}

export default function WhatsAppTools({ initialTab = 'settings', onClose }) {
    const { selectedStoreId } = useStore();
    const [tab, setTab] = useState(initialTab);
    const [busy, setBusy] = useState(false);
    const [settings, setSettings] = useState(null);
    const [settingsError, setSettingsError] = useState('');
    const [result, setResult] = useState(null);
    const [followups, setFollowups] = useState({ items: [], total: 0 });
    const [followPage, setFollowPage] = useState(1);
    const [followStatus, setFollowStatus] = useState('');
    const [followCustomer, setFollowCustomer] = useState('');
    const [followError, setFollowError] = useState('');
    const [replyId, setReplyId] = useState('');
    const closeRef = useRef(null);
    const busyRef = useRef(false);

    useEffect(() => {
        const previous = document.activeElement;
        closeRef.current?.focus();
        const onKey = (e) => { if (e.key === 'Escape' && !busyRef.current) onClose(); };
        document.addEventListener('keydown', onKey);
        return () => { document.removeEventListener('keydown', onKey); previous?.focus?.(); };
    }, [onClose]);

    useEffect(() => {
        if (tab !== 'settings') return;
        let active = true;
        setSettings(null);
        setSettingsError('');
        getWhatsAppSettings(selectedStoreId || null).then((data) => {
            if (active) setSettings(data);
        }).catch((err) => {
            if (active) setSettingsError(extractApiError(err, 'Could not load WhatsApp settings.'));
        });
        return () => { active = false; };
    }, [tab, selectedStoreId]);

    useEffect(() => {
        if (tab !== 'followups') return;
        let active = true;
        setFollowError('');
        setFollowups({ items: [], total: 0 });
        const params = {
            page: followPage, page_size: 20,
            ...(followStatus ? { status: followStatus } : {}),
            ...(followCustomer ? { customer_id: Number(followCustomer) } : {}),
        };
        listKhataFollowups(params).then((data) => {
            if (active) setFollowups({ items: data.items || [], total: data.total || 0 });
        }).catch((err) => {
            if (active) setFollowError(extractApiError(err, 'Could not load follow-ups.'));
        });
        return () => { active = false; };
    }, [tab, followPage, followStatus, followCustomer, selectedStoreId]);

    const changeTab = (next) => { if (!busy) { setTab(next); setResult(null); } };
    const run = async (fn, success) => {
        if (busyRef.current) return;
        busyRef.current = true;
        setBusy(true);
        setResult(null);
        try {
            const data = await fn();
            setResult(data ?? 'Completed.');
            toast.success(success);
        } catch (err) {
            toast.error(extractApiError(err, 'Request failed.'));
        } finally {
            busyRef.current = false;
            setBusy(false);
        }
    };
    const saveSettings = (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const payload = {};
        ['phone_number_id', 'business_account_id', 'upi_vpa', 'upi_payee_name',
            'template_invoice', 'template_order_confirm', 'template_language',
            'khata_min_balance', 'ai_welcome_message'].forEach((key) => {
            payload[key] = String(f.get(key) || '').trim() || null;
        });
        const token = String(f.get('access_token') || '').trim();
        if (token) payload.access_token = token;
        flags.forEach(([key]) => { payload[key] = f.has(key); });
        run(async () => {
            const data = await saveWhatsAppSettings(payload);
            setSettings(data);
            e.target.reset();
            return 'Settings saved.';
        }, 'WhatsApp settings saved.');
    };
    const submit = (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const text = (key) => String(f.get(key) || '').trim();
        if (tab === 'reply') {
            run(() => processKhataReply(text('customer_id'), text('reply_message')), 'Reply processed.');
        } else if (tab === 'order') {
            run(() => simulateConversationalOrder({
                phone: text('phone'), message: text('message'), sender_name: text('sender_name') || null,
                store_id: selectedStoreId || null,
            }), 'Order request processed.');
        } else if (tab === 'scan') {
            const file = f.get('image');
            if (!file?.size) { toast.error('Choose a grocery list image.'); return; }
            if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
                toast.error('Choose a JPEG, PNG or WebP image.'); return;
            }
            run(() => scanGroceryImage(file, {
                phone: text('phone'), autoCreateOrder: f.has('auto_create_order'), upload: f.get('method') === 'upload',
            }), 'Grocery scan completed.');
        } else if (tab === 'returns') {
            const preference = text('refund_preference');
            run(() => submitCustomerReturn({
                order_number: text('order_number'), customer_phone: text('customer_phone'),
                reason: text('reason'), refund_preference: preference,
                ...(text('remarks') ? { remarks: text('remarks') } : {}),
                ...(preference === 'upi' && text('upi_id') ? { upi_id: text('upi_id') } : {}),
            }), 'Return request submitted.');
        }
    };

    return <div className="wa-tool-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
        <section className="wa-tool-dialog" role="dialog" aria-modal="true" aria-labelledby="wa-tools-title">
            <header><div><h2 id="wa-tools-title">WhatsApp tools</h2><p>Store settings and customer workflows</p></div>
                <button ref={closeRef} type="button" onClick={onClose} disabled={busy} aria-label="Close tools">×</button></header>
            <nav className="wa-tool-tabs" aria-label="WhatsApp tools">
                {tabs.map(([id, label]) => <button key={id} type="button" disabled={busy}
                    className={tab === id ? 'selected' : ''} aria-pressed={tab === id}
                    onClick={() => changeTab(id)}>{label}</button>)}
            </nav>
            <div className="wa-tool-content">
                {tab === 'settings' && (settingsError ? <p role="alert">{settingsError}</p> : !settings ? <p>Loading settings…</p> :
                    <form onSubmit={saveSettings}>
                        <div className="wa-tool-grid">
                            <Field label="Meta Phone Number ID" name="phone_number_id" defaultValue={settings.phone_number_id || ''} pattern="[0-9]{5,50}" />
                            <Field label="Business Account ID" name="business_account_id" defaultValue={settings.business_account_id || ''} pattern="[0-9]{5,50}" />
                            <Field label="New Meta access token" name="access_token" type="password" autoComplete="new-password" placeholder="Leave blank to keep existing" />
                            <Field label="UPI ID" name="upi_vpa" defaultValue={settings.upi_vpa || ''} />
                            <Field label="UPI payee name" name="upi_payee_name" defaultValue={settings.upi_payee_name || ''} />
                            <Field label="Khata minimum balance" name="khata_min_balance" type="number" min="0" step="0.01" defaultValue={settings.khata_min_balance || '100'} />
                            <Field label="Invoice template" name="template_invoice" defaultValue={settings.template_invoice || ''} />
                            <Field label="Order confirmation template" name="template_order_confirm" defaultValue={settings.template_order_confirm || ''} />
                            <Field label="Template language" name="template_language" defaultValue={settings.template_language || 'en_US'} />
                        </div>
                        <label className="wa-tool-field">Welcome message<textarea name="ai_welcome_message" defaultValue={settings.ai_welcome_message || ''} /></label>
                        <div className="wa-tool-checks">{flags.map(([key, label]) => <label key={key}>
                            <input type="checkbox" name={key} defaultChecked={Boolean(settings[key])} /> {label}
                        </label>)}</div>
                        <button className="wa-tool-submit" disabled={busy}>Save settings</button>
                    </form>)}
                {tab === 'followups' && <div>
                    <div className="wa-tool-grid">
                        <label className="wa-tool-field">Status<select value={followStatus} onChange={(e) => { setFollowStatus(e.target.value); setFollowPage(1); }}>
                            <option value="">All statuses</option>
                            {['reminder_sent', 'promised', 'paid', 'disputed'].map((s) => <option key={s} value={s}>{s}</option>)}
                        </select></label>
                        <Field label="Customer ID (optional)" name="filter_customer" type="number" min="1" value={followCustomer}
                            onChange={(e) => { setFollowCustomer(e.target.value); setFollowPage(1); }} />
                    </div>
                    {followError && <p role="alert">{followError}</p>}
                    {!followError && !followups.items.length && <p>No follow-ups to display.</p>}
                    <div className="wa-tool-table"><table><thead><tr><th>Customer</th><th>Balance</th><th>Status</th><th>Promised date</th><th /></tr></thead>
                        <tbody>{followups.items.map((item) => <tr key={item.id}>
                            <td>{item.customer_name || `#${item.customer_id}`}</td><td>₹{item.outstanding_amount}</td>
                            <td>{item.status}</td><td>{item.promised_date || '—'}</td>
                            <td><button type="button" onClick={() => { setReplyId(String(item.customer_id)); changeTab('reply'); }}>Reply</button></td>
                        </tr>)}</tbody></table></div>
                    <div className="wa-tool-pagination">
                        <button disabled={followPage <= 1} onClick={() => setFollowPage((p) => p - 1)}>Previous</button>
                        <span>Page {followPage} · {followups.total} records</span>
                        <button disabled={followPage * 20 >= followups.total} onClick={() => setFollowPage((p) => p + 1)}>Next</button>
                    </div>
                </div>}
                {['reply', 'order', 'scan', 'returns'].includes(tab) && <form key={tab} onSubmit={submit}>
                    {tab === 'reply' && <>
                        <Field label="Customer ID" name="customer_id" type="number" min="1" required defaultValue={replyId} />
                        <label className="wa-tool-field">Customer reply<textarea name="reply_message" required placeholder="Customer's WhatsApp reply" /></label>
                    </>}
                    {tab === 'order' && <>
                        <p>This request can create an order and payment link. Verify the customer and message before submitting.</p>
                        <Field label="Customer phone" name="phone" type="tel" required />
                        <Field label="Customer name (optional)" name="sender_name" />
                        <label className="wa-tool-field">Order message<textarea name="message" required maxLength={2000} placeholder="Enter the grocery order in Marathi or English" /></label>
                    </>}
                    {tab === 'scan' && <>
                        <label className="wa-tool-field">Grocery list photo<input name="image" type="file" accept="image/jpeg,image/png,image/webp" required /></label>
                        <Field label="Customer phone (optional)" name="phone" type="tel" />
                        <label className="wa-tool-field">Upload method<select name="method"><option value="upload">File upload</option><option value="base64">Base64 image</option></select></label>
                        <label className="wa-tool-check"><input type="checkbox" name="auto_create_order" /> Create an order automatically</label>
                    </>}
                    {tab === 'returns' && <>
                        <p>Submitting requests a return for all remaining returnable items on the order.</p>
                        <Field label="Order number" name="order_number" required minLength={3} maxLength={100} />
                        <Field label="Registered customer phone" name="customer_phone" type="tel" required minLength={10} maxLength={25} />
                        <Field label="Reason" name="reason" required minLength={3} maxLength={200} />
                        <label className="wa-tool-field">Refund preference<select name="refund_preference" defaultValue="store_credit">
                            <option value="store_credit">Store credit</option><option value="upi">UPI</option>
                            <option value="cash">Cash</option><option value="original_payment">Original payment</option>
                        </select></label>
                        <Field label="UPI ID (if using UPI)" name="upi_id" maxLength={100} />
                        <label className="wa-tool-field">Remarks (optional)<textarea name="remarks" maxLength={500} /></label>
                    </>}
                    <button className="wa-tool-submit" disabled={busy}>
                        {busy ? 'Working…' : { reply: 'Process reply', order: 'Submit order message', scan: 'Scan grocery list', returns: 'Submit return request' }[tab]}
                    </button>
                </form>}
                {tab !== 'settings' && <Result value={result} />}
                {tab === 'settings' && result && <p role="status">{result}</p>}
            </div>
        </section>
    </div>;
}
