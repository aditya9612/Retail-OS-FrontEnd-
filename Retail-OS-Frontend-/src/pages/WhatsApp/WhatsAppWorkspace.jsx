import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
    BsWhatsapp, BsGrid, BsGear, BsChatDots, BsBasket, BsCurrencyRupee,
    BsListUl, BsSend, BsFileEarmarkPdf, BsPlug,
    BsShieldCheck, BsExclamationCircle, BsPeople, BsRobot, BsImage,
} from 'react-icons/bs';
import { toast } from 'react-toastify';
import { useStore } from '../../context/StoreContext';
import { extractApiError } from '../../services/api';
import {
    getWhatsAppSettings, updateWhatsAppSettings, testWhatsAppConnection,
    sendWhatsAppMessage, sendWhatsAppInvoice, getWhatsAppLogs,
    getKhataPendingCustomers, sendKhataReminder, broadcastKhataReminders,
    simulateConversationalOrder, verifyWhatsAppWebhook, receiveWhatsAppWebhook,
} from '../../services/whatsappService';
import { listKhataFollowups, processKhataReply, scanGroceryImage } from '../../services/whatsappToolsService';
import './WhatsAppWorkspace.css';

const sections = [
    ['overview', 'Overview', BsGrid], ['connection', 'Connection', BsGear],
    ['messaging', 'Messaging', BsChatDots], ['orders', 'Grocery orders', BsBasket],
    ['khata', 'Khata recovery', BsCurrencyRupee], ['logs', 'Delivery logs', BsListUl], ['webhook', 'Webhook', BsShieldCheck],
];
const list = (data) => Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
const date = (value) => {
    if (!value) return '—';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
};
const money = (value) => value == null ? '—' : `₹${Number(value).toLocaleString('en-IN')}`;
const validPhone = (value) => /^\d{10,15}$/.test(String(value).replace(/[\s+()-]/g, ''));
const valueOf = (form, key) => String(form.get(key) || '').trim();
const statusClass = (s) => {
    const v = String(s || '').toLowerCase();
    if (['sent', 'delivered', 'read', 'success', 'paid', 'configured'].includes(v)) return 'good';
    if (['failed', 'error', 'disputed'].includes(v)) return 'bad';
    return 'warn';
};
function Pill({ children, tone }) {
    return <span className={`ww-pill ${tone || statusClass(children)}`}><i />{children || 'Unknown'}</span>;
}
function Card({ title, subtitle, icon: Icon, children, action, className = '' }) {
    return <section className={`ww-card ${className}`}>
        <div className="ww-card-head"><div className="ww-card-heading">
            {Icon && <span className="ww-card-icon"><Icon /></span>}
            <div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
        </div>{action}</div>
        {children}
    </section>;
}
function Field({ label, hint, children, ...props }) {
    return <label className="ww-field"><span>{label}</span>{children || <input {...props} />}{hint && <small>{hint}</small>}</label>;
}
function Empty({ children }) { return <div className="ww-empty">{children}</div>; }
function ErrorBox({ error }) { return error ? <div className="ww-error" role="alert">{error}</div> : null; }
function Outcome({ data }) {
    if (!data) return null;
    const entries = [
        ['Status', data.status], ['Intent', data.intent], ['Order', data.order_number],
        ['Order ID', data.order_id], ['Total', data.total_amount == null ? null : money(data.total_amount)],
        ['Reply', data.reply || data.reply_message || data.message],
    ].filter(([, v]) => v !== undefined && v !== null && v !== '');
    const link = data.upi_link || data.upi_payment_link;
    return <div className="ww-outcome" role="status"><strong><BsShieldCheck /> Request completed</strong>
        {entries.length ? <dl>{entries.map(([k, v]) => <React.Fragment key={k}><dt>{k}</dt><dd>{String(v)}</dd></React.Fragment>)}</dl>
            : <p>The server accepted the request.</p>}
        {Array.isArray(data.matched_items) && data.matched_items.length > 0 &&
            <p>Matched items: {data.matched_items.length}</p>}
        {Array.isArray(data.unmatched_items) && data.unmatched_items.length > 0 &&
            <p>Unmatched: {data.unmatched_items.join(', ')}</p>}
        {typeof link === 'string' && /^(upi:\/\/|https:\/\/)/i.test(link) &&
            <a href={link} target="_blank" rel="noreferrer">Open payment link</a>}
    </div>;
}
function useAction() {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [result, setResult] = useState(null);
    const run = async (fn, success) => {
        if (busy) return null;
        setBusy(true); setError(''); setResult(null);
        try {
            const data = await fn();
            setResult(data || { message: success });
            toast.success(success);
            return data;
        } catch (err) {
            setError(extractApiError(err, 'The request could not be completed.'));
            return null;
        } finally { setBusy(false); }
    };
    return { busy, error, result, run, clear: () => { setError(''); setResult(null); } };
}
function LogTable({ items }) {
    return items.length ? <div className="ww-table-wrap"><table className="ww-table">
        <thead><tr><th>Recipient</th><th>Type</th><th>Status</th><th>Created</th></tr></thead>
        <tbody>{items.map((item, i) => <tr key={item.id ?? i}>
            <td>{item.recipient_phone || '—'}</td><td>{item.message_type || '—'}</td>
            <td><Pill>{item.status || 'Unknown'}</Pill></td><td>{date(item.created_at)}</td>
        </tr>)}</tbody></table></div> : <Empty>No delivery logs found.</Empty>;
}
function Overview({ summary, errors, loading, go }) {
    const configured = summary.settings?.is_enabled && summary.settings?.has_access_token && summary.settings?.phone_number_id;
    const metrics = [
        [BsPlug, 'Connection', errors.settings ? 'Unavailable' : configured ? 'Configured' : 'Setup needed', 'blue'],
        [BsSend, 'Delivery logs', errors.logs ? '—' : summary.logs?.total ?? '—', 'violet'],
        [BsPeople, 'Pending Khata ≥ ₹100', errors.pending ? '—' : summary.pending?.length ?? '—', 'green'],
        [BsCurrencyRupee, 'Follow-ups', errors.followups ? '—' : summary.followups?.total ?? '—', 'amber'],
    ];
    const quick = [
        [BsGear, 'Connection settings', 'Manage Meta credentials and automation.', 'connection'],
        [BsChatDots, 'Send a message', 'Send text, invoices or a test message.', 'messaging'],
        [BsImage, 'Grocery scan', 'Read a handwritten list and review results.', 'orders'],
        [BsCurrencyRupee, 'Khata recovery', 'Review balances and follow up with customers.', 'khata'],
    ];
    return <>
        <div className="ww-metrics">{metrics.map(([Icon, label, value, tone]) => <div className="ww-metric" key={label}>
            <div><span>{label}</span><strong>{loading ? '…' : value}</strong></div>
            <span className={`ww-metric-icon ${tone}`}><Icon /></span>
        </div>)}</div>
        {Object.keys(errors).length > 0 && <ErrorBox error="Some overview data could not be loaded. Use Refresh to try again." />}
        <Card title="Quick actions" subtitle="Choose a workflow to get started." icon={BsGrid}>
            <div className="ww-quick-grid">{quick.map(([Icon, title, desc, target]) => <button className="ww-quick" key={target} onClick={() => go(target)}>
                <span className="ww-card-icon"><Icon /></span><span><b>{title}</b><small>{desc}</small></span><em>→</em>
            </button>)}</div>
        </Card>
        <Card title="Recent delivery activity" subtitle="Latest WhatsApp delivery records." icon={BsListUl}
            action={<button className="ww-secondary" onClick={() => go('logs')}>View all logs</button>}>
            <ErrorBox error={errors.logs} />
            {loading ? <Empty>Loading activity…</Empty> : !errors.logs && <LogTable items={list(summary.logs)} />}
        </Card>
    </>;
}
const flags = [
    ['is_enabled', 'Enable WhatsApp'], ['auto_send_invoice', 'Send invoice automatically'],
    ['auto_send_order_confirm', 'Send order confirmations'], ['ai_ordering_enabled', 'Enable AI ordering'],
    ['ai_ocr_grocery_enabled', 'Enable grocery scanning'], ['ai_khata_reminders_enabled', 'Enable Khata reminders'],
];
function Connection({ settings, loading, error, onSaved }) {
    const action = useAction();
    const [revision, setRevision] = useState(0);
    const save = async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const payload = {};
        ['phone_number_id', 'business_account_id', 'upi_vpa', 'upi_payee_name', 'template_invoice',
            'template_order_confirm', 'template_language', 'khata_min_balance', 'ai_welcome_message']
            .forEach((key) => { payload[key] = valueOf(f, key) || null; });
        if (valueOf(f, 'access_token')) payload.access_token = valueOf(f, 'access_token');
        flags.forEach(([key]) => { payload[key] = f.has(key); });
        const result = await action.run(() => updateWhatsAppSettings(payload), 'Connection settings saved.');
        if (result) { await onSaved(result); setRevision((v) => v + 1); }
    };
    if (loading) return <Empty>Loading connection settings…</Empty>;
    if (error || !settings) return <ErrorBox error={error || 'Connection settings are unavailable.'} />;
    return <form key={revision} onSubmit={save}>
        <Card title="Meta connection" subtitle="Configure the WhatsApp Business account for the selected store." icon={BsPlug}
            action={<Pill tone={settings.has_access_token ? 'good' : 'warn'}>{settings.has_access_token ? 'Token saved' : 'Token missing'}</Pill>}>
            <div className="ww-form-grid">
                <Field label="Phone Number ID" name="phone_number_id" defaultValue={settings.phone_number_id || ''} pattern="[0-9]{5,50}" hint="Meta phone number ID, not the phone number." />
                <Field label="Business Account ID" name="business_account_id" defaultValue={settings.business_account_id || ''} pattern="[0-9]{5,50}" />
                <Field label="Meta access token" name="access_token" type="password" autoComplete="new-password"
                    placeholder="Enter a new token" hint="Leave blank to keep the saved token." />
                <Field label="UPI ID" name="upi_vpa" defaultValue={settings.upi_vpa || ''} placeholder="store@upi" />
                <Field label="UPI payee name" name="upi_payee_name" defaultValue={settings.upi_payee_name || ''} />
                <Field label="Khata minimum balance" name="khata_min_balance" type="number" min="0" step="0.01" defaultValue={settings.khata_min_balance ?? '100'} />
            </div>
        </Card>
        <Card title="Templates & automation" subtitle="Choose which WhatsApp workflows are enabled." icon={BsGear}>
            <div className="ww-form-grid">
                <Field label="Invoice template" name="template_invoice" defaultValue={settings.template_invoice || ''} />
                <Field label="Order confirmation template" name="template_order_confirm" defaultValue={settings.template_order_confirm || ''} />
                <Field label="Template language" name="template_language" defaultValue={settings.template_language || 'en_US'} />
                <Field label="Welcome message"><textarea name="ai_welcome_message" defaultValue={settings.ai_welcome_message || ''} /></Field>
            </div>
            <div className="ww-check-grid">{flags.map(([key, label]) => <label key={key} className="ww-check">
                <input type="checkbox" name={key} defaultChecked={Boolean(settings[key])} />{label}
            </label>)}</div>
            <ErrorBox error={action.error} />
            <div className="ww-actions"><button className="ww-primary" disabled={action.busy}>{action.busy ? 'Saving…' : 'Save settings'}</button></div>
        </Card>
    </form>;
}

function Messaging() {
    const [mode, setMode] = useState('text');
    const action = useAction();
    const submit = async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const phone = valueOf(f, 'phone');
        if (phone && !validPhone(phone)) { toast.error('Enter a valid phone number.'); return; }
        if (!window.confirm(mode === 'test' ? 'Send a real WhatsApp test message to this number?'
            : mode === 'invoice' ? 'Send this invoice via WhatsApp?' : 'Send this WhatsApp message?')) return;
        if (mode === 'text') await action.run(() => sendWhatsAppMessage({ phone, message: valueOf(f, 'message') }), 'Message submitted.');
        if (mode === 'test') await action.run(() => testWhatsAppConnection({
            recipient_phone: phone, template_name: valueOf(f, 'template') || null,
        }), 'Test request submitted.');
        if (mode === 'invoice') await action.run(() => sendWhatsAppInvoice(valueOf(f, 'invoice_id'), {
            recipient_phone: phone || null, custom_message: valueOf(f, 'message') || null,
        }), 'Invoice request submitted.');
    };
    return <Card title="Messaging desk" subtitle="Send a message, share an invoice or verify your connection." icon={BsChatDots}>
        <div className="ww-segment">{[['text', 'Text message'], ['invoice', 'Invoice PDF'], ['test', 'Test connection']]
            .map(([id, label]) => <button key={id} className={mode === id ? 'active' : ''} disabled={action.busy}
                onClick={() => { setMode(id); action.clear(); }}>{label}</button>)}</div>
        <form key={mode} onSubmit={submit} className="ww-form">
            <div className="ww-form-grid">
                {mode === 'invoice' && <Field label="Invoice ID" name="invoice_id" type="number" min="1" required />}
                <Field label={mode === 'invoice' ? 'Recipient phone (optional)' : 'Recipient phone'} name="phone" type="tel"
                    required={mode !== 'invoice'} placeholder="+91…" hint={mode === 'invoice' ? 'Leave blank to use the invoice customer.' : 'Include the country code if applicable.'} />
                {mode === 'test' && <Field label="Template name (optional)" name="template" />}
            </div>
            {mode !== 'test' && <Field label={mode === 'invoice' ? 'Custom message (optional)' : 'Message'}>
                <textarea name="message" required={mode === 'text'} rows={4} placeholder="Write your message…" />
            </Field>}
            <p className="ww-note">Messages are sent through your configured WhatsApp Business account.</p>
            <ErrorBox error={action.error} />
            <div className="ww-actions"><button className="ww-primary" disabled={action.busy}><BsSend />
                {action.busy ? 'Sending…' : mode === 'test' ? 'Send test' : mode === 'invoice' ? 'Send invoice' : 'Send message'}</button></div>
        </form>
        <Outcome data={action.result} />
    </Card>;
}
function Orders() {
    const [mode, setMode] = useState('scan');
    const [file, setFile] = useState(null);
    const [preview, setPreview] = useState('');
    const action = useAction();
    useEffect(() => {
        if (!file) { setPreview(''); return; }
        const url = URL.createObjectURL(file);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [file]);
    const submit = async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const phone = valueOf(f, 'phone');
        if (phone && !validPhone(phone)) { toast.error('Enter a valid phone number.'); return; }
        if (mode === 'scan') {
            if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
                toast.error('Choose a JPEG, PNG or WebP image.'); return;
            }
            const auto = f.has('auto');
            if (auto && !window.confirm('Scan the list and create an order automatically?')) return;
            await action.run(() => scanGroceryImage(file, { phone, autoCreateOrder: auto, upload: f.get('transport') !== 'base64' }), 'Grocery scan completed.');
        } else {
            if (!window.confirm('Submit this customer message for order processing? It may create an order.')) return;
            await action.run(() => simulateConversationalOrder({
                phone, message: valueOf(f, 'message'), sender_name: valueOf(f, 'name') || null,
            }), 'Order message processed.');
        }
    };
    return <Card title="Grocery order desk" subtitle="Scan handwritten lists or process a conversational order." icon={BsBasket}>
        <div className="ww-segment">{[['scan', 'Grocery scan'], ['conversation', 'Conversational order']].map(([id, label]) =>
            <button key={id} className={mode === id ? 'active' : ''} disabled={action.busy}
                onClick={() => { setMode(id); setFile(null); action.clear(); }}>{label}</button>)}</div>
        <form key={mode} className="ww-form" onSubmit={submit}>
            <div className="ww-form-grid">
                <Field label={mode === 'scan' ? 'Customer phone (optional)' : 'Customer phone'} name="phone" type="tel" required={mode !== 'scan'} placeholder="+91…" />
                {mode === 'conversation' && <Field label="Customer name (optional)" name="name" />}
                {mode === 'scan' && <Field label="Upload method"><select name="transport" defaultValue="file">
                    <option value="file">File upload</option><option value="base64">Base64 image</option></select></Field>}
            </div>
            {mode === 'scan' ? <>
                <Field label="Grocery list image" hint="JPEG, PNG or WebP.">
                    <input type="file" accept="image/jpeg,image/png,image/webp" required onChange={(e) => setFile(e.target.files?.[0] || null)} />
                </Field>
                {preview && <img className="ww-preview" src={preview} alt="Selected grocery list" />}
                <label className="ww-check"><input type="checkbox" name="auto" /> Create an order automatically</label>
            </> : <Field label="Customer message"><textarea name="message" required maxLength={2000} rows={4}
                placeholder="Enter the grocery order in Marathi or English" /></Field>}
            <ErrorBox error={action.error} />
            <div className="ww-actions"><button className="ww-primary" disabled={action.busy}><BsRobot />
                {action.busy ? 'Processing…' : mode === 'scan' ? 'Scan grocery list' : 'Process order message'}</button></div>
        </form>
        <Outcome data={action.result} />
    </Card>;
}
function Webhook() {
    const action = useAction();
    const verify = async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        await action.run(() => verifyWhatsAppWebhook({ verify_token: valueOf(f, 'verify_token'), challenge: valueOf(f, 'challenge') }), 'Webhook verification completed.');
    };
    const receive = async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        try {
            const payload = JSON.parse(valueOf(f, 'payload'));
            await action.run(() => receiveWhatsAppWebhook(payload), 'Webhook event received.');
        } catch { toast.error('Enter valid JSON webhook payload.'); }
    };
    return <>
        <Card title="Webhook verification" subtitle="Test the Meta callback verification handshake." icon={BsShieldCheck}>
            <form className="ww-form" onSubmit={verify}><div className="ww-form-grid"><Field label="Verify token" name="verify_token" required /><Field label="Challenge" name="challenge" required /></div><ErrorBox error={action.error} /><div className="ww-actions"><button className="ww-primary" disabled={action.busy}>{action.busy ? 'Verifying…' : 'Verify webhook'}</button></div></form><Outcome data={action.result} />
        </Card>
        <Card title="Webhook event receiver" subtitle="Send a sample Meta event payload to verify backend processing." icon={BsShieldCheck}>
            <form className="ww-form" onSubmit={receive}><Field label="Event JSON" name="payload" required><textarea name="payload" rows={8} defaultValue={'{\n  "object": "whatsapp_business_account",\n  "entry": []\n}'} /></Field><ErrorBox error={action.error} /><div className="ww-actions"><button className="ww-primary" disabled={action.busy}>{action.busy ? 'Sending…' : 'Send webhook event'}</button></div></form><Outcome data={action.result} />
        </Card>
    </>;
}
function Khata() {
    const [view, setView] = useState('pending');
    const [min, setMin] = useState('100');
    const [appliedMin, setAppliedMin] = useState(100);
    const [status, setStatus] = useState('');
    const [page, setPage] = useState(1);
    const [data, setData] = useState({ items: [], total: 0 });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [replyId, setReplyId] = useState('');
    const [refresh, setRefresh] = useState(0);
    const { selectedStoreId } = useStore();
    const action = useAction();
    useEffect(() => {
        if (view === 'reply') return;
        let active = true;
        setLoading(true); setError(''); setData({ items: [], total: 0 });
        const request = view === 'pending' ? getKhataPendingCustomers({ min_balance: appliedMin })
            : listKhataFollowups({ page, page_size: 20, ...(status ? { status } : {}) });
        request.then((r) => { if (active) setData({ items: list(r), total: r?.total ?? list(r).length }); })
            .catch((err) => { if (active) setError(extractApiError(err, 'Could not load Khata records.')); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [view, appliedMin, status, page, selectedStoreId, refresh]);
    const reminder = async (id) => {
        if (!window.confirm('Send a WhatsApp Khata reminder to this customer?')) return;
        if (await action.run(() => sendKhataReminder(id), 'Reminder request submitted.')) setRefresh((v) => v + 1);
    };
    const broadcast = async () => {
        if (!window.confirm(`Broadcast reminders to customers with at least ₹${appliedMin} pending?`)) return;
        if (await action.run(() => broadcastKhataReminders({ min_balance: appliedMin }), 'Broadcast request submitted.')) setRefresh((v) => v + 1);
    };
    const reply = async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        await action.run(() => processKhataReply(valueOf(f, 'customer_id'), valueOf(f, 'reply')), 'Reply processed.');
    };
    return <Card title="Khata recovery" subtitle="Review pending balances, reminders and customer replies." icon={BsCurrencyRupee}>
        <div className="ww-segment">{[['pending', 'Pending balances'], ['followups', 'Follow-ups'], ['reply', 'Process reply']]
            .map(([id, label]) => <button key={id} className={view === id ? 'active' : ''} disabled={action.busy}
                onClick={() => { setView(id); setPage(1); action.clear(); }}>{label}</button>)}</div>
        {view === 'pending' && <form className="ww-inline" onSubmit={(e) => { e.preventDefault(); setAppliedMin(Number(min)); setRefresh((v) => v + 1); }}>
            <Field label="Minimum balance (₹)"><input type="number" min="0" step="0.01" required value={min} onChange={(e) => setMin(e.target.value)} /></Field>
            <button className="ww-secondary">Apply filter</button>
            <button type="button" className="ww-primary" disabled={action.busy || !data.items.length || loading} onClick={broadcast}>Broadcast reminders</button>
        </form>}
        {view === 'followups' && <div className="ww-inline"><Field label="Status"><select value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All statuses</option>
            {['reminder_sent', 'promised', 'paid', 'disputed'].map((s) => <option key={s}>{s}</option>)}</select></Field></div>}
        {view === 'reply' ? <form className="ww-form" onSubmit={reply}>
            <Field label="Customer ID"><input name="customer_id" type="number" min="1" required value={replyId} onChange={(e) => setReplyId(e.target.value)} /></Field>
            <Field label="Customer reply"><textarea name="reply" required rows={3} placeholder="Paste the customer’s reply" /></Field>
            <div className="ww-actions"><button className="ww-primary" disabled={action.busy}>Process reply</button></div>
        </form> : <>
            <ErrorBox error={error} />
            {loading ? <Empty>Loading Khata records…</Empty> : !error && (data.items.length ?
                <div className="ww-table-wrap"><table className="ww-table"><thead><tr><th>Customer</th><th>Balance</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>{data.items.map((item, i) => <tr key={item.id ?? item.customer_id ?? i}>
                        <td><b>{item.customer_name || `Customer #${item.customer_id}`}</b><small>{item.phone || ''}</small></td>
                        <td>{money(item.outstanding_balance ?? item.outstanding_amount)}</td>
                        <td><Pill>{item.recovery_status || item.status || 'Pending'}</Pill>
                            {item.promised_date && <small>Promised: {item.promised_date}</small>}</td>
                        <td>{view === 'pending' ? <button className="ww-secondary" disabled={action.busy} onClick={() => reminder(item.customer_id)}>Send reminder</button>
                            : <button className="ww-secondary" onClick={() => { setReplyId(String(item.customer_id)); setView('reply'); action.clear(); }}>Process reply</button>}</td>
                    </tr>)}</tbody></table></div> : <Empty>No Khata records match this view.</Empty>)}
            {view === 'followups' && <div className="ww-pagination"><button className="ww-secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
                <span>Page {page} · {data.total} records</span><button className="ww-secondary" disabled={page * 20 >= data.total} onClick={() => setPage((p) => p + 1)}>Next</button></div>}
        </>}
        <ErrorBox error={action.error} />
        <Outcome data={action.result} />
    </Card>;
}

function Logs() {
    const { selectedStoreId } = useStore();
    const [phone, setPhone] = useState('');
    const [status, setStatus] = useState('');
    const [filters, setFilters] = useState({ phone: '', status: '' });
    const [page, setPage] = useState(1);
    const [data, setData] = useState({ items: [], total: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    useEffect(() => {
        let active = true;
        setLoading(true); setError('');
        getWhatsAppLogs({ page, page_size: 20, ...(filters.phone ? { phone: filters.phone } : {}),
            ...(filters.status ? { status: filters.status } : {}) })
            .then((r) => { if (active) setData({ items: list(r), total: r?.total ?? list(r).length }); })
            .catch((err) => { if (active) setError(extractApiError(err, 'Could not load delivery logs.')); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [selectedStoreId, page, filters]);
    return <Card title="Delivery logs" subtitle="Track WhatsApp message delivery and failures." icon={BsListUl}
        >
        <form className="ww-inline" onSubmit={(e) => { e.preventDefault(); setPage(1); setFilters({ phone: phone.trim(), status }); }}>
            <Field label="Recipient phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Search phone" />
            <Field label="Status"><select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">All statuses</option>
                {['queued', 'sent', 'delivered', 'read', 'failed'].map((s) => <option key={s}>{s}</option>)}
            </select></Field>
            <button className="ww-primary">Apply filters</button>
        </form>
        <ErrorBox error={error} />
        {loading ? <Empty>Loading delivery logs…</Empty> : !error && <LogTable items={data.items} />}
        <div className="ww-pagination"><button className="ww-secondary" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>Previous</button>
            <span>Page {page} · {data.total} records</span><button className="ww-secondary" disabled={page * 20 >= data.total || loading}
                onClick={() => setPage((p) => p + 1)}>Next</button></div>
    </Card>;
}

export default function WhatsAppWorkspace() {
    const { selectedStoreId } = useStore();
    const [params, setParams] = useSearchParams();
    const requested = params.get('section');
    const section = sections.some(([id]) => id === requested) ? requested : 'overview';
    const [summary, setSummary] = useState({});
    const [errors, setErrors] = useState({});
    const [loading, setLoading] = useState(true);
    const requestId = useRef(0);
    const reload = useCallback(async () => {
        const id = ++requestId.current;
        setLoading(true);
        const keys = ['settings', 'logs', 'pending', 'followups'];
        const results = await Promise.allSettled([
            getWhatsAppSettings(selectedStoreId || null), getWhatsAppLogs({ page: 1, page_size: 5 }),
            getKhataPendingCustomers({ min_balance: 100 }), listKhataFollowups({ page: 1, page_size: 1 }),
        ]);
        if (id !== requestId.current) return;
        const next = {}, problems = {};
        results.forEach((r, i) => {
            if (r.status === 'fulfilled') next[keys[i]] = r.value;
            else problems[keys[i]] = extractApiError(r.reason, 'Could not load ' + keys[i] + '.');
        });
        setSummary(next); setErrors(problems); setLoading(false);
    }, [selectedStoreId]);
    useEffect(() => { reload(); return () => { requestId.current += 1; }; }, [reload]);
    const go = (id) => { setParams(id === 'overview' ? {} : { section: id }); };
    const configured = summary.settings?.is_enabled && summary.settings?.has_access_token && summary.settings?.phone_number_id;
    return <main className="ww-page">
        <header className="ww-header">
            <div className="ww-heading"><span className="ww-brand-icon"><BsWhatsapp /></span>
                <div><div className="ww-title-line"><h1>WhatsApp Workspace</h1>
                    {!loading && !errors.settings && <Pill tone={configured ? 'good' : 'warn'}>{configured ? 'Configured' : 'Setup needed'}</Pill>}</div>
                    <p>Manage your business connection, customer messaging and recovery workflows.</p></div></div>
            <div className="ww-header-actions"><Link className="ww-secondary" to="/whatsapp/campaigns">Campaigns</Link></div>
        </header>
        <nav className="ww-nav" aria-label="WhatsApp workspace sections">
            {sections.map(([id, label, Icon]) => <button key={id} className={section === id ? 'active' : ''}
                aria-current={section === id ? 'page' : undefined} onClick={() => go(id)}><Icon />{label}</button>)}
        </nav>
        <div className="ww-body" key={section + ':' + selectedStoreId}>
            {section === 'overview' && <Overview summary={summary} errors={errors} loading={loading} go={go} />}
            {section === 'connection' && <Connection settings={summary.settings} loading={loading} error={errors.settings} onSaved={reload} />}
            {section === 'messaging' && <Messaging />}
            {section === 'orders' && <Orders />}
            {section === 'khata' && <Khata />}
            {section === 'logs' && <Logs />}
            {section === 'webhook' && <Webhook />}
        </div>
        <footer className="ww-footer"><BsShieldCheck /> WhatsApp webhooks are handled by the backend. Configure the callback in Meta Business settings.</footer>
    </main>;
}
